import {
  ALBUMS, MACHINES, MILESTONES, RARITIES, REWARDS, WHEEL_CARD_CHANCES, WHEEL_PRIZES,
} from './rng-data.js?v=new-year-2026';

const byId = (id) => document.getElementById(id);
const format = new Intl.NumberFormat('ru-RU');
const coins = (amount) => format.format(amount);
const multiplier = (level) => format.format(1 + level / 10) + '×';
const balanceKey = 'rng.balance';
const collectionKey = 'rng.collection';
const rarityOrder = Object.keys(RARITIES);
const screens = ['map', 'poker', 'wheel', 'albums', 'upgrades', 'gacha', 'fuse', 'calendar'];
const wheelDelay = 60_000;
const pokerPrizes = [
  ['Без комбинации', 20], ['Пара', 35], ['Две пары', 55], ['Тройка', 80],
  ['Стрит', 105], ['Флеш', 125], ['Фулл-хаус', 165], ['Каре', 215],
  ['Стрит-флеш', 300], ['Флеш-рояль', 500],
];

function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

const nonnegative = (value, fallback = 0) => Number.isSafeInteger(value) && value >= 0 ? value : fallback;
const unique = (values) => [...new Set(Array.isArray(values) ? values.filter((v) => typeof v === 'string') : [])];

function readState() {
  const wallet = readStorage(balanceKey);
  const album = wallet?.pendingCollection ?? readStorage(collectionKey);
  const owned = unique(album?.owned);
  const copies = Object.fromEntries(owned.map((id) => {
    const saved = album?.copies?.[id];
    const received = Number.isSafeInteger(saved?.received) && saved.received > 0 ? saved.received : 1;
    const available = Number.isSafeInteger(saved?.available) && saved.available > 0
      ? Math.min(received, saved.available) : received;
    return [id, { received, available }];
  }));
  return {
    wallet: {
      coins: nonnegative(wallet?.coins, 1000),
      freeCapsules: nonnegative(wallet?.freeCapsules),
      wheelTickets: nonnegative(wallet?.wheelTickets),
      crystals: nonnegative(wallet?.crystals),
      storyClaimed: unique(wallet?.storyClaimed),
      calendarClaimed: unique(wallet?.calendarClaimed),
      upgradeVouchers: Array.isArray(wallet?.upgradeVouchers)
        ? wallet.upgradeVouchers.filter((level) => Number.isInteger(level) && level > 0 && level <= 10) : [],
      level: Number.isInteger(wallet?.level) && wallet.level >= 0 && wallet.level <= 10 ? wallet.level : 0,
      lastSpin: Number.isFinite(wallet?.lastSpin) ? wallet.lastSpin : 0,
    },
    collection: { owned, claimed: unique(album?.claimed), hints: unique(album?.hints), copies },
  };
}

let state = readState();
let adminMode = false;
let modeRevision = 0;

function canAfford(wallet, cost) {
  return adminMode || wallet.coins >= cost;
}

function spend(wallet, cost) {
  if (!canAfford(wallet, cost)) return false;
  if (!adminMode) wallet.coins -= cost;
  return true;
}

function persist(next, collectionChanged) {
  const { wallet, collection } = next;
  if (!collectionChanged) {
    localStorage.setItem(balanceKey, JSON.stringify(wallet));
    return;
  }
  // После первой записи покупка завершена. При сбое оставшиеся записи восстановятся при следующем действии.
  localStorage.setItem(balanceKey, JSON.stringify({ ...wallet, pendingCollection: collection }));
  try {
    localStorage.setItem(collectionKey, JSON.stringify(collection));
    localStorage.setItem(balanceKey, JSON.stringify(wallet));
  } catch {
    // Совместимое состояние уже сохранено в pendingCollection.
  }
}

async function changeState(change) {
  if (adminMode) {
    const result = change(state);
    renderCurrent();
    return result;
  }

  const revision = modeRevision;
  const apply = () => {
    if (revision !== modeRevision) return null;
    const next = readState();
    const previousCollection = JSON.stringify(next.collection);
    const needsRecovery = Boolean(readStorage(balanceKey)?.pendingCollection);
    const result = change(next);
    if (result !== null) {
      try {
        persist(next, needsRecovery || previousCollection !== JSON.stringify(next.collection));
      } catch {
        byId('storage-message').textContent = 'Ошибка сохранения. Проверьте, доступно ли хранилище браузера.';
        byId('storage-message').hidden = false;
        state = readState();
        renderCurrent();
        return null;
      }
    }
    if (result !== null) byId('storage-message').hidden = true;
    state = next;
    renderCurrent();
    return result;
  };
  return navigator.locks ? navigator.locks.request('rng.save', apply) : apply();
}

function award(next, base) {
  const amount = Math.round(base * (10 + next.wallet.level) / 10);
  next.wallet.coins += amount;
  return amount;
}

const audioKey = 'rng.volume';
const sounds = new Map();
let volume = Math.min(100, nonnegative(readStorage(audioKey), 65));
const volumeSlider = byId('rng-volume');
const volumeValue = byId('rng-volume-value');

function updateVolume() {
  volumeSlider.value = volume;
  volumeValue.value = volume + '%';
  for (const clip of sounds.values()) clip.volume = volume / 100;
}

volumeSlider.addEventListener('input', () => {
  volume = Number(volumeSlider.value);
  updateVolume();
  try { localStorage.setItem(audioKey, String(volume)); } catch {}
});
updateVolume();

function playSound(name) {
  if (!volume) return;
  if (!sounds.has(name)) {
    const clip = new Audio('assets/rng/audio/' + name + '.mp3');
    clip.volume = volume / 100;
    sounds.set(name, clip);
  }
  const clip = sounds.get(name);
  clip.currentTime = 0;
  clip.play().catch(() => {});
}

const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));
const motion = (time) => matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : time;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

for (const scene of document.querySelectorAll('[data-art]')) {
  scene.append(byId('art-' + scene.dataset.art).content.cloneNode(true));
}

