import { ALBUMS, MACHINES, MILESTONES, RARITIES, REWARDS } from './rng-data.js';

const byId = (id) => document.getElementById(id);
const format = new Intl.NumberFormat('ru-RU');
const coins = (amount) => format.format(amount);
const multiplier = (level) => format.format(1 + level / 10) + '×';
const balanceKey = 'rng.balance';
const collectionKey = 'rng.collection';
const rarityOrder = Object.keys(RARITIES);
const screens = ['map', 'poker', 'wheel', 'albums', 'upgrades', 'gacha', 'fuse'];
const wheelPrizes = [30, 60, 40, 100, 50, 150, 40, 250];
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

function readState() {
  const wallet = readStorage(balanceKey);
  const album = wallet?.pendingCollection ?? readStorage(collectionKey);
  const unique = (values) => [...new Set(Array.isArray(values) ? values.filter((v) => typeof v === 'string') : [])];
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
      coins: Number.isSafeInteger(wallet?.coins) && wallet.coins >= 0 ? wallet.coins : 1000,
      level: Number.isInteger(wallet?.level) && wallet.level >= 0 && wallet.level <= 10 ? wallet.level : 0,
      lastSpin: Number.isFinite(wallet?.lastSpin) ? wallet.lastSpin : 0,
    },
    collection: { owned, claimed: unique(album?.claimed), copies },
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

  const apply = () => {
    if (adminMode) return null;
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
  byId('back').hidden = screen === 'map';
  if (reveal.open) reveal.close();
  renderCurrent();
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
  if (!adminMode && (event.key === balanceKey || event.key === collectionKey || event.key === null)) {
    state = readState();
    renderCurrent();
  }
});

let machineIndex = 0;
let buying = false;

function machinePool(machine) {
  const cards = REWARDS.filter((card) => !card.fuse && machine.albums.includes(card.album));
  const groups = rarityOrder.map((rarity) => ({
    ...RARITIES[rarity],
    cards: cards.filter((card) => card.rarity === rarity),
  })).filter((group) => group.cards.length > 0);
  const total = groups.reduce((sum, group) => sum + group.weight, 0);
  return groups.flatMap((group) => group.cards.map((card) => ({
    card, chance: group.weight / total / group.cards.length,
  })));
}

function renderMachine() {
  const machine = MACHINES[machineIndex];
  byId('machine').dataset.theme = machine.theme;
  byId('machine-title').textContent = machine.title;
  byId('rates').replaceChildren();
  const rates = el('dl');
  for (const { card, chance } of machinePool(machine)) {
    const name = el('dt', card.title);
    name.style.color = RARITIES[card.rarity].color;
    rates.append(name, el('dd', format.format(Number((chance * 100).toFixed(2))) + ' %'));
  }
  byId('rates').append(rates);
  renderGachaButtons();
}

function renderGachaButtons() {
  const pool = machinePool(MACHINES[machineIndex]);
  byId('open-one').disabled = buying || !pool.length || !canAfford(state.wallet, 100);
  byId('open-ten').disabled = buying || !pool.length || !canAfford(state.wallet, 900);
  byId('prev-machine').disabled = byId('next-machine').disabled = buying || MACHINES.length < 2;
}

