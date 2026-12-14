(() => {
  const tracks = [
    {
      "id": "jingle-bell-rock",
      "title": "Jingle Bell Rock — Bobby Helms",
      "file": "assets/music/jingle-bell-rock.mp3",
      "source": "https://music.apple.com/us/album/jingle-bell-rock/1768182683?i=1768182689&uo=4"
    },
    {
      "id": "all-i-want",
      "title": "All I Want for Christmas Is You — Mariah Carey",
      "file": "assets/music/all-i-want.mp3",
      "source": "https://music.apple.com/us/album/all-i-want-for-christmas-is-you/585972750?i=585972803&uo=4"
    },
    {
      "id": "snowman",
      "title": "Snowman — Sia",
      "file": "assets/music/snowman.mp3",
      "source": "https://music.apple.com/us/album/snowman/1440098012?i=1440098017&uo=4"
    },
    {
      "id": "last-christmas",
      "title": "Last Christmas — Wham!",
      "file": "assets/music/last-christmas.mp3",
      "source": "https://music.apple.com/us/album/last-christmas-single-version/202117886?i=202117984&uo=4"
    },
    {
      "id": "rockin-around",
      "title": "Rockin’ Around the Christmas Tree — Brenda Lee",
      "file": "assets/music/rockin-around.mp3",
      "source": "https://music.apple.com/us/album/rockin-around-the-christmas-tree-single/1444032014?i=1444032015&uo=4"
    }
  ];
  const controls = document.querySelector('[data-holiday-music]');
  const frame = document.querySelector('#rng-frame');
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
  let volume = Number.isFinite(saved.volume) ? Math.min(100, Math.max(0, saved.volume)) : 42;
  let muted = false;
  try { muted = localStorage.getItem(soundKey) === '1'; } catch {}

  const listeners = new Set();
  const failed = new Set();
  const audio = new Audio();
  audio.preload = 'none';
  const back = [];
  const forward = [];
  let current;
  let sourceRevision = 0;
  let requested = false;
  let status = '';

  function updateVolume(ducked = location.hash === '#rng' || !document.querySelector('#catalog') || document.querySelector('#catalog').hidden) {
    audio.volume = volume / 100 * (ducked ? 0.62 : 1);
    audio.muted = muted;
  }

  function publish() {
    const state = { selected, volume, playing: requested && Boolean(current) && !audio.paused, current, status };
    for (const listener of listeners) listener(state);
  }

  function save() {
    try { localStorage.setItem(settingsKey, JSON.stringify({ tracks: [...selected], volume })); } catch {}
    updateVolume();
    publish();
  }

  function play() {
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

  function isAvailable({ id }) {
    return selected.has(id) && !failed.has(id) && id !== current?.id;
  }

  function popTrack(history) {
    let candidate = history.pop();
    while (candidate && !isAvailable(candidate)) candidate = history.pop();
    return candidate;
  }

  function loadTrack(next) {
    if (next !== current) {
      current = next;
      sourceRevision += 1;
      audio.src = next.file;
    } else {
      audio.currentTime = 0;
    }
    status = '';
    if (requested) play();
    publish();
  }

  function advance() {
    const queued = popTrack(forward);
    const available = tracks.filter(({ id }) => selected.has(id) && !failed.has(id));
    const different = available.filter(({ id }) => id !== current?.id);
    const candidates = selected.size > 1 ? different : available;
    if (!candidates.length) {
      audio.pause();
      clearSource();
      status = selected.size ? 'Записи сейчас недоступны.' : '';
      publish();
      return;
    }
    const next = queued ?? candidates[Math.floor(Math.random() * candidates.length)];
    if (next !== current && current && selected.has(current.id) && !failed.has(current.id)) {
      back.push(current);
      if (back.length > 50) back.shift();
    }
    loadTrack(next);
  }

  function clearSource() {
    audio.removeAttribute('src');
    current = undefined;
    sourceRevision += 1;
  }

  function skipUnavailable() {
    if (!current) return;
    failed.add(current.id);
    advance();
  }

  function start() {
    requested = true;
    if (!current) advance();
    else play();
  }

  const ownPlayer = {
    subscribe(listener) {
      listeners.add(listener);
      publish();
      return () => listeners.delete(listener);
    },
    toggle() {
      if (requested && !audio.paused) {
        requested = false;
        audio.pause();
        publish();
      } else {
        failed.clear();
        start();
      }
    },
    previous() {
      if (!current) return;
      const previous = popTrack(back);
      if (previous) forward.push(current);
      loadTrack(previous ?? current);
    },
    next: advance,
    select(id, enabled) {
      if (enabled) {
        selected.add(id);
        failed.delete(id);
      } else selected.delete(id);
      if (requested && (!current || !selected.has(current.id))) advance();
      else if (current && !selected.has(current.id)) {
        clearSource();
      }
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
  const toggleButton = controls.querySelector('[data-holiday-toggle]');
  const quickToggle = document.querySelector('#holiday-toggle');
  const nowPlaying = controls.querySelector('[data-holiday-status]');
  const trackInputs = new Map();
  const transport = document.querySelector('[data-holiday-transport]');
  const trackTitle = transport?.querySelector('[data-holiday-track-title]');
  const transportToggle = transport?.querySelector('[data-holiday-pause]');
  const previousButton = transport?.querySelector('[data-holiday-previous]');
  const nextButton = transport?.querySelector('[data-holiday-next]');

  function updateTitleScroll() {
    const line = trackTitle.parentElement;
    const overflow = Math.max(0, trackTitle.scrollWidth - line.clientWidth);
    trackTitle.style.setProperty('--track-overflow', `${overflow}px`);
    trackTitle.classList.toggle('is-scrolling', overflow > 1);
  }


  for (const track of tracks) {
    const row = document.createElement('label');
    const input = document.createElement('input');
    const link = document.createElement('a');
    input.type = 'checkbox';
    input.setAttribute('aria-label', track.title);
    input.addEventListener('change', () => player.select(track.id, input.checked));
    link.textContent = track.title;
    link.href = track.source;
    link.target = '_blank';
    link.rel = 'noopener';
    row.append(input, link);
    trackList.append(row);
    trackInputs.set(track.id, input);
  }

  const unsubscribe = player.subscribe((state) => {
    for (const [id, input] of trackInputs) input.checked = state.selected.has(id);
    volumeInput.value = state.volume;
    volumeOutput.textContent = state.volume + '%';
    nowPlaying.textContent = state.status || (state.playing ? state.current.title : '');
    toggleButton.textContent = state.playing ? 'Пауза' : 'Включить музыку';
    toggleButton.disabled = !state.selected.size;
    if (transport && player === ownPlayer) {
      transport.hidden = !state.current && !state.status;
      document.body.classList.toggle('has-holiday-transport', !transport.hidden);
      const title = state.current?.title || state.status;
      if (trackTitle.textContent !== title) {
        trackTitle.textContent = title;
        trackTitle.title = title;
      }
      updateTitleScroll();
      const action = state.playing ? 'Пауза' : 'Воспроизвести';
      transportToggle.textContent = state.playing ? 'Ⅱ' : '▶';
      transportToggle.setAttribute('aria-label', action);
      transportToggle.title = action;
      transportToggle.disabled = !state.selected.size;
      previousButton.disabled = !state.current;
      nextButton.disabled = !state.selected.size;
    }
    if (quickToggle) {
      quickToggle.textContent = state.playing ? '♪ Пауза' : '♪ Музыка';
      quickToggle.disabled = !state.selected.size;
    }
  });

  volumeInput.addEventListener('input', () => player.setVolume(Number(volumeInput.value)));
  toggleButton.addEventListener('click', () => player.toggle());
  quickToggle?.addEventListener('click', () => player.toggle());

  if (player === ownPlayer) {
    previousButton?.addEventListener('click', () => player.previous());
    transportToggle?.addEventListener('click', () => player.toggle());
    nextButton?.addEventListener('click', () => {
      if (current) player.next();
      else player.toggle();
    });
    if (trackTitle) new ResizeObserver(updateTitleScroll).observe(trackTitle.parentElement);
    audio.addEventListener('ended', advance);
    audio.addEventListener('error', () => {
      if (audio.error && audio.currentSrc === audio.src) skipUnavailable();
    });
    for (const event of ['playing', 'pause']) audio.addEventListener(event, publish);
    updateVolume();
    window.addEventListener('storage', (event) => {
      if (event.key === soundKey) player.setMuted(event.newValue === '1');
    });
    function startOnInteraction(event) {
      document.removeEventListener('click', startOnInteraction);
      if (event.target.closest?.('[data-holiday-music], [data-holiday-transport], #holiday-toggle')) return;
      if (!requested && !muted && selected.size && volume) start();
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