let screen = 'map';
function openScreen() {
  const route = location.hash.slice(1);
  screen = screens.includes(route) ? route : 'map';
  for (const id of screens) byId(id).hidden = id !== screen;
  byId('return-row').hidden = screen === 'map';
  byId('gacha-wallet').hidden = screen !== 'gacha';
  if (opening.open) opening.close();
  if (wheelCatalog.open) wheelCatalog.close();
  if (wheelRoll.open) wheelRoll.close();
  if (reveal.open) reveal.close();
  if (calendarUnlock.open) calendarUnlock.close();
  renderCurrent();
  if (screen === 'albums' && achievementsVisible) syncStoryRewards();
  const returnTarget = screen === 'map' && lastStop
    ? document.querySelector(`[data-screen="${lastStop}"]`)
    : byId(screen + '-title');
  returnTarget.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

let lastStop;
for (const button of document.querySelectorAll('[data-screen]')) {
  button.addEventListener('click', () => {
    lastStop = button.dataset.screen;
    location.hash = lastStop;
  });
}
byId('back').addEventListener('click', () => { location.hash = 'map'; });
window.addEventListener('hashchange', openScreen);
window.addEventListener('storage', (event) => {
  if (event.key === audioKey) {
    volume = Math.min(100, nonnegative(readStorage(audioKey), 65));
    updateVolume();
  }
  if (event.key?.startsWith(storyPrefix) && screen === 'albums' && achievementsVisible) {
    syncStoryRewards();
  }
  if (!adminMode && (event.key === balanceKey || event.key === collectionKey || event.key === null)) {
    state = readState();
    renderCurrent();
  }
});

let machineIndex = 0;
let buying = false;

function isMachineCard(card, machine) {
  if (card.fuse || card.pendingRecipe || card.calendarDay || card.wheelOnly) return false;
  return machine.theme === 'night' ? Boolean(card.nightMachine) : machine.albums.includes(card.album);
}

function machinePool(machine) {
  const cards = REWARDS.filter((card) => isMachineCard(card, machine));
  const groups = rarityOrder.map((rarity) => ({
    ...RARITIES[rarity],
    cards: cards.filter((card) => card.rarity === rarity),
  })).filter((group) => group.weight > 0 && group.cards.length > 0);
  const total = groups.reduce((sum, group) => sum + group.weight, 0);
  return groups.flatMap((group) => group.cards.map((card) => ({
    card, chance: group.weight / total / group.cards.length,
  })));
}

function renderMachine() {
  const machine = MACHINES[machineIndex];
  byId('machine').dataset.theme = machine.theme;
  byId('machine-title').textContent = machine.title;
  const groups = new Map();
  for (const { card, chance } of machinePool(machine)) {
    const group = groups.get(card.rarity) ?? { cards: [], chance: 0 };
    group.cards.push(card);
    group.chance += chance;
    groups.set(card.rarity, group);
  }
  byId('rates').replaceChildren(...Array.from(groups, ([id, group]) => {
    const rarity = RARITIES[id];
    const details = el('details', undefined, 'rarity-rates');
    details.style.color = rarity.color;
    const percent = format.format(Number((group.chance * 100).toFixed(2)));
    const list = el('ul');
    for (const card of group.cards) {
      const row = el('li');
      row.dataset.card = card.id;
      list.append(row);
    }
    details.append(el('summary', rarity.name + ' · ' + percent + '%'), list);
    return details;
  }));
  renderRateNames();
  renderGachaButtons();
}

function renderRateNames() {
  const owned = new Set(state.collection.owned);
  for (const row of byId('rates').querySelectorAll('[data-card]')) {
    row.textContent = owned.has(row.dataset.card) ? cardsById.get(row.dataset.card).title : '???';
  }
}

function renderGachaButtons() {
  for (const [id, count, label] of [['open-one', 1, '1 капсула'], ['open-ten', 10, '10 капсул']]) {
    const { cost, free } = capsulePrice(count, state.wallet);
    const button = byId(id);
    button.disabled = buying || !canAfford(state.wallet, cost);
    button.textContent = label + ' · ' + (cost
      ? coins(cost) + ' монет' + (free ? ` + ${free} беспл.` : '')
      : 'бесплатно');
  }
  byId('prev-machine').disabled = byId('next-machine').disabled = buying || MACHINES.length < 2;
}

for (const [id, direction] of [['prev-machine', -1], ['next-machine', 1]]) {
  byId(id).addEventListener('click', () => {
    machineIndex = (machineIndex + direction + MACHINES.length) % MACHINES.length;
    renderMachine();
  });
}

function capsulePrice(count, wallet, machine = MACHINES[machineIndex]) {
  const free = Math.min(count, wallet.freeCapsules);
  const paid = count - free;
  return { free, cost: paid * (count === 10 ? machine.price * 9 / 10 : machine.price) };
}

function drawCard(pool) {
  let roll = Math.random();
  for (const { card, chance } of pool) {
    roll -= chance;
    if (roll < 0) return card;
  }
  return pool.at(-1).card;
}

function collectCard(collection, id) {
  const count = collection.copies[id];
  if (count) {
    count.received += 1;
    count.available += 1;
  } else {
    collection.owned.push(id);
    collection.copies[id] = { received: 1, available: 1 };
  }
  return Boolean(count);
}

function grantMilestones(next) {
  const grants = [];
  for (const album of ALBUMS) {
    const cards = REWARDS.filter((card) => card.album === album.id && !card.pendingRecipe);
    if (!cards.length) continue;
    const completion = cards.filter((card) => next.collection.owned.includes(card.id)).length / cards.length;
    for (const { percent, coins: base } of MILESTONES) {
      const id = album.id + ':' + percent;
      if (completion * 100 >= percent && !next.collection.claimed.includes(id)) {
        next.collection.claimed.push(id);
        grants.push({ title: album.title, percent, bonus: award(next, base) });
      }
    }
  }
  return grants;
}

const opening = byId('opening');
let openingBatch;

const rarityPips = {
  common: '▪', uncommon: '▪▪', rare: '◆', epic: '✦', legendary: '★', divine: '☀', horror: '×',
};

function rewardFace(card, { revealed = true, named = revealed, lazy = false, bonus = 0 } = {}) {
  const rarity = RARITIES[card.rarity];
  const face = el('span', undefined, 'reward-face');
  face.dataset.rarity = card.rarity;
  face.style.setProperty('--rarity', rarity.color);
  const header = el('span', undefined, 'reward-header');
  if (revealed) {
    const story = card.story ?? /^assets\/(route|dlc)\//.test(card.image);
    if (story) {
      face.classList.add('reward-story');
      header.append(el('span', 'Story', 'reward-marker story-marker'));
    }
    if (card.exclusive) {
      face.classList.add('reward-exclusive');
      header.append(el('span', 'Exclusive', 'reward-marker exclusive-marker'));
    }
    if (card.fuse) {
      face.classList.add('reward-fuse');
      header.prepend(el('span', 'Fuse', 'reward-marker fuse-marker'));
    }
    if (card.album === 'winter') {
      face.classList.add('reward-winter');
      header.append(card.calendarDay
        ? el('span', 'Calendar', 'reward-marker calendar-marker')
        : el('span', '❄ Новый год', 'reward-marker winter-marker'));
    }
    if (card.calendarDay) face.classList.add('reward-calendar');
    if (card.isolated) face.classList.add('reward-isolated');
  }
  if (!header.childElementCount) {
    const pip = el('span', rarityPips[card.rarity], 'reward-pip');
    pip.setAttribute('aria-hidden', 'true');
    header.append(pip);
  }

  const art = el('span', undefined, 'reward-art');
  if (revealed) {
    const image = el('img');
    image.addEventListener('load', () => {
      if (image.naturalWidth / image.naturalHeight <= 1.25) return;
      face.classList.add('reward-wide');
      art.style.aspectRatio = `${image.naturalWidth} / ${image.naturalHeight}`;
    }, { once: true });
    image.src = card.image;
    image.alt = '';
    if (lazy) image.loading = 'lazy';
    art.append(image);
  } else {
    art.append(el('span', 'Закрыто', 'card-silhouette'));
  }
  const caption = el('span', undefined, 'reward-caption');
  if (named) caption.append(el('strong', card.title, 'reward-name'), el('small', rarity.name, 'reward-rarity'));
  if (bonus) caption.append(el('small', `+${coins(bonus)} монет`, 'reward-bonus'));
  const footer = el('span', undefined, 'reward-footer');
  footer.setAttribute('aria-hidden', 'true');
  face.append(header, art, caption, footer);
  return face;
}

function pullTile(pull) {
  const button = el('button', undefined, 'pull-tile phase-capsule');
  button.type = 'button';
  button.style.setProperty('--tier', RARITIES[pull.card.rarity].color);
  button.dataset.rarity = pull.card.rarity;
  button.setAttribute('aria-label', 'Открыть капсулу');

  const capsule = el('span', undefined, 'pull-capsule');
  capsule.append(el('span'), el('span'));
  const burst = el('span', undefined, 'pull-burst');
  const card = el('span', undefined, 'pull-card');
  const back = el('span', undefined, 'pull-back');
  back.append(el('span', '◆'), el('span', 'Minigames'));
  const face = el('span', undefined, 'pull-face');
  face.append(rewardFace(pull.card, { bonus: pull.bonus }));
  card.append(back, face);
  button.append(capsule, burst, card);
  return button;
}

function setPullPhase(pull, phase) {
  pull.tile.className = 'pull-tile phase-' + phase;
  pull.phase = phase;
}

function updateOpening(batch) {
  const finished = batch.pulls.every((pull) => pull.phase === 'face');
  byId('opening-prompt').hidden = batch.pulls.every((pull) => pull.phase !== 'capsule');
  byId('flip-all').hidden = batch.pulls.length === 1 || finished || !byId('opening-prompt').hidden;
  byId('flip-all').disabled = batch.busy;
  byId('finish-opening').hidden = !finished || batch.busy;
  byId('skip-label').hidden = finished;
  for (const pull of batch.pulls) pull.tile.disabled = batch.busy || pull.phase === 'face';
  if (finished && !batch.busy) byId('finish-opening').focus();
}

async function crackCapsules(batch) {
  if (batch.busy || batch.pulls[0].phase !== 'capsule') return;
  batch.busy = true;
  updateOpening(batch);
  const skip = byId('skip-reveal').checked;
  if (!skip) playSound('card-pull');
  for (const pull of batch.pulls) setPullPhase(pull, 'crack');
  await wait(skip ? 0 : motion(460));
  if (!opening.open || openingBatch !== batch) return;
  for (const pull of batch.pulls) {
    setPullPhase(pull, 'back');
    pull.tile.setAttribute('aria-label', 'Перевернуть карточку');
  }
  batch.busy = false;
  updateOpening(batch);
  if (batch.pulls.length === 1) await flipPulls(batch, batch.pulls);
  else byId('flip-all').focus();
}

async function flipPulls(batch, pulls) {
  if (batch.busy) return;
  batch.busy = true;
  updateOpening(batch);
  const skip = byId('skip-reveal').checked;
  const fast = skip || pulls.every((pull) => pull.duplicate);
  for (const pull of pulls) {
    if (pull.phase !== 'back' || !opening.open || openingBatch !== batch) continue;
    if (!fast && pull.card.rarity !== 'common') {
      setPullPhase(pull, 'flare');
      await wait(motion(390));
      if (!opening.open || openingBatch !== batch) return;
    }
    setPullPhase(pull, fast ? 'turn-fast' : 'turn');
    await wait(motion(fast ? 75 : 320));
    if (!opening.open || openingBatch !== batch) return;
    setPullPhase(pull, 'face');
    pull.tile.setAttribute('aria-label', pull.card.title);
    if (!skip) playSound(pull.duplicate ? 'common' : (RARITIES[pull.card.rarity].sound ?? pull.card.rarity));
    if (pull.bonus) playSound('currency');
    if (!pull.duplicate && !skip) await showCard(pull.card, pull.tile, true, false);
  }
  if (openingBatch !== batch) return;
  batch.busy = false;
  updateOpening(batch);
  if (opening.open && byId('finish-opening').hidden && !byId('flip-all').hidden) byId('flip-all').focus();
}

function showOpening(pulls, trigger) {
  const batch = { pulls, busy: false, trigger };
  openingBatch = batch;
  byId('opening-grid').classList.toggle('is-single', pulls.length === 1);
  byId('opening-grid').replaceChildren(...pulls.map((pull) => {
    pull.tile = pullTile(pull);
    pull.phase = 'capsule';
    pull.tile.addEventListener('click', () => {
      if (pull.phase === 'capsule') crackCapsules(batch);
      else if (pull.phase === 'back') flipPulls(batch, [pull]);
    });
    return pull.tile;
  }));
  updateOpening(batch);
  opening.showModal();
  pulls[0].tile.focus();
  if (pulls.length > 1) {
    setTimeout(() => {
      if (opening.open && openingBatch === batch) crackCapsules(batch);
    }, motion(850));
  }
}

byId('flip-all').addEventListener('click', () => {
  flipPulls(openingBatch, openingBatch.pulls.filter((pull) => pull.phase === 'back'));
});
byId('finish-opening').addEventListener('click', () => opening.close());
opening.addEventListener('cancel', (event) => {
  if (byId('finish-opening').hidden) event.preventDefault();
});
opening.addEventListener('close', () => {
  const batch = openingBatch;
  openingBatch = null;
  if (screen === 'gacha' && batch) {
    byId('pulls').hidden = false;
    (batch.trigger.disabled ? byId('gacha-title') : batch.trigger).focus();
  }
});

async function buyCapsules(count, trigger) {
  const machine = MACHINES[machineIndex];
  const pool = machinePool(machine);
  if (buying || !pool.length) return;
  const revision = modeRevision;
  buying = true;
  renderGachaButtons();
  try {
    const forcedCard = adminMode && cardsById.get(byId('admin-gacha').value);
    const result = await changeState((next) => {
      const { cost, free } = capsulePrice(count, next.wallet, machine);
      if (!spend(next.wallet, cost)) return null;
      next.wallet.freeCapsules -= free;
      let tickets = 0;
      const pulls = Array.from({ length: count }, (_, index) => {
        const card = (index === 0 && forcedCard) || drawCard(pool);
        const duplicate = collectCard(next.collection, card.id);
        const bonus = duplicate ? award(next, RARITIES[card.rarity].duplicate) : 0;
        if (Math.random() < .2) tickets += 1;
        return { card, duplicate, bonus };
      });
      next.wallet.wheelTickets += tickets;
      return { pulls, tickets, grants: grantMilestones(next) };
    });
    if (!result || revision !== modeRevision) return;
    if (forcedCard) byId('admin-gacha').value = '';

    const { pulls, grants, tickets } = result;
    byId('pull-list').replaceChildren(...pulls.map(({ card, duplicate, bonus }) => {
      const row = el('li');
      const name = el('span', card.title);
      name.style.color = RARITIES[card.rarity].color;
      row.append(name, el('span', duplicate ? `Дубликат · +${coins(bonus)}` : 'Новая карточка'));
      return row;
    }));
    byId('pulls').hidden = true;
    const summary = grants.map(({ title, percent, bonus }) => `«${title}» · ${percent}% · +${coins(bonus)} монет`);
    if (tickets) summary.push(`Прокруты колеса +${tickets}`);
    byId('gacha-status').textContent = summary.join(' • ');
    if (screen !== 'gacha') return;
    const cabinet = byId('machine');
    playSound('machine');
    cabinet.classList.add('is-dispensing');
    await wait(motion(440));
    cabinet.classList.remove('is-dispensing');
    if (screen !== 'gacha' || revision !== modeRevision) return;
    playSound('capsule');
    if (grants.length) playSound('currency');
    showOpening(pulls, trigger);
  } finally {
    buying = false;
    renderGachaButtons();
  }
}

byId('open-one').addEventListener('click', (event) => buyCapsules(1, event.currentTarget));
byId('open-ten').addEventListener('click', (event) => buyCapsules(10, event.currentTarget));

const reveal = byId('reveal');
let revealTrigger;

function showCard(card, trigger, discovered = false, sound = true) {
  revealTrigger = trigger;
  const face = rewardFace(card);
  face.querySelector('.reward-name').id = 'reveal-title';
  byId('reveal-card').replaceChildren(face);
  byId('reveal-caption').textContent = discovered
    ? 'Новая карточка'
    : ALBUMS.find((album) => album.id === card.album).title;
  const copies = state.collection.copies[card.id];
  byId('reveal-count').textContent = `Получено ${coins(copies?.received ?? 0)} · в наличии ${coins(copies?.available ?? 0)}`;
  const recipe = byId('reveal-recipe');
  recipe.replaceChildren();
  recipe.hidden = !card.fuse;
  if (card.fuse) {
    card.fuse.forEach((id, index) => {
      if (index) recipe.append(el('span', '+'));
      const ingredient = cardsById.get(id);
      const item = el('figure');
      const art = el('img');
      art.src = ingredient.image;
      art.alt = '';
      item.append(art, el('figcaption', ingredient.title));
      recipe.append(item);
    });
  }
  reveal.showModal();
  reveal.scrollTop = 0;
  byId('close-reveal').focus({ preventScroll: true });
  if (discovered && sound) playSound(RARITIES[card.rarity].sound ?? card.rarity);
  return new Promise((resolve) => reveal.addEventListener('close', resolve, { once: true }));
}

byId('next-reveal').addEventListener('click', () => reveal.close());
byId('close-reveal').addEventListener('click', () => reveal.close());
reveal.addEventListener('close', () => {
  if (revealTrigger?.isConnected && !revealTrigger.disabled && !revealTrigger.closest('[hidden]')) {
    revealTrigger.focus();
  } else {
    byId(screen + '-title').focus();
  }
});

for (const [id, rarity] of Object.entries(RARITIES)) {
  const option = el('option', rarity.name);
  option.value = id;
  byId('rarity-filter').append(option);
}
byId('card-search').addEventListener('input', renderAlbums);
byId('rarity-filter').addEventListener('change', renderAlbums);
for (const { id, title } of ALBUMS) {
  const option = el('option', title);
  option.value = id;
  byId('album-filter').append(option);
}
byId('album-filter').addEventListener('change', renderAlbums);

function cardNameKnown(card, owned) {
  return owned || adminMode || (!card.fuse && !card.wheelOnly);
}

function albumCard(card, owned, preview = true) {
  const visible = owned || (preview && adminMode);
  const tile = el(visible ? 'button' : 'div', undefined, 'album-card');
  if (visible) {
    tile.type = 'button';
    if (preview) tile.addEventListener('click', () => showCard(card, tile));
  } else {
    tile.classList.add('is-locked');
  }
  tile.append(rewardFace(card, {
    revealed: visible, named: visible || (!card.fuse && !card.wheelOnly), lazy: true,
  }));
  return tile;
}

function renderAlbums() {
  const owned = new Set(state.collection.owned);
  const known = REWARDS.filter((card) => owned.has(card.id));
  const received = known.reduce((sum, card) => sum + state.collection.copies[card.id].received, 0);
  byId('collection-total').textContent = `Открыто ${known.length} из ${REWARDS.length} · всего получено ${coins(received)}`;
  const normalize = (value) => value.toLocaleLowerCase('ru').replaceAll('ё', 'е');
  const query = normalize(byId('card-search').value.trim());
  const rarity = byId('rarity-filter').value;
  const category = byId('album-filter').value;
  const contents = [];
  for (const album of ALBUMS) {
    if (category && album.id !== category) continue;
    const all = REWARDS.filter((card) => card.album === album.id);
    const albumMatches = normalize(album.title).includes(query);
    const visible = all.filter((card) => (!rarity || card.rarity === rarity) &&
      (albumMatches || (cardNameKnown(card, owned.has(card.id)) && normalize(card.title).includes(query))));
    if (!visible.length) continue;

    const obtainable = all.filter((card) => !card.pendingRecipe);
    const acquired = obtainable.filter((card) => owned.has(card.id)).length;
    const percent = obtainable.length ? Math.floor(acquired / obtainable.length * 100) : 0;
    const panel = el('article', undefined, 'rng-panel album');
    const heading = el('div', undefined, 'album-heading');
    const progress = el('progress');
    progress.max = obtainable.length || 1;
    progress.value = acquired;
    progress.setAttribute('aria-label', album.title);
    const receivedInAlbum = all.reduce((sum, card) => sum + (state.collection.copies[card.id]?.received ?? 0), 0);
    heading.append(el('h2', album.title), el('span', `${acquired}/${obtainable.length} · ${percent}% · получено ${coins(receivedInAlbum)}`));
    const milestones = el('ul', undefined, 'milestones');
    for (const milestone of MILESTONES) {
      const claimed = state.collection.claimed.includes(album.id + ':' + milestone.percent);
      const bonus = Math.round(milestone.coins * (10 + state.wallet.level) / 10);
      const label = claimed ? 'получено' : `+${coins(bonus)} монет`;
      milestones.append(el('li', `${milestone.percent}% · ${label}`, claimed ? 'claimed' : ''));
    }
    panel.append(heading, progress, milestones);

    // Высшая редкость вверху, обычные карточки в нижнем ряду альбома.
    for (const tier of rarityOrder.slice().reverse()) {
      const cards = visible.filter((card) => card.rarity === tier && !card.isolated);
      if (!cards.length) continue;
      const grid = el('div', undefined, 'album-grid');
      grid.append(...cards.map((card) => albumCard(card, owned.has(card.id))));
      panel.append(grid);
    }
    for (const card of visible.filter(({ isolated }) => isolated)) {
      const area = el('div', undefined, 'isolated-card');
      area.append(albumCard(card, owned.has(card.id)));
      panel.append(area);
    }
    contents.push(panel);
  }
  byId('album-list').replaceChildren(...contents);
  byId('empty-search').hidden = contents.length > 0;
}

const cardsById = new Map(REWARDS.map((card) => [card.id, card]));
const fuseCards = REWARDS.filter((card) => card.fuse);
const fuseSelection = { left: null, right: null };
let fusing = false;
let hinting = false;

function fuseRequirements(card, collection) {
  const materials = new Map();
  for (const id of card.fuse) materials.set(id, (materials.get(id) ?? 0) + 1);
  return [...materials].map(([id, needed]) => ({
    id, needed, spare: Math.max(0, (collection.copies[id]?.available ?? 0) - 1),
  }));
}

function selectFuse(side, id) {
  if (fusing || (id && !state.collection.owned.includes(id))) return;
  fuseSelection[side] = id;
  byId('fuse-mixer').classList.remove('invalid-fuse');
  byId('fuse-status').textContent = '';
  renderFuseSelection();
}

for (const side of ['left', 'right']) {
  const slot = byId('fuse-slot-' + side);
  slot.addEventListener('click', () => selectFuse(side, null));
  slot.addEventListener('dragover', (event) => {
    if (!fusing && event.dataTransfer.types.includes('application/x-rng-fuse-' + side)) event.preventDefault();
  });
  slot.addEventListener('drop', (event) => {
    event.preventDefault();
    selectFuse(side, event.dataTransfer.getData('application/x-rng-fuse-' + side) || null);
  });
}

function renderFuseSelection() {
  for (const [side, id] of Object.entries(fuseSelection)) {
    const slot = byId('fuse-slot-' + side);
    const card = cardsById.get(id);
    slot.replaceChildren();
    slot.setAttribute('aria-label', (side === 'left' ? 'Левая карточка' : 'Правая карточка') +
      (card ? `: ${card.title}. Очистить слот` : ''));
    if (card) {
      const art = el('img');
      art.src = card.image;
      art.alt = '';
      slot.append(art, el('span', card.title));
    } else {
      slot.textContent = side === 'left' ? 'Слева' : 'Справа';
    }
    const list = byId('fuse-' + side);
    for (const tile of list.querySelectorAll('button[data-card]')) {
      tile.setAttribute('aria-pressed', tile.dataset.card === id);
    }
  }
  byId('combine').disabled = !fuseCards.length || fusing || !fuseSelection.left || !fuseSelection.right;
}

function hintCandidates(collection) {
  const { owned, hints } = collection;
  return fuseCards.filter(({ id, fuse }) => !owned.includes(id) && !hints.includes(id) &&
    fuse.every((ingredient) => owned.includes(ingredient)));
}

function fuseProgress(collection) {
  return fuseCards.filter(({ id }) => collection.owned.includes(id)).length;
}

function hintPrice(percent) {
  if (percent <= 40) return 100;
  if (percent <= 60) return 200;
  if (percent <= 75) return 400;
  if (percent <= 90) return 750;
  return 1000;
}

function touchFuseHandle(card, side) {
  const grip = el('span', '⠿', 'fuse-grip');
  grip.setAttribute('aria-hidden', 'true');
  const slot = byId('fuse-slot-' + side);
  let ghost;
  let start;
  grip.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' || fusing) return;
    event.preventDefault();
    start = { x: event.clientX, y: event.clientY };
    grip.setPointerCapture(event.pointerId);
  });
  grip.addEventListener('pointermove', (event) => {
    if (!start) return;
    if (!ghost && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) {
      ghost = el('span', card.title, 'fuse-ghost');
      document.body.append(ghost);
      slot.classList.add('drop-target');
    }
    if (!ghost) return;
    ghost.style.transform = `translate(${event.clientX + 10}px, ${event.clientY + 10}px)`;
  });
  function stop(event) {
    const target = document.elementFromPoint(event.clientX, event.clientY);
    const dragged = Boolean(ghost);
    ghost?.remove();
    ghost = null;
    start = null;
    slot.classList.remove('drop-target');
    if (dragged && event.type === 'pointerup' && slot.contains(target)) selectFuse(side, card.id);
  }
  grip.addEventListener('pointerup', stop);
  grip.addEventListener('pointercancel', stop);
  grip.addEventListener('click', (event) => event.stopPropagation());
  return grip;
}

