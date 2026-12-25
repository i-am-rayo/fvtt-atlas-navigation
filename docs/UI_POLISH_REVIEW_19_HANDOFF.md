# Road types, nineteenth review: editor layout, colour field, movement costs

Source: PO live test on 2026-12-05 of the Road type editor built from handoff 18 (5 annotations). Creating a new Road type worked. Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_18_HANDOFF.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). Nothing here is PO accepted until verified live.

## 1. Environment and Road type on one row (annotation 1)

Put the Environment select and the Road type select side by side in one row, two equal columns, Environment on the left, each with its caption above. Below the row, the read-only Name shown line. On a narrow dialog the two columns stack (shared responsive rule, no inline styles).

## 2. Custom entries (annotations 2 and 3)

When Custom... is chosen, a row appears below the Environment / Road type row and spans its full width:

- Environment custom: one text input with the placeholder "Enter environment name".
- Road type custom: one text input with the placeholder "Enter road type name", and the "Place after" select **on the same row, to the right of the text box** (text box takes the remaining width, Place after has the caption above it). It is not stacked below.
- Both custom: two rows, Environment first. Keep the aria-labels and the Save validation (trim, case-insensitive match, unique combination).

## 3. Terrain colour field (annotation 4)

Replace the native colour input with the standard Atlas colour field used elsewhere in the module (the shared component used for the Road line colour in Road Settings): a text box with the colour code, and the colour swatch to the right of it. Use that component; do not build a new one. Same hex validation and normalisation as the shared component. Keep the one hint line under it. Stored field `color` is unchanged.

## 4. Movement cost without Override (annotation 5)

PO: Atlas always controls the movement cost, so the Override checkbox is removed.

- Every movement action in the 2x2 grid always shows its range and number control. The default is ×1.00 (normal; higher is slower). Remove the Override checkbox, its label and its styles, and the "Native" state.
- Storage: write `movementCosts` for the shown actions; a value of exactly ×1.00 may be left out of the stored map only if native cost application treats an omitted action the same as ×1.00. Check this in the native cost code and the Foundry v14 Modify Movement Cost behavior, and say in the PR what you found. If it is not the same, store every shown action, including ×1.00. Do not change native cost application.
- Existing types: an action that had no override reads as ×1.00. Reading never writes; values are saved only when the type is saved.
- Update the hint line ("×1.00 is normal; higher is slower.") and keep it.

## Process

- Screenshots to attach and inspect: the editor with Environment and Road type on one row; Road type Custom... open with the text box and Place after on one row; Environment Custom... open; both custom; the colour field with a hex value and the swatch on the right; the cost grid without Override for a Land and a Water type; a narrow-width view of the editor. Say which you could not inspect.
- Keep stored field names; no writes on read; never change native Region shapes, colours, Levels or Behaviors; no new `!important`, no inline layout styles; bump the version for each build.
- The PO verifies live: create a type with a custom environment and a custom Road type, edit an existing one and save, delete an unused one, and check that costs are kept after reload. Creating one new type already worked on the previous build.

## Tests

- Environment and Road type share one row; the custom row spans the width; the Road type custom row contains the text box and Place after side by side; placeholders read "Enter environment name" and "Enter road type name".
- The terrain colour uses the shared colour field (text box then swatch), accepts and normalises hex, rejects invalid input.
- No Override checkbox exists anywhere in the editor; every action shows a control with default 1.00; a type with a missing action loads as 1.00 and does not write on read; save/reload keeps the costs.
- Existing handoff 18 tests still pass, adjusted for the new layout.
