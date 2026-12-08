# Road types, twenty-third review: cost grid, Save Terrain, preview, confirmations, journey breakdown, Edit Terrain

Source: PO live test on 2026-12-08 of build 0.3.13-rc.3.165 (annotations 1 to 4) plus PO feedback and decisions the same day (items 5 to 7). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_22_HANDOFF.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). Nothing here is PO accepted until verified live. Break points (handoff 21) stay on hold.

Commit groups in this order, with CI between groups: (1) item 1; (2) item 2; (3) item 3; (4) item 4; (5) item 5; (6) item 6, inventory first; (7) item 7.

## 1. Cost grid: one column, full width (annotation 1, still failing live)

The PO still sees two columns, with each slider taking only part of its half. The previous fix passed CI but not live Foundry, so the root cause must be found, not guessed.

- Change the shared movement cost grid to ONE column: four rows (Walk, Fly, Swim, Burrow, or whatever actions the system provides), each row with the caption above, the slider taking all the remaining width and the number box at a fixed width on the right.
- Apply it in all three places that use the shared component: Road type editor, Road Details and the Terrain window.
- Find why the earlier rule did not take effect in Foundry (selector specificity against Foundry's own `.window-content`, `fieldset`, `.form-group` and range input rules, or rules scoped to another window class). The live DOM is `fieldset.atlas-road-movement-cost > div.atlas-road-cost-grid > div.atlas-road-type-cost-grid.atlas-movement-cost-grid > div.atlas-road-type-cost-cell.atlas-movement-cost-cell > span.atlas-settings-caption + div.atlas-number-range.atlas-road-type-cost-range.atlas-movement-cost-range > input[type=range] + input[type=number]`; the PO measured the grid at about 549 px wide. State the cause in the PR.
- Make the Chromium fixture load the same rules that decide the layout in Foundry (include the relevant Foundry core rules, or the shared Atlas base stylesheet in the same order) and assert RENDERED geometry in all three places: one column, slider width at least 70 percent of the row width, number box fixed, no horizontal overflow. Report the measured numbers in the PR.

## 2. Footer button looks like Save Road (annotation 2)

**Preview & Confirm** (becoming **Save Terrain**, item 3) in the Terrain window footer must look exactly like **Save Road** in Road Settings: the same gold primary button with its icon, same height and font, on the right. The class used (`atlas-editor-primary`) is not styled outside the Road Settings window. Move the primary button style to a shared rule that does not depend on the window class, and use that one component in both. Add a test that compares the computed background, border, height and font of the Terrain footer button with the Save Road button.

## 3. Save Terrain without a confirmation dialog (annotation 3, PO decision)

- Rename the footer button to **Save Terrain** (with a save icon, like Save Road). It creates the Terrain directly; the "Create Terrain" confirmation dialog is removed.
- Everything the dialog said must already be visible in the window: coverage, Map Marker or From and To, radius or reach, Road type with its terrain colour dot (same dot as Road Details), and the editable costs.
- Keep inline messages only for warnings and blockers: overlap with other terrain, unsupported movement actions, all costs x1.00 (the Terrain is saved without a Behavior), invalid selection, and "Terrain already exists at this location. Edit or regenerate it in the Terrain list" (this one disables Save Terrain).
- Safety checks stay as they are (GM and Scene permission, revision and shape signature check, duplicate guard, no change to existing Regions). A failure shows an inline error and keeps the window and values.
- After success: close the window, show one notification ("Terrain created: {name}"), refresh the Road Settings Terrain list. Deleting stays in the Terrain list.
- Regenerate keeps its own review because it changes an existing Region's geometry; do not change it in this round.
- The window also gets a **Name** text field (max 120 characters, default the generated name) so the GM can name the Terrain (for example "Muddy road" or "Dangerous cliff"). It is saved as the native Region name at creation. See item 7 for editing it later.

## 4. Live preview while the window is open (annotation 4)

The GM should see the Region that will be created while the Terrain window stays open.

- Show the existing canvas preview (the transient tinted shape used by the review step today) from the moment the window opens, and update it whenever the coverage, Map Marker or From and To, radius or reach, or Road type changes (debounce about 150 ms). Tint it with the selected Road type's terrain colour.
- Plan with the same function that Save Terrain uses, so the preview and the saved shape are the same. If the current selection cannot be planned, clear the preview and show the reason inline; never leave a stale preview.
- Clear the preview when the window closes, after save, on Scene change and when the canvas is not ready. Minimizing the window keeps the preview. It never writes anything and never moves tokens.
- The window stays modeless and must not block the canvas.

## 5. Readable cost-change confirmations (PO feedback)

The World Road type cost-change confirmation is one dense paragraph (and says "1 assigned Roads"). Rebuild it with a shared confirmation content helper (heading, labelled sections, short bullet lists, no inline styles):

- Title "Confirm Road type cost changes". First line: the Road type name (for example "Plains — Trail").
- **Changes**: one bullet per changed action, before and after ("Walk ×1.00 → ×1.50").
- **Affected**: "N Roads use this type. Their travel estimates will change." with correct singular and plural ("1 Road uses this type."); "N Roads have custom costs of their own and keep them." (omit when 0, or say "No Roads have custom costs"); "N Scenes could not be read, so Roads there are not counted." only when it applies.
- **Not changed**: "Native Regions and their Behaviors", "Levels and Road line appearance", "Journeys already committed".
- Buttons: **Update Road type** and **Cancel**.
- Audit every other confirmation added in handoffs 18 to 23 (Road type change with custom costs, delete in-use blocks, Reset to type, and so on) and give them the same structure; list them in the PR.

## 6. Cost breakdown in Directions and the Journey Journal (PO feedback) - inventory first

It is hard to tell whether a Road type, a custom Road cost or a Terrain changed a journey. Show the effect.

Before coding, write `docs/JOURNEY_COST_BREAKDOWN_INVENTORY.md` (short): where legs and times are computed (`calculateSceneRoadRoute`, `createRegionCostMeasurement` and the Road fallback), where Directions steps are built, where the Journey Journal text is written, how an approved Journey is stored and what is immutable, and what players can see. Commit it, then implement.

Behavior:
- For each Directions step, compare its time with the time for the same distance and pace at x1.00. When the difference is not zero, add one line under the existing detail lines: "+1h 10m from Natural path (walk ×1.70)". Faster steps use a minus ("−20m from Paved road (×0.80)"). Use the existing time format of the Directions tab.
- Sources are labelled as the calculation really applied them: the Road type name, "custom cost on this Road", and, for a step that crosses a Terrain, one line per Terrain ("+20m from Terrain: Northern Bridge (×2.00)"). The lines of a step must add up to the step's difference; add a test for that.
- The Directions header adds a total: "Directions · 5 steps · 3 landmarks · 8h 12m (+2h 05m from terrain costs)" (omit the part in brackets when zero).
- Journey Journal: a newly written Journey entry includes the same breakdown, as it was calculated at that moment. Never recalculate or rewrite an approved or committed Journey; older entries without a breakdown stay as they are. Changes to stored Journey data must be additive and tolerant of older readers; say in the inventory how.
- Player safety: players see only labels they can already see. A Terrain that is hidden from players appears as "terrain", not by name; GM-only data is not added to what players receive.
- Not in this round: the Travel tab summary.

## 7. Edit Terrain (PO feedback and decisions)

Today the gear on a Terrain row opens the native Region settings, and there is no way to change the Terrain's Road type or costs. Add **Edit Terrain**.

- Terrain list rows: show the terrain colour dot and the Road type under the name, and add an **Edit Terrain** icon button (pencil, tooltip "Edit Terrain"). Keep access to the native Region settings with its own clearly labelled control (tooltip "Region settings (native Foundry)"); list the final icons in the PR.
- Edit Terrain opens the same Terrain window as creation, in edit mode (title "Edit Terrain", button **Save Terrain**). Editable: **Name**, **Radius** (Around Map Marker) or **Reach each side** (Along road), **Road type** and the shared **cost grid**. Coverage and the Map Marker or From and To are shown read-only (to change them, delete the Terrain and create a new one).
- The live preview shows the new shape while editing.
- Save Terrain in edit mode, after validating everything first (GM and Scene permission, the Region and its Atlas flags still match, Behavior state):
  - updates the native Region name;
  - when the radius or reach changed, regenerates the shapes and the generated metadata, blocked with an inline message if the GM edited the shapes by hand (the existing `modified` rule);
  - updates the cost Behavior with the existing guarded update. If it was edited by hand, disabled or duplicated, show an inline blocker ("Atlas will not overwrite it; review it in Foundry") and do not write anything. If the Terrain has no Behavior (it was saved with all costs x1.00) and the costs are now not neutral, create it;
  - updates the Road type association;
  - on every explicit Save Terrain, applies the selected Road type's terrain colour to the native Region, including after a manual Foundry recolour. Merely changing the World Road type colour does not change existing Terrain Regions.
- Writes are not atomic across documents: validate first, write in a fixed order, and if a later write fails report exactly what was already saved. Routing priority and order are unchanged.
- No confirmation dialog on save (same as creation).
- The previous behavior of changing costs through the separate apply and refresh actions is replaced by this window; keep their safety checks and remove any now-dead UI.

## Process

In the PR, for every geometry or style claim, give the measured values (rects, computed colours), not only "looked correct". Screenshots to attach and inspect: the cost grid in all three places; the Terrain window with the gold Save Terrain button next to the Road Settings Save Road button; the Terrain window with a live preview on the canvas for Around Map Marker and for Along road; the inline warnings (overlap, all x1.00, already exists); the new cost-change confirmation; the Directions tab with a breakdown (a Road type step, a custom Road cost step, a Terrain step) and the header total; a Journey Journal entry with a breakdown; the Terrain list with Road type under each name; Edit Terrain with a changed Road type and radius. Say which you could not inspect.

No new `!important`, no inline layout styles; stored field names unchanged except what the inventories approve; never change existing native Region shapes, colours, Levels or Behaviors except through the explicit Save Terrain in edit mode as described in item 7; bump the version for each build; if CI fails, fix and rerun before reporting. The PO verifies live: the grid layout, the button look, Save Terrain, the preview, the confirmation text, the breakdown lines against real journeys, and Edit Terrain on an existing Terrain.

## Tests

- Cost grid geometry in the three places with Foundry's layout rules loaded (single column, slider width, no overflow).
- Computed style equality between the Terrain footer button and Save Road.
- No confirmation dialog on Save Terrain; the button creates once; blockers disable it; failure keeps the window; the Name is saved as the Region name.
- Live preview: updates on each input change, uses the Save planner, uses the Road type colour, clears on close, on save, on Scene change and on an unplannable selection.
- Regenerate still shows its review.
- Confirmation content: sections present, singular and plural, zero custom costs, unreadable Scenes, before and after values.
- Breakdown: neutral baseline, plus and minus values, custom Road cost label, Terrain slice lines that sum to the step difference, header total, player-safe labels, no recalculation of approved Journeys, Journal entry text for new Journeys, older entries unchanged.
- Edit Terrain: opens with current values; read-only coverage; name, radius or reach, Road type and costs saved; hand-edited shapes and hand-edited Behaviors block with the right message; neutral to non-neutral creates the Behavior; Region colour always synchronized to the selected Road type on explicit Save Terrain; list rows show the Road type; nothing written on cancel.