function renderFuse() {
  byId('fuse-empty').hidden = fuseCards.length > 0;
  byId('fuse-recipe-panel').hidden = !fuseCards.length;
  const ownedIds = new Set(state.collection.owned);
  const ordered = [...REWARDS].sort((a, b) => Number(ownedIds.has(b.id)) - Number(ownedIds.has(a.id)));
  for (const side of ['left', 'right']) {
    const list = byId('fuse-' + side);
    const cards = ordered.map((card) => {
      const owned = ownedIds.has(card.id);
      const tile = albumCard(card, owned, false);
      if (owned) {
        tile.dataset.card = card.id;
        tile.draggable = matchMedia('(any-pointer: fine)').matches;
        tile.addEventListener('click', () => selectFuse(side, fuseSelection[side] === card.id ? null : card.id));
        tile.addEventListener('dragstart', (event) => {
          event.dataTransfer.setData('application/x-rng-fuse-' + side, card.id);
          event.dataTransfer.effectAllowed = 'copy';
        });
        tile.classList.add('fuse-ingredient');
        tile.append(touchFuseHandle(card, side));
      }
      return tile;
    });
    const scrollTop = list.scrollTop;
    list.replaceChildren(...cards);
    list.scrollTop = scrollTop;
  }
  renderFuseSelection();
  const { collection, wallet } = state;
  byId('fuse-recipes').replaceChildren(...fuseCards.map((card) => albumCard(card, collection.owned.includes(card.id))));
  const hints = collection.hints.map((id) => cardsById.get(id)).filter((card) => card?.fuse);
  byId('fuse-hints').replaceChildren(...hints.map((card) => {
    const pair = card.fuse.map((id) => cardsById.get(id).title).join(' + ');
    const row = el('li');
    row.append(el('span', pair + ' = '), collection.owned.includes(card.id)
      ? el('strong', card.title)
      : el('span', '???', 'fuse-unknown'));
    return row;
  }));
  byId('fuse-hints').hidden = hints.length === 0;
  const acquired = fuseProgress(collection);
  const percent = Math.floor(acquired * 100 / fuseCards.length);
  byId('fuse-progress').max = fuseCards.length;
  byId('fuse-progress').value = acquired;
  byId('fuse-progress-label').textContent = `Открыто ${acquired} из ${fuseCards.length} карт Fuse · ${percent}%`;
  const available = hintCandidates(collection).length > 0;
  const price = hintPrice(percent);
  const hint = byId('fuse-hint');
  hint.disabled = hinting || !available || !canAfford(wallet, price);
  hint.textContent = available ? `💡 Подсказка · ${coins(price)} монет` : '💡 Нет подсказок для ваших карт';
}

