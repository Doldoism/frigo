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
          <label>称呼（可不填）<input type="text" name="name" maxlength="80" autocomplete="name" /></label>
          <label>想反馈什么？<textarea name="message" rows="5" maxlength="2000" required></textarea></label>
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
    window.setTimeout(() => form.querySelector('textarea[name="message"]').focus(), 50)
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

  const run = () => {
    addFeedbackButton()
    addPrevNext()
    reorderExplorer()
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run)
  } else {
    run()
  }
  document.addEventListener("nav", () => window.setTimeout(run, 40))
})()
