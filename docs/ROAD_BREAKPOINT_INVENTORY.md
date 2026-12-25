# Terrain anchors and shapes — Handoffs 21 and 26

**Status: Handoff 26 Part B approved by the PO on 2026-12-09; this B0 revision is the governing design contract. Parts B1–B3 are implementation-authorized but not implemented by this document; B4 requires a separate PO live-test acceptance.**
Source: `docs/UI_POLISH_REVIEW_21_HANDOFF.md`; reviewed after Handoff 20 group C reached green CI. This document is a proposed contract for PO review, not a claim that these capabilities ship. No Scene, Region, graph, World settings or Journey document is changed by writing this document.

## 1. Existing generated-Region ownership, v1 flags and consumers

**Current authority:** Scene Atlas flag owns Roads, nodes and graph geometry; native `RegionDocument` owns its actual shapes, color, elevation/Levels, visibility and Behaviors. Atlas's module flags on that Region provide link metadata and native-cost provenance; they do **not** own the underlying Region's gameplay behavior.

| Source / record | Current v1 contract and validation |
|---|---|
| `scripts/generated-region-model.js` | `GENERATED_REGION_FLAG="generatedRegion"`, `GENERATED_REGION_SCHEMA_VERSION=1`, `MAX_CORRIDOR_EDGES=100`. Allowed **exact** keys: `schemaVersion`, `kind` (`checkpoint` or `corridor`), `roadId`, `checkpointIds`, `widthCells`, `gridSize`, `shapeSignature`. `checkpointIds` is an array with one ID for a checkpoint-area or two distinct IDs for corridor, sorted for corridor. `widthCells` finite 0.25–3; `gridSize` finite positive; signature eight lowercase hex chars from native shape coordinates/type. Unknown fields, duplicate IDs or unrecognized schema fail closed. Null reads as no generated metadata. |
| `buildGeneratedRegionPlan` | Reads `validateAtlas` (schema >=4) and insists both Map Markers belong to the named Road through `roadAndCheckpoint` (`checkpoint.roadId===roadId`). Derives one ellipse around the Map Marker or a corridor of rectangles/ellipses along graph segments. `chainBetween` computes the shortest *image-pixel* connected path, sorting by distance, node/segment IDs for deterministic tie-breaking; records `alternatives` and `routeSelection.segmentIds`. No graph writes; crossing lines do not connect. Segment path more than 100 geometry edges is refused. The transient plan contains `name,kind,roadId,checkpointIds,startCheckpointId,endCheckpointId,points,radius,shapes,generatedRegion,expectedRevision`, plus optional `routeSelection:{alternatives,distancePixels,segmentIds}`. Only the v1 metadata is saved. |
| `scripts/generated-region.js` | `planSceneGeneratedRegion` reads Scene, current canvas image origin and Scene grid. `matchingRegion` finds same `roadId+kind+checkpointIds`, refusing malformed generated flags and multiple matches; it does not use arbitrary native Region proximity. Create verifies revision, shape signature, GM/Scene permissions and native cost snapshot before `scene.createEmbeddedDocuments("Region", ...)`. Regenerate requires one matching native Region, rejects GM-altered geometry (`modified`) and updates **only** native `shapes` and module-owned `generatedRegion` flag after confirmation. Existing native name, color, Levels, visibility and Behaviors remain unchanged. |
| Native Region module flags | `flags[fvtt-atlas-navigation].atlas` links the Region; `generatedRegion` stores anchors/shape hash; `travelPreset` holds a descriptive World Road type ID; `nativeMovementCost` stores the separately confirmed native Behavior provenance. `routingPriority` is a numeric Atlas-only priority; `routingRegionOrder` is a separate **Scene** flag storing ordered Region IDs. None implies a Foundry native Behavior priority. |
| `scripts/region-native-read.js` | `listGeneratedRegions` validates the flag, returns `metadata` or `invalid`, `presetId/invalidPreset`, Region name/id/color, native cost summary, routing priority and `modified` calculated by comparing the actual native Region shapes to stored signature. `sceneRoadSurfaces` copies native shape data for Atlas visual projections. Both are read-only. |
| UI and routing consumers | `scripts/scene-config.js` generator, Road Settings Terrain list, Regenerate, cost/color/priority/ordering controls and preview; `scripts/main.js` GM confirmation flow; `scripts/navigation-foundry.js` Atlas-only route overlay/estimate reading native Region shapes and native cost summary; `scripts/navigation-terrain.js` `orderedRoutingRegions`, `moveRoutingRegion`, `resolveRoutingRegion`, and `createRegionCostMeasurement`; `scripts/region-surface-model.js` player-safe surface visualization. Other read/GM pathways must be enumerated in implementation PR diff/tests before release. |

**Current compatibility hazard:** v10 independent Map Markers can have `roadId:null` while their Node is attached to a Road. The v1 generator's `roadAndCheckpoint` requires literal `checkpoint.roadId===roadId`. A node-based implementation must resolve membership by actual incident Road segments rather than silently assuming a legacy Road hint, and test this explicitly.

## 2. Road graph edits and attached Terrain review (Handoff 31)

**Current policy (2026-12-10):** Terrain dependencies never refuse an
otherwise valid Road or graph edit. Atlas independently validates graph
geometry, author permissions and revision. At **Save**, it inspects affected
native Terrain, confirms destructive operations *before* the Road write and
offers Update/Leave *after* a successful geometry write. Native Regions,
Behaviors, Levels, colour, visibility and approved Journeys never change
without the existing separately authorized v1 Regenerate path.

| Road operation / source | Dependency classification | GM interaction at Save |
| --- | --- | --- |
| `create-junction` / pass-through split | Same original polyline and length, new unsaved node identity | **None**; neither prompt nor block |
| `demote-junction` | If a Terrain start/end anchor is removed, destructive; unrelated pass-through has no attachment | Confirm anchor removal / Cancel, otherwise none |
| `connect-node`, `detach-node`, `detach-branch` | An anchor deleted or detached from its covered Road requires confirmation | Confirm/Cancel before commit; otherwise Update/Leave if covered geometry changed |
| `move-node`, `extend-endpoint` | Existing anchor/path geometry changes | Update Terrain / Leave Terrain after successful Road write |
| `append-road-section` | Existing covered path and anchors unchanged | **None** |
| `reshapeRoad`, `move-bend`, `remove-bend`, `insert-bend` | If an attached section changes shape | Update Terrain / Leave Terrain after successful Road write; otherwise none |
| `mergeRoadGroups` | Owner Road deletion or changes to covered path | Confirm before commit for disappearing Terrain-owning Road; otherwise Update/Leave if covered geometry changes |
| `removeRoad` | Owned unmodified generated Terrain versus covered-only or protected Terrain | Confirm named groups / Cancel before commit; delete only explicitly confirmed unmodified owned Regions; retain affected others out of date |
| Road preview / pending Terrain node | Transient graph, no Save authority | Never prompt, block, or write |
| Map Marker connect/detach/relocate | Marker anchor IDs and node positions, including independent markers; geometry versus association change | Shared confirmation before anchor connect/detach; Update/Leave after geometry Save; no prompt if unaffected |

