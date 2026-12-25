# Road types, twenty-first review: terrain break points on roads (design and inventory)

Source: PO annotation 6, point 4, on 2026-12-06. Design first: no feature code until the PO approves the inventory. Work on `feat/road-types-stage2`. Read `docs/UI_POLISH_REVIEW_20_HANDOFF.md` first; this document is separate and does not block it.

## The need

A road is rarely one terrain. Example: 90 percent of a road is Trail and 10 percent is Natural path. Today the GM must create two Map Markers to mark where that stretch starts and ends. The PO wants to use the road's own stable nodes as those break points, with Map Markers still allowed.

## Decisions already made

- Use the existing graph nodes of the road (endpoints, junctions and pass-through nodes, all with stable IDs). Do not invent a new node kind.
- A bend has no ID. "Add break point" turns a chosen bend into a node with the existing create-junction operation (a pass-through node on the same road). It needs an explicit confirmation, and journey routing must not change.
- Map Markers already own a node; choosing a Map Marker keeps working.
- Existing generated Regions must keep reading, displaying and regenerating. Their saved data is keyed by Map Marker IDs; read them by looking up each Map Marker's node. Nothing is written when reading.
- The cost grid and Terrain wording from handoff 20 are reused. "Along road" gets Start and End selects listing the road's nodes in order ("Start of road", "Point 1", ..., "End of road", plus Map Markers by name), and the chosen node is highlighted on the map.
- Open question to answer in the inventory, because it decides the model: should Atlas's own journey calculation know that part of a road has a different Road type, or do terrains only change native Foundry token movement? If journeys must know, stretches of road have to be stored on the Road itself and not as Regions. State the options with costs and a recommendation.

## Deliverable now: `docs/ROAD_BREAKPOINT_INVENTORY.md`

1. The current generated Region flag and plan (`generated-region-model.js`, `generated-region.js`, `matchingRegion`): every field, validator, schema version and consumer (UI, regenerate, list, ordering, routing priority).
2. Every graph edit that can delete, merge or move a node (demote-junction, connect-node, detach-node, detach-branch, merge Roads, delete Road, reshape) and what each must do when a terrain references the node (refuse or repoint), compared with how Map Marker nodes are protected today.
3. Where a Road's segments are ordered along the road (how to list nodes "in order" for branching or looping roads, and what to do for a road with branches).
4. The proposed new flag shape (for example start and end node IDs), the schema version bump, tolerant read of the old shape, and exactly what regenerate and "matching" mean for the new shape. No migration writes.
5. The create-junction call from the terrain dialog: how it is invoked, what it writes, how it is undone (demote), and the confirmation text.
6. The journey-cost question above, with a recommendation.
7. A test plan and a commit plan with checkpoints for PO live verification.

Commit the inventory, report it in the PR, and stop. Do not implement until the PO approves.
