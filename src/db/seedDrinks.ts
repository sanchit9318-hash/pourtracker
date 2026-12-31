export type DrinkCategory = 'spirit' | 'beer' | 'wine' | 'cocktail';

export interface ServingPreset {
  label: string;
  volumeMl: number;
}

export interface DrinkIngredient {
  name: string;
  estimatedVolumeMl: number;
  abvPercent: number;
  mixerCalories: number;
}

export interface SeedDrink {
  id: string;
  name: string;
  category: DrinkCategory;
  defaultVolumeMl: number;
  defaultAbvPercent: number;
  mixerCaloriesPerServing: number;
  servingPresets: ServingPreset[];
  ingredients?: DrinkIngredient[];
  aliases?: string;
}

const SPIRIT_PRESETS: ServingPreset[] = [
  { label: 'Single', volumeMl: 30 },
  { label: 'Peg', volumeMl: 45 },
  { label: 'Double', volumeMl: 60 },
  { label: 'Large', volumeMl: 90 },
];

const BEER_PRESETS: ServingPreset[] = [
  { label: 'Can', volumeMl: 330 },
  { label: 'Pint', volumeMl: 500 },
  { label: 'Tall', volumeMl: 650 },
];

const CRAFT_BEER_PRESETS: ServingPreset[] = [
  { label: 'Can', volumeMl: 330 },
  { label: '440ml', volumeMl: 440 },
  { label: 'Pint', volumeMl: 500 },
];

const WINE_PRESETS: ServingPreset[] = [
  { label: 'Small', volumeMl: 125 },
  { label: 'Glass', volumeMl: 150 },
  { label: 'Large', volumeMl: 175 },
  { label: 'Carafe', volumeMl: 250 },
];

const FORTIFIED_WINE_PRESETS: ServingPreset[] = [
  { label: 'Small', volumeMl: 60 },
  { label: 'Pour', volumeMl: 75 },
  { label: 'Large', volumeMl: 90 },
];

const SAKE_PRESETS: ServingPreset[] = [
  { label: 'Ochoko', volumeMl: 60 },
  { label: 'Half', volumeMl: 120 },
  { label: 'Tokkuri', volumeMl: 180 },
];

/**
 * 42 preloaded drinks covering spirits, beers/ciders/sake, wines, and classic cocktails.
 * Cocktail ABV% reflects effective ABV across spirit + mixers.
 * mixerCaloriesPerServing represents non-alcoholic carb/sugar calories for defaultVolumeMl.
 */