for (const [id, direction] of [['prev-machine', -1], ['next-machine', 1]]) {
  byId(id).addEventListener('click', () => {
    machineIndex = (machineIndex + direction + MACHINES.length) % MACHINES.length;
    renderMachine();
  });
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
    const cards = REWARDS.filter((card) => card.album === album.id);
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

async function buyCapsules(count, cost, trigger) {
  const pool = machinePool(MACHINES[machineIndex]);
  if (buying || !pool.length) return;
  const revision = modeRevision;
  buying = true;
  renderGachaButtons();
  try {
    const result = await changeState((next) => {
      if (!spend(next.wallet, cost)) return null;
      const pulls = Array.from({ length: count }, () => {
        const card = drawCard(pool);
        const duplicate = collectCard(next.collection, card.id);
        const bonus = duplicate ? award(next, 15) : 0;
        return { card, duplicate, bonus };
      });
      return { pulls, grants: grantMilestones(next) };
    });
    if (!result) return;

    const { pulls, grants } = result;
    byId('pull-list').replaceChildren(...pulls.map(({ card, duplicate, bonus }) => {
      const row = el('li');
      const name = el('span', card.title);
      name.style.color = RARITIES[card.rarity].color;
      row.append(name, el('span', duplicate ? `Дубликат · +${coins(bonus)}` : 'Новая карточка'));
      return row;
    }));
    byId('pulls').hidden = false;
    const summary = grants.map(({ title, percent, bonus }) => `«${title}» · ${percent}% · +${coins(bonus)} монет`);
    byId('gacha-status').textContent = summary.length ? summary.join(' • ') : 'Капсулы открыты.';
    if (screen === 'gacha') {
      const cabinet = byId('machine');
      cabinet.classList.add('is-dispensing');
      await new Promise((resolve) => setTimeout(resolve, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 440));
      cabinet.classList.remove('is-dispensing');
    }
    buying = false;
    renderGachaButtons();
    if (screen === 'gacha' && revision === modeRevision) {
      const discoveries = pulls.filter((pull) => !pull.duplicate).map((pull) => pull.card);
      if (discoveries.length) showCards(discoveries, trigger, true);
      else if (!trigger.disabled) trigger.focus();
      else byId('gacha-title').focus();
    }
  } finally {
    buying = false;
    renderGachaButtons();
  }
}

byId('open-one').addEventListener('click', (event) => buyCapsules(1, 100, event.currentTarget));
byId('open-ten').addEventListener('click', (event) => buyCapsules(10, 900, event.currentTarget));

const reveal = byId('reveal');
const rewardAudio = new Audio('assets/rewards/character-reveal.mp3');
rewardAudio.volume = 0.45;
let revealCards = [];
let revealIndex = 0;
let revealTrigger;
let newCards;

function updateReveal() {
  const card = revealCards[revealIndex];
  const rarity = RARITIES[card.rarity];
  byId('reveal-title').textContent = card.title;
  byId('reveal-image').src = card.image;
  byId('reveal-image').alt = card.title;
  byId('reveal-rarity').textContent = rarity.name;
  byId('reveal-rarity').style.color = rarity.color;
  byId('reveal-caption').textContent = newCards
    ? `Новая карточка · ${revealIndex + 1} из ${revealCards.length}`
    : ALBUMS.find((album) => album.id === card.album).title;
  byId('next-reveal').textContent = revealIndex + 1 < revealCards.length ? 'Следующая карточка' : 'Готово';
  if (newCards) {
    rewardAudio.currentTime = 0;
    rewardAudio.play().catch(() => {});
  }
}

function showCards(cards, trigger, discovered = false) {
  revealCards = cards;
  revealIndex = 0;
  revealTrigger = trigger;
  newCards = discovered;
  updateReveal();
  reveal.showModal();
  byId('next-reveal').focus();
}

byId('next-reveal').addEventListener('click', () => {
  if (revealIndex + 1 >= revealCards.length) {
    reveal.close();
  } else {
    revealIndex += 1;
    updateReveal();
  }
});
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

function albumCard(card, owned) {
  const visible = owned || adminMode;
  const tile = el(visible ? 'button' : 'div', undefined, 'album-card');
  tile.style.setProperty('--rarity', RARITIES[card.rarity].color);
  if (visible) {
    tile.type = 'button';
    const image = el('img');
    image.src = card.image;
    image.alt = '';
    image.loading = 'lazy';
    tile.append(image);
    tile.addEventListener('click', () => showCards([card], tile));
  } else {
    const silhouette = el('span', 'Закрыто', 'card-silhouette');
    tile.append(silhouette);
  }
  tile.append(el('strong', card.title), el('small', RARITIES[card.rarity].name));
  const copies = state.collection.copies[card.id];
  if (copies) tile.append(el('span', `Получено ${coins(copies.received)} · в наличии ${coins(copies.available)}`, 'copy-count'));
  else if (adminMode) tile.append(el('span', 'Предпросмотр', 'copy-count'));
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
  const contents = [];
  for (const album of ALBUMS) {
    const all = REWARDS.filter((card) => card.album === album.id);
    const visible = all.filter((card) => (!rarity || card.rarity === rarity) && normalize(card.title).includes(query));
    if (!visible.length) continue;

    const acquired = all.filter((card) => owned.has(card.id)).length;
    const percent = Math.floor(acquired / all.length * 100);
    const panel = el('article', undefined, 'rng-panel album');
    const heading = el('div', undefined, 'album-heading');
    const progress = el('progress');
    progress.max = all.length;
    progress.value = acquired;
    progress.setAttribute('aria-label', album.title);
    const receivedInAlbum = all.reduce((sum, card) => sum + (state.collection.copies[card.id]?.received ?? 0), 0);
    heading.append(el('h2', album.title), el('span', `${acquired}/${all.length} · ${percent}% · получено ${coins(receivedInAlbum)}`));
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
      const cards = visible.filter((card) => card.rarity === tier);
      if (!cards.length) continue;
      const grid = el('div', undefined, 'album-grid');
      grid.append(...cards.map((card) => albumCard(card, owned.has(card.id))));
      panel.append(grid);
    }
    contents.push(panel);
  }
  byId('album-list').replaceChildren(...contents);
  byId('empty-search').hidden = contents.length > 0;
}

