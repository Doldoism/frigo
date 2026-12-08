/* Doldo's Frigo: one persistent mini player for the right sidebar. */
(() => {
  const BASE = (document.body && document.body.dataset.basepath) || ""
  const DATA_URL = `${BASE}/static/music/music.json`
  const assetUrl = (name) => `${BASE}/static/music/${encodeURIComponent(name)}`

  let data = null
  let tracks = []
  let trackIndex = 0
  let lyrics = []
  let lyricsVisible = true
  let audio = null
  let dataPromise = null
  const lyricCache = new Map()

  const currentTrack = () => tracks[trackIndex] || null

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

  const loadLyricsFor = (track) => {
    if (!track || !track.lrc) return Promise.resolve([])
    if (!lyricCache.has(track.lrc)) {
      lyricCache.set(
        track.lrc,
        fetch(assetUrl(track.lrc), { cache: "no-cache" })
          .then((response) => (response.ok ? response.text() : ""))
          .then((text) => parseLrc(text))
          .catch(() => []),
      )
    }
    return lyricCache.get(track.lrc)
  }

  const createAudio = () => {
    audio = new Audio()
    audio.preload = "none"
    audio.addEventListener("timeupdate", updatePlayer)
    audio.addEventListener("loadedmetadata", updatePlayer)
    audio.addEventListener("play", updatePlayer)
    audio.addEventListener("pause", updatePlayer)
    audio.addEventListener("ended", () => {
      if (trackIndex < tracks.length - 1) {
        setTrack(trackIndex + 1, true)
      } else {
        updatePlayer()
      }
    })
  }

  const setTrack = async (index, autoplay = false) => {
    if (!audio || index < 0 || index >= tracks.length) return
    const wasPlaying = !audio.paused
    trackIndex = index
    const track = currentTrack()
    if (!track) return
    audio.src = assetUrl(track.audio)
    audio.load()
    lyrics = []
    updatePlayer()
    lyrics = await loadLyricsFor(track)
    updatePlayer()
    if (autoplay || wasPlaying) audio.play().catch(() => {})
  }

  const ensureAudio = async () => {
    data = await loadData()
    if (!data) return
    tracks = Array.isArray(data.tracks) ? data.tracks : data.audio ? [data] : []
    if (!tracks.length) return
    if (!audio) {
      createAudio()
      await setTrack(0, false)
      return
    }
    if (!audio.src) {
      await setTrack(trackIndex, false)
      return
    }
    lyrics = await loadLyricsFor(currentTrack())
    updatePlayer()
  }

  const updatePlayer = () => {
    const player = document.querySelector(".fr-music-player")
    const track = currentTrack()
    if (!player || !track) return
    const isPlaying = !!audio && !audio.paused
    const current = audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0
    const duration =
      audio && Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : track.duration

    player.querySelector(".fr-music-title").textContent = track.title
    player.querySelector(".fr-music-artist").textContent = track.artist
    player.querySelector(".fr-music-cover").src = assetUrl(track.cover)
    player.querySelector(".fr-music-cover").alt = `${track.title} 封面`

    player.querySelector(".fr-music-play").textContent = isPlaying ? "❚❚" : "▶"
    player.querySelector(".fr-music-play").setAttribute("aria-label", isPlaying ? "暂停" : "播放")

    const prev = player.querySelector(".fr-music-prev")
    const next = player.querySelector(".fr-music-next")
    prev.disabled = trackIndex <= 0
    next.disabled = trackIndex >= tracks.length - 1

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
    player.querySelector(".fr-music-prev").addEventListener("click", () => {
      if (trackIndex > 0) setTrack(trackIndex - 1, !audio.paused)
    })
    player.querySelector(".fr-music-next").addEventListener("click", () => {
      if (trackIndex < tracks.length - 1) setTrack(trackIndex + 1, !audio.paused)
    })
    player.querySelector(".fr-music-range").addEventListener("input", (event) => {
      if (!audio) return
      audio.currentTime = Number(event.target.value)
      updatePlayer()
    })
    player.querySelector(".fr-music-lyric-toggle").addEventListener("click", () => {
      const lyricsBox = player.querySelector(".fr-music-lyrics")
      lyricsVisible = !lyricsVisible
      lyricsBox.classList.toggle("is-hidden", !lyricsVisible)
      player.querySelector(".fr-music-lyric-toggle").classList.toggle("is-off", !lyricsVisible)
    })
    player.querySelector(".fr-music-lyrics").classList.toggle("is-hidden", !lyricsVisible)
    player.querySelector(".fr-music-lyric-toggle").classList.toggle("is-off", !lyricsVisible)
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
        <div class="fr-music-controls">
          <button type="button" class="fr-music-prev" aria-label="上一曲">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 2.5h1.7v11H1zM15 2.5v11L8.2 8zM8 2.5v11L1.2 8z"/></svg>
          </button>
          <button type="button" class="fr-music-play" aria-label="播放">▶</button>
          <button type="button" class="fr-music-next" aria-label="下一曲">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.3 2.5H15v11h-1.7zM1 2.5v11L7.8 8zM8 2.5v11L14.8 8z"/></svg>
          </button>
          <button type="button" class="fr-music-lyric-toggle" aria-label="显示或隐藏歌词">词</button>
        </div>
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
    if (!tracks.length) return
    const article = document.querySelector(".center > article")
    const sidebar = document.querySelector(".sidebar.right")
    if (!article && !sidebar) return
    let player = document.querySelector(".fr-music-player")
    if (!player) {
      player = createPlayer()
      bindPlayer(player)
    }
    if (window.innerWidth <= 800 && article) {
      const breadcrumb = document.querySelector(".breadcrumb-container")
      if (breadcrumb) {
        breadcrumb.insertAdjacentElement("afterend", player)
      } else {
        article.insertAdjacentElement("afterend", player)
      }
    } else if (sidebar) {
      sidebar.prepend(player)
    }
    updatePlayer()
  }

  const run = () => {
    ensurePlayer()
  }

  document.addEventListener("fr-note-unlocked", () => {
    if (audio && audio.paused) audio.play().catch(() => {})
  })

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run)
  } else {
    run()
  }
  document.addEventListener("nav", () => window.setTimeout(run, 80))
})()
