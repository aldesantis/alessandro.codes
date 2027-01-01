import { McpServer, createMcpHandler, type CallToolResult } from "@modelcontextprotocol/server";
import { SkillsExtension, memorySkillFiles } from "@modelcontextprotocol/server/ext/skills";
import { getCollection, type CollectionEntry } from "astro:content";
import { z } from "astro/zod";

import cuisines from "@components/content/recipes/cuisines.json";
import statuses from "@components/content/recipes/statuses.json";
import types from "@components/content/recipes/types.json";
import { buildUrl } from "src/garden";
import { DIETS, deriveDiets, getIngredientDietMap, getRecipeIngredientGroupsMap } from "src/lib/recipes/diets";
import { getIngredientNameMap, prettifyId } from "src/lib/recipes/ingredients";
import { combineIngredients } from "src/lib/recipes/shopping";

// Inlined at build time: the server function can't read the source tree.
import makeShoppingList from "./skills/make-shopping-list/SKILL.md?raw";

type Recipe = CollectionEntry<"recipes">;

const SITE_URL = "https://alessandro.codes";

const skills = await SkillsExtension.load(memorySkillFiles({ "make-shopping-list/SKILL.md": makeShoppingList }), {
  strict: true,
});

const keysOf = <T extends object>(object: T) => Object.keys(object) as [keyof T & string, ...(keyof T & string)[]];

const json = (value: unknown): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
});

const unknownRecipes = (ids: string[]): CallToolResult => ({
  isError: true,
  content: [
    {
      type: "text",
      text: `No published recipe with id: ${ids.join(", ")}. Use search_recipes to find the right id.`,
    },
  ],
});

const recipeUrl = (id: string) => `${SITE_URL}${buildUrl({ type: "recipes", slug: id })}`;

const recipeId = z.string().describe("Recipe id, as returned by search_recipes, e.g. spaghetti-cacio-e-pepe");

/** Lowercases and strips accents, so "spatzle" finds "Spätzle". */
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Turns a recipe's MDX source back into plain Markdown. */
const toMarkdown = (body: string) =>
  body
    .replace(
      /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
      (_, slug: string, label?: string) => `[${label ?? slug}](${recipeUrl(slug)})`
    )
    .replace(/\\([<{}])/g, "$1")
    .trim();

async function getDiets(): Promise<(recipe: Recipe) => string[]> {
  const [dietMap, recipeMap] = await Promise.all([getIngredientDietMap(), getRecipeIngredientGroupsMap()]);
  return (recipe) => deriveDiets(recipe.data, dietMap, recipeMap);
}

