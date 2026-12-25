import ingredients from '../data/ingredients.json' with { type: 'json' };
import gear from '../data/gear.json' with { type: 'json' };
import recipes from '../data/recipes.json' with { type: 'json' };
import type { Aisle, Gear, Ingredient, Recipe } from './types.ts';

export const INGREDIENTS = ingredients as unknown as Ingredient[];
export const GEAR = gear as Gear[];
export const RECIPES = recipes as unknown as Recipe[];

const index = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
const ingById = index(INGREDIENTS);
const gearById = index(GEAR);
const recipeById = index(RECIPES);

function need<T>(map: Map<string, T>, id: string, what: string): T {
  const x = map.get(id);
  if (!x) throw new Error(`Unknown ${what}: ${id}`);
  return x;
}
export const ingredient = (id: string) => need(ingById, id, 'ingredient');
export const gearItem = (id: string) => need(gearById, id, 'gear');
export const recipe = (id: string) => need(recipeById, id, 'recipe');
export const hasRecipe = (id: string) => recipeById.has(id);

export const AISLES: { id: Aisle; name: string }[] = [
  { id: 'produce', name: 'Produce' },
  { id: 'meat', name: 'Meat & seafood' },
  { id: 'dairy', name: 'Dairy & eggs' },
  { id: 'bakery', name: 'Bakery' },
  { id: 'pantry', name: 'Pantry' },
  { id: 'frozen', name: 'Frozen' },
  { id: 'household', name: 'Household' },
  { id: 'other', name: 'Other' },
];
