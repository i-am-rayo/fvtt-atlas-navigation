# UI polish, ninth review: handoff

Source: PO review on 2026-12-05 of the build that implements the eighth handoff. The PO is happy overall. Two annotations, plus one inconsistency seen in the PO's three-window screenshot. Nothing here is PO accepted until verified live in Foundry.

## 1. Remove the border around the icon picker (annotations 1 and 2)

PO: the border around the icon area is better removed, in Territory and in Map Marker.

Captured DOM: `div.atlas-settings-icon-picker` carries an inline `padding:0.6rem` and `border:1px solid var(--color-border-light-tertiary,#666)`. It draws a 273 × 53 px box in Territory and a 53 × 53 px box in Map Marker around the 32 px icon button.

- Remove the wrapper's border and padding. Remove the inline styles and put what remains in the shared stylesheet. The 32 px icon button keeps its own standard control border, centered under the "Choose icon" caption.
- The wrapper must not add height: the icon row is the caption plus a 32 px control, in Territory and in Map Marker.
- The same for the Custom Foundry image cell (path field and Browse), if it has a similar wrapper.
- Keep the icon popover as it is.

## 2. Checkbox captions use the same caption size as every other caption

In the PO's screenshot of the three windows, the captions of checkbox cells ("Border", "Label outline") are larger and brighter than the captions of the fields next to them ("Border color", "Outline color"). The same difference shows in the Include in banner cells (Territory Type, Marker name and the like) against the other captions. Territory, Map Marker and Road all show it.

- Checkbox captions use the one shared caption component and token (same size, weight, color) as every other caption.
- Add them to the existing consistency test: the computed font size, weight and color of every caption in all three windows are identical.

## 3. Record the approved standards in `docs/ATLAS_UI_STANDARDS.md`

Most rules from the handoffs are still only in the handoff files. Add them to the standards document, once, so the next change cannot undo them. One short section each:

- Captions: one component, above the control, muted token, sentence case.
- Checkbox cells: caption above, box below, both centered; box is the shared checkbox size.
- Toggles: two to four choices are full-width toggle buttons; drop-downs only for long lists.
- Sections: one outline, the arrow right after the title, summary on its own line when collapsed.
- Hamburger menu: one component, icon column, labels aligned, Delete last with the trash icon.
- Save button: `{icon} Save {Menu}` with capital letters.
- Header subtitle: type and one measure.
- Wording list from the sixth handoff, item F.
- No reset buttons; Territory icon follows the banner.

Link the document from `styles/AGENTS.md`. Do not duplicate the handoff text; state the rule and the shared component name.

## Process

- Attach the Chromium baseline screenshots for the three windows to the PR and look at them before reporting. Do not mark an item done on a passing test alone.
- Bump the version for each build.

## Tests

- The icon picker wrapper has no border and no padding, and the icon row height equals caption plus a 32 px control, in Territory and Map Marker.
- All captions in the three windows have the same computed font size, weight and color, checkbox captions included.
- `docs/ATLAS_UI_STANDARDS.md` contains the sections above, and `styles/AGENTS.md` links it.
