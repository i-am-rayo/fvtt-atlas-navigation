# Road types, thirty-third review: Map Marker row proportions, Locate, pick panel side

Source: PO live test of build 0.3.13-rc.3.252 on 2026-12-21 (3 annotations). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_32_HANDOFF.md`, `docs/ROAD_BREAKPOINT_INVENTORY.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). B4 (saving the new Terrain kinds and writing road junctions) stays LOCKED. Process rules from handoffs 30 to 32 hold: no screenshot capture, no new Chromium baselines, keep the existing Chromium jobs green, the PO verifies visuals live and the report says what only the PO can verify.

## PO live test status of build 0.3.13-rc.3.252

| Behavior | PO result |
|---|---|
| Pick Map Marker panel opens with shortcuts, markers highlighted | Works; side is wrong (item 2) |
| Map Marker row | **Proportions reversed and Locate missing** (item 1) |
| Creating a new node from the Pick Map Marker panel | Requested; **pending PO decision, do not implement** (item 3) |

Commit groups, small commits, CI between groups: (1) item 1; (2) item 2.

## 1. Map Marker row: select large, Pick on map small, Locate visible (annotation 1)

Build .252 shows the select about 25% of the line and the Pick on map button about 75%, and the Locate icon button is not visible. Handoff 32 item 2 required the opposite: select plus Locate take about 3/4 and a short Pick on map button takes about 1/4. The previous report said the split was 3fr / 1fr, but that was a CSS rule check; the rendered row does not match.

- Find the real cause. The DOM has an outer `atlas-settings-control-pair atlas-terrain-pick-split` containing an inner `atlas-settings-control-pair atlas-terrain-anchor-control` (select and Locate); the two probably collide with the generic `atlas-settings-control-pair` rules, or the inner pair does not fill its track. Report the cause.
- Required rendering: the select fills the first 3/4 and the Locate icon button (32 x 32 px) sits at the right end of that part, always visible. The Pick on map button is the last 1/4, a compact button with a short label that never grows, wraps or overflows. Long marker names are cut with an ellipsis inside the select.
- The same proportions apply to the Start node and End node rows (Choose, or the selected node text with Locate, Change and Clear).
- Add **rendered geometry assertions** to the existing Chromium geometry fixture (measured element widths, not screenshots and not new baselines): select width about 75% of the row minus the Locate button, Locate visible with a 32 x 32 px box inside the row, Pick on map width about 25%, no overflow with the longest marker name on the Scene. Report the measured numbers. If the fixture does not contain this row, add it.
- Spacing between fields: a caption must clearly belong to the field below it. Today the caption of the next field sits almost against the control above (for example "Area shape" under the Map Marker row). Add a consistent vertical gap between fields in the shared field styles, matching Road Settings.

## 2. Pick panel on the left side of the screen (annotation 2)

The floating pick panel opens on the right, over the Foundry sidebar. It must open on the **left** side of the screen.

- It uses the Road editor dock; its `data-atlas-side` is `right`. Make the Terrain pick panel use `left`, as a default for this panel, through the same side mechanism the dock already has.
- It must not cover the Terrain window or the Foundry left controls. If the Terrain window occupies that area, place the panel directly to the right of the Terrain window, always inside the visible canvas, and never move or restyle the Terrain window.
- Same for every pick mode (Map Marker, start node, end node). Test the computed side and that it does not overlap the Terrain window or the sidebar.

## 3. Create a new node from the Pick Map Marker panel (annotation 3) - NOT in this round

The PO asks for options to create a new node from the Pick Map Marker panel so it can be used for the regions. This conflicts with the handoff 30 decision (Around Map Marker anchors only to Map Markers) and needs a PO decision first. Do not implement or prepare anything for it in this round. The pick modes for start and end nodes keep creating pending nodes as defined in handoff 30.

## Process

Give measured values from the rendered geometry assertions (select, Locate, Pick on map widths and heights, field gap), the panel's computed side and position, and the root cause of item 1. Say what only the PO can verify live.

No new `!important`, no inline layout styles (the empty `style=""` attribute on the split element suggests script-set styles; remove it if it has no purpose); stored field names and shapes unchanged except the approved v2 additive flag; never change existing native Region shapes, colours, Levels or Behaviors except through the explicit regenerate or Save Terrain paths already defined; bump the version for each build; if CI fails, fix and rerun before reporting.

## Tests

- Rendered widths of select, Locate and Pick on map in the Map Marker row and the Start and End rows, with a long marker name; Locate present and 32 x 32 px.
- Consistent vertical gap between fields.
- Pick panel side is left in every pick mode and does not overlap the Terrain window.