byId('fuse-hint').addEventListener('click', async () => {
  if (hinting) return;
  hinting = true;
  try {
    const card = await changeState((next) => {
      const candidates = hintCandidates(next.collection);
      const percent = Math.floor(fuseProgress(next.collection) * 100 / fuseCards.length);
      if (!candidates.length || !spend(next.wallet, hintPrice(percent))) return null;
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      next.collection.hints.push(chosen.id);
      return chosen;
    });
    if (card) byId('fuse-hint-status').textContent = 'Подсказка добавлена в список.';
  } finally {
    hinting = false;
    renderFuse();
  }
});

const combineButton = byId('combine');
// A touch drag can suppress Chromium's synthesized click on the next tap.
combineButton.addEventListener('touchend', (event) => {
  if (combineButton.disabled || !event.cancelable || event.touches.length) return;
  const point = event.changedTouches[0];
  if (!combineButton.contains(document.elementFromPoint(point.clientX, point.clientY))) return;
  event.preventDefault();
  combineButton.click();
}, { passive: false });

combineButton.addEventListener('click', async () => {
  const { left, right } = fuseSelection;
  if (fusing || !left || !right) return;
  const card = fuseCards.find(({ fuse: [a, b] }) => (a === left && b === right) || (a === right && b === left));
  const status = byId('fuse-status');
  if (!card) {
    status.textContent = 'Такого Fuse не существует.';
    byId('fuse-mixer').classList.add('invalid-fuse');
    return;
  }
  fusing = true;
  renderFuseSelection();
  try {
    const result = await changeState((next) => {
      if (next.collection.owned.includes(card.id)) return { message: 'У вас уже был такой Fuse.' };
      const requirements = fuseRequirements(card, next.collection);
      if (requirements.some(({ spare, needed }) => spare < needed)) return { message: 'Нужны запасные копии обеих карт.' };
      for (const { id, needed } of requirements) next.collection.copies[id].available -= needed;
      collectCard(next.collection, card.id);
      return { grants: grantMilestones(next) };
    });
    if (!result) return;
    if (result.message) {
      status.textContent = result.message;
      return;
    }
    const total = result.grants.reduce((sum, grant) => sum + grant.bonus, 0);
    status.textContent = `Открыта карточка «${card.title}»` +
      (total ? ` · +${coins(total)} монет за прогресс альбома` : '');
    if (total) playSound('currency');
    if (screen === 'fuse') showCard(card, byId('combine'), true);
  } finally {
    fusing = false;
    renderFuse();
  }
});

