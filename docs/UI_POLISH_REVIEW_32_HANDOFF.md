# Road types, thirty-second review: node picker fixes, stacked fields, Map Marker row, pick panel

Source: PO live test of build 0.3.13-rc.3.240 on 2026-12-21 (3 annotations plus a checklist answer). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_31_HANDOFF.md`, `docs/ROAD_BREAKPOINT_INVENTORY.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). B4 (saving the new Terrain kinds and writing road junctions) stays LOCKED. Process rules from handoffs 30 and 31 hold: no screenshot capture, no new Chromium baselines, keep the existing Chromium jobs green, the PO verifies visuals live and the report says what only the PO can verify.

## PO live test status of build 0.3.13-rc.3.240

| Behavior | PO result |
|---|---|
| Escape cancels only the pick, no window closes | Confirmed working |
| Selecting a node in the node picker | Works |
| Selecting a **bend** in the node picker | **Does not work** |
| **Double click on the road** adds a pending node | **Does not work** |
| Locate on a pending node | Cannot be tested, because no pending node can be created yet |
| Linear length slider and number input | Confirmed working |
| Road edit prompt: move a node asks Update or Leave | Update works |
| Deleting an anchor node or a Road asks for confirmation | Not yet tested |
| Selecting a Map Marker from the list | Works |
| "Pick on map" for Map Markers | Does not work (item 3) |

A **pending node** is a node the GM creates inside the Terrain window (from a bend or by double clicking the road) that is not yet in the saved Road. It is held in the window, used by the preview and listed as "New point on {Road}". It is written to the Road only when new Terrain saving is unlocked (B4). Until a pending node can be created, nothing about Locate, previews or staged saving can be verified live.

Commit groups, small commits, CI between groups: (1) item 4 (node picker bend and double click); (2) item 1 (stacked fields); (3) item 2 (Map Marker row); (4) item 3 (pick panel and the Map Marker pick button).

## 1. Terrain fields follow the Road Settings standard (annotations 1 and 2, PO decision)

In Road Settings every field shows the caption directly above its control (for example Name: caption on top, input below, full width). The Terrain window uses a two-column row (caption left, control right). The PO wants the Terrain window to follow the same standard as the rest of Atlas.

- Use the same shared field component and spacing as Road Settings (the `form-group` with the caption above the control) for every Terrain field in create and edit mode: Name, Terrain coverage, Map Marker, Start node, End node, Area shape, rings and Length, Road type, and the read-only rows in edit mode.
- The segmented choices (coverage, area shape) keep their toggle buttons, with the caption above them.
- Size controls that have a number, slider and unit keep the number, slider and the unit and cell hint on one line below the caption.
- This replaces the two-column rule of handoff 26 A1 and handoff 29 item 5 for the Terrain window. Check `docs/ATLAS_UI_STANDARDS.md`: if it still describes caption-left rows for this window, update it in the same commit. Fix at the source rule (shared styles), no inline layout styles, no new `!important`.
- Selected node rows (start, end) follow the same pattern: caption above, then one line with the node text filling the width and the Locate, Change and Clear icon buttons at the right edge.
- Test the rendered order and geometry: caption above control, same left edge as in Road Settings, in every mode.

## 2. Map Marker row layout (annotation 3, first part)

Below the caption the control line is split about 3/4 and 1/4:

- **3/4:** the Map Marker select with the Locate icon button right after it, inside the same 3/4 (the select fills the space, Locate at its right edge). Locate follows the selected marker.
- **1/4:** the **Pick on map** button. Keep its label short enough to fit (for example "Pick on map"); it must never grow, wrap or overflow. While picking, the button shows a pressed state and the same short label. The long text ("Click a Map Marker on the map… (Esc to cancel)") does not go in the button.
- Nothing outside the form (the loose line at the bottom of the window reading "Click a Map Marker…") shows the hint; the hint moves into the pick panel of item 3.
- The same split applies to the Start node and End node rows (Choose button at 1/4 when empty).
- Fixed grid proportions in the shared styles; test the computed column proportions.

## 3. Pick panel with shortcuts, and a pick button that works (annotation 3, second part)

