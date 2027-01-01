---
argument-hint: <recipe>[, <recipe>…] [for <N> servings]
description: "Turns one or more of Alessandro's recipes into a single shopping list in Italian, as Markdown checklists grouped by supermarket aisle. Use when the user asks for a shopping list, grocery list, or ingredient list for recipes or a menu: 'shopping list for X', 'ingredient list for these recipes', 'lista della spesa'. Filling a Carrefour cart is the prepare-groceries skill's job."
name: make-shopping-list
---

# Make shopping list

Turn one or more recipes into a single shopping list in Italian: Markdown checklists, one per supermarket aisle. The recipes come from the tools of the MCP server that serves this skill.

## Step 1: Collect the ingredients

Find each recipe's id with `search_recipes`. Recipe titles and ingredient names are in English, so translate the name of a dish if it finds nothing.

Call `get_ingredients` once with every recipe. It follows sub-recipes, scales, and sums quantities that share a unit. Pass `servings` only when the user gives a number of servings; otherwise quantities stay as written. Mention anything in `warnings` that changes the list.

Call `get_recipe` for each entry in the result's `recipes`, sub-recipes included, and read its `method` for ingredients used beyond the listed amount.

Drafts aren't published, so a recipe can be missing from the server or have no ingredients. Use the standard version of the dish for four people, and say in the reply that those quantities are yours and not from Alessandro's recipes.

## Step 2: Merge and translate

- One line per ingredient `id`. Join quantities in different units (“150 g + 1 noce”).
- Leave out `water`.
- Name each item the way an Italian supermarket shelf does, not by literal translation: `all-purpose-flour` → Farina 00, `cream-cheese` → Formaggio spalmabile. Keep a brand from `notes` in parentheses.
- Write units in Italian (g, ml, fette, foglie, spicchi; counts bare). 5 ml → 1 cucchiaino, 15 ml → 1 cucchiaio, no quantity → q.b. When `also_without_quantity` is true next to a quantity, add “+ q.b.” Add “più …” when a step uses some beyond the listed amount (flour for dredging, oil for brushing).

## Step 3: Group by aisle

Place each ingredient by its `category`. Use these headings in this order and leave out empty aisles.

| Aisle                   | Categories and items                                                   |
| ----------------------- | ---------------------------------------------------------------------- |
| Macelleria              | meat, poultry                                                          |
| Salumi                  | cured meats (prosciutto, speck, guanciale, mortadella)                 |
| Pescheria               | seafood                                                                |
| Ortofrutta              | produce, fruit, fresh herbs                                            |
| Frigo e latticini       | dairy, egg, fresh yeast                                                |
| Panetteria              | bread                                                                  |
| Pasta e riso            | pasta, rice, other dry grains                                          |
| Farine e zucchero       | flour, sweetener, dry yeast, baking powder                             |
| Biscotti e dolci        | biscuits, chocolate, sweet spreads                                     |
| Frutta secca            | nut-seed                                                               |
| Legumi e scatolame      | legume, canned tomatoes, canned fish                                   |
| Olio, sale e condimenti | fat-oil (butter goes to the fridge), condiment, dried herb-spice, salt |
| Surgelati               | frozen                                                                 |
| Vini                    | wine                                                                   |
| Bevande                 | other beverage                                                         |

## Step 4: Write the list

A sensible default: one line of intro in English stating any assumptions (quantities not from the recipes, scaling), then the list itself inside a single ` ```markdown ` code block, one heading per aisle. The fence lets the user copy only the list with `/copy`, so keep the intro and closing notes outside it:

````markdown
```markdown
### Frigo e latticini
- [ ] Burro – 150 g
- [ ] Formaggio spalmabile (Philadelphia) – 500 g

### Farine e zucchero
- [ ] Farina 00 – 500 g
```
````

After the block, end with any gap you noticed, such as a recipe that covers only part of the dish (bao dough with no filling).

Before replying, check that every ingredient `id` in the `get_ingredients` result, except water, is on exactly one line.
