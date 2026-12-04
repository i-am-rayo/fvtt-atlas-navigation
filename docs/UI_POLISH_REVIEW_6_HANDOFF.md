# UI polish, sixth review: handoff

Source: PO review of the fifth handoff build on 2026-12-04 (7 annotations). The screenshots did not reach the reviewer, so the notes below come from the PO's text and the captured DOM. Nothing here is PO accepted until verified live in Foundry.

## Done in rc.3.60 (CSS only, `styles/atlas-layouts-sections.css`)

- **Annotation 1, sample beyond the preview:** `.atlas-record-preview-sample` was a fixed 80 px high, and the two-row banner spilled out of it. It now has `min-height:96px; height:auto`, so it grows with its banner. If the dashed region box (`.atlas-territory-color-preview`) still draws outside the green map area, size it to its content or clip it at the sample; check this first.
- **Annotation 2, "Hidden from players" note:** hidden with CSS. Remove the `<small>` from the markup too.
- **Annotations 3, 5 and 6, override marker position:** the reset icon sits at the right end of the field's caption line (absolute, top right of its field), not as its own 32 px row. The dot is no longer shown: PO did not see what it was for, and the reset icon alone says the field differs from its preset. Keep the title ("Reset …") on the button.

## Remaining (needs a local checkout)

### 4. Show icon to players: position

PO: it should be at the bottom, where the other include-style settings are. Interpretation to confirm in the pull request: make it the **last row of the Region section**, below the Border row, as its own checkbox cell with the caption above, centered, like every other checkbox. Show it only for Font Awesome and Custom Foundry image, as now. The icon picker and Icon size row then stay together.

### 7. Save button icon

The Territory footer's "Save Territory" has no icon. Map Marker's "Save marker" has the floppy-disk icon. Use the same button component in all three windows (Territory, Map Marker, Road): `fa-floppy-disk` icon, then the label, same height, same placement, same states. Do not restyle `.atlas-territory-save` separately.

### 3. Override marker: remove the dot from the markup

The `•` span is hidden by CSS. Remove it from `scripts/` where `atlas-settings-override` is built, and keep the reset button, its title and its accessible name. Collapsed bars keep the "N changed" count.

### Process: stop breaking things

PO: "We fix some stuff but we break others." Before handing a build back:

- Run the Chromium baselines for the three windows (all sections open and all collapsed) and look at the result, not only at whether the test passed.
- Attach those screenshots to the pull request.
- Go through every annotation of the last review and tick each one against the screenshot.
- Add a baseline for each of these cases: the preview sample with a two-row banner, a field with its reset icon, and the Region section with the last row.

### Tests

- The preview sample is at least 96 px high and contains the region box and the banner (nothing drawn outside it) with a two-row banner.
- The reset icon is inside its field's caption line and does not add a row; fields without an override have no gap.
- No "Hidden from players" note is rendered.
- Show icon to players is the last row of Region, caption above, centered.
- Save Territory, Save marker and the Road save button use the same component and icon.