const upgradeCost = (level) => 150 + 75 * level;
let upgrading = false;

function renderUpgrade() {
  const { level } = state.wallet;
  byId('upgrade-level').textContent = `${multiplier(level)} · уровень ${level} из 10`;
  byId('upgrade-progress').value = level;
  const free = state.wallet.upgradeVouchers.includes(level + 1);
  const vouchers = state.wallet.upgradeVouchers.map(multiplier).join(', ');
  byId('upgrade-vouchers').textContent = vouchers ? 'Бесплатные улучшения · ' + vouchers : '';
  const button = byId('buy-upgrade');
  button.disabled = upgrading || level >= 10 || (!free && !canAfford(state.wallet, upgradeCost(level)));
  button.textContent = level >= 10
    ? 'Максимальный уровень'
    : `До ${multiplier(level + 1)} · ${free ? 'бесплатно' : coins(upgradeCost(level)) + ' монет'}`;
}

byId('buy-upgrade').addEventListener('click', async () => {
  if (upgrading) return;
  upgrading = true;
  renderUpgrade();
  try {
    const level = await changeState((next) => {
      if (next.wallet.level >= 10) return null;
      const voucher = next.wallet.upgradeVouchers.indexOf(next.wallet.level + 1);
      if (voucher >= 0) next.wallet.upgradeVouchers.splice(voucher, 1);
      else if (!spend(next.wallet, upgradeCost(next.wallet.level))) return null;
      next.wallet.level += 1;
      return next.wallet.level;
    });
    if (level !== null) byId('upgrade-status').textContent = `Множитель повышен до ${multiplier(level)}.`;
  } finally {
    upgrading = false;
    renderUpgrade();
  }
});

const suits = ['♠', '♥', '♣', '♦'];
const faces = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'В', 'Д', 'К', 'Т'];
let deck = [];
let hand = [];
let held = new Set();
let pokerPhase = 'new';

