# Journey cost breakdown — Handoff 23 inventory (before implementation)

## Sources of authority and current computation
- `scripts/navigation-foundry.js:calculateSceneRoadRoute` reads the current Scene, Atlas graph, World Road types, native Regions and their Atlas routing order. It obtains physical distance from Foundry's native `canvas.grid.measurePath` through `createNativeRouteMeasurement`; there are no Scene/Token/Region writes.
- Its `defaultMultiplier(leg)` uses `road.movementCostOverrides[action]` first, then the assigned Road type `movementCosts[action]` / legacy multiplier, then ×1.00. The `createRegionCostMeasurement` adapter from `scripts/navigation-terrain.js` samples ordered compatible native Regions, using the Road fallback outside them. A native managed single cost Behavior is authoritative when compatible; Atlas-only Road type Region fallback is used where no active native cost Behavior exists. Unsupported/manual native costs force distance-only routing rather than fabricated terrain effects.
- `calculateRoadRoute` in `scripts/navigation-route.js` determines path and per-leg `distance`/`cost`; `calculateSceneRoadRoute` attaches `terrainSlices` from `getCostMeasure(leg).describe(...).slices`. Each slice has `distance`, `multiplier`, `terrain`, and `regionId` (sometimes `regionName`); `route.terrainAware` signals whether weighted cost applies. Costs are estimates, not native Token movement.

## Directions and time
- `scripts/navigation-instructions.js:buildNavigationSteps` converts legs/slices into steps, joins adjacent matching instructions, and records per-step `distance` and `cost = slice.distance × slice.multiplier`.
- `scripts/navigation-itinerary.js:createNavigationItinerary` takes a read-only, version-1 snapshot of route legs, terrain slices, directions, physical/weighted distance and speed; no Journal write. It validates geometry and preserves the approved values.
- `scripts/navigation-controller.js` builds Directions using `buildNavigationSteps`, `navigationHours(...,speed)`, and `renderNavigationDirections`. `scripts/navigation-directions-view.js` compacts rows via `compactNavigationDirectionRows`. It is a presentation projection; Journey progress and route come from confirmed state.

## Journey Journal authority and compatibility
- `scripts/navigation-controller.js` creates the approved snapshot and `createJourneyRecord`. `scripts/navigation-journey-journal.js:journeyLegFromItinerary` copies approved itinerary directions, cost, distance, travel method and measurements into versioned leg records. `validateJourneyRecord` protects recovery; `confirmedJourneyDirections` in `navigation-journey-timeline.js` displays confirmed progress using saved directions and saved movement events, not recalculated routing.
- `scripts/navigation-journey-journal.js` builds the HTML summary from saved record data and calls `publishJourneySummary` in `scripts/navigation-journey-summary-writer.js`, which writes a native JournalEntryPage through a GM-only action. No read may rewrite a Journal or recompute approved geometry/time.
- Additive safe option: a strictly optional, validated `costBreakdown` snapshot on *new* itinerary/leg direction entries, or a separate optional summary projection snapshot. Legacy absent fields remain valid and show no breakdown. Do not mutate old/approved/committed Journey records; preserve original route, approved path, movement, pricing, Journal IDs and history. Check existing schema validator and resume transition before choosing the final additive field.

## Player confidentiality
- `NavigationController._renderHTML` is GM-only, but native Journey Journal visibility follows native Journal permissions. Road/Region names in GM projections are not automatically safe to send to players. Atlas's player projections must not receive hidden Region metadata merely because graphics are drawn. Any new public label needs an explicit visibility/access check; otherwise use generic `terrain`. Never infer confidentiality from canvas overlay visibility.
- New breakdown UI remains display-only; no Token movement, Scene/Region edits, fees, Actor charges, World clock effects, Journal history updates or recovery transitions on preview.

## Required implementation gates
1. Capture the actually applied provenance per Road fallback versus managed native Terrain, not just the surface display name; neutral base time is the same distance/speed at ×1.00. Allocate each step's time delta into deterministic contributions whose sum equals the overall difference (positive and negative), with final-rounding residual handled explicitly.
2. Test overlap, multiple Terrain slices, unsupported movement action fallback, custom Road precedence, speed/pace, positive and negative deltas and sum equality; keep player-safe labeling.
3. Snapshot new Journals explicitly without recalculating approved data and tolerate old entries. GM and non-GM visibility must be tested in a real Foundry world before PO acceptance.
