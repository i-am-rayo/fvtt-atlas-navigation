# Road types, twenty-sixth review: Terrain window rows and Locate, then terrain anchors and shapes (design)

Source: PO live test on 2026-12-09 of build 0.3.13-rc.3.204 (2 annotations) and PO decisions on terrain anchors and marker shapes. Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_25_HANDOFF.md`, `docs/UI_POLISH_REVIEW_21_HANDOFF.md`, `docs/ROAD_BREAKPOINT_INVENTORY.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). Part A was implemented in 0.3.13-rc.3.205 and passed automated CI; PO live acceptance remains pending. The PO explicitly approved Part B implementation in groups B0–B3. B4 remains separately gated after the PO live check of B3.

## Part A. Terrain window feedback (implement now)

### A1. Two-column rows in Edit Terrain (annotation 1)

In edit mode the read-only lines run caption and value together ("Terrain coverageAlong road", "From Map MarkerSouth-East Gate"). Show them as rows with the caption in a left column and the value in a right column, with a gap, in the same form-row style as the editable rows (captions aligned with the editable fields' captions): `Terrain coverage | Along road`, `From Map Marker | South-East Gate`, `To Map Marker | West Gate` (and `Center Map Marker | {name}` for Around Map Marker). Fix this once in the shared form-row styles, no inline styles. Assert rendered geometry: caption and value are separate columns with a visible gap, no text touching.

### A2. Locate button next to every Map Marker choice (annotation 2)

Put a **Locate** icon button (shared 32 px icon button, locate glyph, tooltip "Locate {Map Marker name}") to the right of every Map Marker control in the Terrain window: **Center Map Marker** (Around Map Marker), **From Map Marker** and **To Map Marker** (Along road), in create mode as a select and in edit mode on the read-only rows. It pans and zooms the canvas to the currently chosen Map Marker using the same Locate helper as the Map Markers list in Road Settings. It follows the select when the choice changes, does nothing else, never writes, and works while the live preview is shown (the preview stays). Test the three buttons and that the target follows the selected marker.

## Part B. Terrain anchors and marker shapes (PO-approved, staged implementation)

PO decisions, 2026-12-09:

1. **Nodes as anchors.** Along-road Terrain starts and ends at any node of the road (endpoints, junctions, pass-through nodes), chosen from an ordered list, not only at Map Markers. Map Markers remain choosable. A bend becomes a node only through the existing create-junction edit, with explicit confirmation.
2. **Branches and loops.** First release supports simple open roads with a clear start and end. Ambiguous roads are refused with an actionable explanation.
3. **Overlap.** Overlapping Terrain is allowed. Only exact duplicates (same anchors or same marker, same shape and size) are blocked. The existing Terrain priority list decides which Terrain wins for Atlas journey routing; native Foundry movement combines overlapping Behaviors by the active game system. Keep the existing overlap warning and say in the design how the priority list is used by the new shapes. No new conflict logic.
4. **Per-stretch costs stored on the Road (Option C) are deferred.** Atlas journeys keep using Road-wide type and costs plus the Terrain Region slices that the route crosses, with the breakdown already shown in Directions.
5. **Marker shapes.** Around a Map Marker the GM chooses a shape: **Circle** (today's behavior), **Square**, **Diamond**, **Grid cells** (the marker's own cell plus N rings, following the Scene grid, hex or square), and **Linear** (a stretch of the road through the marker, length each way and reach each side, for bridges, fords and gates). Sizes are entered in measurement units (the Atlas measuring-units setting, as Directions uses); stored values stay in the units the saved format needs. Edit Terrain can switch an existing marker Terrain between shapes and change its size, under the existing rule that hand-edited geometry blocks regeneration.
6. **Use case.** One marker Terrain around a city can carry a single Road type cost, replacing many small roads.

### Deliverable: update `docs/ROAD_BREAKPOINT_INVENTORY.md`

Update the existing inventory (keep it one document; rename its title to "Terrain anchors and shapes"), reflecting the decisions above and adding:

1. The v2 generated-Region flag for all coverage kinds: along-road nodes (start, end, approved path segments), marker areas (anchor marker or node, shape, size, rotation if needed, grid ring count) and linear marker stretches (anchor, length each way, reach each side, road). Strict validation rules, tolerant read of v1, no writes on read, matching and duplicate rules for each kind, regenerate rules, how Edit Terrain switches shapes.
2. Exact geometry for each shape in scene pixels and which native Region shape types are used (ellipse, rectangle or polygon, or the native grid shape for Grid cells), including the hex-grid case, and how the existing shape signature and the `modified` check work for each. Verify against the Foundry v14 Region documentation how Modify Movement Cost is evaluated (per grid-space move, token position or footprint, effect of shape width) and state what is known and what needs a live experiment. Include a short experiment protocol for the PO (for example three Along-road Terrains with reach 0.25, 0.5 and 1 cell, dragging a token along and across).
3. Linear stretch geometry: how a point at a distance along the road is found on a polyline, how it behaves at junctions, at the road ends and for a marker not on any road (disabled with an explanation), and which road is used when the marker sits at a junction of several roads.
4. Unit handling: conversion between measurement units and the stored values, limits, and rounding; reuse of the measuring-units resolver.
5. UI plan for the Terrain window: how the shape choice, size fields, the node Start and End lists (ordered, with Map Marker names, highlighted on the map) and "Add break point" (create-junction with confirmation) fit the current window and the live preview; wording; what changes in the Terrain list rows.
6. Updated edge-protection table, test plan and commit checkpoints (model, topology, UI, v2 save and regenerate) with PO gates, as in the current inventory, extended for shapes.
7. Risks and open questions for the PO, if any.

**PO amendment 2026-12-09:** Part B is implemented through separately committed groups, each with passing CI before the next:
- **B0** — Update `ROAD_BREAKPOINT_INVENTORY.md` and this amendment in the same commit; inventory is the governing design.
- **B1** — Pure v2 validators, no-write v1 reader, simple open Road ordered nodes, scene-pixel shapes, Atlas measuring-units conversion, exact duplicate rules.
- **B2** — Graph mutation guards for all potentially destructive node/segment/Road changes, no native Region rewriting.
- **B3** — New Terrain UI, node controls, shape preview and list summaries; **v2 Save disabled** with "Saving is enabled in the next build"; existing v1 Save intact. **STOP after CI and report for PO live review.**
- **B4** — Requires **new explicit PO approval** after the B3 live test; enable v2 Save/regenerate/shape switches and confirmed Add break point. No automatic Journey recalculation. 
All builds use separate version bumps, and a failed CI group must be repaired and rerun before advancing. Unresolved native thin-Region movement-cost questions require the PO's live experiment before B4, as documented in inventory section 8.

## Process

Part A: give measured values for the row geometry and the Locate button size and position; attach screenshots of Edit Terrain (read-only rows in two columns) and of the Terrain window with the three Locate buttons (create mode, both coverage kinds) and say which you could not inspect. No new `!important`, no inline layout styles; bump the version for each build; if CI fails, fix and rerun before reporting. The PO verifies live: the rows and each Locate button.

## Tests (Part A)

- Edit mode rows render as two columns with a gap; captions align with the editable rows.
- Locate buttons exist for Center, From and To Map Marker, in create and edit mode; each targets the selected marker; they write nothing; the preview stays visible.
