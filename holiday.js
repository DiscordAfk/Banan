(() => {
  const tracks = [
    {
      "id": "jingle-bell-rock",
      "title": "Jingle Bell Rock — Bobby Helms",
      "preview": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/f3/41/6f/f3416f25-5135-184c-1568-33a60ce0150d/mzaf_7684123531345864826.plus.aac.p.m4a",
      "video": "fyEAX7Cd3OE"
    },
    {
      "id": "all-i-want",
      "title": "All I Want for Christmas Is You — Mariah Carey",
      "preview": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/df/93/49/df93491d-65a6-bb2d-eb03-9ad3b3d62438/mzaf_10792594730801509593.plus.aac.p.m4a",
      "video": "aAkMkVFwAoo"
    },
    {
      "id": "snowman",
      "title": "Snowman — Sia",
      "preview": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/2e/4c/43/2e4c43fb-efc6-4ea4-ffd2-141511e9a69e/mzaf_11409859438872626218.plus.aac.p.m4a",
      "video": "gset79KMmt0"
    },
    {
      "id": "last-christmas",
      "title": "Last Christmas — Wham!",
      "preview": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/0a/59/f2/0a59f205-382d-f0a0-32ac-e7a61ad840d0/mzaf_7929677222644259686.plus.aac.p.m4a",
      "video": "E8gmARGvPlI"
    },
    {
      "id": "rockin-around",
      "title": "Rockin’ Around the Christmas Tree — Brenda Lee",
      "preview": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/b6/ff/a3/b6ffa3d2-5ec6-18fe-d003-fc3f9a6dcb4b/mzaf_2762704732138933406.plus.aac.p.m4a",
      "video": "1qYz7rfgLWE"
    }
  ];
  const controls = document.querySelector('[data-holiday-music]');
  const frame = document.querySelector('#rng-frame');
  const videoDock = document.querySelector('[data-holiday-video]');
  const videoMount = videoDock.querySelector('[data-holiday-video-mount]');
  const videoStatus = videoDock.querySelector('[data-holiday-video-status]');
  const videoLink = videoDock.querySelector('[data-holiday-video-link]');
  const ytApi = 'https://www.youtube.com/iframe_api';
  const insideRng = new URLSearchParams(location.search).has('embedded') && window.parent !== window;
  const settingsKey = 'minigames.holiday-music';
  const soundKey = 'minigames.settings.mute-sound';
  const knownIds = new Set(tracks.map(({ id }) => id));

  function readSettings() {
    try {
      return JSON.parse(localStorage.getItem(settingsKey)) ?? {};
    } catch {
      return {};
    }
  }

  const saved = readSettings();
  let selected = new Set(Array.isArray(saved.tracks) ? saved.tracks.filter((id) => knownIds.has(id)) : knownIds);
  let mode = saved.mode === 'preview' ? 'preview' : 'full';
  let volume = Number.isFinite(saved.volume) ? Math.min(100, Math.max(0, saved.volume)) : 42;
  let muted = false;
  try { muted = localStorage.getItem(soundKey) === '1'; } catch {}

  const listeners = new Set();
  const failed = new Set();
  const audio = new Audio();
  audio.preload = 'none';
  let current;
  let sourceRevision = 0;
  let requested = false;
  let status = '';
  let youtubeApi;
  let playerFrame;
  let playerHandle;
  let youtube;
  let loadedVideo;
  let fullPlaying = false;
  let fullLoading = false;
  let fullTimeout;

  function updateVolume(ducked = location.hash === '#rng' || !document.querySelector('#catalog') || document.querySelector('#catalog').hidden) {
    const level = volume * (ducked ? 0.62 : 1);
    audio.volume = level / 100;
    audio.muted = muted;
    youtube?.setVolume(Math.round(level));
    if (muted) youtube?.mute();
    else youtube?.unMute();
  }

  function publish() {
    const playing = Boolean(current) && (mode === 'full' ? fullPlaying : requested && !audio.paused);
    const state = { selected, volume, mode, playing, loading: mode === 'full' && fullLoading, current, status };
    videoStatus.textContent = status || current?.title || '';
    if (current) videoLink.href = `https://www.youtube.com/watch?v=${current.video}`;
    for (const listener of listeners) listener(state);
  }

  function save() {
    try { localStorage.setItem(settingsKey, JSON.stringify({ tracks: [...selected], volume, mode })); } catch {}
    updateVolume();
    publish();
  }

  function loadYouTubeApi() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (youtubeApi) return youtubeApi;
    youtubeApi = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(fail, 7000);
      function fail() {
        clearTimeout(timer);
        script.remove();
        delete window.onYouTubeIframeAPIReady;
        reject(new Error('YouTube player API unavailable'));
      }
      window.onYouTubeIframeAPIReady = () => {
        clearTimeout(timer);
        resolve(window.YT);
      };
      script.src = ytApi;
      script.onerror = fail;
      document.head.append(script);
    }).catch((error) => {
      youtubeApi = undefined;
      throw error;
    });
    return youtubeApi;
  }

  function showVideoDock() {
    videoDock.hidden = false;
    document.body.classList.add('has-holiday-video');
  }

  function closeVideo() {
    clearTimeout(fullTimeout);
    const previous = playerHandle;
    playerHandle = undefined;
    youtube = undefined;
    loadedVideo = undefined;
    playerFrame = undefined;
    fullPlaying = false;
    fullLoading = false;
    previous?.destroy();
    videoMount.replaceChildren();
    videoDock.hidden = true;
    document.body.classList.remove('has-holiday-video');
  }

  function startFull(restart) {
    clearTimeout(fullTimeout);
    if (!requested || !current) return;
    if (youtube) {
      fullLoading = true;
      fullPlaying = false;
      const video = current.video;
      updateVolume();
      if (loadedVideo !== video || restart) {
        loadedVideo = video;
        youtube.loadVideoById(video);
      } else {
        youtube.playVideo();
      }
      fullTimeout = setTimeout(fullUnavailable, 9000);
      return;
    }
    if (playerFrame) closeVideo();
    const iframe = document.createElement('iframe');
    const embed = new URL(`https://www.youtube-nocookie.com/embed/${current.video}`);
    embed.search = new URLSearchParams({ enablejsapi: '1', origin: location.origin, playsinline: '1', rel: '0' });
    if (muted || !volume) embed.searchParams.set('mute', '1');
    iframe.src = embed.href;
    iframe.title = 'Новогодняя музыка на YouTube';
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    playerFrame = iframe;
    fullLoading = true;
    videoMount.replaceChildren(iframe);
    showVideoDock();
    fullTimeout = setTimeout(fullUnavailable, 9000);
    loadYouTubeApi().then((api) => {
      if (playerFrame !== iframe) return;
      playerHandle = new api.Player(iframe, {
        events: {
          onReady(event) {
            if (playerFrame !== iframe) return;
            youtube = event.target;
            loadedVideo = iframe.src.split('/').at(-1).split('?')[0];
            startFull(false);
          },
          onStateChange(event) {
            if (playerFrame !== iframe) return;
            const video = event.target.getVideoData?.()?.video_id;
            if (video && video !== current?.video) return;
            const state = event.data;
            if (state === api.PlayerState.PLAYING) {
              clearTimeout(fullTimeout);
              requested = true;
              fullPlaying = true;
              fullLoading = false;
              status = '';
              updateVolume();
            } else if (state === api.PlayerState.ENDED && requested) {
              advance();
              return;
            } else if (state === api.PlayerState.PAUSED) {
              clearTimeout(fullTimeout);
              if (!fullLoading) requested = false;
              fullPlaying = false;
              fullLoading = false;
            }
            publish();
          },
          onError(event) {
            const video = event.target.getVideoData?.()?.video_id;
            if (playerFrame === iframe && requested && (!video || video === current?.video)) skipUnavailable();
          },
          onAutoplayBlocked() {
            if (playerFrame !== iframe) return;
            clearTimeout(fullTimeout);
            fullLoading = false;
            status = 'Нажмите ▶ на видео YouTube.';
            publish();
          },
        },
      });
    }).catch(() => {
      if (playerFrame === iframe) fullUnavailable('Очередь YouTube недоступна. Можно запустить видео вручную или включить фрагменты.');
    });
  }

  function fullUnavailable(message = 'YouTube не загрузился. Можно открыть видео или включить фрагменты.') {
    clearTimeout(fullTimeout);
    fullLoading = false;
    fullPlaying = false;
    status = message;
    publish();
  }

  function play(restart = false) {
    if (mode === 'full') {
      startFull(restart);
      return;
    }
    const revision = sourceRevision;
    audio.play().catch((error) => {
      if (!requested || revision !== sourceRevision || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') {
        status = 'Нажмите «Включить музыку» для воспроизведения.';
        publish();
      } else {
        skipUnavailable();
      }
    });
  }

  function clearSource() {
    audio.pause();
    audio.removeAttribute('src');
    if (!videoDock.hidden) closeVideo();
    current = undefined;
    requested = false;
    sourceRevision += 1;
  }

  function advance() {
    const available = tracks.filter(({ id }) => selected.has(id) && !failed.has(id));
    const different = available.filter(({ id }) => id !== current?.id);
    const candidates = selected.size > 1 ? different : available;
    if (!candidates.length) {
      clearSource();
      status = selected.size ? 'Выбранные записи сейчас недоступны.' : '';
      if (mode === 'full' && selected.size) showVideoDock();
      publish();
      return;
    }
    const next = candidates[Math.floor(Math.random() * candidates.length)];
    const restart = next === current;
    if (!restart) {
      current = next;
      sourceRevision += 1;
      if (mode === 'preview') audio.src = next.preview;
    } else if (mode === 'preview') {
      audio.currentTime = 0;
    }
    status = '';
    if (requested) play(restart);
    publish();
  }

  function skipUnavailable() {
    if (!current) return;
    failed.add(current.id);
    advance();
  }

  function start() {
    requested = true;
    if (!current) advance();
    else {
      play();
      publish();
    }
  }

  const ownPlayer = {
    subscribe(listener) {
      listeners.add(listener);
      publish();
      return () => listeners.delete(listener);
    },
    toggle() {
      if (mode === 'full' ? fullPlaying || fullLoading : requested && !audio.paused) {
        requested = false;
        if (mode === 'full') {
          clearTimeout(fullTimeout);
          fullLoading = false;
          fullPlaying = false;
          if (youtube) youtube.pauseVideo();
          else closeVideo();
        } else audio.pause();
        status = '';
        publish();
      } else {
        failed.clear();
        start();
      }
    },
    select(id, enabled) {
      if (enabled) {
        selected.add(id);
        failed.delete(id);
      } else selected.delete(id);
      if (requested && (!current || !selected.has(current.id))) advance();
      else if (current && !selected.has(current.id)) clearSource();
      save();
    },
    setMode(next, startNow = false) {
      if (mode === next) return;
      const resume = requested || startNow;
      clearSource();
      failed.clear();
      mode = next;
      status = '';
      if (resume && selected.size) start();
      save();
    },
    setVolume(value) {
      volume = value;
      save();
    },
    leaveRng(hash) { location.hash = hash; },
    updateVolume,
    setMuted(value) {
      muted = value;
      updateVolume();
    },
  };
  const player = insideRng ? window.parent.holidayPlayer ?? ownPlayer : ownPlayer;
  window.holidayPlayer = player;

  const trackList = controls.querySelector('[data-holiday-tracks]');
  const volumeInput = controls.querySelector('[data-holiday-volume]');
  const volumeOutput = controls.querySelector('output');
  const modeInput = controls.querySelector('[data-holiday-mode]');
  const toggleButton = controls.querySelector('[data-holiday-toggle]');
  const quickToggle = document.querySelector('#holiday-toggle');
  const nowPlaying = controls.querySelector('[data-holiday-status]');
  const trackInputs = new Map();
  let canPause = false;

  for (const track of tracks) {
    const row = document.createElement('label');
    const input = document.createElement('input');
    const link = document.createElement('a');
    input.type = 'checkbox';
    input.setAttribute('aria-label', track.title);
    input.addEventListener('change', () => player.select(track.id, input.checked));
    link.textContent = track.title;
    link.href = `https://www.youtube.com/watch?v=${track.video}`;
    link.target = '_blank';
    link.rel = 'noopener';
    row.append(input, link);
    trackList.append(row);
    trackInputs.set(track.id, input);
  }

  const unsubscribe = player.subscribe((state) => {
    for (const [id, input] of trackInputs) input.checked = state.selected.has(id);
    volumeInput.value = state.volume;
    modeInput.value = state.mode;
    volumeOutput.textContent = state.volume + '%';
    nowPlaying.textContent = state.status || (state.playing ? state.current.title : '');
    canPause = state.playing || state.loading;
    toggleButton.textContent = canPause ? 'Пауза' : 'Включить музыку';
    toggleButton.disabled = !state.selected.size;
    if (quickToggle) {
      quickToggle.textContent = state.playing || state.loading ? '♪ Пауза' : '♪ Музыка';
      quickToggle.disabled = !state.selected.size;
    }
  });

  volumeInput.addEventListener('input', () => player.setVolume(Number(volumeInput.value)));
  modeInput.addEventListener('change', () => {
    if (modeInput.value === 'full' && canPause) controls.closest('dialog')?.close();
    player.setMode(modeInput.value);
  });
  toggleButton.addEventListener('click', () => {
    if (modeInput.value === 'full' && !canPause) controls.closest('dialog')?.close();
    player.toggle();
  });
  quickToggle?.addEventListener('click', () => player.toggle());

  if (player === ownPlayer) {
    videoDock.querySelector('[data-holiday-preview]').addEventListener('click', () => player.setMode('preview', true));
    videoDock.querySelector('[data-holiday-close]').addEventListener('click', () => {
      requested = false;
      closeVideo();
      status = '';
      publish();
    });
    audio.addEventListener('ended', () => {
      if (mode === 'preview') advance();
    });
    audio.addEventListener('error', () => {
      if (audio.error && audio.currentSrc === current?.preview) skipUnavailable();
    });
    for (const event of ['playing', 'pause']) audio.addEventListener(event, publish);
    updateVolume();
    window.addEventListener('storage', (event) => {
      if (event.key === soundKey) player.setMuted(event.newValue === '1');
    });
    function startOnInteraction(event) {
      document.removeEventListener('click', startOnInteraction);
      if (event.target.closest?.('[data-holiday-music], #holiday-toggle')) return;
      if (mode === 'preview' && !requested && !muted && selected.size && volume) start();
    }
    document.addEventListener('click', startOnInteraction);
  }

  if (frame) {
    const surfaces = document.querySelectorAll('#catalog, #novel');
    function syncRng() {
      const shown = location.hash === '#rng';
      if (shown && !frame.hasAttribute('src')) frame.src = frame.dataset.src;
      if (!shown && frame.hasAttribute('src')) frame.removeAttribute('src');
      frame.hidden = !shown;
      for (const surface of surfaces) surface.inert = shown;
      document.body.classList.toggle('has-rng-frame', shown);
      player.updateVolume();
      if (shown) frame.focus();
    }
    for (const link of document.querySelectorAll('a[href="rng.html"]')) {
      link.addEventListener('click', (event) => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        location.hash = '#rng';
      });
    }
    window.addEventListener('hashchange', syncRng);
    syncRng();
  }

  if (insideRng && player !== ownPlayer) {
    window.addEventListener('pagehide', unsubscribe, { once: true });
    for (const link of document.querySelectorAll('a[href^="./#"]')) {
      link.addEventListener('click', (event) => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        player.leaveRng(link.hash);
      });
    }
  }
})();
