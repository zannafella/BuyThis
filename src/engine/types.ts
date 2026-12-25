export type Meal = 'breakfast' | 'lunch' | 'dinner';
export type Aisle = 'produce' | 'meat' | 'dairy' | 'bakery' | 'pantry' | 'frozen' | 'household' | 'other';
export type UnitSystem = 'us' | 'metric';

export interface Pack {
  label: string;
  /** How much is in the pack, in the ingredient's base unit. */
  qty: number;
  /** Rough US store price in dollars. */
  price: number;
  /** Sold loose (by weight or by the piece), so you can buy a part of `qty`. */
  loose?: boolean;
}

export interface Ingredient {
  id: string;
  name: string;
  aisle: Aisle;
  /** Everything is merged in this unit. */
  baseUnit: string;
  /** Base units per 1 of another unit, for conversions that need to know the food (1 cup diced onion = 1 onion). */
  conv?: Record<string, number>;
  kcalPerUnit: number;
  buyAs: Pack[];
  /** Usually already in the kitchen; offered in the pantry checklist. */
  staple?: boolean;
  /** Pre-ticked in the pantry checklist. */
  stapleDefault?: boolean;
  /** false = the same amount no matter how many servings (bay leaves, foil). */
  scales?: boolean;
  /** "To taste": never given a quantity. */
  toTaste?: boolean;
  /** Foil, parchment, skewers. */
  consumable?: boolean;
  /** Not vegetarian. */
  animal?: 'meat' | 'fish';
}

export interface Gear {
  id: string;
  name: string;
  /** Pre-ticked in the My Kitchen checklist. */
  common?: boolean;
}

export interface RecipeIngredient {
  id: string;
  qty: number;
  unit: string;
  note?: string;
}

export interface Advance {
  type: 'thaw' | 'marinate' | 'prep';
  text: string;
  hoursBefore: number;
}

/** In the order they are listed. */
export const CUISINES = [
  'american', 'southern', 'mexican', 'latin-american', 'caribbean', 'italian', 'french', 'european', 'mediterranean', 'middle-eastern', 'african',
  'indian', 'chinese', 'japanese', 'korean', 'vietnamese', 'thai', 'filipino', 'mystery',
] as const;
export type Cuisine = (typeof CUISINES)[number];
/** So searching "asian" still finds them. */
export const ASIAN: Cuisine[] = ['chinese', 'japanese', 'korean', 'vietnamese', 'thai', 'filipino', 'indian'];

export interface Recipe {
  id: string;
  name: string;
  meals: Meal[];
  servings: number;
  /** null = Bloop. */
  prepMinutes: number | null;
  cookMinutes: number | null;
  caloriesPerServing: number;
  cuisine: Cuisine;
  tags: string[];
  hue: number;
  glyph: string;
  sourceUrl: string | null;
  gear: { id: string; optional?: boolean }[];
  ingredients: RecipeIngredient[];
  advance: Advance[];
  steps: string[];
  /** Not a real recipe. Gets a badge, and Pick for Me leaves it alone unless you allow it. */
  joke?: true;
}

/** What a day's meal is. A missing slot is NIP: Nothing In Particular. */
export type Slot =
  | { kind: 'recipe'; id: string; servings?: number }
  | { kind: 'out' }
  | { kind: 'leftovers' };

export type DayPlan = Partial<Record<Meal, Slot>>;
/** Keyed by local date, YYYY-MM-DD. */
export type Plan = Record<string, DayPlan>;

export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner'];
export const MEAL_LABEL: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };
