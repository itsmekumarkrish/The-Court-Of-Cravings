import React from 'react';
import {
  Building2,
  Cake,
  Candy,
  Citrus,
  Coffee,
  Cookie,
  CupSoda,
  Droplets,
  Flame,
  GlassWater,
  Hamburger,
  IceCreamCone,
  LayoutGrid,
  Martini,
  Milk,
  Package,
  Pizza,
  Salad,
  Sandwich,
  Soup,
  Star,
  Sunrise,
  Utensils,
  UtensilsCrossed,
  Wheat
} from 'lucide-react';

const KEY_TO_ICON = {
  all: LayoutGrid,
  hotel: Building2,
  breakfast: Sunrise,
  dosa: Utensils,
  rice: Wheat,
  meals: Wheat,
  combo: Package,
  sweets: Candy,
  chinese: Flame,
  water: Droplets,
  snacks: Cookie,
  coffee: Coffee,
  beverage: CupSoda,
  drink: CupSoda,
  chaat: UtensilsCrossed,
  burger: Hamburger,
  sandwich: Sandwich,
  fries: Flame,
  momo: Utensils,
  noodles: Soup,
  soup: Soup,
  mojito: Martini,
  cocktail: Martini,
  soda: GlassWater,
  juice: Citrus,
  lassi: Milk,
  milkshake: CupSoda,
  cookie: Cookie,
  icecream: IceCreamCone,
  special: Star,
  salad: Salad,
  pizza: Pizza,
  pasta: UtensilsCrossed,
  cake: Cake,
  default: UtensilsCrossed
};

const EMOJI_TO_KEY = {
  '✨': 'all',
  '🏨': 'hotel',
  '☕': 'coffee',
  '🍵': 'beverage',
  '🥟': 'momo',
  '🍔': 'burger',
  '🥪': 'sandwich',
  '🍟': 'fries',
  '🍜': 'noodles',
  '🍹': 'mojito',
  '🫧': 'soda',
  '🧃': 'juice',
  '🥛': 'lassi',
  '🥤': 'milkshake',
  '🍪': 'cookie',
  '🍨': 'icecream',
  '⭐': 'special',
  '🥗': 'salad',
  '🍕': 'pizza',
  '🍝': 'pasta',
  '🍽️': 'default'
};

function resolveCategoryIconKey(category = '', icon = '') {
  const cat = String(category || '').trim().toUpperCase();
  if (cat === 'ALL') return 'all';

  if (cat.includes('TEA') || cat.includes('COFFEE') || cat.includes('BEVERAGE')) return 'coffee';
  if (cat.includes('BREAKFAST')) return 'breakfast';
  if (cat.includes('DOSA')) return 'dosa';
  if (cat.includes('RICE') || cat.includes('MEAL') || cat.includes('LUNCH')) return 'rice';
  if (cat.includes('COMBO')) return 'combo';
  if (cat.includes('SWEET') || cat.includes('HALWA') || cat.includes('JAMUN')) return 'sweets';
  if (cat.includes('CHINESE') || cat.includes('MANCHURIAN')) return 'chinese';
  if (cat.includes('WATER')) return 'water';
  if (cat.includes('BURGER')) return 'burger';
  if (cat.includes('SANDWICH')) return 'sandwich';
  if (cat.includes('FRIES') || cat.includes('FRY')) return 'fries';
  if (cat.includes('MOMO')) return 'momo';
  if (cat.includes('MAGGI') || cat.includes('NOODLE') || cat.includes('SOUP')) return 'noodles';
  if (cat.includes('CHAAT') || cat.includes('CHAT') || cat.includes('SNACK')) return 'chaat';
  if (cat.includes('MOJITO') || cat.includes('COCKTAIL')) return 'mojito';
  if (cat.includes('SODA')) return 'soda';
  if (cat.includes('JUICE')) return 'juice';
  if (cat.includes('LASSI') || cat.includes('BUTTER MILK')) return 'lassi';
  if (cat.includes('SHAKE') || cat.includes('BEVERAGE')) return 'milkshake';
  if (cat.includes('COOKIE') || cat.includes('BISCUIT')) return 'cookie';
  if (cat.includes('ICE CREAM') || cat.includes('DESSERT')) return 'icecream';
  if (cat.includes('SPECIAL')) return 'special';
  if (cat.includes('SALAD')) return 'salad';
  if (cat.includes('PIZZA')) return 'pizza';
  if (cat.includes('PASTA')) return 'pasta';
  if (cat.includes('CAKE') || cat.includes('PASTRY')) return 'cake';

  const trimmedIcon = String(icon || '').trim();
  if (KEY_TO_ICON[trimmedIcon]) return trimmedIcon;
  if (EMOJI_TO_KEY[trimmedIcon]) return EMOJI_TO_KEY[trimmedIcon];
  return 'default';
}

export default function CategoryIcon({
  category = '',
  icon = '',
  size = 13,
  className = '',
  strokeWidth = 2.1
}) {
  const key = resolveCategoryIconKey(category, icon);
  const IconComp = KEY_TO_ICON[key] || UtensilsCrossed;
  return <IconComp size={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" />;
}
