# Road types, twenty-ninth review: choose-node buttons, fixed width, split-aware guards

Source: PO live test on 2026-12-09 of build 0.3.13-rc.3.216 (6 annotations). Some of it overlaps with handoff 28 item 4, which Codex had not finished when the PO tested. Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_28_HANDOFF.md`, `docs/ROAD_BREAKPOINT_INVENTORY.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). B4 (saving the new Terrain kinds and writing road junctions) stays LOCKED.

## Order of work

First finish handoff 28 item 4 (Terrain across Roads) from the last green commit and get it green, then groups 1 to 5 below, one commit group each with CI between groups. Keep commits small (a few files each) so a commit never has to carry a whole group in one call; if an execution limit is reached, stop at the last green commit and report exactly where.

## 1. Road nodes are always shown with the Road node anchor (annotation 1)

Remove the "Map overlay / Show road nodes" toggle. Whenever the anchor is Road node (and during pick mode), the nodes are drawn: the selected Road's nodes in full style, other Roads' nodes dim. Keep all the overlay rules from handoff 28 (labels, cap, cleanup). With the Map Marker anchor nothing extra is drawn.

## 2. "Choose node" buttons instead of long lists (annotations 2 and 3)

The node lists are too long to be dropdowns (they list every node of every Road) and the Pick on map icon is not understandable.

- For the Road node anchor, replace the node selects and the pick icon with text buttons: **Choose start node…** and **Choose end node…** (Along road) and **Choose center node…** (Grid cells and Linear). The Map Marker anchor keeps its select (a short list) with the Locate button.
- Pressing a button starts pick mode as defined in handoff 28 item 2 (crosshair, hint, Escape cancels, ends after one pick). While active, the button reads "Click a node on the map… (Esc to cancel)".
- After a pick, the row shows the chosen node as read-only text, for example "Dirwest-Millstone Road · Point 3 · 12.4 km from start" (or "New point on {Road}" for a pending one), with the Locate button, a **Change…** button that starts pick mode again, and a clear (x) action. Map Marker nodes show the marker name.
- Remove the node dropdowns from the code and tests unless something still needs them; no hidden long lists.

## 3. Fixed road width (annotation 4, PO decision)

For road-like Terrain (Along road, and the Linear stretch) the width is a movement band, not a real road width. Use a fixed default of **0.5 cells each side** and do not show a Reach field when creating. Show one read-only hint line ("Width: 0.5 cells each side"). Edit Terrain keeps whatever width an existing Terrain already has (do not rewrite it) and does not offer a Reach field for these kinds. Grid cells keep their rings slider and Linear keeps its Length. Update the inventory and tests.

## 4. A road split must not block Terrain (annotations 5 and 6)

When the GM clicks a road to create a node, this message appears: "Terrain '…' depends on this Road edit (Terrain path segment was split, moved or reshaped). Delete or re-author that Terrain explicitly first." It came from the dependency guard of the inventory, and for a plain split it is too strict: splitting a segment at a point does not change its geometry or length.

- A create-junction split that only adds a pass-through node on a segment must NOT be blocked by the Terrain guard, and must not show this message in pick mode.
- Make the stored path evidence of a Terrain split-aware when it is read, with no write: when a stored segment ID was split, the resolved path includes the continuation pieces (the original ID keeps the first half and the new ID the second half), found by following the pass-through node. The Terrain's saved flag is only rewritten by an explicit Save or Regenerate. Duplicate and matching rules use the resolved path.
- Keep the protection for edits that really change what a Terrain covers: moving or reshaping covered segments, demoting a node a Terrain uses as an anchor, connect, detach, merge and delete. Make its message clearer: name the Terrain and the Road, say what edit is blocked and why, and say what the GM can do.
- Add tests for a split of a covered segment (allowed, path resolves to both pieces, length unchanged) and for each still-blocked edit. Update the inventory table.

## 5. Terrain window row layout

In the PO's screenshots the From and To rows are broken: the select sits above its caption and an empty dark box appears below each one; other rows have the caption and control on different lines. Every row must be one line: caption in the left column, control in the right column, aligned. Remove any empty or hidden element that takes space (find what the empty boxes are). Also check the default Name: it can read "Road — Start of road — South-East Gate → Road node"; build it from the chosen anchors ("{Road} — {from} → {to}", or "{Road} — {node/marker name}") and leave it empty until the anchors are chosen. Assert rendered geometry for all rows in every mode.

## Process

Give measured values for row alignment, the choose-node buttons and the fixed width. Screenshots to attach and inspect: the window with Road node anchor and the Choose buttons; after a pick (summary row, Change and clear); pick mode with the ghost marker and no blocking message; Along road preview crossing two Roads; the From and To rows after the layout fix. Say which you could not inspect. Report which handoff 28 screenshots are still missing.

No new `!important`, no inline layout styles; stored field names and shapes unchanged except the approved v2 additive flag; never change existing native Region shapes, colours, Levels or Behaviors except through the explicit Save Terrain in edit mode; bump the version for each build; if CI fails, fix and rerun before reporting. B4 stays locked.

## Tests

- No Show road nodes control; nodes drawn with the Road node anchor and during pick mode, cleaned on every close path.
- Choose-node buttons, pick flow, summary row, Change, clear; no node selects remain; Escape cancels.
- Fixed 0.5 cell width on creation, no Reach field, existing widths preserved in Edit.
- Split of a covered segment allowed and resolved on read; blocked edits still blocked with the clearer message.
- Row layout geometry (no empty boxes, caption and control aligned) in create and edit modes; default Name from anchors.