export const SEED_DRINKS: SeedDrink[] = [
  // Spirits & Pure Drinks (10)
  {
    id: 'seed-whiskey',
    name: 'Whiskey',
    category: 'spirit',
    defaultVolumeMl: 45,
    defaultAbvPercent: 40,
    mixerCaloriesPerServing: 0,
    servingPresets: SPIRIT_PRESETS,
    aliases: 'whisky neat rocks dram',
  },
  {
    id: 'seed-bourbon',
    name: 'Bourbon',
    category: 'spirit',
    defaultVolumeMl: 45,
    defaultAbvPercent: 45,
    mixerCaloriesPerServing: 0,
    servingPresets: SPIRIT_PRESETS,
    aliases: 'kentucky whiskey neat',
  },
  {
    id: 'seed-scotch',
    name: 'Scotch Single Malt',
    category: 'spirit',
    defaultVolumeMl: 45,
    defaultAbvPercent: 43,
    mixerCaloriesPerServing: 0,
    servingPresets: SPIRIT_PRESETS,
    aliases: 'single malt whisky dram',
  },
  {
    id: 'seed-vodka',
    name: 'Vodka',
    category: 'spirit',
    defaultVolumeMl: 45,
    defaultAbvPercent: 40,
    mixerCaloriesPerServing: 0,
    servingPresets: SPIRIT_PRESETS,
    aliases: 'shot neat',
  },
  {
    id: 'seed-gin',
    name: 'Gin',
    category: 'spirit',
    defaultVolumeMl: 45,
    defaultAbvPercent: 40,
    mixerCaloriesPerServing: 0,
    servingPresets: SPIRIT_PRESETS,
    aliases: 'dry gin neat',
  },
  {
    id: 'seed-white-rum',
    name: 'White Rum',
    category: 'spirit',
    defaultVolumeMl: 45,
    defaultAbvPercent: 40,
    mixerCaloriesPerServing: 0,
    servingPresets: SPIRIT_PRESETS,
    aliases: 'rum light silver',
  },
  {
    id: 'seed-dark-rum',
    name: 'Dark Rum',
    category: 'spirit',
    defaultVolumeMl: 45,
    defaultAbvPercent: 40,
    mixerCaloriesPerServing: 2,
    servingPresets: SPIRIT_PRESETS,
    aliases: 'rum spiced aged',
  },
  {
    id: 'seed-tequila',
    name: 'Tequila',
    category: 'spirit',
    defaultVolumeMl: 45,
    defaultAbvPercent: 40,
    mixerCaloriesPerServing: 0,
    servingPresets: SPIRIT_PRESETS,
    aliases: 'blanco reposado anejo shot',
  },
  {
    id: 'seed-brandy',
    name: 'Brandy / Cognac',
    category: 'spirit',
    defaultVolumeMl: 45,
    defaultAbvPercent: 40,
    mixerCaloriesPerServing: 0,
    servingPresets: SPIRIT_PRESETS,
    aliases: 'cognac armagnac vsop',
  },
  {
    id: 'seed-mezcal',
    name: 'Mezcal',
    category: 'spirit',
    defaultVolumeMl: 45,
    defaultAbvPercent: 42,
    mixerCaloriesPerServing: 0,
    servingPresets: SPIRIT_PRESETS,
    aliases: 'smoky agave',
  },

  // Beers, Cider & Sake (11)
  {
    id: 'seed-beer',
    name: 'Beer',
    category: 'beer',
    defaultVolumeMl: 330,
    defaultAbvPercent: 5.0,
    mixerCaloriesPerServing: 50,
    servingPresets: BEER_PRESETS,
    aliases: 'regular brew bottle draft',
  },
  {
    id: 'seed-lager',
    name: 'Lager',
    category: 'beer',
    defaultVolumeMl: 500,
    defaultAbvPercent: 4.8,
    mixerCaloriesPerServing: 72,
    servingPresets: BEER_PRESETS,
    aliases: 'crisp pale lager pint',
  },
  {
    id: 'seed-light-beer',
    name: 'Light Beer',
    category: 'beer',
    defaultVolumeMl: 330,
    defaultAbvPercent: 4.2,
    mixerCaloriesPerServing: 26,
    servingPresets: [
      { label: 'Can', volumeMl: 330 },
      { label: '12 oz', volumeMl: 355 },
      { label: 'Pint', volumeMl: 500 },
    ],
    aliases: 'low cal session',
  },
  {
    id: 'seed-pilsner',
    name: 'Pilsner',
    category: 'beer',
    defaultVolumeMl: 330,
    defaultAbvPercent: 5.0,
    mixerCaloriesPerServing: 46,
    servingPresets: BEER_PRESETS,
    aliases: 'pils czech german',
  },
  {
    id: 'seed-wheat-beer',
    name: 'Wheat Beer',
    category: 'beer',
    defaultVolumeMl: 500,
    defaultAbvPercent: 5.4,
    mixerCaloriesPerServing: 86,
    servingPresets: BEER_PRESETS,
    aliases: 'hefeweizen witbier',
  },
  {
    id: 'seed-ipa',
    name: 'IPA',
    category: 'beer',
    defaultVolumeMl: 330,
    defaultAbvPercent: 6.5,
    mixerCaloriesPerServing: 68,
    servingPresets: CRAFT_BEER_PRESETS,
    aliases: 'india pale ale craft hazy',
  },
  {
    id: 'seed-double-ipa',
    name: 'Double IPA',
    category: 'beer',
    defaultVolumeMl: 330,
    defaultAbvPercent: 8.5,
    mixerCaloriesPerServing: 92,
    servingPresets: CRAFT_BEER_PRESETS,
    aliases: 'dipa imperial ipa',
  },
  {
    id: 'seed-stout',
    name: 'Stout',
    category: 'beer',
    defaultVolumeMl: 440,
    defaultAbvPercent: 4.2,
    mixerCaloriesPerServing: 64,
    servingPresets: CRAFT_BEER_PRESETS,
    aliases: 'dark guinness porter',
  },
  {
    id: 'seed-strong-beer',
    name: 'Strong Beer',
    category: 'beer',
    defaultVolumeMl: 500,
    defaultAbvPercent: 7.5,
    mixerCaloriesPerServing: 96,
    servingPresets: BEER_PRESETS,
    aliases: 'strong lager 650ml bottle',
  },
  {
    id: 'seed-cider',
    name: 'Cider',
    category: 'beer',
    defaultVolumeMl: 330,
    defaultAbvPercent: 5.0,
    mixerCaloriesPerServing: 78,
    servingPresets: BEER_PRESETS,
    aliases: 'apple hard cider',
  },
  {
    id: 'seed-sake',
    name: 'Sake',
    category: 'beer',
    defaultVolumeMl: 120,
    defaultAbvPercent: 15.0,
    mixerCaloriesPerServing: 44,
    servingPresets: SAKE_PRESETS,
    aliases: 'japanese rice wine junmai',
  },

  // Wines (6)
  {
    id: 'seed-red-wine',
    name: 'Red Wine',
    category: 'wine',
    defaultVolumeMl: 150,
    defaultAbvPercent: 13.5,
    mixerCaloriesPerServing: 16,
    servingPresets: WINE_PRESETS,
    aliases: 'cabernet merlot pinot noir shiraz malbec',
  },
  {
    id: 'seed-white-wine',
    name: 'White Wine',
    category: 'wine',
    defaultVolumeMl: 150,
    defaultAbvPercent: 12.0,
    mixerCaloriesPerServing: 16,
    servingPresets: WINE_PRESETS,
    aliases: 'chardonnay sauvignon blanc pinot grigio riesling',
  },
  {
    id: 'seed-rose-wine',
    name: 'Rosé Wine',
    category: 'wine',
    defaultVolumeMl: 150,
    defaultAbvPercent: 12.5,
    mixerCaloriesPerServing: 18,
    servingPresets: WINE_PRESETS,
    aliases: 'rose pink wine',
  },
  {
    id: 'seed-sparkling-wine',
    name: 'Sparkling Wine',
    category: 'wine',
    defaultVolumeMl: 150,
    defaultAbvPercent: 11.5,
    mixerCaloriesPerServing: 20,
    servingPresets: [
      { label: 'Flute', volumeMl: 125 },
      { label: 'Glass', volumeMl: 150 },
      { label: 'Large', volumeMl: 175 },
    ],
    aliases: 'prosecco cava bubbly brut',
  },
  {
    id: 'seed-champagne',
    name: 'Champagne',
    category: 'wine',
    defaultVolumeMl: 125,
    defaultAbvPercent: 12.0,
    mixerCaloriesPerServing: 12,
    servingPresets: [
      { label: 'Flute', volumeMl: 125 },
      { label: 'Glass', volumeMl: 150 },
    ],
    aliases: 'brut bubbly sparkling',
  },
  {
    id: 'seed-port-wine',
    name: 'Port Wine',
    category: 'wine',
    defaultVolumeMl: 75,
    defaultAbvPercent: 19.5,
    mixerCaloriesPerServing: 36,
    servingPresets: FORTIFIED_WINE_PRESETS,
    aliases: 'tawny ruby fortified dessert',
  },

  // Classic Cocktails & Mixed Drinks (15)
  {
    id: 'seed-whiskey-coke',
    name: 'Whiskey & Coke',
    category: 'cocktail',
    defaultVolumeMl: 195,
    defaultAbvPercent: 9.2,
    mixerCaloriesPerServing: 63,
    servingPresets: [
      { label: 'Short', volumeMl: 150 },
      { label: 'Standard', volumeMl: 195 },
      { label: 'Double', volumeMl: 240 },
    ],
    ingredients: [
      { name: 'Whiskey', estimatedVolumeMl: 45, abvPercent: 40, mixerCalories: 0 },
      { name: 'Cola', estimatedVolumeMl: 150, abvPercent: 0, mixerCalories: 63 },
    ],
    aliases: 'whisky cola jack coke',
  },
  {
    id: 'seed-gin-tonic',
    name: 'Gin & Tonic',
    category: 'cocktail',
    defaultVolumeMl: 195,
    defaultAbvPercent: 9.2,
    mixerCaloriesPerServing: 51,
    servingPresets: [
      { label: 'Single', volumeMl: 195 },
      { label: 'Double', volumeMl: 240 },
      { label: 'Balloon', volumeMl: 270 },
    ],
    ingredients: [
      { name: 'Gin', estimatedVolumeMl: 45, abvPercent: 40, mixerCalories: 0 },
      { name: 'Tonic Water', estimatedVolumeMl: 150, abvPercent: 0, mixerCalories: 51 },
    ],
    aliases: 'g&t gnt tonic',
  },
  {
    id: 'seed-rum-coke',
    name: 'Rum & Coke',
    category: 'cocktail',
    defaultVolumeMl: 195,
    defaultAbvPercent: 9.2,
    mixerCaloriesPerServing: 63,
    servingPresets: [
      { label: 'Single', volumeMl: 195 },
      { label: 'Double', volumeMl: 240 },
    ],
    ingredients: [
      { name: 'Rum', estimatedVolumeMl: 45, abvPercent: 40, mixerCalories: 0 },
      { name: 'Cola', estimatedVolumeMl: 150, abvPercent: 0, mixerCalories: 63 },
    ],
    aliases: 'cuba libre rum cola',
  },
  {
    id: 'seed-vodka-soda',
    name: 'Vodka Soda',
    category: 'cocktail',
    defaultVolumeMl: 195,
    defaultAbvPercent: 9.2,
    mixerCaloriesPerServing: 0,
    servingPresets: [
      { label: 'Single', volumeMl: 195 },
      { label: 'Double', volumeMl: 240 },
    ],
    ingredients: [
      { name: 'Vodka', estimatedVolumeMl: 45, abvPercent: 40, mixerCalories: 0 },
      { name: 'Club Soda', estimatedVolumeMl: 150, abvPercent: 0, mixerCalories: 0 },
    ],
    aliases: 'skinny vodka lime soda',
  },
  {
    id: 'seed-old-fashioned',
    name: 'Old Fashioned',
    category: 'cocktail',
    defaultVolumeMl: 90,
    defaultAbvPercent: 26.7,
    mixerCaloriesPerServing: 24,
    servingPresets: [
      { label: 'Standard', volumeMl: 90 },
      { label: 'Large', volumeMl: 120 },
    ],
    ingredients: [
      { name: 'Bourbon / Rye', estimatedVolumeMl: 60, abvPercent: 40, mixerCalories: 0 },
      { name: 'Simple Syrup & Bitters', estimatedVolumeMl: 10, abvPercent: 0, mixerCalories: 24 },
      { name: 'Melt Water', estimatedVolumeMl: 20, abvPercent: 0, mixerCalories: 0 },
    ],
    aliases: 'bourbon bitters sugar',
  },
  {
    id: 'seed-mojito',
    name: 'Mojito',
    category: 'cocktail',
    defaultVolumeMl: 200,
    defaultAbvPercent: 9.0,
    mixerCaloriesPerServing: 65,
    servingPresets: [
      { label: 'Standard', volumeMl: 200 },
      { label: 'Tall', volumeMl: 260 },
    ],
    ingredients: [
      { name: 'White Rum', estimatedVolumeMl: 45, abvPercent: 40, mixerCalories: 0 },
      { name: 'Lime & Syrup', estimatedVolumeMl: 45, abvPercent: 0, mixerCalories: 65 },
      { name: 'Club Soda', estimatedVolumeMl: 110, abvPercent: 0, mixerCalories: 0 },
    ],
    aliases: 'mint rum lime',
  },
  {
    id: 'seed-margarita',
    name: 'Margarita',
    category: 'cocktail',
    defaultVolumeMl: 120,
    defaultAbvPercent: 21.7,
    mixerCaloriesPerServing: 56,
    servingPresets: [
      { label: 'Standard', volumeMl: 120 },
      { label: 'Large', volumeMl: 180 },
    ],
    ingredients: [
      { name: 'Tequila', estimatedVolumeMl: 50, abvPercent: 40, mixerCalories: 0 },
      { name: 'Triple Sec', estimatedVolumeMl: 20, abvPercent: 30, mixerCalories: 36 },
      { name: 'Lime & Agave', estimatedVolumeMl: 50, abvPercent: 0, mixerCalories: 20 },
    ],
    aliases: 'tequila lime salt',
  },
  {
    id: 'seed-negroni',
    name: 'Negroni',
    category: 'cocktail',
    defaultVolumeMl: 90,
    defaultAbvPercent: 24.0,
    mixerCaloriesPerServing: 60,
    servingPresets: [
      { label: 'Standard', volumeMl: 90 },
      { label: 'Large', volumeMl: 120 },
    ],
    ingredients: [
      { name: 'Gin', estimatedVolumeMl: 30, abvPercent: 40, mixerCalories: 0 },
      { name: 'Campari', estimatedVolumeMl: 30, abvPercent: 24, mixerCalories: 34 },
      { name: 'Sweet Vermouth', estimatedVolumeMl: 30, abvPercent: 16, mixerCalories: 26 },
    ],
    aliases: 'gin campari vermouth',
  },
  {
    id: 'seed-espresso-martini',
    name: 'Espresso Martini',
    category: 'cocktail',
    defaultVolumeMl: 110,
    defaultAbvPercent: 18.2,
    mixerCaloriesPerServing: 72,
    servingPresets: [
      { label: 'Coupe', volumeMl: 110 },
      { label: 'Large', volumeMl: 140 },
    ],
    ingredients: [
      { name: 'Vodka', estimatedVolumeMl: 40, abvPercent: 40, mixerCalories: 0 },
      { name: 'Coffee Liqueur', estimatedVolumeMl: 25, abvPercent: 16, mixerCalories: 52 },
      { name: 'Espresso & Syrup', estimatedVolumeMl: 45, abvPercent: 0, mixerCalories: 20 },
    ],
    aliases: 'vodka coffee kahlua',
  },
  {
    id: 'seed-bloody-mary',
    name: 'Bloody Mary',
    category: 'cocktail',
    defaultVolumeMl: 210,
    defaultAbvPercent: 8.6,
    mixerCaloriesPerServing: 45,
    servingPresets: [
      { label: 'Standard', volumeMl: 210 },
      { label: 'Tall', volumeMl: 280 },
    ],
    ingredients: [
      { name: 'Vodka', estimatedVolumeMl: 45, abvPercent: 40, mixerCalories: 0 },
      { name: 'Tomato Juice & Spice', estimatedVolumeMl: 165, abvPercent: 0, mixerCalories: 45 },
    ],
    aliases: 'vodka tomato brunch',
  },
  {
    id: 'seed-long-island',
    name: 'Long Island Iced Tea',
    category: 'cocktail',
    defaultVolumeMl: 200,
    defaultAbvPercent: 19.0,
    mixerCaloriesPerServing: 86,
    servingPresets: [
      { label: 'Standard', volumeMl: 200 },
      { label: 'Tall', volumeMl: 260 },
    ],
    ingredients: [
      { name: 'Vodka, Rum, Gin, Tequila', estimatedVolumeMl: 80, abvPercent: 40, mixerCalories: 0 },
      { name: 'Triple Sec', estimatedVolumeMl: 20, abvPercent: 30, mixerCalories: 36 },
      { name: 'Sour Mix & Cola', estimatedVolumeMl: 100, abvPercent: 0, mixerCalories: 50 },
    ],
    aliases: 'liit long island',
  },
  {
    id: 'seed-aperol-spritz',
    name: 'Aperol Spritz',
    category: 'cocktail',
    defaultVolumeMl: 160,
    defaultAbvPercent: 11.0,
    mixerCaloriesPerServing: 60,
    servingPresets: [
      { label: 'Glass', volumeMl: 160 },
      { label: 'Large', volumeMl: 210 },
    ],
    ingredients: [
      { name: 'Prosecco', estimatedVolumeMl: 90, abvPercent: 11.5, mixerCalories: 14 },
      { name: 'Aperol', estimatedVolumeMl: 60, abvPercent: 11, mixerCalories: 46 },
      { name: 'Club Soda', estimatedVolumeMl: 10, abvPercent: 0, mixerCalories: 0 },
    ],
    aliases: 'spritz aperol prosecco',
  },
  {
    id: 'seed-moscow-mule',
    name: 'Moscow Mule',
    category: 'cocktail',
    defaultVolumeMl: 180,
    defaultAbvPercent: 10.0,
    mixerCaloriesPerServing: 58,
    servingPresets: [
      { label: 'Mug', volumeMl: 180 },
      { label: 'Tall', volumeMl: 240 },
    ],
    ingredients: [
      { name: 'Vodka', estimatedVolumeMl: 45, abvPercent: 40, mixerCalories: 0 },
      { name: 'Ginger Beer & Lime', estimatedVolumeMl: 135, abvPercent: 0, mixerCalories: 58 },
    ],
    aliases: 'vodka ginger beer lime',
  },
  {
    id: 'seed-daiquiri',
    name: 'Daiquiri',
    category: 'cocktail',
    defaultVolumeMl: 100,
    defaultAbvPercent: 20.0,
    mixerCaloriesPerServing: 42,
    servingPresets: [
      { label: 'Coupe', volumeMl: 100 },
      { label: 'Large', volumeMl: 130 },
    ],
    ingredients: [
      { name: 'White Rum', estimatedVolumeMl: 50, abvPercent: 40, mixerCalories: 0 },
      { name: 'Lime & Simple Syrup', estimatedVolumeMl: 50, abvPercent: 0, mixerCalories: 42 },
    ],
    aliases: 'rum lime classic',
  },
  {
    id: 'seed-manhattan',
    name: 'Manhattan',
    category: 'cocktail',
    defaultVolumeMl: 90,
    defaultAbvPercent: 28.0,
    mixerCaloriesPerServing: 38,
    servingPresets: [
      { label: 'Coupe', volumeMl: 90 },
      { label: 'Large', volumeMl: 120 },
    ],
    ingredients: [
      { name: 'Rye / Bourbon', estimatedVolumeMl: 60, abvPercent: 40, mixerCalories: 0 },
      { name: 'Sweet Vermouth & Bitters', estimatedVolumeMl: 30, abvPercent: 16, mixerCalories: 38 },
    ],
    aliases: 'rye vermouth bitters',
  },
];

export const CATEGORY_LABELS: Record<DrinkCategory, string> = {
  spirit: 'Spirits',
  beer: 'Beer & Cider',
  wine: 'Wine',
  cocktail: 'Cocktails',
};

export const CATEGORY_SHORT: Record<DrinkCategory, string> = {
  spirit: 'Spirit',
  beer: 'Beer',
  wine: 'Wine',
  cocktail: 'Cocktail',
};
