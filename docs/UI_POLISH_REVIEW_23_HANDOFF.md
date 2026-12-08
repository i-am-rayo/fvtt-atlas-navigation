# Road types, twenty-third review: cost grid column, Save Terrain, live preview

Source: PO live test on 2026-12-08 of build 0.3.13-rc.3.165 (4 annotations). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_22_HANDOFF.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). Nothing here is PO accepted until verified live. Break points (handoff 21) stay on hold.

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

## 4. Live preview while the window is open (annotation 4)

The GM should see the Region that will be created while the Terrain window stays open.

- Show the existing canvas preview (the transient tinted shape used by the review step today) from the moment the window opens, and update it whenever the coverage, Map Marker or From and To, radius or reach, or Road type changes (debounce about 150 ms). Tint it with the selected Road type's terrain colour.
- Plan with the same function that Save Terrain uses, so the preview and the saved shape are the same. If the current selection cannot be planned, clear the preview and show the reason inline; never leave a stale preview.
- Clear the preview when the window closes, after save, on Scene change and when the canvas is not ready. Minimizing the window keeps the preview. It never writes anything and never moves tokens.
- The window stays modeless and must not block the canvas.

## Process

In the PR, for every geometry or style claim, give the measured values (rects, computed colours), not only "looked correct". Screenshots to attach and inspect: the cost grid in all three places; the Terrain window with the gold Save Terrain button next to the Road Settings Save Road button; the Terrain window with a live preview on the canvas for Around Map Marker and for Along road; the inline warnings (overlap, all x1.00, already exists). Say which you could not inspect.

No new `!important`, no inline layout styles; stored field names unchanged; never change existing native Region shapes, colours, Levels or Behaviors; bump the version for each build. The PO verifies live: the grid layout, the button look, Save Terrain creating the Region and Behavior, and the preview matching the created shape.

## Tests

- Cost grid geometry in the three places with Foundry's layout rules loaded (single column, slider width, no overflow).
- Computed style equality between the Terrain footer button and Save Road.
- No confirmation dialog on Save Terrain; the button creates once; blockers disable it; failure keeps the window.
- Live preview: updates on each input change, uses the Save planner, uses the Road type colour, clears on close, on save, on Scene change and on an unplannable selection.
- Regenerate still shows its review.