**Saved-out-of-date state:** Read-only graph/path provenance and native
geometry comparison mark affected Terrain as **Out of date** in the list and
Edit Terrain. No auto-migration, automatic shape rewrite or write-on-read.
Update Terrain uses only existing v1 Regenerate checks after the Road write;
hand-edited Regions, unresolved anchors, changed revisions and v2 flags
remain untouched and are listed as skipped with reasons. **Leave Terrain**
leaves native shapes/flags unchanged. B4 remains locked.

## 3. Ordering Road nodes for user-friendly Start / End selectors

A named Road is a set of **undirected** segments (`roadId`, stable `from/to` Node IDs, optional un-ID'd `via` bends). `listRoadJunctions` reports degree-3 or multi-Road joints, not a sorted list of all Road nodes. The current corridor solver `chainBetween` chooses a shortest deterministic route between specified nodes; it does not declare a canonical Road start or globally sort nodes. Segment-array order must not be mistaken for travel direction. Crossings are not graph joins.

Proposed pure selector projection:
1. Build Road-only adjacency from segment endpoints; validate segment lengths and connected components. Attach Map Marker labels from `checkpoint.nodeId` (not only `checkpoint.roadId`), keeping stable IDs.
2. For a connected, nonbranching open chain (exactly two degree-1 endpoints, all other nodes degree-2): use one deterministic orientation for UI, preferably a saved GM-approved start if one exists; otherwise lexicographically smaller terminal Node ID. Traverse each segment once. Display **Start of road**, **Point 1**, ..., **End of road**, adding the Map Marker name alongside Node identity. A display index is never a persisted reference.
3. For branches (any degree >2), multiple connected components, or loops (no terminal endpoints): do **not** invent one road-wide sequence. Require the GM to choose a branch/path and start/end explicitly. Show selectable branch/path sections with stable Node/segment IDs, or refuse the ambiguous case in first release with an actionable explanation.
4. For multiple possible paths between two Nodes: use the existing `chainBetween.alternatives` signal to require explicit path choice. Persist an approved sequence of `pathSegmentIds`; do not silently reroute a generated Region when a new shortcut appears, branch merges or edge lengths change.
5. Highlight the selected node in a *transient* canvas overlay that respects Scene image padding, current zoom and cleanup. Preview/selection cannot write or move Tokens.

## 4. Proposed generated-Region schema v2 (not implemented)

**Legacy v1 reader remains supported without writes:** `{schemaVersion:1,kind,roadId,checkpointIds,widthCells,gridSize,shapeSignature}`. On read, resolve `checkpointIds` through the current saved Map Marker/Checkpoint `nodeId`; verify the Node belongs to `roadId` by incident segments. Missing/ambiguous/changed anchors return a visible **stale/orphan** state and block regeneration; never guess a node by physical proximity or migrate on read. A valid v1 Region remains listable and displayable from its actual native geometry even when a replan is blocked.

**Proposed v2 explicit GM-authored flag:**

```json
{
  "schemaVersion": 2,
  "kind": "corridor",
  "roadId": "road_id",
  "nodeIds": ["start_node_id", "end_node_id"],
  "pathSegmentIds": ["segment_a", "segment_b"],
  "widthCells": 0.5,
  "gridSize": 100,
  "shapeSignature": "8f7e6d5c"
}
```

For `kind:"checkpoint"` use one `nodeIds` entry and an empty `pathSegmentIds` array. For `kind:"corridor"` require distinct valid Node IDs, connected segments belonging to the named Road, a continuous nonrepeating validated path (unless a deliberately approved loop is modeled), bounded geometry and all existing width/grid/hash constraints. `pathSegmentIds` is *saved route evidence*, not another authority for graph topology. Unknown keys/unsupported future versions fail closed, preserving the native Region.

**Matching v2:** locate Region by normalized `roadId+kind+node endpoint identity+approved path segment identity` (reverse traversal of the same geometric path may be treated as equivalent only after canonicalization). A corridor on another branch with the same endpoints must not be silently merged into the match. Continue current malformed flag and duplicate-match refusal, and retain v1 matching by v1 checkpoint IDs. A v1 Region and a v2 Region with *proven* same resolved Node anchors/path may constitute a duplicate; report it and block creating another until GM resolves it. Do not infer equivalence merely from overlapping native shapes.

**Regenerate v2:** read the current Scene revision, saved node IDs and path segments, current Scene Grid/image origin and current native Region shapeSignature. Reject missing/repurposed anchors, changed chosen path, invalid branches, native GM-edited shapes or unrelated Region conflicts. Recompute temporary geometry for explicit GM preview. On confirmation, update only the same native Region shapes and module-owned v2 generation flag; preserve native name/color/Levels/visibility/Behaviors and all other flags. No read-time migration. Existing v1 remains regenerable by its legacy path where anchors are still unambiguous.

## 5. Add break point from bend (proposed UI/workflow only)

From Terrain dialog, after GM clicks a specific bend: create an ephemeral `create-junction` draft containing `roadId,segmentId,edgeIndex,atVertex:true,x,y,newNodeId,newSegmentId`, using the **existing** `scripts/road-model.js::applyRoadGeometryEdit` operation via `scripts/road-storage.js::savePointEdits`. Do not invent a separate node type or independently edit Segment/Scene flags.

**Proposed confirmation copy:**
> Create a terrain break point at this bend? Atlas will turn this bend into a permanent road node, splitting this road section without changing the road's shape or calculated path length. It will not create a Map Marker or change a native Region. Cancel leaves the Road unchanged.

Require GM + Scene update permission, exact revision and bend coordinates, and preflight on any generated Terrain that references the segment being split. Check that resulting graph path length and traversability remain unchanged within a tested geometric tolerance. On Save, one revision-checked Scene Atlas flag write records the new node/segment. Then re-open the Terrain draft and select the new Node ID; Terrain creation itself remains a separate explicitly confirmed action.

**Undo:** Before Save, ordinary editor Undo removes the staged operation with no document changes. After Save, a second *explicit* `demote-junction` is possible only if it remains a degree-2 pass-through of one Road, has no Map Marker, no v1/v2 Terrain interval or approved Journey dependency, and has not been modified/concurrently connected. A committed node cannot be silently removed by Cancel.

## 6. Does Atlas Journey routing need per-stretch Road types?

| Option | Cost / benefit | Integrity concern |
|---|---|---|
| **A — native Terrain Regions only** | Minimal Road schema; Region Behaviors handle Foundry Token movement. | Atlas currently derives a Road fallback cost from one `travelPresetId` for the entire Road. Region costs are native/system-managed, can be manually edited or disabled, may be inaccessible to players and have different overlapping rules. Journey preview can therefore disagree with actual native movement or omit a 10% Natural path stretch. |
| **B — infer Atlas stretch costs from generated Regions** | Less explicit data duplication, reuses new Terrain Regions. | Native Regions can be altered by another GM or module, overlap, and are *not* Scene Atlas-owned. Replanning after redraw/reload might silently change an approved Journey, and native Behavior priority is system-defined—not Atlas routing priority. Failure handling becomes brittle. |
| **C — Road-authored stretch assignments, native Region representation separate** | Requires new versioned Road data and explicit path interval graph validation. Provides stable, auditable Atlas Journey estimates per section while native Regions continue to govern their own Behaviors. | More schema, validation, overlap and recovery tests; explicit precedence needed with current Road-wide defaults and per-Road cost overrides. |

**Recommendation: C (future separate PO-approved phase).** Store Road-authored segment/path stretches with stable node/segment identity and selected Road type on the **Scene Atlas Road**, not in native Region flags. A 90% Trail / 10% Natural path Road must be represented as bounded, nonoverlapping Road intervals that reference actual graph segments. Let Atlas calculate estimated costs from those assignments, with an explicit precedence of *stretch Road type → Road-specific movementCostOverrides (if chosen by PO to apply across all stretches) → Road default* and an explicit rule to avoid double-counting native Region effects. Native Region Behaviors remain their own gameplay mechanism. Resolve the precedence and whether Road-wide override applies to every stretch with PO **before** coding. Never recompute or rewrite the costs of an already approved Journey or recovery Journal silently.

The new Road `movementCostOverrides` field introduced under Handoff 20 (Scene Atlas schema v11) is **not** a stretch model. A future stretch field would need another strictly versioned schema, explicit GM Save and migration/legacy readers; **no such field is added now.**

## 7. Proposed acceptance, test and commit checkpoints (future; not authorized)

| Checkpoint | Scope / tests | Required gate |
|---|---|---|
| 21-A — pure model contracts | v1/v2 flags, strict validation, no read writes, v10 independent Map Marker resolution, missing anchors and duplicate matching; branched/looped/disconnected paths and stable-order labels | Node tests + architecture check; PO approval of flag/segment path model |
| 21-B — topology integrity | Each graph edit above with referenced and unreferenced Nodes; Create junction length invariance, rollback/Cancel, committed demotion refusal, concurrent revision mismatch, retained Map Marker IDs | GM scene test and negative tests; no native Region mutation |
| 21-C — UI preview / native association | ApplicationV2 Terrain Start/End controls, translatable Node names, keyboard/ARIA, modeless focus/draft preservation, canvas highlight cleanup, native v1/v2 regeneration and duplicate guard | Chromium screenshots and PO live GM/non-GM acceptance |
| 21-D — optional Road stretch Journey costs | Only if Option C and cost precedence are approved. Test segment-specific costs, route alternatives, approval/resume immutability, interruptions and Journey Journal recovery | Separate draft PR/PO acceptance; never combined with speculative break-point release |

**Suggested future commit sequence:** (1) schema/validator + v1 tolerant reader (no writes) → CI; (2) pure ordered path selection + topology-dependent guard → CI; (3) transient UI and existing create-junction staging → CI; (4) explicit v2 Save/regenerate adapter with native Region protection → CI and PO live; (5) only after another PO decision, Road-authored stretch cost schema and Journey calculations in a separate revision. Bump each test candidate and retain draft PRs. No branch merge or release without PO approval.

**Unresolved PO choices:** how branches/loops are selected (initial refusal vs explicit path editor), whether existing native Regions overlapping a new v2 Region should be treated as conflicts, and per-stretch cost precedence relative to Road-wide overrides and independently authored native Regions. These are acceptance questions, not defaults to silently invent during implementation.

**Historical Handoff 21 stop (superseded by Handoff 26 PO amendment):** This was the earlier inventory-only boundary. The approved B0–B3 implementation sequence and B4 gate are below.


---

## 8. Handoff 26 controlling decisions and v2 shape contract (B0, approved)

This section supersedes any earlier "proposed", "not authorized", overlap-conflict, or Road-stretch-schema recommendation above. It is a design and test contract, not a claim that B1–B4 code already exists.

- **Anchors:** a node ID on the selected Road is authoritative; a Map Marker choice resolves through that marker's `nodeId`. Existing v1 `checkpointIds` remain readable in place and never trigger a migration write.
- **Topology:** support one connected, nonbranching, open Road only. Reject road-wide ordering for disconnected graphs, degree ≥3 nodes, loops and alternative paths, with a message identifying the Road and telling the GM to simplify it or choose another Road. No automatic path selection.
- **Overlaps:** allowed, including unlike kinds and sizes. Reject only exact canonical duplicates. Keep the existing warning and existing Atlas Terrain priority list unchanged. Native Foundry Behavior cost resolution is independent of Atlas's ranked Journey routing. Never infer a new per-stretch Road schema; Road-wide cost, explicitly crossed native Terrain slices and the Directions breakdown remain as implemented.
- **Native authority:** the v2 generated-Region module flag is provenance, not native geometry authority. No update to native `RegionDocument` shapes, colour, Levels, visibility or Behaviors on read, preview, drag, route evaluation or a Road graph edit. B4 can edit only on explicit Save Terrain with the native hand-edited-shape check.

### Exact v2 flag proposal

The **only approved stored-format addition** is `flags.fvtt-atlas-navigation.generatedRegion` schema v2. Existing Scene Atlas, Road, Marker, Journey, native Region and Behavior schemas and stored field names are unchanged. V1 remains byte-for-byte intact. V2 keeps common v1 field names, and adds only explicitly versioned shape/anchor fields:

```json
{
  "schemaVersion": 2,
  "kind": "corridor",
  "roadId": "road-a",
  "checkpointIds": [],
  "nodeIds": ["node-start", "node-end"],
  "pathSegmentIds": ["seg-1", "seg-2"],
  "widthCells": 0.5,
  "gridSize": 100,
  "shapeSignature": "0123abcd",
  "areaShape": null,
  "rotationDeg": null,
  "gridRings": null,
  "lengthEachWayCells": null
}
```

For `kind:"checkpoint"` (area), `nodeIds` has exactly one node and `pathSegmentIds` is empty. `checkpointIds` has one Map Marker ID only for a marker-anchored area; it is empty for a deliberately node-anchored area. `areaShape` is `"circle"|"square"|"diamond"|"grid"|"linear"`. Circle/Square/Diamond use `widthCells` as the radius or half-extent and `gridRings:null`; Grid uses integer `gridRings` (0 includes the anchor cell) and `widthCells:null`; Linear uses `widthCells` as reach each side and `lengthEachWayCells` as length in each direction, with `gridRings:null`. For `kind:"corridor"`, `areaShape`, `rotationDeg`, `gridRings` and `lengthEachWayCells` are null; `widthCells` is the reach each side. No v2 writer exists until B4.

**Strict validation:** object with exactly the documented keys; literal schema 2; known kind/shape; nonempty bounded stable IDs; `roadId` exists; unique valid node IDs and segment IDs; all referenced edges belong to that Road; endpoint incidence and continuous approved traversal; 1 node for area, 2 distinct nodes for corridor; null fields are exclusive by kind/shape; finite safe size, rotation and grid values; lowercase eight-character hexadecimal signature; positive current `gridSize`; finite bounded geometry and a maximum of 100 corridor polyline edges and 400 grid offsets. Fail closed for unknown keys, unsupported future versions, non-finite coordinates, invalid anchor association, ambiguous Road topology or path change. The marker in `checkpointIds` must exist and resolve to exactly the saved `nodeIds[0]`; a moved, reattached, deleted or repurposed marker is stale, never silently followed. For v1, preserve the current strict flag validator and implement a separate tolerant **read-only** projection through each current marker `nodeId`; report stale/orphan instead of silently upgrading.

**Matching/duplicates:** canonical identity is `roadId + kind + node anchor(s) + approved ordered pathSegmentIds + areaShape + normalized size/rotation/gridRings` (and the marker ID if explicitly anchored to a marker). Reverse traversal of the identical simple corridor and its reversed segment path is equivalent. Distinct paths or differently sized/shaped areas are not duplicates. V1-to-v2 equivalence requires proof of identical resolved node anchors, segment path and actual shape/size; a coincident native bounding box alone never proves identity. An identical candidate is refused with the matching Region name; overlaps are warnings only. Keep all existing Atlas routing-priority values and ranking/order behavior as-is for every new shape.

### Shape construction in Scene pixels and native shape types

Let `p=(x,y)` be the saved Scene-image-relative node, `o` the live Scene image origin, `g=scene.grid.size` pixels per cell, and `r=widthCells*g`. Native Region coordinates are `P=p+o`; never store camera pan, zoom or current canvas padding in node data.

| Choice | Pixel geometry | Native Region shape | Notes |
| --- | --- | --- | --- |
| Circle | center `P`, radii `(r,r)` | `ellipse` | Existing v1 behavior, rotation 0 |
| Square | `[P.x-r,P.y-r]` to `[P.x+r,P.y+r]` | `rectangle` | Axis aligned in B3; rotation 0, use explicit polygon if a later approved rotation needs it |
| Diamond | polygon vertices `(x,y-r),(x+r,y),(x,y+r),(x-r,y)` | `polygon` | Clockwise, closed by native engine; explicit `origin` |
| Grid cells | anchor offset plus N rings of adjacent offsets | `grid` (`GridShapeData.offsets`) | Use `canvas.grid.getOffset(P)`, breadth-first `getAdjacentOffsets`, de-duplicate and sort `{i,j}`. Hex uses native hex adjacency, not square Chebyshev distance; gridless refuses |
| Along-road corridor | for each polyline edge with tangent `t`, offset both sides by `r * (-t.y,t.x)`; add radius-`r` end/vertex disks | `polygon` edges + `ellipse` caps | Retain v1 union method, deterministic edge order and 100-edge bound |
| Linear through marker | take arclength interval `[max(0,s-L),min(D,s+L)]` on the selected Road, then construct the same corridor union at reach `r` | `polygon` edges + `ellipse` caps | `L=lengthEachWayCells*g`; clipping and actual lengths are shown, not extrapolated |

Grid offsets are native grid-space identities; the World/Scene geometry and `gridSize` are validated against the current Scene before B4 regeneration. Grid offsets are not treated as square pixel cells when the Scene uses a hex grid. The native `GridShapeData` data model and constructor/options must be validated against the actual v14 runtime before B4 writes; B3 preview can draw a transient overlay without assuming the native serialized shape has already been accepted.

**Signature and modified check:** v1 FNV-1a eight-hex signature remains exactly unchanged. Extend the same deterministic algorithm for v2 to normalize all native serialized fields per shape type: `ellipse` fields; `rectangle` origin/dimensions/rotation; `polygon` vertices; and `grid` unique sorted offsets including any native-required origin/rotation fields. Canonicalize numeric `-0` to 0 and reject nonfinite values; do not round native coordinates to make mismatches disappear. `modified = shapeSignature(actual region.shapes) !== saved shapeSignature` must block geometry edits and regeneration for *every* v2 shape. Editing name or native cost cannot silently bless modified geometry. After an explicitly confirmed, successful B4 Save, replace the signature only for the exact newly committed shapes; reject stale Scene revision or Region/Behavior changes.

### Linear stretch sampling and ambiguity

Compute cumulative lengths of each Road polyline in saved image coordinates, including `via` bends. A point at distance `s` lies on the unique edge whose cumulative interval contains `s`; interpolate `a+(b-a)*(s-cumulativeBefore)/edgeLength`. Reject zero/nonfinite edges. On a simple open Road, orient deterministically by the lexicographically lower terminal node ID, as Handoff 21 described. A marker at a pass-through node is located at that node's cumulative arclength, not its visual closest point. At road ends clamp the interval and communicate that it is shorter than requested. At a degree-2 junction on the same Road, continue through its validated next segment. At a graph branch/loop or competing paths refuse until a later separately approved path UI exists. If the marker has no incident segment on the chosen Road, disable Linear with "This Map Marker is not on the selected Road." If it touches several Roads, require an explicit Road selection first; do not combine roads or silently choose an alternative. A bend becomes eligible only after the existing confirmed `create-junction` operation in B4.

### Measurement units, limits and rounding

Use `resolveAtlasMeasuringUnits`, `atlasDisplayDistance`, and `atlasSceneDistanceFromDisplay` from `scripts/navigation-measure-units.js`; do not create a second conversion table. Native Scene grid `distance` and `size` provide `widthCells = sceneDistance / grid.distance` and `pixels = widthCells * grid.size`. Display in km or mi as selected by Atlas; a Scene with unrecognized units must show its explicit Scene units instead of pretending conversions succeeded. The UI may show four decimal places, but preserve the unrounded draft for validation and do not persist rounded display strings. Validate before B4 Save: radius/reach 0.25–3 cells in quarter-cell increments (legacy behavior), Linear each-way length 0.25–20 cells in quarter-cell increments, Grid rings integer 0–8, rotation 0 for the initial UI, and no greater than 400 offsets. Reject NaN, infinite, under/overflow, conversion that cannot be represented at the allowed step, and zero-length clipped geometry with a readable message. No silent clamp, save-time rescale, or re-interpretation of v1 stored grid-size values.

### Native Foundry v14 movement-cost behavior: verified versus live experiment

Official v14 API references: [ModifyMovementCostRegionBehaviorType](https://foundryvtt.com/api/v14/classes/foundry.data.regionBehaviors.ModifyMovementCostRegionBehaviorType.html), [Token._getMovementCostFunction](https://foundryvtt.com/api/v14/classes/foundry.canvas.placeables.Token.html), [Token.createTerrainMovementPath](https://foundryvtt.com/api/v14/classes/foundry.canvas.placeables.Token.html), [GridShapeData](https://foundryvtt.com/api/v14/classes/foundry.data.GridShapeData.html), [BaseGrid.getAdjacentOffsets](https://foundryvtt.com/api/v14/classes/foundry.grid.BaseGrid.html).

**Documented:** The Token movement cost function calculates costs for individual grid-space moves in square/hex grids; a token spanning multiple cells uses the median of its grid-space movement costs, except any infinite cost makes total cost infinite. The terrain path is split into pre/post Region enter/exit waypoints and resolves effects from potentially applicable Regions through the active system's `CONFIG.Token.movement.TerrainData.resolveTerrainEffects`. This is not a guarantee that every thin Region touching a token footprint incurs a cost.

**Not proved by API documentation:** whether a 0.25-cell or 0.5-cell corridor affects a token traveling parallel without its center inside, exactly which partial cell is sampled near a boundary, effect of dragging versus native programmed movement, hex corner cases, and any system-specific overlapping cost precedence. Atlas must not claim its Journey priority order controls native Behavior combination.

**PO live experiment protocol (before B4 approval):** In a disposable Foundry v14 Scene with a known grid distance and a single known cost Behavior, create three explicitly identified Terrain Regions with the same Road type/cost multiplier and reaches 0.25, 0.5, 1 cell. Use both square and hex grids; perform 1x1 and 2x2 Token travel along the centerline, parallel just outside, and perpendicular across, from both directions. Record measured native distance/cost, exact token positions/grid offsets, system ID/version, Region shape pixel dimensions, screenshots and whether cost acts on entry, exit or each traversed cell. Then overlap two Regions with different multipliers and compare native results with Atlas Directions; check reload and disabled Behavior. If narrow movement is inconsistent with the intended design, block B4 Save until the PO selects a minimum reach or warning wording. B1/B2 pure validation and B3 non-saving previews can proceed without making an unsupported cost promise.

### Terrain UI and native Save boundary

Create/edit window: display coverage; for Along road provide Start/End node selectors in unique graph order ("Start of road", "Point 1", … "End of road"), append every node's Map Marker name(s) and an accessible transient Locate/highlight action. Map Marker choices resolve to stable node identity, never store display index. For area, provide a Circle / Square / Diamond / Grid cells / Linear segmented choice (five options should use a shared labeled select, per Atlas UI standards), relevant size fields in Atlas measurement units, Grid rings, and Linear Road/each-way/reach fields. Hide inapplicable controls while keeping the draft. All changes update the single window-owned canvas preview; Cancel/X/Escape/Scene switch clears the overlay and restores drafts, without writes. Update Terrain list rows to include shape, anchor(s), visible measurement and Road type/cost summary; keep existing warning for overlaps and priority ordering.

B3 shows these controls and previews but disables new v2 Save with the exact hint **"Saving is enabled in the next build"**; existing v1 create/edit/save behavior stays available. B4, only after PO live approval, adds explicit Save/regenerate for v2, edit shape/size switching subject to the same native modified-shape refusal, and "Add break point" at a selected bend using the existing `create-junction` edit with explicit confirmation, revision checks, preserved original Road length and no Region edit. No separate bend-to-node writer.

### Edge protection (supersedes incomplete Handoff 21 table)

| Graph edit | Referenced v1/v2 Terrain dependency | Required B2 behavior |
| --- | --- | --- |
| Demote junction | Node anchor or corridor path touches demoted junction | Refuse and identify Terrain/Node; no silent remap |
| Connect node / split by connection | Existing node/segment identity or approved path changes | Refuse when referenced, including new alternative path |
| Detach node / detach branch | Anchor, marker-node association or path segment impacted | Refuse before Scene write |
| Merge Roads | Any generated Terrain uses merged/deleted Road or its topology | Refuse until GM explicitly disposes of Terrain |
| Delete Road | Any Terrain references Road/segment/marker association | Refuse; never delete/update native Region automatically |
| Move node / reshape segment / move bend | Native geometry would cease to match saved Terrain | Refuse when any referenced node/segment or approved path is touched |
| Create junction / split segment | Referenced segment would be replaced or path invalidated | Refuse by default; B4 deliberate break-point flow separately confirms and only on unaffected Terrain |
| Marker relocate / detach / remove | V1 marker anchor or v2 marker-associated node changes | Refuse when referenced; never follow marker to a new Node on read |
| Unreferenced edits | No affected Terrain reference | Preserve normal authorization/revision validation; never broad-block whole Scene |

Inspect all public mutation paths and adapters, not just UI buttons. On stale flags or invalid native Region provenance, reject potentially destructive graph writes until the GM resolves the ambiguity; preserve other unrelated native Regions. Tests must prove unchanged Scene revision and native Region collection after every refused edit.

### Test sequence and PO gates

| Group | Code/test objective | CI and PO gate |
| --- | --- | --- |
| A | Shared Terrain rows, Locate actions, create/edit preview retained | `.205` green CI; PO visual verification outstanding |
| B0 | This inventory + Handoff 26 Part B amendment | Commit together and require green CI before B1 |
| B1 | Pure v2 model, tolerant v1 reader without writes, deterministic simple-open Road order; geometry/unit conversion/duplicate rules | Unit and property tests incl. hex offsets, reverse paths, invalid/stale flags, real native collections and Color objects; green CI |
| B2 | Fail-closed dependency checks for every graph edit in table | Negative mutation tests, revision checks and native Region untouched; green CI |
| B3 | Form controls, node list/highlights, all shape previews, clear disabled v2 Save; keep v1 Save | DOM/Chromium state and geometry assertions, keyboard and GM/non-GM, screenshot captures; green CI; **STOP for PO live test** |
| B4 | Only after explicit PO acceptance: v2 Save/regeneration, edit shape switching, confirmed Add break point | Separate version/commit/CI/live verification; no merge/release without PO approval |

**Open validation risk, not a prerequisite decision for B1–B3:** precise native cost effects for thin Regions and large Tokens remain an experiment, not a guessed rule. **B4 cannot be accepted before the PO reviews the result.** There is no other unresolved policy choice in this B0 scope: branches/loops refuse, overlaps allowed, Road-stretch schema deferred.

## Handoff 27 approval delta — Grid cells and Linear only

The PO's 2026-12-09 decisions supersede the earlier Circle/Square/Diamond proposal for **new v2 Terrain**. The only allowed new area types are `grid` and `linear`; Circle remains exclusively supported by the existing v1 Region reader/editor and is not exposed as a v2 Save option. Existing v1 native Regions, shapes and Behaviors remain unchanged.

- Grid cells has an integer rings slider 0–8, where zero means only the centre native grid cell. The native Scene grid determines hex or square cell adjacency/vertices. This area type does not require a Road; when a Road is absent, v2 `roadId:null` may represent a standalone node or Map Marker anchor.
- Linear is an exact distance along the selected Road, centred on its Map Marker/node anchor. The form shows total `Length` and `Reach each side` in Atlas/Scene units; `lengthEachWayCells` in the additive v2 flag remains the half length in grid distances, including fractions of a cell. No quarter-cell rounding is permitted for Linear.
- A branched Road's nodes are listed by shortest on-Road distance from a stable start terminal, not segment-array order. A corridor selects the deterministic shortest path between explicitly chosen nodes via the existing shortest-path solver. Alternatives are reported for GM review; disconnected endpoints are refused. The existing 100-section / 100 geometry edge safety ceilings still apply.
- Native Region movement cost for a 0.1-cell bridge or thin Linear strip remains a **live empirical unknown**. Atlas Journey distance slices use exact road/Region intersection geometry and do not authorize silent rerouting or recomputation of previously approved Journeys.
- All v2 writer operations and staged junction writes remain **disabled** until a separate PO approval of B4. No native Region or Road flag is changed by a preview.

## Handoff 28 item 4 — Multi-Road Terrain provenance and routing

A new v2 corridor is allowed to start on one named Road and finish on another **only through existing shared graph node identities**. A crossing with separate node IDs is not a junction. The v2 `roadId` remains the Road Settings owner; the existing `pathSegmentIds` may hold segments from all traversed Roads. No additional persisted field, migration or Road stretch schema is authorized.

| Case | Preview / validator | Graph dependency protection |
| --- | --- | --- |
| Shared junction on two Roads | Deterministic shortest path across both Roads, with ordered, bounded `pathSegmentIds` | Every referenced Road's covered segments and nodes protected |
| Visually crossing Roads, separate IDs | Disconnected; refuse without write | No auto-connect / no implied junction |
| Alternative route | Show shortest path with alternatives warning; no automatic Save authority | Changed path identity invalidates saved v2 evidence |
| Native Region on unrelated Road | Overlap allowed; only exact duplicates refused | Independent topology edit allowed |
| Segment move, reshape, delete, Road merge or node movement | Stale/invalid provenance stops execution | Fail-closed guard before Scene revision write |
| v1 legacy Terrain | Remains Road-local, no migration on read | Native Region unchanged |

**Duplicate equivalence:** for v2 *corridors* compare saved/reversed anchor IDs and ordered/reversed path segment IDs, shape, grid and width; owner `roadId` does not make an otherwise identical corridor different. Distinct overlapping paths are allowed. For v1 equivalence, use the existing resolved marker identity and unchanged native shape authority; never assume that intersecting bounds prove equality.

**GM Terrain list:** the owner's entry displays `also covers: {Road name}` for the sorted, distinct additional named Roads in its approved path. For Journey playback, Atlas continues to measure the confirmed route's intersection with native Regions; no approved Journey, Journal, Token, time or resource state is recalculated or replayed because of this provenance update.

B4 remains locked. All v2 changes here are read/preview/validation only. Existing v1 edit Save is unchanged.

## Handoff 29 item 3 — Fixed creation width

The GM-facing v2 Along road and Linear movement bands always preview `widthCells:0.5` **each side** regardless of any stale draft input. The creator shows the read-only hint **Width: 0.5 cells each side**, without a Reach field. Grid cells retain native rings; Linear retains its independently measured Length. New shape flags remain **unsavable until B4**. The strict v2 reader still accepts valid historical width values; it does not normalize saved native Regions on read. Existing v1 corridor Terrain retains its stored width exactly and the Edit window displays that width without exposing a Reach mutation control. No approved Journey is recomputed.

## Handoff 29 item 4 — Lossless split-aware Terrain dependencies

A GM-authored `create-junction` can split exactly one covered Road section at a pass-through point **without changing the existing Road polyline or length**. The preflight examines the before/after graphs without writes. It accepts only an unchanged Road catalog, unchanged Map Markers and prior nodes, exactly one added pass-through node and segment, preserved segment attributes, and an ordered geometric path proven identical within 0.001 image pixels in both directions. More complex simultaneous edits remain blocked unless explicitly proven; no dependency bypass is granted to a reshape merely because its endpoints are unchanged.

| Graph edit | Guard action | Why |
| --- | --- | --- |
| One lossless `create-junction` split | **Allow** | Stable anchors and geometric coverage unchanged |
| Move or reshape covered segments | **Block** | Terrain's saved path geometry changes |
| Move/delete a saved anchor node | **Block** | Authoritative anchor identity or position changes |
| Demote a referenced node | **Block** | Saved anchor/path identity disappears |
| Connect, detach, merge, delete affecting protected path | **Block** | Traversal/owner/dependencies change |
| Other Road with no protected segment/anchor | Allow | No dependent Terrain coverage |

**Read-only split resolution:** a saved v2 `pathSegmentIds` can be interpreted as the same ordered current shortest path plus newly inserted pass-through continuation segments. These must remain on the same named Road as adjacent saved segments, connect through degree-2 unmarked nodes, preserve the stored segment order and obey the existing 100-edge ceiling. The resolved path is used for duplicate/list/dependency evidence. V1 marker-anchored routes continue to resolve through the present Road graph and retain their original flags. The stored `generatedRegion` flag and native Region geometry/signature are **never rewritten by the reader or Road editor**.

**Integrity limitation:** the v2 flag records segment IDs, not immutable historical polyline snapshots. After an unrelated external mutation/reload, a reader cannot prove the history of an inserted section by IDs alone. Therefore, the authoritative lossless-geometry check occurs at the revision-checked Road writer's before/after dependency boundary; ambiguous later graph states fail closed where current path/anchor evidence is inconsistent. No unverified split is a license to regenerate native Regions.

Blocked operations identify the Terrain and affected Road and require explicit GM review/edit or deletion. No automatic Journey, Levels, Region Color, Behaviors, Journal or Token changes occur. B4 remains locked.

## Handoff 29 item 5 — Terrain one-row layout and anchor-derived Name

The shared `createSettingsFieldRow` gains an explicit Atlas-owned `atlas-grid` presentation variant. Terrain create and Edit rows use this instead of Foundry's `form-group`, whose native row/caption rules introduced a second stacked control slot and dark empty boxes in the PO screenshots. Each row renders exactly two children: the left caption and the right control. Shared token-based CSS uses a 1fr / 1.5fr grid, `--atlas-gap-field` spacing and `--atlas-control-height` minimum height. Do not create extra empty input containers, override Foundry globally, or use inline CSS/ `!important`.

New Terrain Name is computed only from **both chosen actual anchors** for Along road or one chosen anchor for an area. Labels prioritize the chosen Map Marker, otherwise named Road + node role; a pending new point uses `New point on {Road}`. Until all required anchors exist, the name stays empty. A manually edited name is preserved; existing native v1 Edit names remain authoritative. The default is presentation-only and does not authorize a v2 Save, graph write, Scene migration, or Journey recalculation.

Chromium geometry asserts all Terrain rows remain two-column, with only the caption/control children, aligned vertical centres and unchanged 32px icon actions. Those fixtures do not constitute PO live Foundry acceptance.

## Handoff 30 — marker area anchor removal (PO decision, 2026-12-09)

This section supersedes the earlier v2 standalone Road-node area anchor
proposal. New `kind:"checkpoint"` v2 Grid cells and Linear previews require
exactly one saved Map Marker identity in `checkpointIds`, with its authoritative
Node in `nodeIds`. A Road node without a Map Marker is not an eligible v2 area
anchor. The `Terrain anchor` toggle and `Center node` selector are removed.
Along road keeps distinct start/end Node identities, including marker nodes.
Field names and persisted shapes remain unchanged. The v1 reader and explicit
edit Save remain intact. B4 is locked: no v2 save or graph write, native Region
mutation, or approved Journey replan.

### Handoff 30 item 6 — Linear control measurements

Linear area creation uses a shared paired slider/numeric field with the native
Scene/Atlas configured distance unit and its grid-cell equivalence on the same
row. The slider covers total Length from **0.1 to 10 native grid cells**;
direct number entry can reach the existing validated maximum of **40 total
cells** (20 each direction). Both limits are converted into configured
measurement units by the existing unit adapter. The form does not expose a
width hint or a Reach mutation control. Historical v1 widths and Regions are
unmodified; B4 remains locked.

## Handoff 31 — superseding Road edit policy (PO, 2026-12-10)

The restrictive protection/refusal table in section 2 and the historical
Handoff 29 "Block" entries are superseded for Road editor operations.
Native Regions remain unchanged unless the GM explicitly updates them via the
existing v1 Regenerate path, after the separate Road write. Read-only evidence
detects out-of-date Terrain; it never repairs provenance on read.

| Road edit | Terrain review at Save | Native Region effect |
| --- | --- | --- |
| Add Road node, pass-through split/merge, unrelated edit | None | None |
| Move anchor node, move/insert/remove bend, extend or reshape covered segment | Ask Update Terrain / Leave Terrain **after Road Save** | Only successful explicitly chosen v1 Regenerate updates shapes + Atlas generated flag |
| Demote, detach, connect or remove a saved Terrain start/end anchor | Confirm / Cancel **before Road Save** | Leave native Region intact; mark out of date on read |
| Delete a Road with attached Terrain | Confirm named deletion and retention groups / Cancel **before Road Save** | Delete only explicitly confirmed unmodified generated Regions owned by the deleted Road; keep covered-only, hand-edited and unresolved Terrain out of date |
| Failed v1 regeneration, modified native shapes, unresolved anchors | Report Terrain name and reason; skip | Never overwrite native edits or Behaviors |
| Attached v2 Terrain | Name it in prompts; report update unavailable until B4 | No v2 save or regenerate |

The Road graph remains independently revision-checked. Cancelling a destructive
confirmation writes nothing. B4 remains LOCKED and the new v2 Save remains
disabled with "Saving is enabled in the next build". The pre-existing approved
Journey never changes.

**PO correction (2026-12-25):** This deletion policy supersedes the original
retain-all sentence in handoff 31 and the older refusal tables above. Direct
Map Marker connect, detach and relocation share the same review, including
independent Grid-cell marker anchors when no Road ID changes. A marker
association change requires confirmation before the graph write; geometry-only
relocation offers Update/Leave afterward. The B4 authorization in handoff 35
remains in effect: v1 and v2 Regenerate use their existing explicit paths. No
automatic Region writes or approved Journey recalculation. Road deletion
rechecks the confirmed native Region provenance before deleting only the
unmodified owned group.

## Handoff 32 — Terrain UI source of truth (2026-12-21)

Supersedes the historical Handoff 26/29 two-column Terrain form prescription.
Every Terrain create/edit field is `form-group atlas-terrain-field-row` with a
caption on the first line and full-width control on the next, using shared
spacing and control heights. Read-only edit fields follow the same order.
Pending nodes, Locate and picker behavior remain transient; B4 remains locked.

### Handoff 32 item 2 — picker proportions

Each stacked Map Marker field splits its control line into 3fr/1fr
(75% / 25% of free track space): selector + 32px Locate in the
three-quarter track, short Pick on map button in the one-quarter track.
Empty Start/End nodes reserve the same tracks for placeholder + Choose;
selected nodes place name + Locate left, Change + Clear icon actions right.
Truncate long names; no inline layout or extra hints.

### Handoff 32 item 3 — visible glyph selection and modeless pick help

**Reproduced source cause:** a non-dot Map Marker glyph is drawn above the
saved Node by its icon half-height plus 14 screen pixels, but H31's
`terrainCanvasMarkerPick` only measured from the underlying Road Node with a
14-screen-pixel radius. Clicks directly on the visible marker glyph could
therefore miss. H32 uses the same `checkpointMarkerPosition`,
`checkpointCanvasSize` and `resolveCheckpointAppearance` as the native
Road overlay, tests both glyph and node-anchor positions and preserves marker
identity. Marker-only preview highlights glyph centers and renders every
listed Map Marker name, including independent markers.

The native Road dock's shortcut list is now a shared UI component. The
Terrain window owns a disposable modeless pick panel, with title
**Pick Map Marker** (shortcuts Click, Esc), **Pick start node** and
**Pick end node** (Click, Double-click, Esc). A visible Cancel button and
Escape cancel only the picker. Panel, overlay, transient hover ghost and
capture listeners are cleaned up on success, Cancel, Escape, error, Scene
teardown and Terrain window close. Never render click instructions below the
Terrain form. Existing native Editor focus helper is reused and restored.

A Change action on a pending Start/End node discards that draft-only node;
Clear discards it likewise. There are no Road graph writes or new v2 Terrain
saves (B4 remains locked). The short Pick on map button remains pressed when
the corresponding marker pick session is active. No screenshot capture was
authorized in this handoff.

### Handoff 32 — stale input ownership regression (item 3)

The actual pointer-event regression exposed **two overlapping capture listeners**:
a previous Start-node picker callback still received a subsequent Map Marker
click, consumed it with `stopImmediatePropagation`, and ended the current
picker without changing the Map Marker. The Map Marker hit itself correctly
resolved the requested ID; merely widening the hit area did not fix that
source rule. Every pick callback now carries its unique transient session
object and refuses to intercept a pointer unless that exact session remains
the current picker. This also protects against late `dblclick` after Change,
Escape, redraw and re-open. EventTarget test asserts the later marker click
selects the correct marker and cleans the panel without writes.

## Handoff 33 — rendered picker proportions and shared canvas docking

The checkbox/color pair rule under `.window-content` previously overrode both
nested Terrain pairs with a fixed 96px first column. The actual H33 form
fixture at a 558px line reproduced 96px / 446px and a 0px field gap. The
corrected shared layout reserves 412.5px / 137.5px (75% / 25% of 550px free
track space), 372.5px for the select, a 32px-square Locate, and 8px field
spacing. The split has no inline style attribute. Chromium checks these real
DOM boxes including selected and empty Start/End controls and long marker
names; screenshots remain opt-in and were not captured.

Terrain pick uses the native Road/Map Marker canvas editor dock with its
24px left, 90px top, adaptive 360px width, draggable/keyboard-movable
heading and native window position. The existing canvas focus lease now
includes the Terrain owner, excludes the actual dock and restores only
windows that it minimized. The Terrain preview is not suspended by native
minimization. B4 remains locked; no marker-mode node creation.

### Handoff 33 item 3 — modeless record-window audit

The Road action previously allocated a random dialog token before every render;
the Map Marker action constructed a fresh ApplicationV2 despite assigning the
same native ID. Both now claim a Scene/record key before rendering, and all
callers of the shared actions reopen by native maximize/bringToFront, without
rendering or rebuilding a draft. Closing (not merely requesting close) releases
the key. Different Roads/Markers can be open independently.

| Window | Before | After |
| --- | --- | --- |
| Road Settings | Duplicate per Road, random ID | Deterministic Scene/Road ID; pending/open/minimized instance reused |
| Map Marker Settings | Duplicate construction, deterministic native ID alone insufficient | Scene/Marker registry, same instance through all shared action routes |
| Scene Workspace | Existing per-Scene map; repeat open could rerender | Reuse without rerender, including pending first render |
| Territory Settings | Existing per-Region map; repeat open rerendered, did not restore minimized | Focus/maximize only |
| Road Types | Workspace cache only; native Settings menu could instantiate again | Native render boundary and Atlas shortcut share one World instance; existing tab/draft wins over requested navigation |
| Generate Terrain for Road/Marker | Replaced the previous preview owner even for the same record | Same Scene/Road/Marker create key reused; different key still replaces the sole preview owner |
| Edit Terrain | Replaced previous preview owner for same Region | Same Scene/Region edit key reused; different key still replaces the sole preview owner |
| World Marker/Territory/Transportation catalogs | Native menu bypassed Workspace cache | Native render boundary shares one instance per catalog |
| Map Marker Preset and Group Actor Transportation | Fresh instances for existing record | Native render boundary keyed by preset/Group ID |

New unsaved entities are not existing records. Native modal confirmations and
modal per-type/method dialogs remain modal; the single Terrain canvas preview
owner remains intentional, not a second simultaneously editable Terrain draft.
The obsolete Road Appearance application has no current launcher. Native Scene
and Region sheets are Foundry-owned. Atlas Layers and canvas/Navigation tools
already use a controller-owned instance or single active draft.
