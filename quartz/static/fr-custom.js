/* Doldo's Frigo: left-nav order, previous/next, and per-note feedback. */
(() => {
  const BASE = (document.body && document.body.dataset.basepath) || ""
  const ORDER_URL = `${BASE}/static/nav-order.txt`
  const INDEX_URL = `${BASE}/static/contentIndex.json`
  const FEEDBACK_ENDPOINT = "https://formspree.io/f/xrpqwdpz"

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

  const loadOrder = () => {
    if (!orderPromise) {
      orderPromise = fetch(ORDER_URL, { cache: "no-cache" })
        .then((r) => (r.ok ? r.text() : ""))
        .then((text) =>
          text
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line && !line.startsWith("#"))
            .map(strip),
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
    return strip((anchor.getAttribute("href") || "").split("#")[0])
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

    const keyOf = (entry) => strip(entry.filePath)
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
    document.querySelectorAll(".fr-feedback-button").forEach((el) => el.remove())
    const breadcrumb = document.querySelector(".breadcrumb-container")
    if (!breadcrumb) return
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
        <p class="fr-sponsor-intro">我的付出能够换来你一次慷慨的捐助吗？</p>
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
        <p class="fr-sponsor-scan">微信扫一扫，或长按识别二维码。金额已经设置好。</p>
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
    desktop.replaceChildren(makeButton())

    let mobile = document.querySelector(".fr-utility-mobile")
    if (!mobile) {
      const explorerContent = document.querySelector(".explorer-content")
      if (explorerContent) {
        mobile = document.createElement("div")
        mobile.className = "fr-utility-mobile"
        explorerContent.prepend(mobile)
      }
    }
    if (mobile) mobile.replaceChildren(makeButton())
  }

  let guideShown = false

  const startGuide = () => {
    if (guideShown || window.innerWidth <= 800) return

    const visible = (selector) => {
      const element = document.querySelector(selector)
      return element && element.offsetParent !== null ? element : null
    }

    const sponsorButton = [...document.querySelectorAll(".fr-sponsor-button")].find(
      (button) => button.offsetParent !== null,
    )

    const steps = [
      {
        title: "欢迎来到 Doldo's Frigo",
        body: "这是一个 Obsidian 风格的中药与方剂笔记库。右边还有图谱和反向链接。",
        target: null,
      },
      {
        title: "关系图谱",
        body: "拖动可以移动，滚轮可以缩放；点一个节点会跳到对应笔记。连线表示两篇笔记有关联。",
        target: visible(".graph"),
      },
      {
        title: "反向链接",
        body: "这里列出哪些笔记提到了当前这一篇，方便顺着关系继续读。",
        target: visible(".backlinks"),
      },
      {
        title: "反馈",
        body: "面包屑最右边有“反馈”，可以告诉我这篇笔记哪里需要改。",
        target: visible(".fr-feedback-button"),
      },
      {
        title: "赞助",
        body: "如果这个文库帮到了你，可以扫码支持。金额已经预设好。",
        target: sponsorButton || null,
      },
    ].filter((step, index) => index === 0 || step.target)
    if (steps.length < 2) return

    guideShown = true
    const root = document.createElement("div")
    root.className = "fr-guide"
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

    const close = () => {
      root.remove()
      document.body.classList.remove("fr-guide-open")
    }

    const placeCard = (target, center) => {
      card.classList.toggle("is-center", center)
      card.style.left = ""
      card.style.top = ""
      if (center || !target) {
        spot.hidden = true
        backdrop.hidden = false
        return
      }
      const rect = target.getBoundingClientRect()
      const padding = 6
      spot.hidden = false
      backdrop.hidden = true
      spot.style.left = `${rect.left - padding}px`
      spot.style.top = `${rect.top - padding}px`
      spot.style.width = `${rect.width + padding * 2}px`
      spot.style.height = `${rect.height + padding * 2}px`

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

    const render = () => {
      const step = steps[index]
      card.innerHTML = `
        <div class="fr-guide-kicker">新手引导 ${index + 1} / ${steps.length}</div>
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
      if (prev) prev.addEventListener("click", () => { index -= 1; render() })
      card.querySelector(".fr-guide-next").addEventListener("click", () => {
        if (index === steps.length - 1) close()
        else { index += 1; render() }
      })
      placeCard(step.target, !step.target)
    }

    backdrop.hidden = false
    render()
  }

  const run = () => {
    addFeedbackButton()
    addPrevNext()
    reorderExplorer()
    ensureSponsorButton()
    startGuide()
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run)
  } else {
    run()
  }
  document.addEventListener("nav", () => window.setTimeout(run, 40))
})()
