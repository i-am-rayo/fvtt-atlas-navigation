# Road types, twenty-seventh review: grid and linear Terrain only

Source: PO live test on 2026-12-09 of build 0.3.13-rc.3.211 (B3 preview) with the 0.3.13-rc.3.212 crash and units fix, and PO decisions. Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_26_HANDOFF.md`, `docs/ROAD_BREAKPOINT_INVENTORY.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). B4 (saving the new Terrain kinds) stays LOCKED until the PO approves it after live-testing this build.

## PO decisions

- Atlas uses hex and square grids, so marker Terrain shapes are limited to **Grid cells** and **Linear**. **Circle, Square and Diamond are removed** for new Terrain (existing v1 circle Terrain stays readable, listable, editable and regenerable as legacy; do not offer Circle for new Terrain).
- **Linear** is measured in distance (the Scene and Atlas measuring units), not in cells, and is not snapped to cells. Example: with 10 km per hex, a 15 km stretch is one and a half hexes long, and a 1 km bridge is a tenth of a hex.
- Sizes everywhere use the Scene's grid distance and units (already fixed in rc.3.212; keep it that way, never invent a unit).

## 1. Grid cells: rings slider with live preview

- Replace the "Grid-cell rings" select with the shared slider and number control: **0** = the centre cell only, **1 and up** = that many rings of cells around it (maximum 8). Caption "Rings around the center cell"; a hint shows the covered width in measurement units (for example "about 30 km across").
- The live preview must draw the covered cells while the slider moves, for hex and square grids. At the moment the grid preview does not show on the live canvas for an Around Map Marker. Find the cause with a real Foundry grid (not only the fixture), state it in the PR, and test with real Foundry grid objects. The preview uses the same visible fill and border as the other previews and is cleared on every close path (handoff 25).
- Grid cells needs NO road: it is available for any Map Marker or Road node, whether or not a Road is selected, branched or not. Remove the "New Terrain needs one simple open Road" message from this kind.

## 2. Area shape as toggle buttons (annotation 2)

Area shape becomes the shared toggle with two options: **Grid cells** and **Linear**. Remove Circle, Square and Diamond from the UI and from the options of the new v2 model; update the validators, tests and the inventory to match.

## 3. Linear in distance (PO decision)

- Fields: **Length** (total length along the road, centred on the anchor) and **Reach each side**, both in measurement units; a hint shows the equivalent in cells (for example "≈ 1.5 cells"). No snapping to cells.
- The anchor is a Map Marker or a Road node that lies on the Road. A marker that is not on a Road disables Linear with a clear explanation; at a junction, use the Road selected in Road Settings.
- Geometry follows the road polyline exactly (partial cells allowed); at a road end it stops; at a junction the stretch continues along the same Road, and if the way forward is ambiguous the preview shows the chosen path with a warning and lets the GM pick, never silently.
- The live preview shows the exact strip.
- Add to the inventory: Atlas journeys measure the exact length of a route inside the Terrain, but how Foundry applies the cost to a dragged token across a partial or narrow Terrain is not established. Keep the experiment protocol (the PO can run it with the existing Along road Terrain at reach 0.25, 0.5 and 1 cell).

## 4. Along road on branched roads (relaxes the earlier rule)

The PO's real road (Millstone-Dirwest Road) branches, so refusing branched roads makes the new node mode unusable. Replace the refusal with the existing behavior of v1: any From and To node or Map Marker can be chosen; the shortest path between them is used; when there are alternative paths the dialog shows the existing warning and previews the chosen path, and the GM must review it before saving (no silent choice). Nodes on a branched road are listed ordered by their path distance from a start end, with the Map Marker names; nodes that are not reachable in a simple order are still selectable. Update the inventory (the "simple open road" refusal becomes this rule; keep the explicit refusal only for disconnected endpoints).

## 5. Control layout (annotation 3)

- The Map Marker and Road node selects (Center, From, To) are too narrow. Make each select take the whole row width except the Locate button, which sits at the far right edge of the row (same right edge as the other fields), 32 px. Long Map Marker names must be fully readable in the closed select; assert rendered widths.
- Check the other selects in the Terrain window for the same narrow width.

## 6. Verify the crash and units fix

The Terrain window crashed with "Terrain: the Scene grid distance is invalid" on a Scene that is configured in kilometres. rc.3.212 changed the Scene grid reading. In the PR, state exactly which Scene value was invalid or missing in that Scene (the shape of `scene.grid` and `canvas.grid`), why the Scene of a kilometre world produced it, and test with a Foundry-like grid object of the real shape. The Terrain window must never crash on a bad measurement: it disables the affected field with an explanation. The PO verifies live that Terrain opens, shows kilometres and survives closing and reopening.

## Process

Give measured values for the slider, the preview cell counts on a hex and a square grid, the select widths and the Locate position. Screenshots to attach and inspect: Grid cells with the rings slider at 0, 1 and 3 on a hex grid (preview visible on the canvas); Linear with length 1 km and 15 km on a 10 km grid (strip preview); the toggle; the wide selects with Locate; a branched Road with Along road alternatives warning. Say which you could not inspect.

No new `!important`, no inline layout styles; stored field names and shapes unchanged except the approved v2 additive flag; never change existing native Region shapes, colours, Levels or Behaviors except through the explicit Save Terrain in edit mode; bump the version for each build; if CI fails, fix and rerun before reporting. B4 stays locked: new v2 Terrain cannot be saved yet.

## Tests

- Rings slider 0 to 8, centre-only at 0, hint in measurement units, live preview cell counts for hex and square grids with real Foundry grid objects, preview cleanup.
- Grid cells works without a Road and on a branched Road; Linear needs an anchor on a Road and explains otherwise.
- Linear lengths in km and mi, partial cells (15 km on a 10 km grid, 1 km bridge), road end, junction ambiguity warning, no snapping.
- Circle, Square and Diamond absent from the UI and the new model; legacy v1 circle Terrain still lists, edits and regenerates.
- Along road on a branched Road: path choice, alternatives warning, ordered node list by distance.
- Control widths: selects fill the row, Locate at the right edge, no truncation.
- The measurement fallback never crashes the window.
