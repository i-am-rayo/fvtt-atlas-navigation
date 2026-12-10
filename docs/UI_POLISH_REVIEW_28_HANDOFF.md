# Road types, twenty-eighth review: road nodes on the map, pick on map, Terrain across roads

Source: PO request and decisions on 2026-12-09. Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_27_HANDOFF.md`, `docs/ROAD_BREAKPOINT_INVENTORY.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). B4 (saving new Terrain kinds and writing road junctions) stays LOCKED until the PO approves it after live-testing; everything below that writes is built but disabled in this round, and everything that only reads is live.

## PO decisions

- Road nodes are visible on the map when a node anchor is used. Only the selected Road's nodes are fully visible; **other roads' nodes are visible but dim**, because a Terrain can extend over different Roads.
- The GM can click on the map to pick an existing node, or click on a road to create a new junction right there.
- New junctions are created **staged**: nothing is written until Save Terrain; the GM sees no extra step (a background process is fine).

## 1. Road nodes on the map

- A **Show road nodes** toggle in the Terrain window (on by default when the anchor is Road node or the coverage is Along road). It draws a transient, GM-only canvas overlay of the nodes of the Scene's Roads: the selected Road's nodes in full style, other Roads' nodes dim (smaller, lower opacity but still clickable), Map Marker nodes with the marker name.
- Hover labels: for the selected Road "Point N · 12.4 km from start" (distance in the Scene and Atlas units, along the road from the chosen start end); for other Roads "{Road name} · Point N". The currently chosen From, To and Center nodes are highlighted.
- The overlay is owned by the Terrain window (same owner token as the live preview) and is cleared on every close path, error, Scene change and a second Terrain window. Cap the number of drawn nodes sensibly and say how.

## 2. Pick on map

- A **Pick on map** icon button (shared 32 px icon button, tooltip "Pick on map") next to every node or Map Marker choice that uses a node: From, To, Center and the Linear anchor. Pressing it starts pick mode: crosshair cursor, a short hint in the window ("Click a road node, or click a road to add one. Esc to cancel."), Escape cancels, it ends after one pick.
- Use the existing canvas editor focus helper so clicks go to Atlas and not to tokens or other canvas objects; restore focus afterwards. GM only, never writes.
- Clicking within the snap distance (scaled to zoom) of an existing node selects it in the list and updates the preview.
- Clicking a road elsewhere shows a ghost marker at the closest point on the road and creates a **pending new node** (item 3). Clicking something else shows a hint and stays in pick mode.
- Clicking another Road's node or road is allowed (item 4).

## 3. Staged junction creation

- A pending node is held in the window only. It appears in the node lists as "New point on {Road name} (12.4 km from start)" and is used by the preview like any node.
- On **Save Terrain** the build does, in one flow with no extra dialog: a revision-checked road graph write that creates each pending node with the existing create-junction operation (the same code path as road editing, through `savePointEdits`), then the Terrain Region with the new node IDs. One inline note is shown while a pending node exists ("A road node will be added when you save.").
- If the graph write fails, nothing else is written and the window shows the error and keeps its values. If the Region creation fails after the graph write, say exactly that the node was added and can be reused. No automatic rollback.
- Cancel, close and failed saves leave no node behind. Pending nodes are discarded with the window.
- Splitting a segment must not change the road shape or the calculated path length (assert within a tolerance), must preserve Map Markers, and must respect the protections in the inventory.
- **In this round writing is disabled** (B4 is locked): the pick, ghost marker and pending node work in the UI and preview; Save Terrain for anything with a pending node, and for every v2 kind, stays disabled with "Saving is enabled in the next build".

## 4. Terrain across Roads

A Terrain may start on one Road and end on another when the Roads are connected through shared junctions.

- From and To nodes may belong to different Roads. The path is the shortest path through the connected graph; when alternatives exist, the existing alternatives warning and path preview apply and the GM reviews it (no silent choice). The path is limited to 100 edges, as today.
- The Terrain belongs to the Road it is created from (the Road Settings window). In the v2 flag `roadId` is that owner and `pathSegmentIds` may include segments of other Roads; the validator requires a connected, continuous, bounded path. The owner's Terrain list shows "also covers: {Road name}".
- Every graph edit that could change a covered segment or node, on any Road the Terrain covers, is guarded as in the inventory (refuse or warn with a dependency list). Duplicate detection uses the anchors and the path, whichever Road owns it.
- Update `docs/ROAD_BREAKPOINT_INVENTORY.md`: the multi-Road path rule, the validator, matching and duplicate rules, the protection table, the Terrain list wording, and how journey slices behave (unchanged: Atlas measures the route inside the Terrain Region).

## Process

Give measured values for node overlay drawing (counts, dim and full style values), snap distance at two zoom levels and the number of nodes drawn on the PO's road. Screenshots to attach and inspect: nodes shown for the selected Road with other Roads dim; hover label; pick mode with the ghost marker on a road; a pending node in the list; a Terrain preview that crosses two Roads. Say which you could not inspect.

No new `!important`, no inline layout styles; stored field names and shapes unchanged except the approved v2 additive flag; never change existing native Region shapes, colours, Levels or Behaviors except through the explicit Save Terrain in edit mode; bump the version for each build; if CI fails, fix and rerun before reporting.

## Tests

- Overlay styles for selected and dim nodes; toggle; cleanup on every close path; node cap.
- Pick mode: existing node selection within the snap distance, ghost marker on the closest point of a road, escape, other Road allowed, clicks do not reach tokens, focus restored.
- Pending node: appears in lists, drives the preview, discarded on cancel and close, nothing written in this build.
- Staged write plan (unit level, with the write disabled in the UI): graph write before Region creation, failure paths, length and shape preserved, Map Markers preserved.
- Multi-Road path validator, alternatives warning, duplicate rule, dependency guards across Roads, Terrain list wording.