const cardsById = new Map(REWARDS.map((card) => [card.id, card]));
const fuseCards = REWARDS.filter((card) => card.fuse);
let fusing = false;

function fuseRequirements(card, collection) {
  const materials = new Map();
  for (const id of card.fuse) materials.set(id, (materials.get(id) ?? 0) + 1);
  return [...materials].map(([id, needed]) => ({
    id, needed, spare: Math.max(0, (collection.copies[id]?.available ?? 0) - 1),
  }));
}

function renderFuse() {
  const recipes = fuseCards.map((card) => {
    const recipe = el('article', undefined, 'fuse-recipe');
    const name = el('h2', card.title);
    name.style.color = RARITIES[card.rarity].color;
    const materials = el('ul');
    const requirements = fuseRequirements(card, state.collection);
    for (const { id, needed, spare } of requirements) {
      materials.append(el('li', `${cardsById.get(id).title} · запас ${coins(spare)}/${needed}`));
    }
    const created = state.collection.owned.includes(card.id);
    const button = el('button', created ? 'Карточка открыта' : 'Объединить', 'pixel-button');
    button.type = 'button';
    button.disabled = fusing || created || requirements.some(({ spare, needed }) => spare < needed);
    button.addEventListener('click', () => fuseCard(card));
    recipe.append(name, materials, button);
    return recipe;
  });
  byId('fuse-recipes').replaceChildren(...recipes);
}

async function fuseCard(card) {
  if (fusing) return;
  fusing = true;
  renderFuse();
  try {
    const grants = await changeState((next) => {
      const requirements = fuseRequirements(card, next.collection);
      if (next.collection.owned.includes(card.id) || requirements.some(({ spare, needed }) => spare < needed)) return null;
      for (const { id, needed } of requirements) next.collection.copies[id].available -= needed;
      collectCard(next.collection, card.id);
      return grantMilestones(next);
    });
    if (grants === null) return;
    const total = grants.reduce((sum, grant) => sum + grant.bonus, 0);
    byId('fuse-status').textContent = total
      ? `Открыта карточка «${card.title}» · +${coins(total)} монет за прогресс альбома`
      : `Открыта карточка «${card.title}»`;
    if (screen === 'fuse') showCards([card], byId('fuse-title'), true);
  } finally {
    fusing = false;
    renderFuse();
  }
}

const upgradeCost = (level) => 150 + 75 * level;
let upgrading = false;

