# Road types, twenty-second review: Terrain window standards and spacing

Source: PO live test on 2026-12-06 of build 0.3.13-rc.3.161 (9 annotations). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_20_HANDOFF.md`, then this file; this file wins where they differ (the Terrain window layout in handoff 20 item 4 is superseded by items 2 to 6 here). Work on `feat/road-types-stage2` (draft PR #558). Nothing here is PO accepted until verified live. Break points (handoff 21) stay on hold until the PO approves the inventory.

## 1. Cost grid fills the section width (annotation 1)

In Road Details the four sliders sit in the left half only. In the shared movement cost grid component (used by the Road type editor, Road Details and the Terrain window) make each cell fill its grid column: the slider takes the remaining width of the cell and the number box keeps a fixed width on the right; the two columns share the full section width. Fix it once in the component styles, no inline styles, and check the three places at the normal window width and a narrow one.

## 2. Terrain window size (annotation 2)

The Terrain generator (`#fvtt-atlas-region-generator`) must open at the same size as the other settings windows (use the same shared window size constants or helper that Road Settings and Map Marker settings use; say which). Remove the inline `max-height: 520px` scroll wrapper and the other inline layout styles (`padding`, `box-sizing`, `min-height`, `overflow-y`): the window content scrolls, the footer stays pinned.

## 3. Footer and primary button (annotations 3 and 4)

- Move **Preview & Confirm** out of the sticky block inside the section into the window footer, at the end of the window, using the shared footer helper (`arrangeRoadDialogFooter` or its successor). It uses the same primary (yellow) button style and right alignment as the Save button of the other settings windows.
- Remove the **Close** button. The window's X closes it. Keep the existing behavior that closing never creates anything.
- Keep the tooltip and aria-label on Preview & Confirm.

## 4. Terrain coverage as a toggle (annotation 5)

Terrain coverage becomes the shared toggle with two options, **Along road** and **Around Map Marker**. Audit the other dialogs and settings you touched in handoffs 18 to 22 for any select with four options or fewer that should be a toggle under `docs/ATLAS_UI_STANDARDS.md`, and list what you changed and what you left (with the reason).

## 5. Less text in the Terrain window (annotation 6)

List every paragraph and hint in the window (screenshot or DOM dump into the PR). Then apply: one intro line at most; remove text that repeats what the review step already says (for example that a native Modify Movement Cost Behavior is created, since the review step states it); under the cost grid keep one hint line ("x1.00 is normal; higher is slower."); keep a message only when it is a warning or a validation error (for example overlap, no valid road, all costs x1.00). Report which texts you removed, merged or kept.

## 6. Spacing in the linked sections (annotations 7 and 8)

- Reduce the gap between a section heading ("Terrain (3)", "Map Markers (6)") and its first content. Use one shared spacing token for the linked-section legend-to-content gap; do not add per-section margins.
- The Terrain section hint becomes one short line: "Drag or use the arrows to set routing priority (top wins on overlap)." The sentence "Native Region Behaviors are unchanged. Regenerate previews geometry and preserves Behaviors." moves into the Regenerate button tooltip or its confirmation step.
- Replace the inline styles on the hint (`font-size`, `opacity`, `line-height`, `margin`) and on the Map Marker rows (the flex, min-width and wrap styles) with shared classes. If "Generated Terrain" is the only group heading in the list, drop that heading.
- Check the other linked sections (Associated items on Map Markers, Territories) for the same gap and fix them with the same token.

## 7. Road look reset line (annotation 9, PO decision pending one detail)

Remove the line "Look: customized for this Road" and the **Reset to default look** button from the Road Settings Appearance area. To keep the ability to go back to the default look, add **Reset look to default** to the Road menu (GM only, only enabled when the Road has its own look). The PO may later ask to drop the menu item; if the PO has said so in the PR by the time you work on this, do not add it. State in the PR which version you built.

## Process

Also inspect the Group A to C screenshots that handoff 20's report said were not inspected: the header eye in both states, the + button and the empty-list hint, the Terrain dialog for Around Map Marker and for Along road, and both cost-change confirmations. Add screenshots of: the cost grid at full width in all three places; the Terrain window at its new size with the footer button; the Terrain coverage toggle; the Terrain and Map Markers sections with the reduced gap; the Road menu with Reset look to default. Say which you could not inspect.

No new `!important`, no inline layout styles; stored field names unchanged; bump the version for each build. The PO verifies live: Preview & Confirm from the footer creates terrain exactly as before, the window size, the toggle, and the Road menu item.

## Tests

- The cost grid cells fill their columns in the editor, Road Details and the Terrain window (rendered geometry, not only class names).
- The Terrain window opens at the shared size, has no inline layout styles, has a footer primary button and no Close button; Preview & Confirm still previews and creates.
- Terrain coverage is a toggle with two options and the same values as before.
- Hints in the Terrain window follow the removal list; no text duplicates the review step.
- The linked-section spacing token is used by Terrain, Map Markers and the other linked sections; no inline styles remain on those rows and hints.
- The Appearance area has no Look line or Reset button; the Road menu shows Reset look to default only when the Road has its own look, and it clears only the Road's look.
