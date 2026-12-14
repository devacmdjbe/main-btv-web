(() => {
  "use strict";
  const stage = document.getElementById("tv-stage");
  if (!stage || stage.dataset.initialized === "true") return;
  const root = stage.querySelector('[data-panel="right"]');
  if (!root) return;
  stage.dataset.initialized = "true";

  const ROTATION_KEY = "brahminsTvShuffleRotationV1";
  const rotation = { cycle: 1, seen: [], queue: [] };
  const panel = { root, items: [], current: null, player: null, playerHost: null, muted: true, endedVideoId: "", transitioning: false };
  const idFor = item => item?.contentDetails?.videoId || item?.snippet?.resourceId?.videoId || item?.id?.videoId || item?.id || "";
  const titleFor = item => item?.snippet?.title || "Brahmins TV video";
  const thumbFor = item => {
    const t = item?.snippet?.thumbnails || {};
    return t.maxres?.url || t.standard?.url || t.high?.url || t.medium?.url || t.default?.url || "";
  };
  function loadRotation() {
    try {
      const saved = JSON.parse(localStorage.getItem(ROTATION_KEY) || "null");
      if (saved && saved.version === 1) {
        rotation.cycle = Number.isInteger(saved.cycle) && saved.cycle > 0 ? saved.cycle : 1;
        rotation.seen = Array.isArray(saved.seen) ? [...new Set(saved.seen.filter(v => typeof v === "string" && v))] : [];
        rotation.queue = Array.isArray(saved.queue) ? [...new Set(saved.queue.filter(v => typeof v === "string" && v))] : [];
      }
    } catch (_) {}
  }
  function saveRotation() {
    try {
      localStorage.setItem(ROTATION_KEY, JSON.stringify({
        version: 1,
        cycle: rotation.cycle,
        seen: rotation.seen,
        queue: rotation.queue,
        updatedAt: new Date().toISOString()
      }));
    } catch (_) {}
  }
  function shuffle(values) {
    const result = values.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function nextFromRotation() {
    const available = [...new Set(panel.items.map(idFor).filter(Boolean))];
    if (!available.length) return null;
    const availableSet = new Set(available);
    const seenSet = new Set(rotation.seen);
    rotation.queue = rotation.queue.filter(id => availableSet.has(id) && !seenSet.has(id));
    const queuedSet = new Set(rotation.queue);
    const newlyAvailable = available.filter(id => !seenSet.has(id) && !queuedSet.has(id));
    if (newlyAvailable.length) rotation.queue.push(...shuffle(newlyAvailable));

    if (!rotation.queue.length) {
      const previousLast = rotation.seen[rotation.seen.length - 1] || "";
      rotation.cycle += 1;
      rotation.seen = [];
      rotation.queue = shuffle(available);
      if (rotation.queue.length > 1 && rotation.queue[0] === previousLast) {
        [rotation.queue[0], rotation.queue[1]] = [rotation.queue[1], rotation.queue[0]];
      }
    }

    const nextId = rotation.queue.shift();
    if (!nextId) return null;
    rotation.seen.push(nextId);
    saveRotation();
    return panel.items.find(item => idFor(item) === nextId) || null;
  }
  const setStatus = message => {
    const node = root.querySelector(".tv-status");
    if (node) node.textContent = message;
  };
  function loadYouTubeApi() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    return new Promise((resolve, reject) => {
      const previousReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof previousReady === "function") previousReady();
        if (window.YT?.Player) resolve(window.YT);
        else reject(new Error("YouTube player API did not initialise."));
      };
      let script = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (!script) {
        script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        script.onerror = () => reject(new Error("Unable to load the YouTube player."));
        document.head.appendChild(script);
      }
    });
  }
  function updateMuteControls() {
    root.querySelectorAll('[data-action="mute"]').forEach(button => {
      button.disabled = !panel.player;
      button.textContent = panel.muted ? "🔇" : "🔊";
      button.setAttribute("aria-label", panel.muted ? "Unmute video" : "Mute video");
      button.title = panel.muted ? "Unmute video" : "Mute video";
    });
  }
  function destroyPlayer() {
    if (panel.player) {
      try { panel.player.destroy(); } catch (_) {}
    }
    panel.player = null;
    panel.playerHost = null;
  }
  function render() {
    const item = panel.current;
    const screen = root.querySelector(".tv-screen");
    const poster = root.querySelector(".tv-poster");
    const overlay = root.querySelector(".tv-screen-overlay");
    const play = root.querySelector('[data-action="play"]');
    const pause = root.querySelector('[data-action="pause"]');
    const next = root.querySelector('[data-action="next"]');
    destroyPlayer();
    screen.querySelectorAll("iframe, .tv-youtube-player").forEach(node => node.remove());
    if (!item) {
      poster.removeAttribute("src");
      poster.hidden = true;
      overlay.hidden = false;
      overlay.querySelector("p").textContent = "Brahmins TV videos are temporarily unavailable. Please try again shortly.";
      root.querySelector(".tv-video-title").textContent = "No video available";
      root.querySelector(".tv-video-meta").textContent = "Please try again shortly.";
      play.disabled = true;
      pause.disabled = true;
      next.disabled = true;
      updateMuteControls();
      setStatus("Waiting for Brahmins TV video data");
      return;
    }
    const id = idFor(item);
    poster.src = thumbFor(item) || "https://i.ytimg.com/vi/" + encodeURIComponent(id) + "/hqdefault.jpg";
    poster.alt = titleFor(item);
    poster.hidden = false;
    overlay.hidden = false;
    overlay.querySelector("p").textContent = "Selected from your personal shuffle of the full Brahmins TV video library. No repeat until the current library cycle is complete.";
    root.querySelector(".tv-video-title").textContent = titleFor(item);
    root.querySelector(".tv-video-meta").textContent = "Brahmins TV channel · Personal random rotation";
    play.disabled = false;
    play.textContent = "▶ Play video";
    pause.disabled = true;
    next.disabled = panel.items.length < 2;
    updateMuteControls();
    setStatus("Ready · your viewing rotation is saved on this browser");
  }
  async function createPlayer(autoplay) {
    if (!panel.current) return;
    const videoId = idFor(panel.current);
    if (!videoId) return;
    const screen = root.querySelector(".tv-screen");
    const overlay = root.querySelector(".tv-screen-overlay");
    destroyPlayer();
    screen.querySelectorAll("iframe, .tv-youtube-player").forEach(node => node.remove());
    panel.muted = true;
    panel.endedVideoId = "";
    const host = document.createElement("div");
    host.className = "tv-youtube-player";
    host.style.cssText = "position:absolute;inset:0;width:100%;height:100%;";
    screen.appendChild(host);
    panel.playerHost = host;
    overlay.hidden = true;
    setStatus("Connecting to YouTube player…");
    try {
      const YT = await loadYouTubeApi();
      if (panel.playerHost !== host) return;
      panel.player = new YT.Player(host, {
        width: "100%",
        height: "100%",
        videoId,
        playerVars: {
          autoplay: autoplay ? 1 : 0,
          controls: 1,
          enablejsapi: 1,
          playsinline: 1,
          rel: 0,
          modestbranding: 1,
          origin: location.origin
        },
        events: {
          onReady: event => {
            if (panel.playerHost !== host) return;
            if (panel.muted) event.target.mute();
            if (autoplay) event.target.playVideo();
            root.querySelector('[data-action="play"]').textContent = "▶ Resume video";
            root.querySelector('[data-action="pause"]').disabled = false;
            updateMuteControls();
            setStatus(autoplay ? "Playing muted · use Unmute for sound" : "Player ready");
          },
          onStateChange: event => {
            if (panel.playerHost !== host) return;
            if (event.data === YT.PlayerState.ENDED) {
              root.querySelector(".tv-screen")?.classList.remove("tv-playing");
              const endedId = idFor(panel.current);
              if (endedId && panel.endedVideoId !== endedId && !panel.transitioning) {
                panel.endedVideoId = endedId;
                setStatus("Video finished · selecting an unseen video from your rotation");
                chooseNext();
              }
            } else if (event.data === YT.PlayerState.PLAYING) {
              root.querySelector(".tv-screen")?.classList.add("tv-playing");
              panel.transitioning = false;
              root.querySelector('[data-action="pause"]').disabled = false;
              setStatus(panel.muted ? "Playing muted · use Unmute for sound" : "Playing · sound on");
            } else if (event.data === YT.PlayerState.PAUSED) {
              root.querySelector(".tv-screen")?.classList.remove("tv-playing");
              root.querySelector('[data-action="play"]').textContent = "▶ Resume video";
              setStatus("Paused");
            } else if (event.data === YT.PlayerState.BUFFERING) {
              setStatus("Buffering Brahmins TV video…");
            }
          },
          onError: event => {
            if (panel.playerHost !== host) return;
            setStatus("YouTube could not play this video (error " + event.data + "). Choose Next video to continue.");
          }
        }
      });
    } catch (error) {
      if (panel.playerHost !== host) return;
      overlay.hidden = false;
      overlay.querySelector("p").textContent = "Unable to connect to YouTube. Please try again.";
      setStatus(error?.message || "YouTube player unavailable.");
    }
  }
  function chooseNext() {
    if (panel.transitioning) return;
    panel.transitioning = true;
    const nextItem = nextFromRotation();
    if (!nextItem) {
      panel.transitioning = false;
      setStatus("No additional playable Brahmins TV uploads are available.");
      return;
    }
    panel.current = nextItem;
    panel.endedVideoId = "";
    const nextId = idFor(nextItem);
    root.querySelector(".tv-video-title").textContent = titleFor(nextItem);
    root.querySelector(".tv-video-meta").textContent = "Brahmins TV channel · Personal random rotation";
    if (panel.player && typeof panel.player.loadVideoById === "function") {
      panel.player.loadVideoById(nextId, 0);
      setStatus(panel.muted ? "Loading next unseen video · muted" : "Loading next unseen video · sound on");
      return;
    }
    render();
    createPlayer(true);
  }
  // Capture manual skip clicks before any embedded-player overlays can consume them.
  const skipToNext = event => {
    event.preventDefault();
    event.stopPropagation();
    if (!panel.player || panel.items.length < 2) return;
    panel.transitioning = false;
    chooseNext();
  };
  // Detect taps/clicks by screen coordinates at the document level. This also
  // works when the YouTube iframe visually covers the arrow and receives the hit.
  window.addEventListener("pointerdown", event => {
    const button = root.querySelector(".tv-screen .tv-next-overlay");
    if (!button || button.disabled) return;
    const rect = button.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    skipToNext(event);
  }, true);
  root.querySelectorAll('.tv-screen .tv-next-overlay').forEach(button => {
    button.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
    }, true);
    button.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") skipToNext(event);
    }, true);
  });

  root.querySelectorAll("[data-action]").forEach(button => {
    button.addEventListener("click", event => {
      if (button.classList.contains("tv-next-overlay")) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const action = button.dataset.action;
      if (action === "play") {
        if (!panel.player) createPlayer(true);
        else { panel.player.playVideo(); setStatus("Playing"); }
      }
      if (action === "pause" && panel.player) {
        panel.player.pauseVideo();
        button.disabled = true;
        root.querySelector('[data-action="play"]').textContent = "▶ Resume video";
        setStatus("Paused");
      }
      if (action === "mute" && panel.player) {
        panel.muted = !panel.muted;
        if (panel.muted) panel.player.mute();
        else panel.player.unMute();
        updateMuteControls();
        setStatus(panel.muted ? "Muted" : "Sound on");
      }
      if (action === "next") {
        panel.transitioning = false;
        chooseNext();
      }
      if (action === "fullscreen") {
        const target = root;
        if (document.fullscreenElement) {
          if (document.exitFullscreen) document.exitFullscreen().catch(() => setStatus("Unable to exit fullscreen."));
        } else {
          const request = target.requestFullscreen || target.webkitRequestFullscreen;
          if (request) {
            try {
              const result = request.call(target, { navigationUI: "hide" });
              if (result && typeof result.catch === "function") result.catch(() => setStatus("Fullscreen was blocked by the browser. Try the browser's fullscreen permission or YouTube's own fullscreen control."));
            } catch (_) {
              setStatus("Fullscreen is not available in this browser.");
            }
          } else {
            setStatus("Fullscreen is not supported by this browser.");
          }
        }
      }
    });
  });
  async function initialise() {
    setStatus("Loading Brahmins TV channel uploads…");
    loadRotation();
    try {
      let pageToken = "";
      const allItems = [];
      for (let page = 0; page < 5; page++) {
        const endpoint = "/api/youtube?type=uploads" + (pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : "");
        const response = await fetch(endpoint, { headers: { accept: "application/json" }, credentials: "same-origin", cache: "no-store" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Brahmins TV videos could not be loaded.");
        if (Array.isArray(data.items)) allItems.push(...data.items);
        pageToken = data.nextPageToken || "";
        if (!pageToken) break;
      }
      const unique = new Map();
      allItems.forEach(item => {
        const id = idFor(item);
        if (id && !unique.has(id)) unique.set(id, item);
      });
      panel.items = [...unique.values()];
      panel.current = nextFromRotation();
      render();
      if (panel.current) createPlayer(true);
      else setStatus("No public Brahmins TV channel uploads were returned.");
    } catch (error) {
      panel.current = null;
      render();
      setStatus(error?.message || "Brahmins TV videos are temporarily unavailable.");
    }
  }
  initialise();
  window.setInterval(() => {
    if (!panel.player || panel.transitioning) return;
    try {
      const state = panel.player.getPlayerState?.();
      const duration = panel.player.getDuration?.() || 0;
      const currentTime = panel.player.getCurrentTime?.() || 0;
      const ended = window.YT && state === window.YT.PlayerState.ENDED;
      const atEnd = duration > 0 && currentTime >= duration - 1.25;
      if ((ended || atEnd) && panel.current) {
        panel.transitioning = true;
        panel.endedVideoId = idFor(panel.current);
        const nextItem = nextFromRotation();
        if (nextItem) {
          panel.current = nextItem;
          root.querySelector(".tv-video-title").textContent = titleFor(nextItem);
          root.querySelector(".tv-video-meta").textContent = "Brahmins TV channel · Personal random rotation";
          setStatus("Video finished · switching to the next unseen Brahmins TV upload");
          panel.player.loadVideoById(idFor(nextItem), 0);
        } else {
          panel.transitioning = false;
          setStatus("No additional playable upload was returned by YouTube.");
        }
      }
    } catch (_) {}
  }, 1000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && panel.player) {
      panel.player.pauseVideo();
      root.querySelector('[data-action="pause"]').disabled = true;
      setStatus("Paused while this browser tab is hidden");
    }
  });
})();