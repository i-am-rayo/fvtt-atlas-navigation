# Road types, thirty-first review: form cleanup, locate pending node, less restrictive guard

Source: PO live test of build 0.3.13-rc.3.233 on 2026-12-10 (7 annotations). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_30_HANDOFF.md`, `docs/ROAD_BREAKPOINT_INVENTORY.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). B4 (saving the new Terrain kinds and writing road junctions) stays LOCKED. Process rule from handoff 30 still holds: no screenshot capture, no new Chromium baselines; the PO verifies visuals live; say what can only be verified live.

Commit groups, small commits, CI between groups: (1) item 4 (Locate on a pending node); (2) item 5 (guard policy); (3) items 1, 2, 6, 7 (messages and hints); (4) item 3 (selected node row).

## 1. Validation messages sit with their field (annotation 1, 7)

- "Enter a Terrain name of 1–20 characters." (the real limit is 1–120) appears directly under the Name field, not in a separate place in the form. In general every validation message appears once, directly under the field it is about.
- The same message must not also be repeated in the preview error line at the bottom of the scroll area. A preview error line is only for errors that belong to no field. Add a test that a message is rendered exactly once.

## 2. Remove the width hint (annotation 2)

Remove the line "Width: 0.5 cells each side". The fixed width stays in the model and the inventory; it is simply not shown.

## 3. Selected node row (annotation 3)

The row has two columns (caption, control) but all content sits in the left one. Lay the row out as: caption in the left column; in the control column, one line with the node text filling the available width (ellipsis plus full text in the tooltip when long), then icon buttons at the right edge: Locate, Change, Clear. Replace the text button "Change…" with a shared icon button (tooltip and aria-label "Change node", and a distinct icon from Locate, for example a crosshair or pen). Use the shared icon button component and the shared row grid; no inline layout styles. Keep the "Choose start node…" text button only for the empty state.

## 4. Locate on a pending node (annotation 4)

The Locate button on "New point on {Road} (N km from start)" does nothing. A pending node has a canvas position, so Locate must pan to it and ping or highlight it like Locate does for a Map Marker or an existing node. Find why it does nothing (probably it looks the node up in the saved graph) and fix it at the source. Test with a pending node that is not in the saved graph.

## 5. Terrain must not block road or node edits (annotation 5, PO decision)

The PO finds the block message too restrictive: Terrain Regions can already be changed on their layers, so a Road edit must not be refused because Terrain depends on it. The message was "Terrain '…' blocks this change to Road '…' (Terrain path segment was split, moved or reshaped)".

- The dependency guard no longer blocks any Road, node or junction edit. Picking, pending nodes and splits never show it (a split must never have been a problem; investigate why it still fired, and fix the cause).
- Replace the block with a non-blocking notice after the edit: "Terrain {names} covers this part of the Road and was not changed. Open the Terrain and press Regenerate if it should follow the edit." It names each affected Terrain and is shown once, in the place where the edit happened.
- Terrain whose saved path no longer matches the Road is detected on read (no write) and marked as out of date in the Terrain list and in Edit Terrain, with the Regenerate action available. The native Region and the saved flag are never changed automatically.
- Update the inventory protection table, the validator and the tests (including the cases that used to be blocked and the split case). Keep the guards that protect data integrity (revision conflicts, invalid graph) and keep the "no write on read" rule.

## 6. Remove the footer hints (annotation 6)

Remove from the Terrain window, from "Overlapping native Terrain effects are combined by the active game system…" downward: that line and the line about unsupported native movement actions. Keep only the single line "Saving is enabled in the next build" while B4 is locked, because it explains why Save Terrain is disabled; it disappears when B4 is unlocked. Report anything else that lives below it.

## Process

Give measured values from tests: row grid columns and order of the selected node row, the validation message count per field, and the Locate pan target for a pending node. Say what only the PO can verify live. Update the inventory and the PR checklist.

No new `!important`, no inline layout styles; stored field names and shapes unchanged except the approved v2 additive flag; never change existing native Region shapes, colours, Levels or Behaviors except through the explicit Save Terrain in edit mode; bump the version for each build; if CI fails, fix and rerun before reporting.

## Tests

- Validation message is under its field and rendered once; no duplicate in the preview error line.
- No width hint; footer hints removed; only the temporary save-lock line remains.
- Selected node row: caption, text, Locate, Change, Clear in the expected places; tooltips and aria-labels.
- Locate pans to a pending node outside the saved graph.
- No Terrain dependency blocks any edit; the non-blocking notice lists the affected Terrain once; out-of-date Terrain is flagged on read with no write.
