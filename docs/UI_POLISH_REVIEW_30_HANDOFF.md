# Road types, thirtieth review: simpler Terrain flow and a real node picker

Source: PO live test on 2026-12-09 of build 0.3.13-rc.3.222 (5 annotations). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_29_HANDOFF.md`, `docs/ROAD_BREAKPOINT_INVENTORY.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). B4 (saving the new Terrain kinds and writing road junctions) stays LOCKED; it is the next gate after the PO has live-tested this round.

Commit groups in this order, small commits, CI between groups: (1) item 5 (Escape, the node that cannot be selected); (2) item 4 (node picker mode); (3) items 1 to 3 (form flow); (4) item 6 (Linear length control).

## 1. Terrain anchor row is removed (annotation 1, PO decision)

"Around Map Marker" already means the anchor is a Map Marker, so the **Terrain anchor** toggle (Map Marker | Road node) is removed.

- **Along road**: start and end are chosen with the **Choose start node…** and **Choose end node…** buttons. Map Marker nodes are nodes too, so clicking a Map Marker in pick mode picks its node and the row shows the marker name.
- **Around Map Marker**: the anchor is always a Map Marker. The "Center node" choice for Grid cells and Linear is removed, and with it every Road node anchor for marker areas (update the model, validators, tests and the inventory). A Terrain between two nodes without markers is still made with Along road.

## 2. Order of the form and Map Marker selection (annotations 2 and 3)

Order in create and edit mode: **Name** first, then Terrain coverage, then for Around Map Marker the **Map Marker** row (where Terrain anchor used to be), then Area shape, then the size controls, then Road type and costs. Along road: Name, coverage, Start node, End node, Road type, costs.

The Map Marker row has the select, the Locate button and a **Choose on map…** button. Pressing it starts the same pick mode as for nodes (item 4) but only Map Markers can be clicked; they are drawn and highlighted while it runs and the row shows the chosen name. Keep the default Name rule from handoff 29 (built from the chosen anchors; the PO may edit it).

## 3. Linear length control (annotation 4)

- Remove the line about width and the extra hint below it. Linear grows from the Map Marker equally in both directions along the road (keep that; say so in the label hint only if needed).
- Length uses the shared slider plus number input pair (as the rings do) in measurement units, with the cell equivalent on the SAME line as the value (for example "≈ 2 cells" next to the unit), not on a separate line. Choose a sensible range from a minimum of about 0.1 cell to a maximum of about 10 cells in measurement units, and say what you chose. The number input accepts values beyond the slider only within the validated limits.
- Check the other size controls for the same pattern (hint on the same line as the unit).

## 4. Node picker mode (annotation 5)

When the GM presses a Choose node button the map must show what the Road editor shows for nodes, without its editing tools.

- Reuse the Road editor's node rendering and hit testing (the same handles, snap rules and `findRoadSnap`) in a restricted **node picker** mode: all nodes of all Roads visible (selected Road full, other Roads dim); bends (plain vertices) drawn as small dots that grow when the cursor is near; no dragging, no other road edits, no tool palette.
- **Single click on a node** selects it.
- **Single click on a bend** turns it into a pending node (staged, as in handoff 28) and selects it.
- **Double click on the road line** adds a pending node at that point (the closest point on the road) and selects it. While hovering, a ghost marker shows where a double click would add the node. A single click on plain road does nothing except a hint ("Double-click to add a node here").
- Pending nodes are staged only; nothing is written while B4 is locked.
- The mode ends after a pick or Escape; the window and the preview stay.

## 5. Bugs in pick mode (annotation 5)

- **Escape closes every Atlas window.** While pick mode is active, Escape must only cancel the pick. Handle Escape in the capture phase on the window and stop it from reaching Foundry's close-windows handling, and verify with Foundry's own keybinding active (reproduce first, say what handled it). The same must hold for any other Atlas canvas mode that listens for Escape; list what you checked.
- **A single node cannot be selected.** Reproduce and fix (hit radius, event routing, dim nodes not clickable, or events captured by the canvas layer). Test with real pointer events on the canvas, not only synthetic calls, and report the snap radius in screen pixels at two zoom levels.

## Process (changed by PO decision)

The PO verifies everything visual live in Foundry. **Do not capture, inspect or attach screenshots in this round, and do not add new Chromium baseline captures.** Focus on the code, the model and the tests. The PO cannot save new Terrain kinds until B4, so the PO verifies picking, previews and form flow only.

- Keep the existing automated checks green, including the existing Chromium jobs. If an existing Chromium baseline fails because of an intentional change in this handoff, update only that baseline with the smallest change and name it in the report; do not spend effort on baselines otherwise.
- Row and control geometry stay covered by DOM geometry assertions in the normal test suite, not by screenshots.
- Give measured values from the tests: form order, control geometry, snap radius in screen pixels at two zoom levels.
- Say plainly what could only be verified live (for example Escape against Foundry's real keybinding, real canvas pointer behaviour) so the PO knows exactly what to test.

No new `!important`, no inline layout styles; stored field names and shapes unchanged except the approved v2 additive flag; never change existing native Region shapes, colours, Levels or Behaviors except through the explicit Save Terrain in edit mode; bump the version for each build; if CI fails, fix and rerun before reporting.

## Tests

- No Terrain anchor row; Around Map Marker only accepts Map Markers; Along road accepts nodes and marker nodes; no node anchors remain in the v2 model for marker areas.
- Form order and row geometry in create and edit mode.
- Choose on map for Map Markers; node picker: click node, click bend (pending), double click road (pending), hover ghost, single click on plain road shows only the hint; nothing written.
- Escape cancels only the pick and closes no window; a single node can be selected with real pointer events.
- Linear length slider and number input, same-line unit hint, limits.
