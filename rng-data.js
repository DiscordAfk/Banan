// Для новой карточки добавьте строку в REWARDS. ID уже выпущенных карточек сохраняйте.
export const RARITIES = {
  common: { name: 'Обычная', weight: 65, color: '#b7decf' },
  rare: { name: 'Редкая', weight: 25, color: '#8ac8ff' },
  epic: { name: 'Эпическая', weight: 8, color: '#dca8ff' },
  legendary: { name: 'Легендарная', weight: 2, color: '#ffcf74' },
};

export const ALBUMS = [
  { id: 'friends', title: 'Друзья из ГУАП' },
  { id: 'night', title: 'После заката' },
  { id: 'fuse', title: 'Эксклюзивы Fuse' },
];

export const MACHINES = [
  { title: 'Стандартный автомат', theme: 'classic', albums: ['friends'] },
  { title: 'Ночной автомат', theme: 'night', albums: ['night'] },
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
];
