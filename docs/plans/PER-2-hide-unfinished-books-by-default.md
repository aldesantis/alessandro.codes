---
spec: https://linear.app/collective-leap/issue/PER-2/hide-unfinished-books-by-default
status: approved
---

# Hide unfinished books by default

## Approach

Two mechanisms, one for each kind of list:

- **Home page, `/garden` and topic pages** leave unfinished books out with no way to show them. A new filter, `finishedBooks`, has no UI. It drops unfinished books and keeps every other collection. It is registered in the zendo config like the other filters, and these pages pass `finishedBooks: true` in their `searchParams`. The `content-grid` controller copies `searchParams` into every filtered search, so the rule still holds after a visitor picks a Type or Topic.
- **`/books`** shows finished books by default, and the Status filter can bring the rest back. `ContentGrid` gets an optional `defaultFilters` prop, and `/books` passes `{ readingStatus: ["read", "distilled"] }`. The server renders the default view as the first page, so there is no flash or extra request on load. It still sends the full list, which sets the order of results and backs the "All" choice. The controller treats the default selection as the starting state:
  - A URL with no `readingStatus` shows the default.
  - Choosing "All", or unticking every status, writes `?readingStatus=all` and lists every book.
  - Any other selection is written as before, for example `?readingStatus=read,to-read`.
  - "Clear filters" resets each filter to its default.

"Finished" reuses `isFinished()` from `src/lib/books.ts`, which matches the glossary: Read or Distilled.

Options not taken:

- Filtering unfinished books out of the `books` collection itself (in `garden.ts` or the content config). That would break book pages, their card routes and search, all of which the spec keeps.
- Passing `readingStatus: ["read", "distilled"]` on the garden, home page and topic pages instead of a new filter. The `readingStatus` filter drops every entry that isn't a book, so essays, notes and talks would vanish.
- Making `/books` default only on the client, where the controller would search on connect. Every visit would then load the full list first, swap to the finished books after a request, and fail with no JS.

## Files

- `src/lib/filters/finishedBooks.ts` (new): a `FilterConfig` with id `finishedBooks` and no `ui`. Its `entryFilterFn` returns every entry unchanged unless the value is `true`. When it is `true`, it drops each entry where `entry.collection === "books" && !isFinished(entry.data.status)`.
- `src/lib/filters/index.ts`: export `finishedBooksFilter`.
- `zendo.config.ts`: add `finishedBooksFilter()` to `filters`, so the search action applies it when the param is present.
- `src/pages/index.astro`: the Books section's grid passes `searchParams={{ collections: ["books"], finishedBooks: true, limit: 6 }}`.
- `src/pages/garden/index.astro`: add `finishedBooks: true` to `searchParams`.
- `src/pages/topics/[id].astro`: add `finishedBooks: true` to `searchParams`.
- `src/pages/books/index.astro`: pass `defaultFilters={{ readingStatus: ["read", "distilled"] }}` to `ContentGrid`.
- `src/components/content/grid/ContentGrid.astro`:
  - Add the `defaultFilters?: Record<string, string[]>` prop. A default only applies to a filter that ends up with UI.
  - When there are defaults, run a second `actions.search` with the unlimited params plus the defaults. Keep the full list (`entries`) and compute the default view (`defaultEntries`) as the subset of `entries` it matched, in the same order.
  - `firstPage` and `remaining` come from the default view. The filter options still come from the full list, so To read, Reading and Abandoned stay on offer.
  - The initial `filters` value is each UI filter's default, or `["all"]`.
  - New data values: `defaults` (the default selection per category) and `default-items` (the default view's keys).
- `src/controllers/content-grid.ts`:
  - New values: `defaults` (Object) and `defaultItems` (Array).
  - Add a helper, `isDefaultSelection()`, that compares `filtersValue` to the defaults, counting a missing default as `["all"]`. It replaces `hasActiveFilters()` wherever that decides whether to search.
  - `connect`: when the selection is the default, page through `defaultItemsValue` without searching. Otherwise, run a search.
  - `readFiltersFromUrl`: accept `all` as a known value.
  - `writeFiltersToUrl`: delete the param when the selection equals the category's default. Write `all` when the selection is "all" but the default isn't. Otherwise write the selection.
  - `clearFilters`: reset to the defaults instead of to `["all"]`.
  - `performSearch`: when every category is "all", use `itemsValue`. When the selection is the default, use `defaultItemsValue`. Otherwise, use `searchFiltered()`.
  - On pages with no `defaultFilters`, the defaults are empty, so everything behaves as it does today.

Unchanged, on purpose: book pages (their "Books" link already goes to `/books`, which now opens on the default), `/card/books/*` (cards are needed for every book, because `/books` can still show unfinished ones), the command palette (it searches with `{ name }` only), the Status filter's options and legend, and the sidebar's "Links to / Linked from" lists.

## Order of work

- [ ] Add `defaultFilters` to `ContentGrid` and the `content-grid` controller, and pass the default from `/books`. Done when, in `npm run dev`:
  - `/books` opens with the Status filter showing Read and Distilled selected and only finished cards.
  - Ticking To read adds To read books, and the URL shows `?readingStatus=read,distilled,to-read`.
  - Choosing "All" lists every book and writes `?readingStatus=all`, and reloading that URL keeps it.
  - `/books` with no params shows the default again.
  - `/recipes` and `/notes` behave exactly as before, with no params written on load.
- [ ] Add the `finishedBooks` filter and pass it from the home page, `/garden` and topic pages. Done when the home page's Books section shows 6 finished books, the most recently finished first. `/garden`, with and without Type set to "Books", shows no unfinished book, and so does a topic page that has To read books.
- [ ] Run the full checks: `npx prettier --check .`, `npx eslint .`, `npx astro check`, `npx astro build`. Done when all four pass.

## Risks

- **The `/books` URL and selection logic is the riskiest step.** Watch for these signs of it going wrong:
  - Another grid starts writing a param on load, or stops restoring a deep link such as `/topics?topics=strategy`.
  - `/books` flashes the full list before the default.
  - "All" can't be reached, or doesn't survive a reload.

  Check `/recipes`, `/notes` and `/garden` deep links after the change.
- **Build time:** `/books` now runs two searches when it builds, and the filter only checks each entry's status. The extra cost should be small; compare `astro build` time before and after.
- **Empty topic lists:** a topic whose only related entries are unfinished books would show "Nothing here yet". The spec accepts the existing empty state, and no topic is in that case today.

## Tests

The repo has no test runner, and this plan doesn't add one. The checks are type checking, the build, and the spec's How to Check steps run by hand against `npm run dev` or the Vercel preview.

| Spec requirement | Check |
| --- | --- |
| `/books` defaults to finished books | How to Check 1. Also: the built `books/index.html` has `data-content-grid-filters-value` with `"readingStatus":["read","distilled"]`. |
| Status filter brings unfinished books back; URL selection honored | How to Check 2, including opening `/books?readingStatus=to-read`, `/books?readingStatus=all` and `/books` in fresh tabs. |
| Home page shows the 6 most recent finished books | How to Check 3. |
| `/garden` and topic pages never show unfinished books | How to Check 4, including Type set to "Books" on both pages. |
| Unfinished book pages still load | How to Check 5. |
| Search still finds unfinished books | How to Check 6. |
| No regression elsewhere | `npx astro check` and `npx astro build` pass. Filter deep links on `/recipes` and `/notes` still work. |
