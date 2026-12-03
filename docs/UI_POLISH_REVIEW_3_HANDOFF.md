# UI polish, third review: handoff

Source: PO review of rc.3.50 on 2026-12-03 (4 annotations). Nothing here is PO accepted until verified live in Foundry. Reference the PO asked us to weigh (with a grain of salt, it is written for game HUDs): https://generalistprogrammer.com/tutorials/game-ui-design-best-practices

## What applies from the reference

- **Consistency:** same control, same look, everywhere. This is the whole `styles/AGENTS.md` rule set.
- **Visual hierarchy:** size, contrast and whitespace guide the eye. Section titles lead; labels are quiet; the preview is the focal point.
- **A small spacing scale:** use only 4, 8, 16, 24 and 32 px for padding and gaps. Existing gaps (`--atlas-gap-section` and the 5, 6, 12 px values) should be mapped onto this scale.
- **Show only what is needed now:** progressive disclosure (hidden banner details, collapsible sections, sticky preview).
- **Not applicable:** 9-slice art, diegetic UI, HUD anchoring, asset kits. These are for in-game HUDs, not module settings windows.

## Done in rc.3.51 (annotation 4)

- Map preview stays pinned at the top of the scroll area in Map Marker, Road and Territory (`data-atlas-section="preview"`).
- Every appearance section (those with colors, sliders or toggle buttons) collapses by clicking its title. Open or closed is remembered per window kind on that device; everything is open the first time. Hidden fields still save.
- Code: `scripts/atlas-record-window-enhancements.js` (`enhanceAppearanceSections`), `styles/atlas-layouts-sections.css`. A MutationObserver re-applies it when a window redraws part of itself.

## Remaining

### 1. Control sizing and distribution (annotation 1)

The Territory rows mix control sizes. One field pattern for all windows:

- Every control is 32 px high. Swatches are 32 x 32 (or 32 x 48 when wide). The icon picker button is 32 x 32.
- A field is: label above, control row below, 8 px between them.
- Slider with number: `[slider flexible, at least 96 px] [number 64 px] [unit]`. The slider never shrinks to a stub (see the Opacity slider in rc.3.50).
- "Use default" is a small reset icon button at the end of the Opacity control row, not a separate button under it. Same pattern for any future "use default".
- Rows align to the same four columns as the Map Marker: wide control | color | checkbox | color. The two checkboxes of the Icon row and the Border row use the same column.
- Group a checkbox with the control it enables in one cell, like Foundry's Show in Navigation checkbox next to its select (annotation 2): `[checkbox Border] [Border color swatch]`; `[checkbox Label outline] [Outline color swatch]`; `[checkbox Show icon to players]` beside the icon picker. This removes a column and an empty row.
- Apply to Territory first, then Map Marker and Road so all three match.

### 2. Color fields (annotation 3)

Foundry's own color field (hex text, swatch and palette in one control) is the target. Use `foundry.applications.elements.HTMLColorPickerElement` (tag `color-picker`, `create(config)`) for every Atlas color field, so Atlas matches core windows. PO: do not add color names. Keep hex plus swatch plus palette. Keep the field names and the staged draft behavior unchanged.

### 3. Keep the shared pieces shared

New controls come from `scripts/settings-*.js` and the shared styles, never copied per window.

### Tests

- Each of the three windows uses the same control height, row columns and slider minimum width.
- Reset icon clears an override and disables itself.
- A color field serializes the same value as before.
