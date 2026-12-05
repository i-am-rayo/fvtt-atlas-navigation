# Road types, eighteenth review: the Road type editor and the Edit action

Source: PO live test on 2026-12-05 of the build after the Road Settings fix (6 annotations; the earlier Save and Edit problems are fixed). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_17_HANDOFF.md`, then this file; this file wins. Work on `feat/road-types-stage2` (draft PR #558). Nothing here is PO accepted until verified live in Foundry.

## Why

The Road type editor (opened from Road Types, Add or Edit) still shows the Phase A fields in a long, mixed layout (about 990 px high): Preset name, Travel type, Native Region highlight color, a single movement-cost multiplier, per-action costs, then Group (Environment), Variant (Road type / property) and Rank. The PO finds Group a duplicate of the travel type, cannot tell the Name and the Variant apart, and wants the screen organised with clearer wording.

## 1. One organised editor (annotations 1 to 4)

Title: **Edit Road type** (**Add Road type** when creating). No "preset" or "travel type" wording anywhere in the editor. One short line under the title: "Used by N Roads in this World" ("at least N" when some Scenes are not readable), shown only when editing.

Fields, in this order, in the shared captions, toggles, selects and sections:

1. **Category**: the Land | Water | Air toggle. Replaces "Travel type". It cannot be changed for a type that is in use by Roads (disable it with the tooltip "This type is used by Roads").
2. **Environment** (Land only; hidden for Water and Air): a select of the existing environments (A–Z) plus **New environment…**, which reveals one text field. This replaces "Group (Environment)". For Water and Air there is no group field: the group is the category and is set automatically.
3. **Road type** (Land) or **Conditions** (Water and Air):
   - Land: a select of the five tiers in order (Open terrain, Natural path, Trail, Road, Paved road) plus **Other…**, which reveals one text field for a custom tier name and a position (before or after an existing tier). This replaces "Variant (Road type / property)" and "Rank": the tier sets the variant and the rank. There is no separate rank field.
   - Water and Air: a select of Calm, Turbulent, Rough plus **Other…** (same behavior).
4. **Name shown**: a read-only line that shows the name the type will have, built from the fields above: Land "{Environment} — {Road type}" (for example "Plains — Trail"), Water and Air "{Conditions} {Category}" (for example "Calm Water"). There is no separate editable Name field; this resolves the PO's question about the difference between Name and Variant (they were two inputs for one thing). Names stay unique inside each category; if the derived name already exists, block Save with an inline message. Existing types keep their stored names until the GM saves them in this editor.
5. **Terrain colour**: one colour control with the caption "Terrain colour" (not "Native Region highlight color"). One hint line: "Used in the terrain view. Existing Regions are not recoloured."
6. **Movement cost**: the same 2×2 grid as Road Settings (Walk | Fly, Swim | Burrow; the movement actions the active system registers, in the grid pattern). Each has the standard range and number control and an **Override** checkbox in the shared checkbox style; unchecked shows "Native" and stores no override. One hint line: "×1.00 is normal; higher is slower."

Footer: the standard **Save Road type** and **Cancel** buttons. Target height: no taller than about 700 px at normal width; the dialog scrolls inside, never grows past the viewport.

The stored fields do not change shape: `group` and `variant` are written from the Environment and Road type or Conditions fields, `rank` from the tier position, `name` from the derived name, `mode` from the Category.

## 2. Remove the all-actions multiplier (annotation 5)

PO: costs are set per movement action, so the single "Suggested movement-cost multiplier (×0.25–×10.00)" is not needed.

- Remove the control and its label from the editor. New and edited types always save a per-action cost map.
- The stored `movementCostMultiplier` stays as a fixed value `1` for now (the validator still requires it).
- Check whether any preset in a normally migrated World has `movementCosts: null` (the old single-action mode). If none can exist after Phase B, say so in the PR and list the legacy single-multiplier code paths (native cost application, previews and summaries) for a later removal; do not change native cost application code in this build.

## 3. Edit the Road type from the Road menu (annotation 6)

PO: move the "Edit {type} for all Roads…" button into the hamburger menu.

- Remove the button and its tooltip from the Road Details tab. The Movement cost section ends with the hint line.
- Add **Edit Road type…** to the Road hamburger menu, as the first item (the shared menu item component with an icon, for example a sliders glyph; list the glyph in the PR), above Delete Road…. GMs only. Disabled with the tooltip "Choose a Road type first" when the Road has no type.
- It opens the World Road Types window in the Terrain view on the right category with that type's editor open (what the button did). The editor line "Used by N Roads" tells the GM the scope.

## Process

- Attach screenshots of: the editor for a Land type, a Water type and an Air type; Add with New environment… and Other… open; the derived name; the Road menu with Edit Road type…; the Road Details tab without the button. Look at them before reporting and say which you could not inspect.
- Keep stored field names; no writes on read; never change native Region shapes, colours, Levels or Behaviors; bump the version for each build.
- Do not mark Save in the editor done on tests alone; the PO verifies live (create a custom Land type with a new environment and tier, a custom Water type, edit an existing one, and delete an unused one).

## Tests

- The editor shows the six fields in order; Environment is hidden for Water and Air; there is no Name input, no Rank input, no group or variant text field except behind New environment… and Other…; no "preset" or "Travel type" wording.
- The derived name follows the examples; duplicates inside a category block Save with a message; existing names are unchanged until saved.
- The category is disabled for a type used by Roads.
- The per-action cost grid is a 2×2 grid; Override unchecked stores no override; the single multiplier is gone and stored as 1.
- Saving writes `mode`, `group`, `variant`, `rank`, `name`, `color` and `movementCosts` consistently, and reloading shows the same values.
- The Road menu has Edit Road type… (GM only, first item, disabled without a type) and the Road Details tab has no edit button; the action opens the right category and type.
