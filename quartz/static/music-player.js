/* Doldo's Frigo: one persistent mini player for the right sidebar. */
(() => {
  const BASE = (document.body && document.body.dataset.basepath) || ""
  const DATA_URL = `${BASE}/static/music/music.json`
  const assetUrl = (name) => `${BASE}/static/music/${encodeURIComponent(name)}`

  let data = null
  let lyrics = []
  let audio = null
  let dataPromise = null
  let lyricPromise = null

  const formatTime = (value) => {
    const seconds = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
  }

  const loadData = () => {
    if (!dataPromise) {
      dataPromise = fetch(DATA_URL, { cache: "no-cache" })
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null)
    }
    return dataPromise
  }

  const parseLrc = (text) => {
    const entries = []
    for (const raw of text.split(/\r?\n/)) {
      const match = /^\[(\d{1,2}):(\d{2}(?:\.\d{1,3})?)\](.*)$/.exec(raw.trim())
      if (!match) continue
      const time = Number(match[1]) * 60 + Number(match[2])
      const line = match[3].trim()
      if (!line) continue
      const last = entries[entries.length - 1]
      if (last && Math.abs(last.time - time) < 0.01) {
        if (!last.translation) last.translation = line
      } else {
        entries.push({ time, original: line, translation: "" })
      }
    }
    return entries
  }

  const loadLyrics = () => {
    if (!data || !data.lrc) return Promise.resolve([])
    if (!lyricPromise) {
      lyricPromise = fetch(assetUrl(data.lrc), { cache: "no-cache" })
        .then((response) => (response.ok ? response.text() : ""))
        .then((text) => parseLrc(text))
        .catch(() => [])
    }
    return lyricPromise
  }

  const ensureAudio = async () => {
    data = await loadData()
    if (!data) return
    if (!audio) {
      audio = new Audio()
      audio.preload = "none"
      audio.src = assetUrl(data.audio)
      audio.addEventListener("timeupdate", updatePlayer)
      audio.addEventListener("loadedmetadata", updatePlayer)
      audio.addEventListener("play", updatePlayer)
      audio.addEventListener("pause", updatePlayer)
      audio.addEventListener("ended", updatePlayer)
    }
    lyrics = await loadLyrics()
    updatePlayer()
  }

  const updatePlayer = () => {
    const player = document.querySelector(".fr-music-player")
    if (!player || !data) return
    const isPlaying = !!audio && !audio.paused
    const current = audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0
    const duration =
      audio && Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : data.duration

    player.querySelector(".fr-music-title").textContent = data.title
    player.querySelector(".fr-music-artist").textContent = data.artist
    player.querySelector(".fr-music-play").textContent = isPlaying ? "❚❚" : "▶"
    player.querySelector(".fr-music-play").setAttribute("aria-label", isPlaying ? "暂停" : "播放")
    player.querySelector(".fr-music-current").textContent = formatTime(current)
    player.querySelector(".fr-music-total").textContent = formatTime(duration)
    const range = player.querySelector(".fr-music-range")
    range.max = String(duration || 0)
    range.value = String(Math.min(current, duration || 0))
    range.style.setProperty(
      "--music-progress",
      `${duration > 0 ? Math.min(100, (current / duration) * 100) : 0}%`,
    )

    const currentLyric = lyrics.reduce(
      (found, line) => (line.time <= current + 0.15 ? line : found),
      null,
    )
    player.querySelector(".fr-music-lyric-original").textContent = currentLyric
      ? currentLyric.original
      : ""
    player.querySelector(".fr-music-lyric-translation").textContent = currentLyric
      ? currentLyric.translation
      : ""
  }

  const bindPlayer = (player) => {
    player.querySelector(".fr-music-play").addEventListener("click", () => {
      if (!audio) return
      if (audio.paused) audio.play().catch(() => {})
      else audio.pause()
    })
    player.querySelector(".fr-music-range").addEventListener("input", (event) => {
      if (!audio) return
      audio.currentTime = Number(event.target.value)
      updatePlayer()
    })
    player.querySelector(".fr-music-lyric-toggle").addEventListener("click", () => {
      const lyricsBox = player.querySelector(".fr-music-lyrics")
      const hidden = lyricsBox.classList.toggle("is-hidden")
      player.querySelector(".fr-music-lyric-toggle").textContent = hidden ? "词" : "词"
      player.querySelector(".fr-music-lyric-toggle").classList.toggle("is-off", hidden)
    })
  }

  const createPlayer = () => {
    const player = document.createElement("div")
    player.className = "fr-music-player"
    player.innerHTML = `
      <div class="fr-music-top">
        <img class="fr-music-cover" alt="" />
        <div class="fr-music-meta">
          <div class="fr-music-title"></div>
          <div class="fr-music-artist"></div>
        </div>
        <button type="button" class="fr-music-play" aria-label="播放">▶</button>
        <button type="button" class="fr-music-lyric-toggle" aria-label="显示或隐藏歌词">词</button>
      </div>
      <div class="fr-music-progress">
        <span class="fr-music-current">0:00</span>
        <input class="fr-music-range" type="range" min="0" max="0" step="0.1" value="0" aria-label="播放进度" />
        <span class="fr-music-total">0:00</span>
      </div>
      <div class="fr-music-lyrics">
        <div class="fr-music-lyric-original"></div>
        <div class="fr-music-lyric-translation"></div>
      </div>
    `
    return player
  }

  const ensurePlayer = async () => {
    await ensureAudio()
    if (!data) return
    const sidebar = document.querySelector(".sidebar.right")
    if (!sidebar) return
    let player = sidebar.querySelector(".fr-music-player")
    if (!player) {
      player = createPlayer()
      sidebar.prepend(player)
      bindPlayer(player)
    }
    player.querySelector(".fr-music-cover").src = assetUrl(data.cover)
    player.querySelector(".fr-music-cover").alt = `${data.title} 封面`
    updatePlayer()
  }

  const run = () => {
    ensurePlayer()
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run)
  } else {
    run()
  }
  document.addEventListener("nav", () => window.setTimeout(run, 80))
})()