function renderUpgrade() {
  const { level } = state.wallet;
  byId('upgrade-level').textContent = `${multiplier(level)} · уровень ${level} из 10`;
  byId('upgrade-progress').value = level;
  const button = byId('buy-upgrade');
  button.disabled = upgrading || level >= 10 || !canAfford(state.wallet, upgradeCost(level));
  button.textContent = level >= 10
    ? 'Максимальный уровень'
    : `До ${multiplier(level + 1)} · ${coins(upgradeCost(level))} монет`;
}

byId('buy-upgrade').addEventListener('click', async () => {
  if (upgrading) return;
  upgrading = true;
  renderUpgrade();
  try {
    const level = await changeState((next) => {
      const cost = upgradeCost(next.wallet.level);
      if (next.wallet.level >= 10 || !spend(next.wallet, cost)) return null;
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
  }
  renderHand();
  if (screen === 'poker') byId('deal').focus();
});

for (const [name, value] of pokerPrizes) {
  byId('poker-rates').append(el('dt', name), el('dd', coins(value) + ' монет'));
}

const wheel = byId('fortune-wheel');
const wheelStep = 360 / wheelPrizes.length;
for (const [index, prize] of wheelPrizes.entries()) {
  const label = el('span', String(prize));
  label.style.setProperty('--angle', index * wheelStep + 'deg');
  wheel.append(label);
}
let spinning = false;
let wheelRotation = 0;

function renderWheel() {
  const remaining = Math.max(0, Math.ceil((state.wallet.lastSpin + wheelDelay - Date.now()) / 1000));
  byId('spin').disabled = spinning || remaining > 0;
  byId('spin').textContent = spinning ? 'Вращается…' : remaining ? `Следующее вращение через ${remaining} с` : 'Крутить колесо';
}

byId('spin').addEventListener('click', async () => {
  if (spinning) return;
  const revision = modeRevision;
  spinning = true;
  renderWheel();
  const index = Math.floor(Math.random() * wheelPrizes.length);
  const amount = await changeState((next) => {
    const now = Date.now();
    if (now - next.wallet.lastSpin < wheelDelay) return null;
    next.wallet.lastSpin = now;
    return award(next, wheelPrizes[index]);
  });
  if (amount !== null) {
    byId('wheel-status').textContent = '';
    const target = (360 - index * wheelStep) % 360;
    wheelRotation += 360 * 4 + (target - wheelRotation % 360 + 360) % 360;
    wheel.style.transform = `rotate(${wheelRotation}deg)`;
    await new Promise((resolve) => setTimeout(resolve, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 2100));
    if (revision === modeRevision) byId('wheel-status').textContent = `Вы выиграли ${coins(amount)} монет!`;
  }
  spinning = false;
  renderWheel();
});

function renderCurrent() {
  byId('balance').textContent = adminMode ? '∞' : coins(state.wallet.coins);
  if (screen === 'albums') renderAlbums();
  if (screen === 'fuse') renderFuse();
  if (screen === 'upgrades') renderUpgrade();
  if (screen === 'gacha') {
    renderGachaButtons();
    byId('open-one').title = !canAfford(state.wallet, 100) ? 'Нужно 100 монет' : '';
    byId('open-ten').title = !canAfford(state.wallet, 900) ? 'Нужно 900 монет' : '';
  }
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
  deck = [];
  hand = [];
  held.clear();
  pokerPhase = 'new';
  renderHand();
  byId('pulls').hidden = true;
  for (const id of ['gacha', 'poker', 'wheel', 'fuse', 'upgrade']) byId(id + '-status').textContent = '';
  byId('storage-message').hidden = true;
  byId('rng-admin-status').hidden = !enabled;
  byId('rng-admin-actions').hidden = !enabled;
  adminForm.hidden = enabled;
  renderCurrent();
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

renderMachine();
renderHand();
openScreen();
setInterval(() => { if (screen === 'wheel') renderWheel(); }, 500);
