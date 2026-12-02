// Для новой карточки добавьте строку в REWARDS. ID уже выпущенных карточек сохраняйте.
export const RARITIES = {
  common: { name: 'Обычная', weight: 65, color: '#bac1cd', duplicate: 15 },
  uncommon: { name: 'Необычная', weight: 24, color: '#94df9c', duplicate: 25 },
  rare: { name: 'Редкая', weight: 25, color: '#8ac8ff', duplicate: 40 },
  epic: { name: 'Эпическая', weight: 8, color: '#dca8ff', duplicate: 65 },
  legendary: { name: 'Легендарная', weight: 2, color: '#ffcf74', duplicate: 100 },
  divine: { name: 'Божественная', weight: 0, color: '#fff0c2', duplicate: 0, sound: 'legendary' },
  horror: { name: 'Ужас', weight: 0, color: '#ebd29c', duplicate: 0, sound: 'legendary' },
};

export const ALBUMS = [
  { id: 'friends', title: 'Друзья из ГУАП' },
  { id: 'night', title: 'После заката' },
  { id: 'winter', title: 'Новый год' },
  { id: 'halloween', title: 'Хэллоуин' },
  { id: 'school', title: 'Школьные истории' },
  { id: 'business', title: 'Большие дела' },
  { id: 'wheel', title: 'Эксклюзивы колеса' },
  { id: 'fuse', title: 'Эксклюзивы Fuse' },
];

const themedMachines = [
  { title: 'Стандартный автомат', theme: 'classic', albums: ['friends'] },
  { title: 'Ночной автомат', theme: 'night', albums: ['night'] },
  { title: 'Новогодний автомат', theme: 'winter', albums: ['winter'] },
  { title: 'Хэллоуинский автомат', theme: 'halloween', albums: ['halloween'] },
  { title: 'Школьный автомат', theme: 'school', albums: ['school'] },
  { title: 'Бизнес-автомат', theme: 'business', albums: ['business'] },
];

export const MACHINES = [
  ...themedMachines.map((machine) => ({ ...machine, price: 100 })),
  { title: 'Рандомный автомат', theme: 'random', price: 50, albums: themedMachines.flatMap(({ albums }) => albums) },
];

export const WHEEL_PRIZES = [
  { id: 'coins-50', label: '50 монет', short: '50', chance: 33, color: '#875083', coins: 50 },
  { id: 'coins-100', label: '100 монет', short: '100', chance: 25, color: '#54458e', coins: 100 },
  { id: 'coins-250', label: '250 монет', short: '250', chance: 11, color: '#2c6076', coins: 250 },
  { id: 'coins-500', label: '500 монет', short: '500', chance: 7, color: '#994f37', coins: 500 },
  { id: 'cards', label: 'Особая карточка', short: '✦', chance: 5, color: '#803469', cards: true },
  { id: 'upgrade', label: 'Бесплатное улучшение ×1,5', short: '×1,5', chance: 2, color: '#3e4e93', level: 5 },
  { id: 'capsule-1', label: '1 бесплатная капсула', short: '1 капс.', chance: 14, color: '#326574', capsules: 1 },
  { id: 'capsule-5', label: '5 бесплатных капсул', short: '5 капс.', chance: 3, color: '#774431', capsules: 5 },
];

export const WHEEL_CARD_CHANCES = [
  { id: 'wheel-universal', chance: 95 },
  { id: 'wheel-secret', chance: 5 },
];

export const MILESTONES = [
  { percent: 25, coins: 50 },
  { percent: 50, coins: 100 },
  { percent: 75, coins: 150 },
  { percent: 100, coins: 300 },
];

