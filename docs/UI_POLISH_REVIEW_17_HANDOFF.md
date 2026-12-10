# Road types, seventeenth review: follow-up to Stage 2 Phase A, and Phase B

Source: PO live test on 2026-12-05 of 0.3.13-rc.3.119 on the PO's World. **The PO ran the migration on the real data and it succeeded.** Phase B is authorized. Work on `feat/road-types-stage2` (draft PR #558). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_16_HANDOFF.md`, `docs/ROAD_TYPES_STAGE2_REFERENCE_INVENTORY.md`, then this file; this file wins. Nothing here is PO accepted until verified live in Foundry.

## 1. Road Details layout (annotations 1, 6)

- **Road identity:** Name, then the Category toggle, then (Land only) the **Environment** select directly below the Category toggle.
- **Movement cost:** Land shows the **Road type** select (tiers, Open terrain to Paved road); Water and Air show the **Calm | Turbulent | Rough** toggle in its place. Then the 2×2 cost grid, the hint line and the edit button, as before.
- The terrain colour dot moves to the **right** of the Road type select (same row, after the select). For Water and Air, the dot sits to the right of the toggle row, or on the line under it; keep it the same size (16 px) and in one place for all categories.
- Keep all stored values: the category, the environment and the toggles select a preset id; nothing else is stored.

## 2. "Edit {type} for all Roads…" does not work (annotation 2)

The PO clicked "Edit Plains — Trail for all Roads…" and nothing useful happened, and it is not clear what settings it would change.

- Reproduce live in the browser as GM, find why it fails (likely the target type id, the category tab or the editor call after the Stage 2 taxonomy change), fix it, and say in the PR what was wrong.
- It opens the World Road Types window in the **Terrain view** on the right category, with that type's editor open.
- The editor dialog title says what it changes: "{type}: Travel and terrain colour", plus one line "Used by N Roads in this World" (count what you can read; say "at least N" when some Scenes are not readable). Map look is not part of the type any more (item 3).
- Tooltip text: "Opens {type} in Road Types. Costs and terrain colour apply to every Road that uses it."
- Test: clicking it as GM opens that type's editor for Land, Water and Air types; it is hidden for non-GMs.

## 3. The Road's appearance is independent of the Road type (annotations 3, 4, 5)

PO: changing the category, the Road type or the Environment must not change the Road's appearance. Appearance (the line colour and style on the map) and the terrain view colour are two separate things; a type change only changes terrain colours and costs. If the GM wants to change the appearance, they do it in the Appearance tab.

- **Remove the prompt** "Choose how to handle this Road's custom look" (Keep my custom look / Reset to the new type's look) and its code. Changing category, Environment or Road type never opens it and never touches the Road's appearance.
- **Remove the type-specific map look** built in Phase A (`appearance` per preset, the "Map look" section in the type editor, and "Save as Road type…" if it exists only to save a look). The resolution order is back to: this Road's own override, the category default look, Land. The type editor has **Travel** (name, category, terrain colour, movement costs) and **Classification** (group, variant, rank) only.
- **Data:** the PO's catalog was migrated to schema v4 and may contain `appearance: null` on presets. Do not reject it: the validator drops an `appearance` key in memory (no write on read), and the next explicit save writes the preset without it. Add a test with a v4 catalog that has `appearance: null`. Update `docs/DATA_MODEL.md` and the sixteenth handoff note accordingly.
- Road Settings, Appearance tab: the source line reads "Look: {Category} default" or "Look: customized for this Road", with Reset to default look. Nothing mentions the type.
- The A–Z and tier ordering rules are unchanged.

## 4. Road Types window (annotations 7, 8, 9)

- **View toggle:** a standard two-button toggle **Appearance | Terrain view** under the category toggle (Land | Water | Air).
- **Map preview only in Appearance.** The line Map preview is at the top of the Appearance view, above Default look and Road name styling. The Terrain view has **no Map preview and no terrain colour strip**; the terrain colour dots belong only in the Road types list.
- **Appearance view:** the category's Default look and Road name styling, each as a **collapsible section** in the shared style (arrow after the title, one-line summary when collapsed, state remembered per window like the Appearance tab sections).
- **Terrain view:** the list of Road types for the category under plain, non-collapsible group headings (Environment for Land), with the terrain colour dots, cost summary, Edit and Delete, and Add.
- One footer Save for the category default looks, as accepted; type add, edit and delete keep their own dialog saves. The footer status refers only to the unsaved category looks.

## 5. Phase B: remove the compatibility (PO decision: everything is migrated)

Do this as a separate commit group after items 1 to 4.

- Delete the migration tool: the banner, the dialog, the preview and executor, the backup export and its tests and fixtures.
- Delete the old 39 built-in definitions and ids, the old id colour and cost tables, `addMissingRecommendedWaterPresets`, `addMissingRecommendedLandPresets`, and the v1, v2 and v3 catalog normalisation. Catalogs older than v4 are rejected with the existing "unsupported data; no presets were changed" error.
- **Keep a tolerant read of an unknown preset id** (a Road, Region flag or Behavior provenance that names a preset that no longer exists): the UI shows "Unknown Road type", uses the Land fallback for routing, never crashes and never rewrites anything on read. A Road in this state shows the Road type select with no value and a short notice "Choose a Road type".
- Do not rewrite Behavior provenance, approved Journeys, transport records or native Region data.
- Keep `docs/ROAD_TYPES_STAGE2_REFERENCE_INVENTORY.md` as history, with a note at the top that the migration was removed. Update `docs/DATA_MODEL.md`, `docs/ARCHITECTURE.md`, `docs/ATLAS_UI_STANDARDS.md` and the README text if they mention the old catalog or the migration.
- Add an architecture test that fails if the old ids, the old catalog versions or the migration entry points reappear.

## Process

- Attach screenshots: Road Settings Details for Land (with Environment under Category), Water and Air; the dot position; the Road Types Appearance view (line preview at its top, collapsed and expanded sections) and Terrain view (**list only, no preview or terrain strip**); the type editor (Travel and Classification); the unknown-type notice. Look at them before reporting and say which you could not inspect.
- Keep stored field names; no writes on read; never change native Region shapes, colours, Levels or Behaviors; bump the version for each build.
- Do not mark item 2 or Phase B done on tests alone; the PO verifies live.

## Tests

- Road Details order: Name, Category, Environment (Land only); Movement cost holds the Road type or the toggle, the dot to the right, the grid, the hint and the button.
- Changing category, Environment or Road type never opens a dialog and never changes the Road's stored appearance.
- The type editor has Travel and Classification only; a v4 catalog with `appearance: null` loads and saves cleanly.
- The Edit button opens the type editor in the right category (Land, Water, Air), GM only.
- Road Types window: the view toggle, the line Map preview at the top of **Appearance only**, **no preview or terrain colour strip** in Terrain, and collapsible Appearance sections remember their state.
- Phase B: no old ids, no v1 to v3 normalisation, no migration code or UI remains; an unknown preset id is read tolerantly in a Road, a Region flag and Behavior provenance.