function shuffleDeck() {
  const cards = suits.flatMap((suit) => faces.map((face, index) => ({ suit, face, rank: index + 2 })));
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function evaluatePoker(cards) {
  const ranks = cards.map(({ rank }) => rank).sort((a, b) => a - b);
  const counts = [...new Set(ranks)].map((rank) => ranks.filter((value) => value === rank).length).sort((a, b) => b - a);
  const flush = cards.every(({ suit }) => suit === cards[0].suit);
  const straight = counts.length === 5 && (ranks[4] - ranks[0] === 4 || ranks.join(',') === '2,3,4,5,14');
  if (flush && straight) return pokerPrizes[ranks[0] === 10 ? 9 : 8];
  if (counts[0] === 4) return pokerPrizes[7];
  if (counts[0] === 3 && counts[1] === 2) return pokerPrizes[6];
  if (flush) return pokerPrizes[5];
  if (straight) return pokerPrizes[4];
  if (counts[0] === 3) return pokerPrizes[3];
  if (counts[0] === 2 && counts[1] === 2) return pokerPrizes[2];
  return pokerPrizes[counts[0] === 2 ? 1 : 0];
}

function renderHand() {
  byId('poker-hand').replaceChildren(...Array.from({ length: 5 }, (_, index) => {
    const card = hand[index];
    if (!card) return el('span', '✧', 'playing-card card-back');
    const active = pokerPhase === 'draw';
    const node = el(active ? 'button' : 'span', card.face + card.suit, 'playing-card');
    if (card.suit === '♥' || card.suit === '♦') node.classList.add('red-suit');
    if (active) {
      node.type = 'button';
      node.setAttribute('aria-pressed', held.has(index));
      node.addEventListener('click', () => {
        if (held.has(index)) held.delete(index);
        else held.add(index);
        node.setAttribute('aria-pressed', held.has(index));
      });
    }
    return node;
  }));
  byId('deal').textContent = pokerPhase === 'draw' ? 'Завершить обмен' : 'Раздать карты';
  byId('deal').disabled = pokerPhase === 'paying';
}

byId('deal').addEventListener('click', async () => {
  if (pokerPhase === 'paying') return;
  if (pokerPhase !== 'draw') {
    deck = shuffleDeck();
    hand = deck.splice(0, 5);
    held = new Set();
    pokerPhase = 'draw';
    renderHand();
    byId('poker-status').textContent = 'Отметьте карты, которые хотите оставить.';
    return;
  }
  const finalHand = hand.map((card, index) => held.has(index) ? card : deck.pop());
  const [name, payout] = evaluatePoker(finalHand);
  const revision = modeRevision;
  pokerPhase = 'paying';
  renderHand();
  const amount = await changeState((next) => award(next, payout));
  if (revision !== modeRevision) return;
  if (amount === null) {
    // Restore the unused replacements so a failed save can be retried.
    for (let i = hand.length - 1; i >= 0; i--) {
      if (!held.has(i)) deck.push(finalHand[i]);
    }
    pokerPhase = 'draw';
  } else {
    hand = finalHand;
    pokerPhase = 'new';
    byId('poker-status').textContent = `${name} · +${coins(amount)} монет`;
    playSound('currency');
  }
  renderHand();
  if (screen === 'poker') byId('deal').focus();
});

for (const [name, value] of pokerPrizes) {
  byId('poker-rates').append(el('dt', name), el('dd', coins(value) + ' монет'));
}

const wheel = byId('fortune-wheel');
const wheelCatalog = byId('wheel-catalog');
const wheelRoll = byId('wheel-roll');
const wheelStep = 360 / WHEEL_PRIZES.length;
const wheelCards = WHEEL_CARD_CHANCES.map(({ id, chance }) => ({ card: cardsById.get(id), chance: chance / 100 }));
let spinning = false;
let wheelRotation = 0;

function showWheelCatalog() {
  byId('wheel-collection').replaceChildren(...wheelCards.map(({ card }) => {
    const owned = state.collection.owned.includes(card.id);
    return albumCard(card, owned);
  }));
  wheelCatalog.showModal();
}

const wheelColors = WHEEL_PRIZES.map(({ color }, index) =>
  `${color} ${index * wheelStep}deg ${(index + 1) * wheelStep}deg`);
wheel.style.setProperty('--sectors', wheelColors.join(', '));

for (const [index, prize] of WHEEL_PRIZES.entries()) {
  const marker = el('span', prize.short);
  marker.append(el('small', prize.chance + '%'));
  marker.style.setProperty('--angle', index * wheelStep + 'deg');
  wheel.append(marker);

  const item = el('li');
  item.style.setProperty('--sector', prize.color);
  if (prize.cards) {
    const link = el('button', prize.label, 'wheel-catalog-link');
    link.type = 'button';
    link.addEventListener('click', showWheelCatalog);
    item.append(link);
  } else item.append(el('span', prize.label));
  item.append(el('strong', prize.chance + '%'));
  byId('wheel-sectors').append(item);
}

wheel.addEventListener('click', (event) => {
  if (spinning || screen !== 'wheel') return;
  const bounds = wheel.getBoundingClientRect();
  const x = event.clientX - (bounds.left + bounds.width / 2);
  const y = event.clientY - (bounds.top + bounds.height / 2);
  // A rotated square has a larger bounding box. The rim still has the original radius.
  const radius = wheel.offsetWidth / 2;
  if (Math.hypot(x, y) > radius || Math.hypot(x, y) < radius * .14) return;
  const angle = Math.atan2(x, -y) * 180 / Math.PI;
  const offset = ((angle - wheelRotation + wheelStep / 2) % 360 + 360) % 360;
  if (WHEEL_PRIZES[Math.floor(offset / wheelStep)].cards) showWheelCatalog();
});
byId('close-wheel-catalog').addEventListener('click', () => wheelCatalog.close());

function renderWheel() {
  const remaining = adminMode ? 0 : Math.max(0, Math.ceil((state.wallet.lastSpin + wheelDelay - Date.now()) / 1000));
  const tickets = state.wallet.wheelTickets;
  byId('wheel-tickets').textContent = 'Прокруты · ' + (adminMode ? '∞' : coins(tickets));
  byId('spin').disabled = spinning || remaining > 0 || (!adminMode && tickets === 0);
  byId('spin').textContent = spinning ? 'Вращается…'
    : remaining ? `Следующее вращение через ${remaining} с`
    : tickets || adminMode ? 'Крутить колесо' : 'Нет прокрутов';
}

function payWheelPrize(next, prize, card) {
  if (prize.coins) return { text: `Вы выиграли ${coins(award(next, prize.coins))} монет!`, currency: true };
  if (prize.capsules) {
    next.wallet.freeCapsules += prize.capsules;
    return { text: `Бесплатные капсулы · +${prize.capsules}` };
  }
  if (prize.level) {
    if (next.wallet.level >= prize.level || next.wallet.upgradeVouchers.includes(prize.level)) {
      return { text: `Улучшение уже получено · +${coins(award(next, upgradeCost(prize.level - 1)))} монет`, currency: true };
    }
    next.wallet.upgradeVouchers.push(prize.level);
    return { text: `Бесплатное улучшение до ${multiplier(prize.level)} ждёт в разделе «Улучшения».` };
  }
  const duplicate = collectCard(next.collection, card.id);
  const bonus = duplicate ? award(next, RARITIES[card.rarity].duplicate) : 0;
  const grants = grantMilestones(next);
  const extra = (bonus ? ` · дубликат +${coins(bonus)} монет` : '') +
    (grants.length ? ` · альбом +${coins(grants.reduce((sum, grant) => sum + grant.bonus, 0))} монет` : '');
  return { card, duplicate, text: card.title + extra, currency: Boolean(bonus || grants.length) };
}

function showRollingCard(card, visible = false) {
  byId('wheel-roll-card').replaceChildren(rewardFace(card, { revealed: visible }));
}

async function rollWheelCard(reward, revision) {
  const { card, duplicate } = reward;
  byId('wheel-roll-name').textContent = '';
  showRollingCard(wheelCards[0].card);
  wheelRoll.showModal();
  for (let index = 0; index < 10; index++) {
    if (!wheelRoll.open || revision !== modeRevision) return;
    const candidate = wheelCards[index % wheelCards.length].card;
    showRollingCard(candidate, (candidate !== card || duplicate) && state.collection.owned.includes(candidate.id));
    await wait(motion(65 + index * 14));
  }
  if (!wheelRoll.open || revision !== modeRevision) return;
  showRollingCard(card, true);
  byId('wheel-roll-name').textContent = card.title;
  if (reward.currency) playSound('currency');
  if (duplicate) playSound('common');
  await wait(motion(550));
  if (!wheelRoll.open || revision !== modeRevision) return;
  wheelRoll.close();
  if (!duplicate) showCard(card, byId('spin'), true);
}
wheelRoll.addEventListener('cancel', (event) => event.preventDefault());

byId('spin').addEventListener('click', async () => {
  if (spinning) return;
  const revision = modeRevision;
  spinning = true;
  renderWheel();
  try {
    const forced = adminMode && WHEEL_PRIZES.find((prize) => prize.id === byId('admin-wheel').value);
    const prize = forced || drawCard(WHEEL_PRIZES.map((item) => ({ card: item, chance: item.chance / 100 })));
    const forcedCard = adminMode && cardsById.get(byId('admin-wheel-card').value);
    const reward = await changeState((next) => {
      const now = Date.now();
      if (!adminMode) {
        if (next.wallet.wheelTickets === 0 || now - next.wallet.lastSpin < wheelDelay) return null;
        next.wallet.wheelTickets -= 1;
        next.wallet.lastSpin = now;
      }
      return payWheelPrize(next, prize, prize.cards ? forcedCard || drawCard(wheelCards) : null);
    });
    if (!reward || revision !== modeRevision) return;
    byId('admin-wheel').value = '';
    if (prize.cards) byId('admin-wheel-card').value = '';
    byId('wheel-status').textContent = '';
    const target = (360 - WHEEL_PRIZES.indexOf(prize) * wheelStep) % 360;
    wheelRotation += 360 * 4 + (target - wheelRotation % 360 + 360) % 360;
    wheel.style.transform = `rotate(${wheelRotation}deg)`;
    await wait(motion(2100));
    if (revision !== modeRevision) return;
    byId('wheel-status').textContent = reward.text;
    if (reward.card && screen === 'wheel') await rollWheelCard(reward, revision);
    else if (reward.currency) playSound('currency');
  } finally {
    spinning = false;
    renderWheel();
  }
});

const calendarYear = 2026;
const calendarStart = Date.UTC(calendarYear, 11, 1, -3);
const calendarEnd = Date.UTC(calendarYear + 1, 0, 1, -3);
const dayLength = 86_400_000;
const calendarCode = 'ELKA-2027-SEVER';
const calendarCover = 'assets/rng/cards/new-year-cover.webp';
const calendarUnlock = byId('calendar-unlock');
const calendarCards = new Map(REWARDS.filter(({ calendarDay }) => calendarDay).map((card) => [card.calendarDay, card]));
const calendarPrizes = Array.from({ length: 31 }, (_, index) => {
  const day = index + 1;
  const card = calendarCards.get(day);
  if (card) return { day, card, title: card.title, image: card.image };
  if (day === 31) return { day, key: true, title: 'Ключ к дополнению', image: calendarCover };
  return day % 3 === 0
    ? { day, crystals: day + 4, title: `+${day + 4} крист.`, image: 'assets/rng/cards/calendar-crystals.webp' }
    : { day, coins: 45 + day * 5, title: `+${45 + day * 5} монет`, image: 'assets/rng/cards/calendar-coins.webp' };
});
let lastCalendarDay;
let claimingCalendar = false;

function calendarDay() {
  return Math.min(31, Math.max(0, Math.floor((Date.now() - calendarStart) / dayLength) + 1));
}

function calendarClaimId(day) {
  return `${calendarYear}:${day}`;
}

function updateCalendarClock() {
  const remaining = calendarEnd - Date.now();
  byId('calendar-map-status').textContent = remaining <= 0 ? 'Завершено' : 'До Нового года';
  if (remaining <= 0) {
    byId('calendar-countdown').textContent = 'Завершено · оставшиеся награды можно забрать';
    return;
  }
  const days = Math.floor(remaining / dayLength);
  const hours = Math.floor(remaining / 3_600_000) % 24;
  const minutes = Math.floor(remaining / 60_000) % 60;
  byId('calendar-countdown').textContent = `До Нового года · ${days} дн. ${hours} ч. ${minutes} мин.`;
}

function renderCalendar() {
  const day = calendarDay();
  lastCalendarDay = day;
  const claimed = new Set(state.wallet.calendarClaimed);
  updateCalendarClock();
  byId('calendar-year').textContent = `Декабрь ${calendarYear}`;
  byId('calendar-grid').replaceChildren(...calendarPrizes.map((prize) => {
    const collected = claimed.has(calendarClaimId(prize.day));
    const locked = !adminMode && prize.day > day;
    const tile = el('button', undefined, 'calendar-day');
    tile.type = 'button';
    tile.classList.toggle('is-locked', locked);
    tile.classList.toggle('is-claimed', collected);
    tile.disabled = locked || (collected && !prize.key) || claimingCalendar;
    tile.setAttribute('aria-label', `${prize.day} декабря · ${prize.title} · ${collected ? 'Получено' : locked ? 'Закрыто' : 'Забрать'}`);
    tile.dataset.day = prize.day;
    const image = el('img');
    image.src = prize.image;
    image.alt = '';
    image.loading = 'lazy';
    tile.append(image, el('strong', String(prize.day), 'calendar-date'),
      el('span', prize.title, 'calendar-reward'));
    if (locked || collected) {
      const badge = el('span', collected ? '✓' : '🔒', 'calendar-lock');
      badge.setAttribute('aria-hidden', 'true');
      tile.append(badge);
    }
    tile.addEventListener('click', () => {
      if (prize.key && collected) showCalendarUnlock(false);
      else claimCalendar(prize.day);
    });
    return tile;
  }));
  byId('calendar-claim-all').textContent = adminMode ? 'Забрать все награды' : 'Забрать всё доступное';
  byId('calendar-claim-all').disabled = claimingCalendar || !calendarPrizes.some((prize) =>
    (adminMode || prize.day <= day) && !claimed.has(calendarClaimId(prize.day)));
  byId('calendar-reset').hidden = !adminMode;
  byId('calendar-code-button').hidden = !claimed.has(calendarClaimId(31));
}

function showCalendarUnlock(animate) {
  const panel = calendarUnlock.querySelector('.calendar-unlock-content');
  panel.classList.toggle('new-unlock', animate);
  byId('calendar-code').textContent = calendarCode;
  if (!calendarUnlock.open) calendarUnlock.showModal();
}

async function claimCalendar(onlyDay) {
  if (claimingCalendar) return;
  claimingCalendar = true;
  const revision = modeRevision;
  try {
    const result = await changeState((next) => {
      const available = adminMode ? 31 : calendarDay();
      const prizes = calendarPrizes.filter(({ day }) =>
        (!onlyDay || day === onlyDay) && day <= available && !next.wallet.calendarClaimed.includes(calendarClaimId(day)));
      if (!prizes.length) return null;
      for (const prize of prizes) {
        next.wallet.calendarClaimed.push(calendarClaimId(prize.day));
        if (prize.card) collectCard(next.collection, prize.card.id);
        else if (prize.coins) next.wallet.coins += prize.coins;
        else if (prize.crystals) next.wallet.crystals += prize.crystals;
      }
      if (prizes.some(({ card }) => card)) grantMilestones(next);
      return prizes;
    });
    if (!result || revision !== modeRevision) return;
    byId('calendar-status').textContent = result.length === 1
      ? `Получено · ${result[0].title}`
      : `Получено наград · ${result.length}`;
    if (screen === 'calendar') {
      if (result.some(({ key }) => key)) {
        playSound('legendary');
        showCalendarUnlock(true);
      } else {
        const card = onlyDay && result[0].card;
        if (card) showCard(card, byId('calendar-claim-all'), true);
        else playSound('currency');
      }
    }
  } finally {
    claimingCalendar = false;
    if (screen === 'calendar') renderCalendar();
  }
}

byId('calendar-claim-all').addEventListener('click', () => claimCalendar());
byId('calendar-code-button').addEventListener('click', () => showCalendarUnlock(false));
byId('calendar-close-unlock').addEventListener('click', () => calendarUnlock.close());
calendarUnlock.addEventListener('close', () => {
  byId('calendar-code-button').focus();
});
byId('calendar-reset').addEventListener('click', async () => {
  if (!adminMode || claimingCalendar) return;
  await changeState((next) => {
    next.wallet.calendarClaimed = next.wallet.calendarClaimed.filter((id) => !id.startsWith(calendarYear + ':'));
    return true;
  });
  byId('calendar-status').textContent = 'Отметки о получении сброшены для этой админ-сессии.';
});

const storyPrefix = 'minigames.seryozha.';
const storyRewards = [
  ...(typeof achievements === 'undefined' ? [] : achievements).map(({ id, title }) =>
    ({ id, title, type: 'Достижение', value: 15 })),
  ...(typeof endings === 'undefined' ? [] : endings).map(({ id, title, intermediate }) =>
    ({ id, title, type: intermediate ? 'Промежуточная концовка' : 'Концовка', value: 10 })),
];
let achievementsVisible = false;

function unlockedStoryRewards() {
  const endingIds = new Set(unique(readStorage(storyPrefix + 'endings')));
  return storyRewards.filter(({ id, type }) => {
    if (type !== 'Достижение') return endingIds.has(id);
    try { return localStorage.getItem(storyPrefix + id) === '1'; } catch { return false; }
  });
}

function renderStoryRewards() {
  const unlocked = new Set(unlockedStoryRewards().map(({ id }) => id));
  const claimed = state.wallet.storyClaimed;
  byId('crystals').textContent = `${coins(state.wallet.crystals)} кристаллов · получено наград ${claimed.length} из ${storyRewards.length}`;
  byId('achievement-rewards').replaceChildren(...storyRewards.map(({ id, title, type, value }) => {
    const known = unlocked.has(id) || claimed.includes(id);
    const row = el('li');
    row.append(el('strong', known ? title : type), el('span', claimed.includes(id) ? `+${value} ◆ получено` : 'Закрыто'));
    return row;
  }));
}

async function syncStoryRewards() {
  const revision = modeRevision;
  const count = await changeState((next) => {
    const rewards = unlockedStoryRewards().filter(({ id }) => !next.wallet.storyClaimed.includes(id));
    if (!rewards.length) return null;
    next.wallet.storyClaimed.push(...rewards.map(({ id }) => id));
    next.wallet.crystals += rewards.reduce((sum, { value }) => sum + value, 0);
    return rewards.length;
  });
  if (count && revision === modeRevision) playSound('currency');
}

for (const [id, visible] of [['collection-view', false], ['achievements-view', true]]) {
  byId(id).addEventListener('click', () => {
    achievementsVisible = visible;
    byId('album-view').hidden = visible;
    byId('achievement-view').hidden = !visible;
    byId('collection-total').hidden = visible;
    byId('collection-view').setAttribute('aria-pressed', !visible);
    byId('achievements-view').setAttribute('aria-pressed', visible);
    renderCurrent();
    if (visible) syncStoryRewards();
  });
}

function renderCurrent() {
  byId('balance').textContent = adminMode ? '∞' : coins(state.wallet.coins);
  if (screen === 'albums') {
    if (achievementsVisible) renderStoryRewards();
    else renderAlbums();
  }
  if (screen === 'fuse') renderFuse();
  if (screen === 'upgrades') renderUpgrade();
  if (screen === 'gacha') {
    renderRateNames();
    renderGachaButtons();
  }
  if (screen === 'calendar') renderCalendar();
  if (screen === 'map') updateCalendarClock();
  byId('free-capsules').textContent = coins(state.wallet.freeCapsules);
  if (screen === 'wheel') renderWheel();
}

const settings = byId('rng-settings');
const adminForm = byId('rng-admin-form');
const adminCode = byId('rng-admin-code');
const adminCodeStatus = byId('rng-admin-code-status');
const adminSubmit = adminForm.querySelector('button');
const adminExit = byId('rng-admin-exit');

function setAdminMode(enabled) {
  adminMode = enabled;
  modeRevision += 1;
  state = readState();
  fuseSelection.left = fuseSelection.right = null;
  byId('fuse-hint-status').textContent = '';
  for (const id of ['admin-wheel', 'admin-wheel-card', 'admin-gacha']) byId(id).value = '';
  byId('admin-test-status').textContent = '';
  deck = [];
  hand = [];
  held.clear();
  pokerPhase = 'new';
  renderHand();
  byId('pulls').hidden = true;
  for (const id of ['gacha', 'poker', 'wheel', 'fuse', 'upgrade', 'calendar']) byId(id + '-status').textContent = '';
  byId('storage-message').hidden = true;
  byId('rng-admin-status').hidden = !enabled;
  byId('rng-admin-actions').hidden = !enabled;
  adminForm.hidden = enabled;
  renderCurrent();
  if (screen === 'albums' && achievementsVisible) syncStoryRewards();
}

byId('rng-settings-button').addEventListener('click', () => settings.showModal());
byId('rng-settings-close').addEventListener('click', () => settings.close());
settings.addEventListener('close', () => {
  adminForm.reset();
  adminCode.removeAttribute('aria-invalid');
  adminCodeStatus.textContent = '';
});
adminCode.addEventListener('input', () => {
  adminCode.removeAttribute('aria-invalid');
  adminCodeStatus.textContent = '';
});
adminForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (adminSubmit.disabled) return;
  adminSubmit.disabled = true;
  adminCode.readOnly = true;
  try {
    const valid = await matchesDeveloperCode(adminCode.value);
    if (!settings.open) return;
    if (!valid) {
      adminCode.setAttribute('aria-invalid', 'true');
      adminCodeStatus.textContent = 'Неверный код администратора.';
      adminCode.focus();
      return;
    }
    adminForm.reset();
    setAdminMode(true);
    adminExit.focus();
  } catch {
    adminCodeStatus.textContent = 'Проверка кода недоступна. Открой сайт через HTTPS или localhost.';
  } finally {
    adminSubmit.disabled = false;
    adminCode.readOnly = false;
  }
});
adminExit.addEventListener('click', () => {
  setAdminMode(false);
  adminCode.focus();
});