export const REWARDS = [
  { id: 'seryozha', title: 'Серёжа', rarity: 'common', album: 'friends', image: 'assets/route/profile-seryozha.webp' },
  { id: 'kirill', title: 'Кирилл', rarity: 'common', album: 'friends', image: 'assets/route/profile-kirill.webp' },
  { id: 'dima', title: 'Дима', rarity: 'common', album: 'friends', image: 'assets/route/profile-dima.webp' },
  { id: 'diana', title: 'Диана', rarity: 'rare', album: 'friends', image: 'assets/route/profile-diana.webp' },
  { id: 'nikita', title: 'Никита', rarity: 'epic', album: 'friends', image: 'assets/route/profile-nikita.webp' },
  { id: 'nikita-gigachad', title: 'Никита — гигачад', rarity: 'legendary', album: 'friends', image: 'assets/route/profile-nikita-gigachad.webp' },
  { id: 'dima-night', title: 'Дима за компьютером', rarity: 'common', album: 'night', image: 'assets/route/night-dima-desk.webp' },
  { id: 'denis-night', title: 'Денис в голосовом чате', rarity: 'common', album: 'night', image: 'assets/route/profile-denis.webp' },
  { id: 'kirill-club', title: 'Кирилл у клуба', rarity: 'common', album: 'night', image: 'assets/dlc/kirill/club.webp' },
  { id: 'diana-museum', title: 'Диана и Серёжа в музее', rarity: 'rare', album: 'night', image: 'assets/route/night-museum-diana.webp' },
  { id: 'seryozha-sunrise', title: 'Серёжа встречает рассвет', rarity: 'epic', album: 'night', image: 'assets/route/night-seryozha-sunrise.webp' },
  { id: 'kirill-shadow', title: 'Кирилл из тени', rarity: 'legendary', album: 'night', image: 'assets/route/kirill-reveal.webp' },
  { id: 'kirill-jester', title: 'Кирилл — шут', rarity: 'epic', album: 'fuse', image: 'assets/dlc/kirill/jester.webp', fuse: ['kirill', 'seryozha'] },
  { id: 'kirill-demon', title: 'Кирилл — демон', rarity: 'legendary', album: 'fuse', image: 'assets/route/ozon-demon-grin-kirill.webp', fuse: ['kirill-club', 'dima-night'] },
  { id: 'winter-snow', title: 'Серёжа — снежный день', rarity: 'common', album: 'winter', image: 'assets/route/school-snow.webp' },
  { id: 'winter-lights', title: 'Серёжа — зимние огни', rarity: 'uncommon', album: 'winter', image: 'assets/route/night-wait-eager.webp' },
  { id: 'winter-gift', title: 'Кирилл — праздничный сюрприз', rarity: 'rare', album: 'winter', image: 'assets/route/ozon-celebrate.webp' },
  { id: 'halloween-costumes', title: 'Серёжа и Кирилл — маскарад', rarity: 'common', album: 'halloween', image: 'assets/route/guap-costumes.webp' },
  { id: 'halloween-ghost', title: 'Диана — призрак столовой', rarity: 'uncommon', album: 'halloween', image: 'assets/route/history-cafeteria-apparition.webp' },
  { id: 'halloween-dasha', title: 'Даша — босс химии', rarity: 'epic', album: 'halloween', image: 'assets/route/history-chemistry-dasha-boss.webp', story: false },
  { id: 'school-diana', title: 'Диана — школьный портрет', rarity: 'common', album: 'school', image: 'assets/route/profile-school-diana-portrait.webp' },
  { id: 'school-kirill', title: 'Кирилл — урок математики', rarity: 'uncommon', album: 'school', image: 'assets/route/history-math-kirill.webp' },
  { id: 'school-dima', title: 'Дима у доски', rarity: 'rare', album: 'school', image: 'assets/route/history-math-dima-asks.webp' },
  { id: 'business-dima', title: 'Дима — деловая встреча', rarity: 'common', album: 'business', image: 'assets/route/blender-dima-calm.webp' },
  { id: 'business-stocks', title: 'Серёжа — биржевое закрытие', rarity: 'uncommon', album: 'business', image: 'assets/route/history-lunch-stocks-close.webp' },
  { id: 'business-nikita', title: 'Никита — мастерская', rarity: 'rare', album: 'business', image: 'assets/route/blender-nikita-workshop.webp' },
  { id: 'wheel-universal', title: 'Универсальная карточка', rarity: 'epic', album: 'wheel', image: 'assets/route/history-card-aces.webp', exclusive: true },
  { id: 'wheel-secret', title: 'Секрет колеса', rarity: 'legendary', album: 'wheel', image: 'assets/route/history-card-trump.webp', exclusive: true },
  { id: 'fuse-dawn', title: 'Диана и Серёжа — утро в городе', rarity: 'rare', album: 'fuse', image: 'assets/route/night-two-rooms.webp', fuse: ['diana', 'seryozha-sunrise'] },
  { id: 'fuse-studio', title: 'Дима и Никита — большая студия', rarity: 'epic', album: 'fuse', image: 'assets/route/blender-project-mixer.webp', fuse: ['dima', 'business-nikita'] },
  { id: 'fuse-throne', title: 'Кирилл — король маскарада', rarity: 'legendary', album: 'fuse', image: 'assets/route/guap-throne.webp', fuse: ['halloween-costumes', 'kirill-shadow'] },
  { id: 'fuse-school', title: 'Кирилл и Дима — побег с урока', rarity: 'epic', album: 'fuse', image: 'assets/route/history-math-flight.webp', fuse: ['school-kirill', 'school-dima'] },
  { id: 'fuse-miracle', title: 'Серёжа — зимнее чудо', rarity: 'epic', album: 'fuse', image: 'assets/route/church-white.webp', fuse: ['winter-snow', 'winter-gift'] },
  { id: 'fuse-cards', title: 'Кирилл — мастер карт', rarity: 'epic', album: 'fuse', image: 'assets/route/history-card-throw.webp', fuse: ['kirill', 'wheel-universal'] },
];
