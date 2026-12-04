# UI polish, eighth review: handoff

Source: PO review on 2026-12-05 of the build that implements the seventh handoff (4 annotations). The screenshots did not reach the reviewer, so the notes below come from the PO's text and the captured DOM. Causes below are read from the captured DOM and the shared styles; confirm each one in the browser before changing anything. Nothing here is PO accepted until verified live in Foundry.

## 1. Choose icon is not centered (annotation 1, Territory and Map Marker)

Captured DOM: the icon button sits in `div.atlas-marker-icon-caption > div` with inline `display:inline-flex` and no `justify-content`, and that wrapper is stretched to the full cell width (about 299 px). The button therefore sits at the left of its wrapper.

- Center the wrapper's content: `justify-content:center` on that wrapper (through the shared rule, not an inline style), and `align-items:center; text-align:center` on `.atlas-territory-icon-choice` and `.atlas-marker-icon-caption` so the caption and the button share one center line.
- Same for the Image file cell (path field and Browse). Remove the inline `display`, `min-width`, `padding` and `border` styles from that wrapper and put them in the shared stylesheet.
- Applies to Territory (Banner section, since the seventh handoff) and Map Marker.

## 2. Map Marker icon-type toggle does not span the section (annotation 2)

Captured: `div.atlas-marker-display-choices` measures 368 px wide at x=342 while the section is about 560 px wide.

- The toggle must take the full width of its section, like the Territory icon toggle. Find the ancestor that limits the width (the row `.atlas-checkpoint-marker-row` or a wrapper beside the hidden select) and fix it there: `width:100%; max-width:none; min-width:0` on the row and the toggle, and `grid-column:1 / -1` if the row is a grid.
- Check Default dot, Font Awesome Free icon and Custom Foundry image are three equal buttons.
- Check the same rule for every other toggle in Map Marker and Road (Banner display, Border pattern, and the like).

## 3. Include in banner is not the same component in Territory and Map Marker (annotation 3)

Map Marker uses `fieldset.atlas-settings-banner-group > legend > span.atlas-settings-caption`, a boxed group with the title on the border. The PO says it does not match Territory Settings.

- Territory is the reference. Build one shared `createIncludeInBanner` component and use it in both windows: same caption style and position, same checkbox cells (caption above, box below, centered, equal-width grid), same spacing to the controls above and below it, same box or no box.
- Map Marker: Marker name, Type, Elevation, then the Territory select as the last row of the same group, full width, with its caption above (item D of the sixth handoff). Territory: Territory Type, Parent Territory, Area (unit²).
- The group's title is the shared caption ("Include in banner"), not a fieldset legend in one window and a caption in the other.
- Add a Chromium baseline of this group in both windows, side by side, and compare caption position, cell width and row gap.

## 4. Road Settings checkbox is not centered (annotation 4)

Captured: the Border checkbox, `input[name=atlasRoadBorderEnabled]`, measures 96 × 16 px. A rule in `styles/atlas-layouts.css` stretches every direct input of `.atlas-settings-appearance-field` to `width:100%`, so the checkbox is 96 px wide and its box is drawn at the left of that width instead of centered under its caption.

- Add a rule for `input[type="checkbox"]` in that field: `width:var(--atlas-checkbox-size); max-width:none; align-self:center`. Keep the full-width rule for text, select, color-picker and number inputs.
- Remove the inline `max-width:none` on that input.
- Check the same in Map Marker and Territory (Border, Label outline) and in every other checkbox cell: the checkbox is 16 px wide and centered under its caption.

## Process

- This is the fourth time a centering or width problem came back because a generic rule stretches or limits a control. After fixing these, run the Chromium check for every checkbox, toggle and icon cell in all three windows: measured control width, and the horizontal center of each control against its caption's center must match within 2 px. Add that as one test across all windows and fail the build when it does not.
- Attach the Chromium baseline screenshots for the three windows to the PR and look at them before reporting. Do not mark an item done on a passing test alone.
- Bump the version for each build.

## Tests

- Choose icon and Image file are centered in their cell in Territory and Map Marker (center of the control equals center of the caption within 2 px).
- The Map Marker icon-type toggle width equals its section content width; the three buttons are equal.
- Include in banner is rendered by one component in Territory and Map Marker; the computed caption size, color and position and the cell widths are the same in both.
- Checkboxes are exactly the shared checkbox size wide and centered in all three windows, including Road.