function addTestOption(id, value, label) {
  const option = el('option', label);
  option.value = value;
  byId(id).append(option);
}

const machineCards = REWARDS.filter((card) => MACHINES.some((machine) => isMachineCard(card, machine)));
for (const { id, title } of REWARDS) addTestOption('admin-card', id, title);
for (const { id, title } of machineCards) addTestOption('admin-gacha', id, title);
for (const { id, label } of WHEEL_PRIZES) addTestOption('admin-wheel', id, label);
for (const { card } of wheelCards) addTestOption('admin-wheel-card', card.id, card.title);

for (const [id, getCards] of [
  ['admin-grant-card', () => [cardsById.get(byId('admin-card').value)]],
  ['admin-grant-all', () => machineCards],
]) {
  byId(id).addEventListener('click', async () => {
    if (!adminMode) return;
    const cards = getCards();
    await changeState((next) => {
      for (const card of cards) {
        collectCard(next.collection, card.id);
        collectCard(next.collection, card.id);
      }
      return true;
    });
    byId('admin-test-status').textContent = cards.length === 1
      ? `Добавлены 2 копии · ${cards[0].title}`
      : 'Добавлено по 2 копии каждой карточки автоматов.';
  });
}

window.addEventListener('focus', () => {
  if (screen === 'albums' && achievementsVisible) syncStoryRewards();
});

renderMachine();
renderHand();
openScreen();
setInterval(() => { if (screen === 'wheel') renderWheel(); }, 500);
setInterval(() => {
  if (screen !== 'map' && screen !== 'calendar') return;
  if (screen === 'calendar' && calendarDay() !== lastCalendarDay) renderCalendar();
  else updateCalendarClock();
}, 1000);
