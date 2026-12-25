# Road types, thirty-first review: form cleanup, locate pending node, Terrain prompts on Road edits

Source: PO live test of build 0.3.13-rc.3.233 on 2026-12-10 (7 annotations) and PO decisions of the same day. Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_30_HANDOFF.md`, `docs/ROAD_BREAKPOINT_INVENTORY.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). B4 (saving the new Terrain kinds and writing road junctions) stays LOCKED. Process rule from handoff 30 still holds: no screenshot capture, no new Chromium baselines; the PO verifies visuals live; say what can only be verified live.

Commit groups, small commits, CI between groups: (1) item 4 (Locate on a pending node); (2) item 5 (guard policy and prompts); (3) items 1, 2, 6, 7 (messages and hints); (4) item 3 (selected node row).

## 1. Validation messages sit with their field (annotation 1, 7)

- "Enter a Terrain name of 1–120 characters." (use the exact text and limit already in the code) appears directly under the Name field, not in a separate place in the form. In general every validation message appears once, directly under the field it is about.
- The same message must not also be repeated in the preview error line at the bottom of the scroll area. A preview error line is only for errors that belong to no field. Add a test that a message is rendered exactly once.

## 2. Remove the width hint (annotation 2)

Remove the line "Width: 0.5 cells each side". The fixed width stays in the model and the inventory; it is simply not shown.

## 3. Selected node row (annotation 3)

The row has two columns (caption, control) but all content sits in the left one. Lay the row out as: caption in the left column; in the control column, one line with the node text filling the available width (ellipsis plus full text in the tooltip when long), then icon buttons at the right edge: Locate, Change, Clear. Replace the text button "Change…" with a shared icon button (tooltip and aria-label "Change node", and a distinct icon from Locate, for example a crosshair or pen). Use the shared icon button component and the shared row grid; no inline layout styles. Keep the "Choose start node…" text button only for the empty state.

## 4. Locate on a pending node (annotation 4)

The Locate button on "New point on {Road} (N km from start)" does nothing. A pending node has a canvas position, so Locate must pan to it and ping or highlight it like Locate does for a Map Marker or an existing node. Find why it does nothing (probably it looks the node up in the saved graph) and fix it at the source. Test with a pending node that is not in the saved graph.

## 5. Terrain no longer blocks Road edits; the GM is asked instead (annotation 5, PO decisions)

The PO finds the block message too restrictive: Terrain Regions can already be changed on their layers. The old message was "Terrain '…' blocks this change to Road '…' (Terrain path segment was split, moved or reshaped)".

**Scope.** This guard concerns Road editor edits and (PO decision, 2026-12-25) direct Map Marker connect, detach and relocation, including independent markers with no Road. The Terrain window itself only reuses existing nodes or adds new ones along the road; it never triggers the guard.

**Remove the block.** No Road, node or junction edit is refused because of Terrain. Picking, pending nodes and adding or splitting a node never show a message, a prompt or a block, in the Terrain window and in the Road editor (a split only adds a pass-through node and changes neither shape nor length; investigate why it still fired in 0.3.13-rc.3.233 and fix the cause). Keep the guards that protect data integrity (revision conflicts, invalid graph) and the "no write on read" rule.

**Prompts, shown when the Road edit is saved, never during a drag, and only when at least one Terrain is attached to the affected part of the road:**

- **Moving a node, or reshaping a covered section** (move node, move or insert or remove a bend, extend an endpoint): after the Road edit is saved, ask "Update the attached Terrain too?" and list each affected Terrain by name. Buttons: **Update Terrain** and **Leave Terrain**.
- **Deleting or detaching a node that is the start or end node (anchor) of a Terrain** (demote, connect, detach): ask the GM to confirm, naming each Terrain and saying that it will no longer follow the Road and will be marked out of date. Buttons: confirm and cancel. Cancel leaves the Road unchanged.
- **Deleting an entire Road that has Terrain** (PO decision, 2026-12-25, supersedes the original retain-all rule): list separately the unmodified generated Regions owned by the deleted Road that will be deleted after explicit confirmation, and Terrain owned elsewhere that covers the Road or hand-edited/unresolved Terrain that will stay and be marked out of date on read. Cancel before graph Save writes nothing. Recheck native provenance before deletion; preserve hand-edited Regions and approved Journeys.
- Edits that leave every covered anchor and section unchanged (a pass-through node that is not an anchor, edits elsewhere on the Road, or adding a node) show nothing.

**What "Update Terrain" does.** The Road write happens first as its own revision-checked write and is never undone by a failed Terrain update. Then, for each listed Terrain, Atlas runs the existing explicit regenerate path (the same code and checks as the Regenerate action: current revision, anchors resolved, hand-edited-shape check, update only the native shapes and the module-owned generated flag, never name, colour, Levels, visibility or Behaviors). A Terrain whose Region shapes were hand edited, whose anchors cannot be resolved, or that fails any check is skipped and reported by name with the reason; it stays out of date. The summary lists updated and skipped Terrain once. **Leave Terrain**, a skipped Terrain, and a confirmed delete all leave retained Terrain marked out of date, with the Regenerate action available, as in the next paragraph. Never touch an approved Journey. Only v1 Terrain exists to regenerate today because new Terrain saving is locked; do not enable any v2 regenerate or save path in this round, and say in the report what the prompt does when a v2 Terrain is attached (it names it and reports it cannot be updated until B4).

**Out of date.** A Terrain whose saved anchors or path no longer match the Road is detected on read (no write) and marked out of date in the Terrain list and in Edit Terrain. The native Region and the saved flag are never changed automatically.

Update the inventory protection table (section 2: replace "refuse" with the prompts above), the validator and the tests, including the cases that used to be blocked, the split case, each prompt and button, and a skipped hand-edited Terrain.

## 6. Remove the footer hints (annotation 6)

Remove from the Terrain window, from "Overlapping native Terrain effects are combined by the active game system…" downward: that line and the line about unsupported native movement actions. Keep only the single line "Saving is enabled in the next build" while B4 is locked, because it explains why Save Terrain is disabled; it disappears when B4 is unlocked. Report anything else that lives below it.

## Process

Give measured values from tests: row grid columns and order of the selected node row, the validation message count per field, the Locate pan target for a pending node, and which edit triggers which prompt. Say what only the PO can verify live. Update the inventory and the PR checklist.

No new `!important`, no inline layout styles; stored field names and shapes unchanged except the approved v2 additive flag; never change existing native Region shapes, colours, Levels or Behaviors except through the explicit regenerate or Save Terrain paths named here; bump the version for each build; if CI fails, fix and rerun before reporting.

## Tests

- Validation message is under its field and rendered once; no duplicate in the preview error line.
- No width hint; footer hints removed; only the temporary save-lock line remains.
- Selected node row: caption, text, Locate, Change, Clear in the expected places; tooltips and aria-labels.
- Locate pans to a pending node outside the saved graph.
- No Terrain dependency blocks any edit. Prompts: move or reshape asks Update or Leave; deleting an anchor and deleting a Road ask for confirmation and cancel changes nothing; adding or splitting a node shows nothing; an unaffected edit shows nothing.
- Update Terrain: Road write first, then regenerate per Terrain; hand-edited or unresolved Terrain skipped and reported; native name, colour, Levels, visibility and Behaviors unchanged; approved Journeys untouched.
- Out-of-date Terrain flagged on read with no write.
