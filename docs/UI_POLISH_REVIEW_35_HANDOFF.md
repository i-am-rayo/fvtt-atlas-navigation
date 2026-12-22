# Road types, thirty-fifth review: B4, enable saving new Terrain kinds

Source: PO approval of B4 on 2026-12-22 ("I think we can go with B4 already") after live testing of the Terrain window, the node picker, the Map Marker picker and the Road edit prompts. Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_26_HANDOFF.md` (B-group), `docs/ROAD_BREAKPOINT_INVENTORY.md` (section 8 is the v2 contract), then handoffs 27 to 34, then this file; this file wins where they differ. Handoffs 33 and 34 must be finished and green first; say so in the report. Work on `feat/road-types-stage2` (draft PR #558).

**B4 is authorized by the PO by this handoff.** It is the first group that writes. Nothing else is authorized: no merge, no tag, no release, no migration of existing v1 Terrain, no automatic Journey recalculation, no change to approved Journeys, no change to native Region name, colour, Levels, visibility or Behaviors except as written below.

Process rules from handoffs 30 to 34 hold: no screenshot capture, no new Chromium baselines, keep the existing Chromium jobs green, the PO verifies visuals live and the report says what only the PO can verify.

## Current decisions that B4 must follow

- **New Terrain kinds:** Along road (corridor), Around Map Marker with **Grid cells** (marker cell plus N rings, hex or square, as the Scene grid) and **Linear** (a stretch of the road through the marker, total length centered on the marker). Circle, Square and Diamond are not offered for new Terrain; existing v1 circles stay readable, editable and regenerable and are never migrated.
- **Anchors:** Around Map Marker anchors only to a Map Marker (`checkpointIds` holds its ID, `nodeIds` its node). Along road starts and ends at nodes of any Road: existing nodes, Map Marker nodes, or pending new nodes. The path is the shortest path through the connected graph, up to 100 edges; where alternatives exist the existing warning and path preview apply. A Terrain may cover several Roads; `roadId` is the Road it was created from.
- **Width:** fixed 0.5 cells each side for Along road and Linear. Grid cells use rings (0 means the marker cell only). Sizes are entered in the Atlas and Scene measurement units, never invented.
- **Duplicates and overlaps:** only exact canonical duplicates are refused (inventory section 8 identity rule); overlaps are allowed and keep the existing warning and the existing Terrain priority list.
- **Road edits:** the Terrain dependency guard is the prompt policy of handoff 31 (Update or Leave after a move or reshape, confirmation for deleting an anchor node or a Road, nothing for adding or splitting a node).
- **Native movement cost:** the PO declined the thin-Region movement-cost experiment. Keep the existing native cost snapshot and Behavior flow used by v1 Terrain and apply it to the new kinds unchanged.

## Blocks and stop points

Implement in three blocks, each in small commits with CI green between commits and a version bump per build. Stop for PO live testing where stated.

### B4a. Save new Terrain (no road graph writes)

- Enable Save Terrain for Grid cells, Linear and Along road **without pending nodes**, through the existing explicit, GM-confirmed v1 creation path (revision check, permission checks, native cost snapshot, shape signature, then `scene.createEmbeddedDocuments("Region", ...)`), writing the v2 flag exactly as defined in inventory section 8 (strict key set, null rules per kind and shape).
- Shape construction exactly as the inventory: Scene pixels plus the live image origin, native `grid` shapes through the Foundry grid API (offsets from `canvas.grid.getOffset`, breadth first `getAdjacentOffsets`, de-duplicated and sorted; hex uses hex adjacency; gridless is refused with an explanation), corridor and Linear geometry on the road polyline with junction and end rules from the inventory, signature stored for the hand-edit check.
- Exact duplicate refusal naming the existing Terrain, warnings for overlaps, strict validation, and the 100 edge cap with a clear message.
- Save with a pending node stays disabled with a specific reason: "Adding road nodes is enabled in the next build". Remove the general lock line "Saving is enabled in the next build" when a Terrain can be saved.
- The Terrain list in Road Settings shows the new kinds (name, kind, size summary, colour dot, out of date flag) and Locate, Edit, Regenerate and Delete work as for v1 (Edit and Regenerate for v2 arrive in B4b; until then they are disabled for v2 with a reason).
- Existing v1 Terrain saving, editing and regeneration are unchanged.
- **STOP after B4a is green and report for PO live testing.** The PO tests on a backed up World.

### B4b. Edit, Regenerate and shape switching for v2

- Edit Terrain for v2: name, size (rings or length), Road type and costs, and switching a marker area between Grid cells and Linear, under the rule that hand-edited native geometry blocks regeneration. Coverage and anchors stay fixed in Edit as for v1; to change them, delete and create.
- Regenerate v2 per inventory section 8: read the current revision, anchors, path segments, Scene grid and origin and native signature; reject missing or repurposed anchors, a changed chosen path, invalid branches, hand-edited shapes; recompute for an explicit preview; on confirmation update only the same native Region shapes and the module-owned v2 flag, preserving name, colour, Levels, visibility, Behaviors and other flags. No read-time migration.
- The Update Terrain choice of the Road edit prompts (handoff 31) now regenerates v2 Terrain too, with the same checks and per Terrain reporting; skipped Terrain stay out of date.
- Out of date detection for v2 on read, no write.

### B4c. Staged junction creation on Save

- When the draft has pending nodes (created by clicking a bend or double clicking the road in the node picker), Save Terrain first writes the Road graph and then creates the Terrain, in one flow with no extra dialog beyond the existing Save confirmation, which must mention that road nodes will be added.
- Graph write: one revision-checked write per Scene Atlas update, using the **existing** `create-junction` operation through `applyRoadGeometryEdit` and `savePointEdits` (no new node type, no separate flag edits), GM and Scene update permission, exact revision and positions revalidated. The split must not change the road shape or the calculated path length (assert within a tested tolerance) and must preserve Map Markers, Terrain path evidence (split-aware read of handoff 29) and approved Journeys.
- Then the Region creation with the new node IDs. If the graph write fails, nothing else is written and the window keeps its values and shows the error. If the graph write succeeds and the Region creation fails, say exactly that the nodes were added and can be reused, keep the draft, and do not roll back automatically. Cancel, close and failed saves before the graph write leave no node behind.
- A pending node that no longer fits (the Road changed since it was staged) is reported and the draft stays.
- A committed node is removed only by an explicit demote through the existing editor under its existing rules.
- **STOP after B4c is green and report for PO live testing.**

## Safety and data rules

Stored field names and shapes are unchanged except the approved v2 generated Region flag. No writes on read, preview, drag or route evaluation. Every write is behind an explicit GM action and permission check. No v1 migration. Existing native Regions are never changed except through the explicit regenerate or Save Terrain paths named here. No automatic Journey recalculation. Fix at the source rule (no new `!important`, no inline layout styles); use the shared components. Test with real Foundry objects (Region and Scene documents or faithful fakes of `createEmbeddedDocuments`, the grid API with hex and square grids, Color, collections) and real pointer and keyboard events where relevant. Keep the undefined-variable guard green.

## Tests

- Strict v2 validation (key set, null rules, kinds and shapes, path continuity, 100 edge cap, stale anchors); v1 reader unchanged; no writes on read.
- Shape construction for Grid cells on hex and square grids, Linear on a polyline (junctions, ends, a marker not on a road refused with an explanation), Along road across two Roads; signature and hand-edit check per shape.
- Duplicate refusal and overlap warnings; priority list unchanged.
- Save writes the right Region, flag and native cost snapshot and nothing else; permission and revision failures; Save disabled with a pending node until B4c.
- B4b: edit, regenerate, shape switching, hand-edited block, Update Terrain from Road edits for v2, out of date flag.
- B4c: graph write then Region creation order, each failure path, length and shape invariance, Map Markers preserved, nothing left behind on cancel.
- Existing v1 save, edit and regenerate tests still pass.

## Report

Per block: version, commits, CI status, a table of item, status and evidence, measured values from the tests (grid offset counts per ring on hex and square, Linear length in measurement units and cells, path edge counts), what only the PO can verify live, and the PO live test checklist for the block. State that no merge, tag or release was made and that existing v1 Terrain was not migrated.
