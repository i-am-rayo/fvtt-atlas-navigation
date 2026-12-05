# Road terrain break-point inventory — Handoff 21

**Status: DESIGN / INVENTORY ONLY — no breakpoint implementation authorized.**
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

## 2. Road graph edits and protection of referenced break points

**Rule recommended for first implementation:** build a read-only dependency index over both native Region flags (v1 resolved through the saved Map Marker ID and its Node) and v2 Node anchors/path segments. Check it **before** any GM-authorized graph write at application/adapter boundary. Never let the pure graph domain read Foundry documents. Reject destructive/ambiguous edits with a clear dependency list; do not automatically repoint a Region flag, teleport nodes or regenerate shapes. A single Scene flag revision write cannot atomically rewrite separate native Region documents.

| Existing operation / source | Effect on node/path | Current Map Marker handling | Required break-point handling |
|---|---|---|---|
| `create-junction` in `applyRoadGeometryEdit` | Converts a selected bend/interior point into a new stable Node; splits segment and creates a new segment ID without changing geometric path. | Does not create a Map Marker or automatically change an existing one. | Explicit preview/confirmation; revalidate segment, edge index, position and revision; record new anchor ID in draft only after successful graph Save. Existing v2 `pathSegmentIds` referencing a split segment become stale: block or require explicit re-approval, **never** silently replace with inferred route. |
| `demote-junction` | Removes a two-section pass-through Node and one segment ID, restores the point as bend; rejects shared/loop nodes. | Explicitly refuses nodes with a named Checkpoint / Map Marker. | Also refuse if any v2 Region endpoint/path or pending terrain draft references the Node/segment; no implicit cascade, even if geometry is identical. |
| `connect-node` (to existing Node) | Deletes source Node ID, redirects incident segments to target. | Repoints Checkpoints' `nodeId` to target in the same Scene Atlas update. | Refuse if source/target is terrain-bound unless GM first explicitly resolves the Terrain; automatic Checkpoint repoint is **not** permission to rewrite a native Region flag. |
| `connect-node` (to edge) | Moves source Node to snapped point, splits destination segment, adds new segment ID. | Keeps Map Marker identity associated with source node. | If any Region uses moved source position or split segment, require new geometry/path confirmation first; preserve native Region until separately regenerated. |
| `detach-node` | Duplicates shared Node; one Road's edges move to new initially coincident Node. | Road-scoped Checkpoints using source Node are explicitly repointed; others stay. | Refuse ambiguous terrain ownership. v2 anchor must remain on a connected section of its `roadId` or be explicitly remapped through separate approved work. |
| `detach-branch` | Duplicates a branch Node for one selected arm, preserving same coordinates. | Map Markers stay bound to original Node (no inferred new identity). | If a v2 interval uses the selected arm or its anchor, refuse until path/endpoint choice is explicitly resolved; other arms remain untouched. |
| `move-node`, `extend-endpoint` | Stable Node ID but coordinates and attached route geometry change. | Moving a free terminal with a Checkpoint is refused by `extend-endpoint`; shared node moves affect all connected Roads. | Retain anchor ID but mark generated geometry stale; first implementation should refuse editing referenced anchors until GM approves an explicit separate regeneration. Never write native shapes during a road drag. |
| `append-road-section` | Adds a terminal Node and segment, retains old endpoint ID. | No new Map Marker. | Existing Terrain anchor unchanged; new part has no implicit type/interval, requires explicit GM assignment later. |
| `reshapeRoad`, `move-bend`, `remove-bend`, `insert-bend` | Change segment `via` coordinates, not anchored Node IDs. | No Map Marker ID changes. | Existing native Region remains untouched; surface shape can become stale against graph. Regeneration must show newly computed signature/path and obtain GM confirmation, never silently update Regions or rewrite approved Journey. |
| `mergeRoadGroups` | Renames one Road's segments to kept `roadId`; keeps Node and segment IDs; removes merged Road ID. | Reassigns the merged Road's Checkpoint Road hint to kept ID. | Refuse if native Terrain references disappearing Road ID or if two interval definitions would overlap ambiguously. No silent cross-Region rewrite. |
| `removeRoad` | Deletes Road and its segments, retains shared/orphan Nodes. | May refuse connected Checkpoints, or v10 unlinks their Road hint without deleting the Checkpoint. | Refuse while v1/v2 generated Terrain still references Road or its segments; require deliberate Terrain disposition before deleting Road. |
| `checkpoint-model.js` `relocateIndependentCheckpoint`, `detachCheckpointFromRoads`, `disconnectIndependentCheckpoint`, `removeRoadCheckpoint` | Can move a Map Marker Node or alter/remove its graph association. | v10 has specific protections for shared/connected nodes and explicit detachment. | v1 flag keyed by Map Marker ID can survive yet resolve to a different Node/geometry. Treat as stale or blocked; never follow relocated marker and silently move native Region. |

**Failure mode:** one graph write succeeds but native Region flags/shapes are not transactionally updated. First version should prefer fail-closed dependency guards, plus user-led individual Terrain deletion/re-authoring, over cross-document pseudo-atomic rewrites.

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

**STOP:** This inventory is the complete Handoff 21 deliverable. **No terrain break-point feature code was implemented.**
