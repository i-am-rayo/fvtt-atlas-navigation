# Road types, thirty-third review: Map Marker row, editor placement, one window per record

Source: PO live test of build 0.3.13-rc.3.252 on 2026-12-21 (3 annotations) and PO answers of the same day. Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_32_HANDOFF.md`, `docs/ROAD_BREAKPOINT_INVENTORY.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). B4 (saving the new Terrain kinds and writing road junctions) stays LOCKED. Process rules from handoffs 30 to 32 hold: no screenshot capture, no new Chromium baselines, keep the existing Chromium jobs green, the PO verifies visuals live and the report says what only the PO can verify.

## PO live test status of build 0.3.13-rc.3.252

| Behavior | PO result |
|---|---|
| Pick Map Marker panel opens with shortcuts, markers highlighted | Works; placement is wrong (item 2) |
| Map Marker row | **Proportions reversed and Locate missing** (item 1) |
| Creating a node from the Pick Map Marker panel | **Not wanted.** Around Map Marker stays Map Markers only; nodes are chosen with Along road |
| Opening a Road or Map Marker window that is already open | **Opens a duplicate window** (item 3) |

Commit groups, small commits, CI between groups: (1) item 1; (2) item 2; (3) item 3.

## 1. Map Marker row: select large, Pick on map small, Locate visible (annotation 1)

Build .252 shows the select about 25% of the line and the Pick on map button about 75%, and the Locate icon button is not visible. Handoff 32 item 2 required the opposite: select plus Locate take about 3/4 and a short Pick on map button takes about 1/4. The previous report said the split was 3fr / 1fr, but that was a CSS rule check; the rendered row does not match.

- Find the real cause. The DOM has an outer `atlas-settings-control-pair atlas-terrain-pick-split` containing an inner `atlas-settings-control-pair atlas-terrain-anchor-control` (select and Locate); the two probably collide with the generic `atlas-settings-control-pair` rules, or the inner pair does not fill its track. Report the cause.
- Required rendering: the select fills the first 3/4 and the Locate icon button (32 x 32 px) sits at the right end of that part, always visible. The Pick on map button is the last 1/4, a compact button with a short label that never grows, wraps or overflows. Long marker names are cut with an ellipsis inside the select.
- The same proportions apply to the Start node and End node rows (Choose, or the selected node text with Locate, Change and Clear).
- Add **rendered geometry assertions** to the existing Chromium geometry fixture (measured element widths, not screenshots and not new baselines): select width about 75% of the row minus the Locate button, Locate visible with a 32 x 32 px box inside the row, Pick on map width about 25%, no overflow with the longest marker name on the Scene. Report the measured numbers. If the fixture does not contain this row, add it.
- Spacing between fields: a caption must clearly belong to the field below it. Today the caption of the next field sits almost against the control above (for example "Area shape" under the Map Marker row). Add a consistent vertical gap between fields in the shared field styles, matching Road Settings.

## 2. Editor placement and focus (annotation 2, PO decisions)

- **Placement:** The pick panel must be placed exactly the way the Road editor's panel is placed (same dock, same side, same offsets, same behavior). Do not choose a side for it independently. Find how the Road editor decides its placement, reuse that code, and report which side and offsets it gives. Today the pick panel uses `data-atlas-side="right"` and opens over the Foundry sidebar, which the Road editor does not.
- **Focus on the editor:** Whenever a canvas editor is open (the Road editor, the Map Marker editor if it is a canvas editor, and the Terrain pick mode for Map Markers, start nodes and end nodes), all Atlas windows are minimized so the whole focus is on the editor. When the editor closes (pick done, Cancel, Escape, Save), they are restored: only the windows that were open and not minimized before are restored, in their previous position and size, with unsaved drafts intact (the Terrain window keeps its values and the chosen pick appears in it). A window the GM had already minimized stays minimized. Check first what the Road editor already does and reuse that mechanism; fix at the source so every canvas editor behaves the same. Use Foundry's own minimize and maximize for the windows; do not hide them with styles.
- The canvas preview of a Terrain stays visible while its window is minimized.
- Test: windows minimized when an editor opens, restored with the correct previous state when it closes on every exit path (finish, Cancel, Escape, Scene change, error), a pre-minimized window stays minimized, no window closes.

## 3. One window per record (PO bug report)

When "Millstone-Dirwest Road" Road Settings is already open (or minimized), a shift right click on that road opens a second window with the same name; the same happens with a Map Marker's settings. The taskbar then shows several identical entries. Required behavior: if a window for that record is already open, in any state, bring it to the front, restore it if minimized, focus it, and open nothing new. A different road or marker still opens its own window; a closed record opens fresh.

- Find why duplicates open. The window ids contain a random suffix (for example `fvtt-atlas-road-settings-HpcakQSP9Jr2UzDz`), so Foundry cannot see them as the same window. Make the id deterministic per Scene and record, or look the record up in the open window registry before creating one, and apply it at every entry point (canvas shift right click, Road list, Map Marker list, menus, Locate flows).
- Audit every Atlas record window the same way (Road Settings, Map Marker settings, Scene Workspace, Road Types, the Terrain window for a Road, Edit Terrain) and report which could open twice before and after.
- An existing window keeps its unsaved draft and tab; opening it again must never reset it.
- Test: second open of the same Road and of the same Map Marker (open, minimized, behind other windows) reuses the window and restores it; a different record opens a new one; after closing a record the next open creates a new window.

## Not in this round

Creating a new node from the Pick Map Marker panel (annotation 3 of the previous test) is **withdrawn**. Around Map Marker uses Map Markers only. Nodes, including new pending ones, are chosen with Along road.

## Process

Give measured values from the rendered geometry assertions (select, Locate, Pick on map widths and heights, field gap), the Road editor's placement that the panel now reuses, the minimize and restore behavior, and the root causes of items 1 and 3. Say what only the PO can verify live.

No new `!important`, no inline layout styles (the empty `style=""` attribute on the split element suggests script-set styles; remove it if it has no purpose); stored field names and shapes unchanged except the approved v2 additive flag; never change existing native Region shapes, colours, Levels or Behaviors except through the explicit regenerate or Save Terrain paths already defined; bump the version for each build; if CI fails, fix and rerun before reporting.

## Tests

- Rendered widths of select, Locate and Pick on map in the Map Marker row and the Start and End rows, with a long marker name; Locate present and 32 x 32 px.
- Consistent vertical gap between fields.
- Pick panel placement equals the Road editor's placement and never overlaps the Foundry sidebar.
- Atlas windows minimized while an editor is open and restored with their previous state on every exit.
- One window per Road and per Map Marker, and for the other record windows in the audit.
