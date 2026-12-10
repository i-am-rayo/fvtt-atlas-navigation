# Road types, twenty-fifth review: terrain preview lifecycle and automatic colour

Source: PO live test on 2026-12-08 of the build from handoff 24 (cost grid 2x2 and journey breakdown accepted). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_24_HANDOFF.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). Small round; nothing here is PO accepted until verified live.

## 1. Terrain preview bugs

- **Around Map Marker shows no preview.** Along road shows the highlighted shape, but Around Map Marker draws nothing while the Terrain window is open (create mode; check edit mode too). Find out why (plan result, shape type, style, layer or clearing order) and state the cause in the PR. The Around Map Marker preview must use the same visible fill and border as Along road (handoff 24 item 3).
- **The preview stays after closing Edit Terrain.** After the Edit Terrain window is closed, the highlighted shape remains on the canvas. The preview must be cleared on every way the window can end: Save Terrain, the X button, Escape, a failed save, Scene change, the Road Settings window closing, and opening a second Terrain window (clear the first preview before drawing the next). Give the preview a single owner (the window that created it) so nothing else can leave it behind, and clear it in the window's close path even when an error is thrown.
- Test the lifecycle for create and edit mode and for both coverage kinds, including the leftover-preview case.

## 2. Region colour follows the Road type automatically (PO decision, replaces the earlier "colour kept" rule)

- Every Save Terrain, in create and in edit mode, sets the native Region colour to the selected Road type's terrain colour. No confirmation, no checkbox, no inline note, and no console message.
- Remove the "Region colour was changed manually and is kept" message and the logic that skipped the update when the colour differed from the old Road type colour. Atlas-generated Terrain colour is now Atlas-managed. A manual colour change in Foundry is replaced the next time that Terrain is saved from Atlas.
- Editing a World Road type's colour later still does not recolour existing Terrain Regions (the hint in the Road type editor stays true).
- Keep using the Region colour helper from handoff 24 so a Foundry Color object works.
- Update the text of the handoff 23 item 7 rule and any docs or tests that describe the old behavior.

## Deferred by the PO

Radius and Reach in measurement units, and a hint about movement width, are on hold. Do not change them in this round.

## Process

Give measured values for any style claim. Screenshots to attach and inspect: the Around Map Marker preview on the canvas with the window open; Edit Terrain preview; the canvas after closing Edit Terrain (no leftover shape); the Terrain after saving with a changed Road type (Region colour matches the new type). Say which you could not inspect.

No new `!important`, no inline layout styles; stored field names unchanged; bump the version for each build; if CI fails, fix and rerun before reporting. The PO verifies live: both preview cases and the colour after a Road type change.

## Tests

- Around Map Marker preview is drawn with the same style as Along road.
- Preview cleanup on every close path for create and edit windows; a second window clears the first preview; no leftover after an error.
- The Region colour equals the Road type colour after create and after an edit that changes the Road type; also after an edit that keeps the type; no message, checkbox or console output; a Foundry Color-valued Region works.
