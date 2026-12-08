/* Doldo's Frigo: left-nav order, previous/next, and per-note feedback. */
(() => {
  const BASE = (document.body && document.body.dataset.basepath) || ""
  const ORDER_URL = `${BASE}/static/nav-order.txt`
  const INDEX_URL = `${BASE}/static/contentIndex.json`
  const FEEDBACK_ENDPOINT = "https://formspree.io/f/xrpqwdpz"
  const GUIDE_KEY = "frigo-guide-done-v1"
  const LOCKED_SLUG = "12月4日深夜的自省"
  const LOCK_KEY = "frigo-unlocked-private-reflection"
  const LOCK_PASSWORD = "LIMENGHAN"
  let drawerOpenedAt = 0

  document.addEventListener(
    "touchstart",
    (event) => {
      if (event.target instanceof Element && event.target.closest(".mobile-explorer")) {
        drawerOpenedAt = performance.now()
      }
    },
    { capture: true, passive: true },
  )
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (event.target instanceof Element && event.target.closest(".mobile-explorer")) {
        drawerOpenedAt = performance.now()
      }
    },
    { capture: true, passive: true },
  )

  let orderPromise = null
  let indexPromise = null

  const strip = (value) => {
    let s = String(value || "")
    s = decodeURIComponent(s)
    s = s.replace(/^https?:\/\/[^/]+/i, "")
    s = s.replace(/^\.?\//, "")
    s = s.replace(/\/$/, "")
    s = s.replace(/\.md$/, "")
    return s
  }

  // Quartz slugs replace spaces with hyphens; normalize both sides so files
  // such as "羌活 VS 独活" match the order file's original filename.
  const navKey = (value) => strip(value).replace(/\s+/g, "-").toLowerCase()

  const loadOrder = () => {
    if (!orderPromise) {
      orderPromise = fetch(ORDER_URL, { cache: "no-cache" })
        .then((r) => (r.ok ? r.text() : ""))
        .then((text) =>
          text
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line && !line.startsWith("#"))
            .map(navKey),
        )
        .catch(() => [])
    }
    return orderPromise
  }

  const loadIndex = () => {
    if (!indexPromise) {
      indexPromise = fetch(INDEX_URL, { cache: "no-cache" })
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}))
    }
    return indexPromise
  }

  const currentSlug = () => {
    let path = decodeURIComponent(window.location.pathname)
    if (BASE && path.startsWith(BASE)) path = path.slice(BASE.length)
    path = path.replace(/^\/+|\/+$/g, "")
    return path || "index"
  }

  const linkKey = (anchor) => {
    if (!anchor) return ""
    return navKey((anchor.getAttribute("href") || "").split("#")[0])
  }

  const reorderExplorer = async () => {
    const order = await loadOrder()
    if (!order.length) return
    const root =
      document.querySelector(".explorer-content > ul.explorer-ul") ||
      document.querySelector(".explorer-content .explorer-ul")
    if (!root) return

    const rank = new Map(order.map((key, i) => [key, i]))
    const items = [...root.children].filter((el) => el.tagName === "LI")
    if (!items.length) return

    const decorated = items.map((el, i) => {
      const anchor = el.querySelector(":scope > a")
      const key = linkKey(anchor)
      return { el, i, rank: rank.has(key) ? rank.get(key) : Number.POSITIVE_INFINITY }
    })

    if (!decorated.some((x) => Number.isFinite(x.rank))) return

    decorated.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank
      return a.i - b.i
    })
    decorated.forEach(({ el }) => root.appendChild(el))
  }

  const addPrevNext = async () => {
    document.querySelectorAll(".fr-prevnext").forEach((el) => el.remove())
    const article = document.querySelector(".center > article")
    if (!article) return
    const current = currentSlug()
    if (!current || current === "index") return

    const [order, index] = await Promise.all([loadOrder(), loadIndex()])
    const rank = new Map(order.map((key, i) => [key, i]))
    const entries = Object.values(index).filter((entry) => {
      if (!entry || !entry.filePath || !entry.filePath.endsWith(".md")) return false
      if (entry.slug === "index" || entry.slug.endsWith("/index")) return false
      if (entry.slug.startsWith("tags/")) return false
      return true
    })
    if (!entries.length) return

    const keyOf = (entry) => navKey(entry.filePath)
    entries.sort((a, b) => {
      const ar = rank.has(keyOf(a)) ? rank.get(keyOf(a)) : Number.POSITIVE_INFINITY
      const br = rank.has(keyOf(b)) ? rank.get(keyOf(b)) : Number.POSITIVE_INFINITY
      if (ar !== br) return ar - br
      return String(a.title || "").localeCompare(String(b.title || ""), "zh-CN", {
        numeric: true,
        sensitivity: "base",
      })
    })

    const at = entries.findIndex((entry) => entry.slug === current || keyOf(entry) === current)
    if (at < 0) return

    const prev = at > 0 ? entries[at - 1] : null
    const next = at < entries.length - 1 ? entries[at + 1] : null
    if (!prev && !next) return

    const nav = document.createElement("nav")
    nav.className = "fr-prevnext"
    nav.setAttribute("aria-label", "上一篇和下一篇")

    const makeLink = (entry, direction) => {
      const a = document.createElement("a")
      a.href = `${BASE}/${encodeURI(entry.slug)}`
      a.className = `fr-prevnext-${direction}`
      const label = document.createElement("span")
      label.className = "fr-prevnext-label"
      label.textContent = direction === "prev" ? "← 上一篇" : "下一篇 →"
      const title = document.createElement("span")
      title.className = "fr-prevnext-title"
      title.textContent = entry.title || entry.slug
      a.appendChild(label)
      a.appendChild(title)
      return a
    }

    if (prev) nav.appendChild(makeLink(prev, "prev"))
    if (next) nav.appendChild(makeLink(next, "next"))
    article.insertAdjacentElement("afterend", nav)
  }

  const ensureFeedbackModal = () => {
    let modal = document.querySelector(".fr-feedback-modal")
    if (modal) return modal

    modal = document.createElement("div")
    modal.className = "fr-feedback-modal"
    modal.hidden = true
    modal.innerHTML = `
      <div class="fr-feedback-backdrop"></div>
      <div class="fr-feedback-dialog" role="dialog" aria-modal="true" aria-labelledby="fr-feedback-heading">
        <button type="button" class="fr-feedback-close" aria-label="关闭反馈窗口">×</button>
        <h3 id="fr-feedback-heading">反馈</h3>
        <p class="fr-feedback-note"></p>
        <form class="fr-feedback-form" action="${FEEDBACK_ENDPOINT}" method="POST">
          <input type="hidden" name="note" />
          <input type="hidden" name="url" />
          <input type="hidden" name="_subject" />
          <input type="text" name="_gotcha" class="fr-feedback-gotcha" tabindex="-1" autocomplete="off" />
          <label>您的真实姓名：<input type="text" name="name" maxlength="80" autocomplete="name" /></label>
          <label>您的反馈与建议：<textarea name="message" rows="5" maxlength="2000" required></textarea></label>
          <div class="fr-feedback-actions">
            <button type="submit">发送</button>
            <span class="fr-feedback-status" role="status"></span>
          </div>
        </form>
      </div>
    `
    document.body.appendChild(modal)

    const close = () => {
      modal.hidden = true
      document.body.classList.remove("fr-feedback-open")
    }
    modal.querySelector(".fr-feedback-backdrop").addEventListener("click", close)
    modal.querySelector(".fr-feedback-close").addEventListener("click", close)
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.hidden) close()
    })

    const form = modal.querySelector(".fr-feedback-form")
    form.addEventListener("submit", async (e) => {
      e.preventDefault()
      const status = modal.querySelector(".fr-feedback-status")
      const submit = form.querySelector('button[type="submit"]')
      status.textContent = "发送中…"
      submit.disabled = true
      try {
        const res = await fetch(FEEDBACK_ENDPOINT, {
          method: "POST",
          body: new FormData(form),
          headers: { Accept: "application/json" },
        })
        if (!res.ok) throw new Error("request failed")
        status.textContent = "已收到，谢谢。"
        form.reset()
        window.setTimeout(close, 1200)
      } catch (err) {
        status.textContent = "发送失败，请稍后再试。"
      } finally {
        submit.disabled = false
      }
    })
    return modal
  }

  const openFeedback = () => {
    const modal = ensureFeedbackModal()
    const title = document.querySelector(".article-title")?.textContent?.trim() || document.title
    modal.querySelector(".fr-feedback-note").textContent = `关于《${title}》`
    const form = modal.querySelector(".fr-feedback-form")
    form.elements.namedItem("note").value = title
    form.elements.namedItem("url").value = window.location.href
    form.elements.namedItem("_subject").value = `Doldo's Frigo 反馈：${title}`
    form.querySelector(".fr-feedback-status").textContent = ""
    modal.hidden = false
    document.body.classList.add("fr-feedback-open")
    window.setTimeout(() => form.querySelector('input[name="name"]').focus(), 50)
  }

  const addFeedbackButton = () => {
    const breadcrumb = document.querySelector(".breadcrumb-container")
    if (!breadcrumb) return
    if (breadcrumb.querySelector(".fr-feedback-button")) return
    const button = document.createElement("button")
    button.type = "button"
    button.className = "fr-feedback-button"
    button.textContent = "反馈"
    button.setAttribute("aria-label", "给这篇笔记反馈")
    button.addEventListener("click", openFeedback)
    breadcrumb.appendChild(button)
  }

  const SPONSOR_AMOUNTS = [
    { value: "0.30", label: "¥0.30" },
    { value: "1.30", label: "¥1.30" },
    { value: "2.30", label: "¥2.30" },
  ]

  const setSponsorAmount = (modal, value) => {
    const amount = SPONSOR_AMOUNTS.find((item) => item.value === value) || null
    const image = modal.querySelector(".fr-sponsor-qr")
    const placeholder = modal.querySelector(".fr-sponsor-placeholder")
    const current = modal.querySelector(".fr-sponsor-current")

    modal.querySelectorAll(".fr-sponsor-amount").forEach((button) => {
      button.classList.toggle("is-active", !!amount && button.dataset.amount === amount.value)
    })

    if (!amount) {
      modal.dataset.amount = ""
      image.hidden = true
      image.removeAttribute("src")
      image.alt = ""
      placeholder.hidden = false
      placeholder.textContent = "请选择金额"
      current.textContent = "未选择"
      return
    }

    modal.dataset.amount = amount.value
    current.textContent = amount.label
    image.hidden = true
    image.removeAttribute("src")
    image.alt = ""
    placeholder.hidden = false
    placeholder.textContent = "二维码加载中…"

    const token = `${Date.now()}-${Math.random()}`
    modal.dataset.loadToken = token
    const loader = new Image()
    loader.onload = () => {
      if (modal.dataset.loadToken !== token) return
      image.src = loader.src
      image.alt = `微信赞助二维码，金额 ${amount.label}`
      image.hidden = false
      placeholder.hidden = true
    }
    loader.onerror = () => {
      if (modal.dataset.loadToken !== token) return
      placeholder.hidden = false
      placeholder.textContent = "二维码加载失败，请刷新重试"
    }
    loader.src = `${BASE}/static/sponsor/${amount.value}.png`
  }

  const ensureSponsorModal = () => {
    let modal = document.querySelector(".fr-sponsor-modal")
    if (modal) return modal

    modal = document.createElement("div")
    modal.className = "fr-sponsor-modal"
    modal.hidden = true
    modal.innerHTML = `
      <div class="fr-sponsor-backdrop"></div>
      <div class="fr-sponsor-dialog" role="dialog" aria-modal="true" aria-labelledby="fr-sponsor-heading">
        <button type="button" class="fr-sponsor-close" aria-label="关闭赞助窗口">×</button>
        <h3 id="fr-sponsor-heading">赞助Doldo</h3>
        <p class="fr-sponsor-intro">一次慷慨捐助，为着世界上更多的爱与奉献</p>
        <div class="fr-sponsor-amounts" role="group" aria-label="选择赞助金额">
          ${SPONSOR_AMOUNTS.map(
            (item) => `<button type="button" class="fr-sponsor-amount" data-amount="${item.value}">${item.label}</button>`,
          ).join("")}
        </div>
        <p class="fr-sponsor-hint">当前金额：<strong class="fr-sponsor-current">未选择</strong></p>
        <div class="fr-sponsor-qr-wrap">
          <p class="fr-sponsor-placeholder">请选择金额</p>
          <img class="fr-sponsor-qr" alt="微信赞助二维码" hidden />
        </div>
        <p class="fr-sponsor-scan">微信扫一扫，或长按识别二维码。</p>
        <p class="fr-sponsor-thanks">谢谢你的支持。</p>
      </div>
    `
    document.body.appendChild(modal)

    const close = () => {
      modal.hidden = true
      document.body.classList.remove("fr-sponsor-open")
    }
    modal.querySelector(".fr-sponsor-backdrop").addEventListener("click", close)
    modal.querySelector(".fr-sponsor-close").addEventListener("click", close)
    modal.querySelectorAll(".fr-sponsor-amount").forEach((button) => {
      button.addEventListener("click", () => setSponsorAmount(modal, button.dataset.amount))
    })
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !modal.hidden) close()
    })
    setSponsorAmount(modal, null)
    return modal
  }

  const openSponsor = () => {
    if (performance.now() - drawerOpenedAt < 600) return
    const modal = ensureSponsorModal()
    setSponsorAmount(modal, null)
    modal.hidden = false
    document.body.classList.add("fr-sponsor-open")
  }

  const ensureSponsorButton = () => {
    const makeButton = () => {
      const button = document.createElement("button")
      button.type = "button"
      button.className = "fr-sponsor-button"
      button.textContent = "赞助"
      button.setAttribute("aria-label", "赞助 Doldo's Frigo")
      button.addEventListener("click", () => openSponsor())
      return button
    }

    const makeHelpButton = () => {
      const button = document.createElement("button")
      button.type = "button"
      button.className = "fr-help-button"
      button.textContent = "?"
      button.setAttribute("aria-label", "重新查看初次带路")
      button.addEventListener("click", openHelp)
      return button
    }

    let desktop = document.querySelector(".fr-utility-desktop")
    if (!desktop) {
      desktop = document.createElement("div")
      desktop.className = "fr-utility-desktop"
      const left = document.querySelector(".sidebar.left")
      if (left) {
        const explorer = left.querySelector(".explorer")
        if (explorer) left.insertBefore(desktop, explorer)
        else left.appendChild(desktop)
      }
    }
    if (desktop) {
      if (!desktop.querySelector(".fr-sponsor-button")) desktop.appendChild(makeButton())
      if (!desktop.querySelector(".fr-help-button")) desktop.appendChild(makeHelpButton())
    }

    let mobile = document.querySelector(".fr-utility-mobile")
    if (!mobile) {
      const explorerContent = document.querySelector(".explorer-content")
      if (explorerContent) {
        mobile = document.createElement("div")
        mobile.className = "fr-utility-mobile"
        explorerContent.prepend(mobile)
      }
    }
    if (mobile) {
      if (!mobile.querySelector(".fr-sponsor-button")) mobile.appendChild(makeButton())
      if (!mobile.querySelector(".fr-help-button")) mobile.appendChild(makeHelpButton())
    }
  }

  let guideShown = false
  let guideState = null

  const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms))
  const waitFor = (selector, timeout = 900) =>
    new Promise((resolve) => {
      const started = Date.now()
      const tick = () => {
        const element = selector ? document.querySelector(selector) : null
        if (element && element.getClientRects().length) {
          resolve(element)
          return
        }
        if (Date.now() - started >= timeout) {
          resolve(null)
          return
        }
        window.setTimeout(tick, 50)
      }
      tick()
    })
  const mobileGuide = () => window.innerWidth <= 800
  const isDrawerOpen = () => {
    const explorer = document.querySelector(".explorer")
    return !!explorer && !explorer.classList.contains("collapsed")
  }
  const setDrawer = async (open) => {
    if (!mobileGuide() || isDrawerOpen() === open) return
    const explorer = document.querySelector(".explorer")
    if (!explorer) return
    explorer.classList.toggle("collapsed", !open)
    await wait(350)
  }

  const findLink = (slug) => {
    if (slug === "index") return document.querySelector(".page-title a")
    return [...document.querySelectorAll("a[href]")].find((anchor) => {
      const href = anchor.getAttribute("href")
      if (!href || href.startsWith("http") || href.startsWith("#")) return false
      return strip(href) === slug
    })
  }

  const navigateTo = (slug) => {
    if (currentSlug() === slug) return Promise.resolve(true)
    const link = findLink(slug)
    if (!link) {
      window.location.href = `${BASE}/${slug === "index" ? "" : encodeURI(slug)}`
      return Promise.resolve(false)
    }
    return new Promise((resolve) => {
      let settled = false
      let timer = null
      const finish = () => {
        if (settled) return
        settled = true
        document.removeEventListener("nav", finish)
        if (timer) window.clearInterval(timer)
        resolve(true)
      }
      document.addEventListener("nav", finish, { once: true })
      link.click()
      const started = Date.now()
      timer = window.setInterval(() => {
        if (currentSlug() === slug || Date.now() - started > 2000) finish()
      }, 50)
    })
  }

  const guideText = {
    welcomeTitle: "这里是Doldo的冷冻库",
    welcomeBody:
      "但愿你还记得什么是Obsidian，本站就是Obsidian结构，有关系图谱，有反向链接，还有……层层的积霜",
    graphTitle: "关系图谱",
    graphBody:
      "拖动可以移动，滚轮可以缩放；点一个节点会跳到对应笔记。连线表示两篇笔记有关联。",
    backlinksTitle: "反向链接",
    backlinksBody: "这里列出哪些笔记提到了当前这一篇，方便顺着关系继续读。",
    feedbackTitle: "反馈",
    feedbackBody: "每一篇笔记有“反馈”按钮，告诉我这篇笔记哪里值得改动。",
    sponsorTitle: "赞助",
    sponsorBody:
      "如果Doldo的工作帮到了你，你可以慷慨捐助几毛几块钱，帮助我回回血（哭）。",
    mobileMenuTitle: "左栏入口",
    mobileMenuBody: "手机上图谱在正文下面。左上角的 ☰ 按钮是目录入口，先从这里打开左栏。",
    mobileTreeTitle: "目录与搜索",
    mobileTreeBody: "搜索框可以找笔记；下面是目录，点笔记名就能进入。",
  }

  const showGuideToast = () => {
    document.querySelectorAll(".fr-guide-toast").forEach((el) => el.remove())
    const toast = document.createElement("div")
    toast.className = "fr-guide-toast"
    toast.textContent = "新手引导可以点左栏的 “?” 重新查看"
    document.body.appendChild(toast)
    window.setTimeout(() => toast.remove(), 2500)
  }

  const startGuide = (force = false) => {
    if (guideShown || currentSlug() !== "index") return
    if (!force) {
      try {
        if (localStorage.getItem(GUIDE_KEY) === "done") return
      } catch (error) {
        // Private mode can block storage; show the guide in that case.
      }
    }
    guideShown = true
    const mobile = mobileGuide()

    const desktopSteps = [
      { page: "index", title: guideText.welcomeTitle, body: guideText.welcomeBody, selector: null },
      {
        page: "中药与方剂学/解表药",
        title: guideText.graphTitle,
        body: guideText.graphBody,
        selector: ".graph",
      },
      {
        page: "中药与方剂学/解表药",
        title: guideText.backlinksTitle,
        body: guideText.backlinksBody,
        selector: ".backlinks",
      },
      {
        page: "中药与方剂学/解表药",
        title: guideText.feedbackTitle,
        body: guideText.feedbackBody,
        selector: ".fr-feedback-button",
        before: () => window.scrollTo(0, 0),
      },
      {
        page: "index",
        title: guideText.sponsorTitle,
        body: guideText.sponsorBody,
        selector: ".fr-utility-desktop .fr-sponsor-button",
      },
    ]

    const mobileSteps = [
      { page: "index", title: guideText.welcomeTitle, body: guideText.welcomeBody, selector: null },
      {
        page: "中药与方剂学/解表药",
        title: guideText.mobileMenuTitle,
        body: guideText.mobileMenuBody,
        selector: ".mobile-explorer",
        before: async () => {
          await setDrawer(false)
          window.scrollTo(0, 0)
        },
      },
      {
        page: "中药与方剂学/解表药",
        title: guideText.graphTitle,
        body: guideText.graphBody,
        selector: ".graph",
        top: true,
        before: async () => {
          await setDrawer(false)
          await wait(150)
        },
      },
      {
        page: "中药与方剂学/解表药",
        title: guideText.backlinksTitle,
        body: guideText.backlinksBody,
        selector: ".backlinks",
        top: true,
      },
      {
        page: "中药与方剂学/解表药",
        title: guideText.feedbackTitle,
        body: guideText.feedbackBody,
        selector: ".breadcrumb-container .fr-feedback-button",
        before: () => window.scrollTo(0, 0),
      },
      {
        page: "index",
        title: guideText.sponsorTitle,
        body: guideText.sponsorBody,
        selector: ".fr-utility-mobile .fr-sponsor-button",
        before: async () => {
          await setDrawer(true)
          await wait(250)
        },
      },
    ]

    const steps = mobile ? mobileSteps : desktopSteps
    const root = document.createElement("div")
    root.className = `fr-guide${mobile ? " fr-guide-mobile" : ""}`
    root.innerHTML = `
      <div class="fr-guide-backdrop"></div>
      <div class="fr-guide-spot" hidden></div>
      <div class="fr-guide-card" role="dialog" aria-modal="true" aria-labelledby="fr-guide-title"></div>
    `
    document.body.appendChild(root)
    document.body.classList.add("fr-guide-open")

    const backdrop = root.querySelector(".fr-guide-backdrop")
    const spot = root.querySelector(".fr-guide-spot")
    const card = root.querySelector(".fr-guide-card")
    let index = 0

    const close = (completed = false) => {
      root.remove()
      document.body.classList.remove("fr-guide-open")
      guideState = null
      setDrawer(false)
      try {
        localStorage.setItem(GUIDE_KEY, "done")
      } catch (error) {
        // Storage unavailable; the guide will simply show again next time.
      }
      if (completed) showGuideToast()
    }

    const placeCard = (target, center) => {
      card.classList.toggle("is-center", !!center && !mobile)
      card.style.left = ""
      card.style.top = ""

      if (!target) {
        spot.hidden = true
        backdrop.hidden = false
        return
      }

      const rect = target.getBoundingClientRect()
      if (!rect.width || !rect.height) {
        spot.hidden = true
        backdrop.hidden = false
        return
      }

      const padding = 6
      spot.hidden = false
      backdrop.hidden = true
      spot.style.left = `${rect.left - padding}px`
      spot.style.top = `${rect.top - padding}px`
      spot.style.width = `${rect.width + padding * 2}px`
      spot.style.height = `${rect.height + padding * 2}px`

      if (mobile) return

      window.requestAnimationFrame(() => {
        const cardWidth = card.offsetWidth
        const cardHeight = card.offsetHeight
        let left = rect.right + 16
        if (left + cardWidth > window.innerWidth - 16) left = rect.left - cardWidth - 16
        if (left < 16) left = 16
        let top = rect.top
        if (top + cardHeight > window.innerHeight - 16) top = window.innerHeight - cardHeight - 16
        if (top < 16) top = 16
        card.style.left = `${left}px`
        card.style.top = `${top}px`
      })
    }

    const render = async () => {
      const step = steps[index]
      if (step.page !== currentSlug()) {
        await navigateTo(step.page)
        await wait(300)
      }
      if (step.before) await step.before()
      if (step.selector === ".fr-feedback-button") addFeedbackButton()
      if (step.selector && step.selector.includes("fr-sponsor-button")) ensureSponsorButton()

      const target = step.selector ? await waitFor(step.selector) : null
      if (target) {
        target.scrollIntoView({ block: mobile ? "center" : "nearest", behavior: "instant" })
      }
      card.classList.toggle("is-top", mobile && !!step.top)

      card.innerHTML = `
        <div class="fr-guide-kicker">初次带路 ${index + 1} / ${steps.length}</div>
        <h3 id="fr-guide-title">${step.title}</h3>
        <p>${step.body}</p>
        <div class="fr-guide-actions">
          <button type="button" class="fr-guide-skip">跳过</button>
          <span class="fr-guide-spacer"></span>
          ${index > 0 ? '<button type="button" class="fr-guide-prev">上一步</button>' : ""}
          <button type="button" class="fr-guide-next">${index === steps.length - 1 ? "完成" : "下一步"}</button>
        </div>
      `
      card.querySelector(".fr-guide-skip").addEventListener("click", close)
      const prev = card.querySelector(".fr-guide-prev")
      if (prev) {
        prev.addEventListener("click", async () => {
          if (index === 0) return
          index -= 1
          await render()
        })
      }
      card.querySelector(".fr-guide-next").addEventListener("click", async () => {
        if (index === steps.length - 1) {
          close(true)
          return
        }
        index += 1
        await render()
      })
      placeCard(target, !target)
    }

    guideState = { root, close, render }
    const keepMounted = () => {
      if (!guideState) return
      if (!root.isConnected) document.body.appendChild(root)
      document.body.classList.add("fr-guide-open")
    }
    document.addEventListener("nav", keepMounted)
    backdrop.hidden = false
    render()
  }

  const openHelp = () => {
    try {
      localStorage.removeItem(GUIDE_KEY)
    } catch (error) {
      // Ignore storage failures.
    }
    guideShown = false
    if (currentSlug() === "index") {
      startGuide(true)
      return
    }
    const home = document.querySelector(".page-title a")
    if (home) {
      home.click()
    } else {
      window.location.href = `${BASE}/`
    }
  }

  const ensureLock = () => {
    const article = document.querySelector(".center > article")
    const locked = currentSlug() === LOCKED_SLUG
    let unlocked = false
    try {
      unlocked = sessionStorage.getItem(LOCK_KEY) === "1"
    } catch (error) {
      unlocked = false
    }

    const shouldLock = locked && !unlocked
    document.documentElement.classList.toggle("fr-locked-page", shouldLock)

    if (!shouldLock) {
      document.querySelectorAll(".fr-lock-card").forEach((el) => el.remove())
      return
    }
    if (!article) return

    let card = document.querySelector(".fr-lock-card")
    if (!card) {
      card = document.createElement("div")
      card.className = "fr-lock-card"
      card.innerHTML = `
        <h2>这篇笔记已锁定</h2>
        <p class="fr-lock-note">输入密码后查看正文。</p>
        <form class="fr-lock-form">
          <input class="fr-lock-input" type="password" autocomplete="current-password" placeholder="密码" aria-label="笔记密码" />
          <button type="submit">解锁</button>
        </form>
        <p class="fr-lock-error" role="alert"></p>
      `
      card.querySelector(".fr-lock-form").addEventListener("submit", (event) => {
        event.preventDefault()
        const input = card.querySelector(".fr-lock-input")
        const error = card.querySelector(".fr-lock-error")
        const value = input.value.trim().toUpperCase()
        if (value !== LOCK_PASSWORD) {
          error.textContent = "密码不对。"
          input.select()
          return
        }
        try {
          sessionStorage.setItem(LOCK_KEY, "1")
        } catch (storageError) {
          // The page is still unlocked for this view.
        }
        document.documentElement.classList.remove("fr-locked-page")
        card.remove()
        document.dispatchEvent(new CustomEvent("fr-note-unlocked"))
      })
      article.insertAdjacentElement("afterend", card)
      card.querySelector(".fr-lock-input").focus()
    }
  }

  const run = () => {
    addFeedbackButton()
    addPrevNext()
    reorderExplorer()
    ensureSponsorButton()
    ensureLock()
    startGuide()
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run)
  } else {
    run()
  }
  document.addEventListener("nav", () => window.setTimeout(run, 40))
})()