function createServer(): McpServer {
  const server = new McpServer(
    { name: "alessandro-recipes", title: "Alessandro's recipes", version: "1.0.0" },
    {
      extensions: [skills],
      instructions:
        "The recipes Alessandro Desantis publishes on alessandro.codes. Find ids with search_recipes, read one with get_recipe, and total what to buy with get_ingredients. For a shopping list, follow the make-shopping-list skill; if it isn't among your skills, read skill://make-shopping-list/SKILL.md.",
    }
  );

  const annotations = { readOnlyHint: true, openWorldHint: false };

  server.registerTool(
    "search_recipes",
    {
      title: "Search recipes",
      description: "Finds recipes by text and filters. Filters combine, and with none it lists every recipe.",
      annotations,
      inputSchema: z.object({
        query: z
          .string()
          .optional()
          .describe("Words to look for in the title and ingredient names, in English. Every word must match."),
        type: z.enum(keysOf(types)).optional(),
        cuisine: z.enum(keysOf(cuisines)).optional(),
        diet: z.enum(DIETS).optional(),
        status: z
          .enum(keysOf(statuses))
          .optional()
          .describe("How proven it is: untested (not cooked yet), tweaking (still adjusting) or staple (final)"),
      }),
    },
    async ({ query, type, cuisine, diet, status }) => {
      const [recipes, names, dietsOf] = await Promise.all([
        getCollection("recipes"),
        getIngredientNameMap(),
        getDiets(),
      ]);
      const words = normalize(query ?? "")
        .split(/\s+/)
        .filter(Boolean);

      const matches = recipes.filter((recipe) => {
        const { data } = recipe;
        const ingredients = data.ingredient_groups.flatMap((group) => group.ingredients.map(({ id }) => id.id));
        const text = normalize([data.title, ...ingredients.map((id) => names.get(id) ?? prettifyId(id))].join("\n"));

        return (
          (!type || data.type === type) &&
          (!cuisine || data.cuisine === cuisine) &&
          (!status || data.status === status) &&
          (!diet || dietsOf(recipe).includes(diet)) &&
          words.every((word) => text.includes(word))
        );
      });

      return json({
        count: matches.length,
        recipes: matches
          .sort((a, b) => a.data.title.localeCompare(b.data.title))
          .map(({ id, data }) => ({ id, title: data.title, serves: data.serves, url: recipeUrl(id) })),
      });
    }
  );

  server.registerTool(
    "get_recipe",
    {
      title: "Get recipe",
      description:
        "Reads one recipe: its details, its own ingredients and its steps. Ingredients of the recipes in sub_recipes are not included; get_ingredients adds them up.",
      annotations,
      inputSchema: z.object({ id: recipeId }),
    },
    async ({ id }) => {
      const [recipes, names, dietsOf] = await Promise.all([
        getCollection("recipes"),
        getIngredientNameMap(),
        getDiets(),
      ]);
      const recipe = recipes.find((candidate) => candidate.id === id);
      if (!recipe) {
        return unknownRecipes([id]);
      }

      const { data, body } = recipe;

      return json({
        id,
        title: data.title,
        url: recipeUrl(id),
        status: data.status,
        type: data.type,
        cuisine: data.cuisine,
        diets: dietsOf(recipe),
        serves: data.serves,
        ingredient_groups: data.ingredient_groups.map(({ group, ingredients }) => ({
          group,
          ingredients: ingredients.map((ingredient) => ({
            id: ingredient.id.id,
            name: names.get(ingredient.id.id) ?? prettifyId(ingredient.id.id),
            quantity: ingredient.quantity,
            unit: ingredient.unit,
            note: ingredient.note,
          })),
        })),
        sub_recipes: data.depends_on.map((dependency) => dependency.id),
        method: toMarkdown(body ?? ""),
      });
    }
  );

  server.registerTool(
    "get_ingredients",
    {
      title: "Get combined ingredients",
      description:
        "Totals the ingredients of one or more recipes, sub-recipes included, with one entry per ingredient. Quantities are summed per unit, so an ingredient measured in two units has two quantities.",
      annotations,
      inputSchema: z.object({
        recipes: z
          .array(
            z.object({
              id: recipeId,
              servings: z
                .number()
                .positive()
                .max(1000)
                .optional()
                .describe("Scales the recipe and its sub-recipes. Leave out to use quantities as written."),
            })
          )
          .min(1)
          .max(50),
      }),
    },
    async ({ recipes: requests }) => {
      const [recipes, ingredients] = await Promise.all([getCollection("recipes"), getCollection("ingredients")]);
      const recipeMap = new Map(recipes.map(({ id, data }) => [id, data]));
      const glossary = new Map(ingredients.map(({ id, data }) => [id, data]));

      const unknown = requests.map(({ id }) => id).filter((id) => !recipeMap.has(id));
      if (unknown.length > 0) {
        return unknownRecipes(unknown);
      }

      const combined = combineIngredients(requests, recipeMap);

      return json({
        recipes: combined.recipes.map(({ subRecipeOf, ...recipe }) => ({ ...recipe, sub_recipe_of: subRecipeOf })),
        ingredients: combined.ingredients.map(({ id, quantities, hasUnquantified, notes, usedIn }) => ({
          id,
          name: glossary.get(id)?.title ?? prettifyId(id),
          category: glossary.get(id)?.category ?? "other",
          quantities,
          also_without_quantity: hasUnquantified,
          notes,
          used_in: usedIn,
        })),
        warnings: combined.warnings,
      });
    }
  );

  return server;
}

/** Stateless: each request gets its own server, so any function instance can answer it. */
export const handler = createMcpHandler(createServer);
