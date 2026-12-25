# Handoff 35 — B4b and B4c implementation

## B4b — Native Terrain lifecycle

The v2 Region flag is the geometry provenance. Edit fixes coverage, marker/node
IDs and the approved corridor path. Only the area size and Grid cells/Linear
shape are editable; a standalone marker without a Road can only use Grid
cells. Hand-edited shapes remain native and block size/shape editing and
Regenerate. A name or cost-only edit does not reset a manually chosen native
colour; an explicit Road type change may choose the type's colour.

Regenerate previews the same Region, checks the saved anchors/path, grid,
origin, revision and native document/Behavior snapshot, then writes only
shapes and the generated Region flag. No native Region replacement.
The Road-save Update Terrain workflow reports each result independently;
a v2 preview may be shown while the point editor is still saving only after
the exact reviewed graph revision is committed. Choosing Leave Terrain or
cancelling an individual regeneration leaves native geometry unchanged.

## B4c — Save boundary

Picking a bend or double-clicking a Road interior only stages a transient
candidate. The Save confirmation mentions the number of proposed Road nodes.
The adapter rechecks the original segment, edge, position, Scene revision,
permissions, cost snapshot, native geometry/schema and duplicate coverage.
It allocates permanent IDs only for the explicit Save; multiple splits use
one revision-checked savePointEdits transaction and the same create-junction
operation as the Road editor. A lossless-split proof checks both directions
of the polyline with 0.001 px tolerance and the same native graph properties,
and valid existing v2 Terrain path evidence must still resolve. Staged
graph writes are blocked if an active or currently recoverable approved
Journey would be invalidated by a new Scene revision; its saved revision
and itinerary are never adjusted to bypass recovery checks.

Only after verified graph commit does the native Region creation run. The owning
window receives the permanent IDs and drops its pending-only state; a
Region failure keeps the reviewed settings and those committed IDs for
retry. A graph failure before commitment creates no Region. Cancel/Discard
before confirmation removes only draft state. No node is rolled back
automatically; ordinary explicit Road demotion remains the owner of that
operation. Approved Journeys and Map Markers are not rewritten.

## Verification boundary

Automated tests use native-shaped Scene/Region and Behavior fixtures,
grid adjacency, Color/collection fixtures, and pointer/keyboard events.
No new Chromium baselines or screenshot evidence. Foundry live testing
remains the PO's acceptance gate; use a backed-up World.
