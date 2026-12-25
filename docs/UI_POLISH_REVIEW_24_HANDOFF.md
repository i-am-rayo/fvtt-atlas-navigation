# Road types, twenty-fourth review: Edit Terrain crash, 2x2 grid, preview, journey breakdown

Source: PO live test on 2026-12-08 of the build from handoff 23 (candidate 0.3.13-rc.3.192 reported by Codex; the PO must state the build they tested). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_23_HANDOFF.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). Nothing here is PO accepted until verified live. Break points (handoff 21) stay on hold.

Commit groups in this order, CI between groups: (1) item 1; (2) item 2; (3) item 3; (4) item 4.

## 1. Edit Terrain crashes (blocker)

Clicking Edit Terrain throws in the browser console: `snapshot.color?.toUpperCase is not a function` (from `foundry.mjs` `#fetch`).

Likely cause, to be confirmed: in Foundry v14 a Region's `color` is a `Color` object (a Number subclass), not a string, so string methods fail. The tests probably used string colours, which is why CI passed.

- Reproduce with a Region whose `color` is a real Foundry `Color`, find the exact line, and state the cause in the PR.
- Add ONE helper that turns a Region colour (Color object, number, string or null) into an uppercase `#RRGGBB` string or null, and use it everywhere a native Region colour is read or compared: Edit Terrain, the Terrain list rows, the colour sync (`applyGeneratedRegionPresetColor` and the legacy colour comparison in the Handoff 23 Save Terrain path (superseded by Handoff 25: Save always applies the selected Road type colour)), previews and snapshots. Search the code for every `.color` access on a Region and list them in the PR.
- Make the test fixtures use a Color-like object (a Number subclass whose string form is the hex colour) as well as plain strings, so this class of bug fails in CI.
- Check the rest of the Edit Terrain path against real Foundry objects for similar mismatches (Color, collections, `shapes` as documents, `behaviors` as an EmbeddedCollection) and fix any you find.
- The PO verifies live: Edit Terrain opens, shows the current values, saves a changed name, radius or reach, Road type and costs, and a reload keeps them.

## 2. Cost grid: 2x2, not one column (PO correction, supersedes handoff 23 item 1)

The PO meant two columns and two rows: Walk | Fly on the first row, Swim | Burrow on the second. Use that in all three places that share the component (Road type editor, Road Details, Terrain window, including Edit Terrain).

- Each cell is half of the section width. In each cell: the caption above, then the slider taking all the remaining width of the cell with the number box at a fixed width on the right of the slider. The sliders must not stay short in the left part of their cell.
- Below a narrow width (about 480 px) the two columns stack into one column.
- With more or fewer than four actions, keep two columns and let rows wrap.
- Keep the root-cause work from handoff 23 (Foundry's own layout rules loaded in the Chromium fixture) and assert rendered geometry in all three places: two columns, each slider at least 60 percent of its cell width, fixed number box, no horizontal overflow, and the stacked layout at narrow width. Report measured values.

## 3. Terrain preview must be easy to see (PO feedback)

The live preview on the canvas is hard to see: a pale tint that blends with the map.

- Fill: the Road type's terrain colour at about 35 to 45 percent opacity.
- Border: a solid border of about 3 screen pixels, constant width at any zoom, in a lightened version of the terrain colour, with a thin dark outline under it so it stays visible on both light and dark maps.
- Make low-contrast colours (greys, greens on green maps) clearly visible with the same rule; do not change the colour of the saved Region.
- Keep it transient, GM only, cleared as specified in handoff 23 item 4.
- Attach screenshots of the preview on a light area and on a dark area of the map, for Around Map Marker and Along road, and give the fill and border values used.

## 4. Journey breakdown: base time plus extra (PO feedback, supersedes handoff 23 item 6 wording)

The PO does not see the extra time. Example from the live Directions tab: Trail steps run about 20 min per mile, while "Mountain — Natural path" shows 5.6 mi in 2h 48m (30 min per mile), so a cost is applied but no breakdown line appears. First find out why (older build, the line not rendered, or a path that skips it) and state it in the PR.

Presentation, GM friendly, base first and then the extra:

- Keep the step's total time on its main line (`5.6 mi · 2h 48m`).
- Add one muted line below it that shows the base and each extra: `2h 00m + 48m Natural path (×1.40)`. Several sources are added on the same line: `2h 00m + 48m Natural path (×1.40) + 20m Northern Bridge (×2.00)`. A faster source uses a minus: `2h 00m − 20m Paved road (×0.80)`. Custom Road costs are labelled `custom cost on this Road (×1.25)`.
- The base is the same distance at the same pace at ×1.00. The base plus all extras must equal the step total; add a test, and a worked example: base 1h 00m with ×1.25 is `1h 00m + 15m ...` (1h 15m total). Use the existing time format of the Directions tab.
- The Directions header total reads `8h 12m (+2h 05m from terrain costs)`, omitting the brackets when zero.
- The Journey Journal entry for a newly written Journey uses the same line format, captured at that moment (no recalculation of approved or committed Journeys); older entries stay unchanged.
- Players see only labels they can already see; a Terrain hidden from players appears as "terrain".
- Render the breakdown for a route that has all three source kinds (Road type, custom Road cost, Terrain) in the Chromium fixture and attach the screenshot.

## Process

For every geometry, colour and style claim give measured values, not only "looked correct". Screenshots to attach and inspect: the three cost grids in 2x2 and the narrow stacked view; Edit Terrain opened on a Terrain with a Color object (no console error); the preview on light and dark map areas; the Directions tab with the breakdown lines and header total; a Journey Journal entry with the breakdown. Say which you could not inspect.

No new `!important`, no inline layout styles; stored field names unchanged; never change existing native Region shapes, colours, Levels or Behaviors except through the explicit Save Terrain in edit mode; bump the version for each build; if CI fails, fix and rerun before reporting. The PO verifies live: Edit Terrain, the grid layout, the preview visibility and the breakdown lines against a real journey.

## Tests

- Region colour helper with Color objects, numbers, strings and null; every Region colour read or compare uses it; Edit Terrain opens and saves with a Color-valued Region.
- 2x2 geometry in the three places, narrow stacking, no overflow.
- Preview style values (fill opacity, border width and colours) and that the saved Region colour is not affected.
- Breakdown: base plus extras equal the total; plus and minus; custom Road cost label; multiple sources on one line; header total; player-safe labels; Journal text for new Journeys; older entries and approved Journeys unchanged.