The PO reports that the "Click a Map Marker on the map…" button does not work. Selecting a marker from the list works. First **reproduce and report what actually happens**: does the click handler run, does pick mode start, are Map Markers drawn and hit-testable on the canvas, is the click received, and what is shown. Fix the cause at the source.

Then make picking feel like the Road editor:

- Pressing a Pick on map or Choose node button opens a small floating **pick panel** on the canvas, built from the same shared component the Road editor uses for its shortcut list, so it looks and behaves like the Road editor's help. Its title says what is being picked ("Pick Map Marker", "Pick start node", "Pick end node"). It lists only shortcuts that really exist in this mode and a Cancel button.
- **Pick Map Marker:** every Map Marker on the Scene is drawn highlighted with its name; click selects it; Escape or Cancel closes the panel and the mode. Only Map Markers can be picked (no node adding, per handoff 30).
- **Pick start or end node:** the node picker of handoff 30 (nodes and bends drawn, click selects, bend click makes a pending node, double click on the road adds a pending node, hover ghost marker), and the panel lists exactly these shortcuts: click, double click, Escape. If other Road editor shortcuts are reused (pan, zoom, undo of a pending node), list them too, and add an undo for the last pending node if it fits.
- The mode, the panel, the overlay and the hover ghost are all cleaned up on pick, Cancel, Escape, close of the Terrain window, Scene change and error. Escape still cancels only the pick and closes no windows. No write, no screenshot.
- Do not move or restyle the Terrain window while picking; the panel floats over the canvas and does not cover the window.

## 4. Node picker: bends and double click do not work (PO live test)

In build .240 the PO can select an existing node, but cannot select a bend, and a double click on the road does not add a pending node. The handoff 30 behavior is the requirement and is unchanged: a click on a bend makes it a pending node and selects it; a double click on the road line adds a pending node at the closest point and selects it; a hover ghost shows where a double click would add it; a single click on plain road only shows the hint.

Reproduce both with real pointer events on the canvas and report the cause of each before fixing it. Likely areas to check (not a diagnosis): the bend hit test and its threshold (6 screen px) against what is drawn; whether bends are hit-testable when they are only drawn as small dots near the cursor; whether the first click of a double click is consumed by a node or bend handler or by Foundry's canvas click handling, or ends the mode before the second click arrives; whether the browser double-click event is delivered at all on the canvas (Foundry may consume it), so that the double click may need to be detected from two pointer-down events within a short time and distance in the capture phase and the default prevented. Fix at the source.

After the fix, a created pending node must work end to end in this build, with nothing written: it appears in the Start/End/Map Marker lists as "New point on {Road} (N km from start)", the preview uses it, its Locate button pans to it, it can be removed (Clear or Change), and closing or cancelling the Terrain window discards it. Test all of this with real pointer events and report the hit thresholds in screen pixels at two zoom levels.

## Process

Give measured values from tests: field order and caption-over-control geometry, the 3/4 and 1/4 proportions, the shortcut list for each pick mode, the bend and double click thresholds, and what the reproductions in items 3 and 4 showed. Say what only the PO can verify live. Update the inventory UI plan and the PR checklist.

No new `!important`, no inline layout styles; stored field names and shapes unchanged except the approved v2 additive flag; never change existing native Region shapes, colours, Levels or Behaviors except through the explicit regenerate or Save Terrain paths already defined; bump the version for each build; if CI fails, fix and rerun before reporting.

## Tests

- Bend click makes a pending node; double click on the road adds a pending node at the closest point; single click on plain road shows only the hint; real pointer events, two zoom levels.
- A pending node is listed, drives the preview, can be located, cleared or changed, and is discarded with the window; nothing is written.
- Every Terrain field renders caption above control in create and edit mode, same left edge as Road Settings.
- Map Marker row: select plus Locate in the 3/4 part, Pick on map in the 1/4 part, no overflow with long marker names; same for Start and End rows.
- No hint text outside the form and none inside the buttons.
- Pick panel opens for markers and for nodes with the right title and shortcut list, and is cleaned up on every exit.
- Pick Map Marker: markers hit-testable and selectable on the canvas with real pointer events; the Terrain window updates and Locate follows.
- Escape cancels only the pick and closes no windows.
