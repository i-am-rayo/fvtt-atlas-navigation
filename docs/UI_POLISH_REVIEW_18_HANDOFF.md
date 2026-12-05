# Road types, eighteenth review: the Road type editor and the Edit action

Source: PO live test on 2026-12-05 of the build after the Road Settings fix (6 annotations; the earlier Save and Edit problems are fixed). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_17_HANDOFF.md`, then this file; this file wins. Work on `feat/road-types-stage2` (draft PR #558). Nothing here is PO accepted until verified live in Foundry.

## Why

The Road type editor (opened from Road Types, Add or Edit) still shows the Phase A fields in a long, mixed layout (about 990 px high): Preset name, Travel type, Native Region highlight color, a single movement-cost multiplier, per-action costs, then Group (Environment), Variant (Road type / property) and Rank. The PO finds Group a duplicate of the travel type, cannot tell the Name and the Variant apart, and wants the screen organised with clearer wording.

## 1. One organised editor (annotations 1 to 4; PO supersedes earlier item 1)

Title **Edit Road type** or **Add Road type**. On Edit, show `Used by N Roads in this World`; when unreadable Scenes exist, use `Used by at least N Roads in this World`. No user-facing `preset`, `Travel type`, `Conditions` caption, Name input or Rank input.

Fields in this exact order, for **all** Land, Water and Air categories:

1. **Category** — the shared **Land | Water | Air** segmented toggle. When the existing type is assigned to any Road, disable the toggle and explain `This type is used by Roads` in its tooltip. No custom categories.
2. **Environment** — select populated *on render* from the current catalog's distinct group values for that category plus the defaults `Water` and `Air` in their respective categories, alphabetically using the shared A–Z helper, followed by **Custom...**. Selecting Custom reveals one text field. Trim, reuse existing case-insensitively (`desert` resolves to `Desert`). The lists are derived from types and not persisted as separate catalogs; removing the last type using an environment removes that option.
3. **Road type** — select populated from the category's existing distinct variants in **rank order**, followed by **Custom...**. The custom state reveals one text field and **Place after** select (the existing ranked variants and beginning option; default last). The saved position determines `rank`; renumber the affected category's variant ranks together in the one explicit World catalog Save. No separate rank field.
4. **Name shown** — read-only generated from the selected values as `{Road type} - {Environment}`, e.g. `Open terrain - Desert`, `Calm - Water`, `Calm - Ocean`. Changing any selection updates the preview only. Historical stored names are untouched on read and only the explicitly saved type is renamed by the editor.
5. **Terrain colour** — caption exactly `Terrain colour`; one hint `Used in the terrain view. Existing Regions are not recoloured.`
6. **Movement cost** — shared 2 × 2 grid in Walk | Fly / Swim | Burrow order where those native actions are supported. An **Override** checkbox per action; unchecked displays **Native** and does not store that action override; checked shows the range and numeric entry. Retain unsupported historical action entries on edit.

The footer is **Cancel** then **Save Road type**, both with native validation and focus behavior. Target height about 700 px with bounded scroll, 32 px controls, 16 px titles, 13 px body and Foundry font. Derive options from the live catalog after Save/Delete. Duplicate `Category + Environment + Road type`, matched case-insensitively, blocks Save with an inline message, not a silent overwrite. An editor Save also guards concurrent changes to the same type.

Persisted shape and names remain `group`, `variant`, `rank`, `name`, `mode`, `color`, `movementCostMultiplier`, `movementCosts`; no automatic migrations or writes on read. Existing names are preserved until their own explicit Edit Save. Native Region geometry, colours, Levels and Behaviors are never changed.

## 2. Remove the all-actions multiplier (annotation 5)

PO: costs are set per movement action, so the single "Suggested movement-cost multiplier (×0.25–×10.00)" is not needed.

- Remove the control and its label from the editor. New and edited types save a per-action cost map, preserving historical unsupported action overrides.
- The stored `movementCostMultiplier` stays as a fixed value `1` for now (the validator still requires it).
- Check whether any preset in a normally migrated World has `movementCosts: null` (the old single-action mode). If none can exist after Phase B, say so in the PR and list the legacy single-multiplier code paths (native cost application, previews and summaries) for a later removal; do not change native cost application code in this build.

## 3. Edit the Road type from the Road menu (annotation 6)

PO: move the "Edit {type} for all Roads…" button into the hamburger menu.

- Remove the button and its tooltip from the Road Details tab. The Movement cost section ends with the hint line.
- Add **Edit Road type…** to the Road hamburger menu, as the first item (the shared menu item component with an icon, for example a sliders glyph; list the glyph in the PR), above Delete Road…. GMs only. Disabled with the tooltip "Choose a Road type first" when the Road has no type.
- It opens the World Road Types window in the Terrain view on the right category with that type's editor open (what the button did). The editor line "Used by N Roads" tells the GM the scope.

## Process

- Attach screenshots of: the editor for a Land type, a Water type and an Air type; Add with Custom... open for Environment and for Road type; the derived name; the Road menu with Edit Road type…; the Road Details tab without the button. Look at them before reporting and say which you could not inspect.
- Keep stored field names; no writes on read; never change native Region shapes, colours, Levels or Behaviors; bump the version for each build.
- Do not mark Save in the editor done on tests alone; the PO verifies live (create a custom Land type with a new environment and tier, a custom Water type, edit an existing one, and delete an unused one).

## Tests

- Field order and exact wording for all Land, Water and Air; no edit Name/Rank text input, `Conditions` caption, `preset` or `Travel type` wording.
- Environment dropdown has category-specific distinct group values (and Water/Air defaults), A–Z, then Custom...; variant dropdown has category-specific distinct variants in rank order, then Custom...; selections recompute from the catalog after Save and after deletion of the last user of a value.
- Each Custom... reveals one text input; Road type Custom... also reveals Place after, default last. Trimmed case-insensitive matches select the canonical existing value. Rank insertion renumbers other affected types while retaining their stored names.
- Derived read-only names: `Open terrain - Desert`, `Calm - Water`, `Calm - Ocean`; case-insensitive duplicate Category + Environment + Road type produces inline feedback and **blocks Save**.
- Category disabled with tooltip if editing an assigned type.
- Movement cost controls are a 2×2 grid, Override unchecked = Native/no stored action; no all-actions multiplier control; saves always store `movementCostMultiplier:1`.
- Save changes `mode`, `group`, `variant`, `rank`, `name`, `color`, `movementCosts` coherently without automatic rename of other types; editing an old stored name only updates that name on Save.
- Road menu has **Edit Road type...** first, GM only, disabled without a selected type; Road Details has no Edit button; action opens the correct Road Types Terrain category and selected editor. Land always shows Environment; Water/Air show it only for multiple environments.
- Screenshot process adds editor with Custom... Environment open and with Custom... Road type open. PO still verifies editor Save live.
