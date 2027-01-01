import type { IngredientGroup } from "./diets";
import { canonicalUnit } from "./format";

// Pure helpers that turn recipes into one combined ingredient list. Must not
// import `astro:content` at runtime.

/** The parts of a recipe that determine what has to be bought for it. */
export interface ShoppingRecipe {
  title: string;
  serves?: number | undefined;
  ingredient_groups: IngredientGroup[];
  depends_on: { id: string }[];
}

export interface RecipeRequest {
  id: string;
  /** Scales the recipe; its quantities are used as written when omitted. */
  servings?: number | undefined;
}

export interface CombinedIngredient {
  id: string;
  /** One total per unit. A missing unit means a plain count. */
  quantities: { quantity: number; unit?: string }[];
  /** Whether some recipe lists it with no quantity ("to taste"). */
  hasUnquantified: boolean;
  notes: string[];
  /** The ids of the recipes that list it, sub-recipes included. */
  usedIn: string[];
}

export interface IncludedRecipe {
  id: string;
  title: string;
  serves?: number | undefined;
  /** What the quantities as written were multiplied by. */
  factor: number;
  /** The requested recipe that brought this one in, if it is a sub-recipe. */
  subRecipeOf?: string;
}

export interface CombinedIngredients {
  recipes: IncludedRecipe[];
  ingredients: CombinedIngredient[];
  warnings: string[];
}

/** Collects a recipe and its sub-recipes, recursively, each of them once. */
function collectRecipeIds(id: string, recipes: Map<string, ShoppingRecipe>, seen = new Set<string>()): Set<string> {
  if (!seen.has(id)) {
    seen.add(id);
    for (const dependency of recipes.get(id)?.depends_on ?? []) {
      collectRecipeIds(dependency.id, recipes, seen);
    }
  }

  return seen;
}

// Hides floating-point noise (0.1 + 0.2) without losing thirds of a clove.
function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Combines the ingredients of the requested recipes and their sub-recipes into
 * one entry per ingredient, summing quantities that share a unit. A recipe's
 * scaling factor also applies to its sub-recipes, and a sub-recipe shared by
 * two requested recipes counts for both. Every requested id must exist.
 */
export function combineIngredients(
  requests: RecipeRequest[],
  recipes: Map<string, ShoppingRecipe>
): CombinedIngredients {
  const included: IncludedRecipe[] = [];
  const warnings: string[] = [];
  const combined = new Map<
    string,
    { totals: Map<string | undefined, number>; hasUnquantified: boolean; notes: Set<string>; usedIn: Set<string> }
  >();

  for (const { id: requestedId, servings } of requests) {
    const requested = recipes.get(requestedId);
    if (!requested) {
      throw new Error(`Unknown recipe: ${requestedId}`);
    }

    if (servings !== undefined && !requested.serves) {
      warnings.push(`${requestedId} doesn't say how many it serves, so its quantities are as written, not scaled.`);
    }

    const factor = servings !== undefined && requested.serves ? servings / requested.serves : 1;
    let hasIngredients = false;

    for (const id of collectRecipeIds(requestedId, recipes)) {
      const recipe = recipes.get(id);
      if (!recipe) {
        warnings.push(`${requestedId} uses ${id}, which isn't published, so its ingredients are missing.`);
        continue;
      }

      // Nothing records how much of a sub-recipe a dish needs, so flag the
      // mismatch rather than guess: a sauce for 8 may be meant to have leftovers.
      if (requested.serves && recipe.serves && requested.serves !== recipe.serves) {
        warnings.push(
          `${requestedId} serves ${requested.serves} but its sub-recipe ${id} serves ${recipe.serves}, so the amounts from ${id} may be off.`
        );
      }

      included.push({
        id,
        title: recipe.title,
        serves: recipe.serves,
        factor: round(factor),
        ...(id !== requestedId && { subRecipeOf: requestedId }),
      });

      for (const ingredient of recipe.ingredient_groups.flatMap((group) => group.ingredients)) {
        hasIngredients = true;

        const entry = combined.get(ingredient.id.id) ?? {
          totals: new Map(),
          hasUnquantified: false,
          notes: new Set(),
          usedIn: new Set(),
        };
        combined.set(ingredient.id.id, entry);
        entry.usedIn.add(id);

        if (ingredient.note) {
          entry.notes.add(ingredient.note);
        }

        if (ingredient.quantity === undefined) {
          entry.hasUnquantified = true;
        } else {
          const unit = canonicalUnit(ingredient.unit);
          entry.totals.set(unit, (entry.totals.get(unit) ?? 0) + ingredient.quantity * factor);
        }
      }
    }

    if (!hasIngredients) {
      warnings.push(`${requestedId} has no ingredients listed.`);
    }
  }

  return {
    recipes: included,
    ingredients: [...combined].map(([id, { totals, hasUnquantified, notes, usedIn }]) => ({
      id,
      quantities: [...totals].map(([unit, quantity]) => ({ quantity: round(quantity), ...(unit && { unit }) })),
      hasUnquantified,
      notes: [...notes],
      usedIn: [...usedIn],
    })),
    warnings,
  };
}
