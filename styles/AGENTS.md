# Atlas styles: shared UI rules

Follow the [Atlas UI standards](../docs/ATLAS_UI_STANDARDS.md) for shared components and wording.

Applies to every file in `styles/`. These rules exist so a UI change lands in every Atlas window, not just the one being edited. The owner decisions are in `docs/UI_SHARED_TOKENS_CHECKLIST.md`; the build log and cross-window review are in `docs/UI_SHARED_TOKENS_BUILDS.md`.

## Layers

1. `atlas-tokens.css` loads first. It is the only place for fonts, sizes, weights, spacing, radii and control dimensions.
2. Window files (`atlas-territory-settings.css`, `road-settings-dialog.css`, `atlas-marker-editor.css`, ...) may add layout unique to that window only.
3. `atlas-layouts.css` holds the shared reading order for appearance sections.
4. `atlas-components.css` loads last and defines the shared look of titles, tabs, field labels, inputs, buttons, checkboxes, sliders, swatches, panels and footers.

## Rules

- Foundry's native font. 16px titles, 13px body, 12px labels and hints. Never write a literal `font-family` or `font-size` outside the token and component files (canvas preview labels are the one exception).
- Add or change a size, weight, spacing or radius by editing a token and using `var(--atlas-...)`. Do not copy a value into a window file.
- A choice of 2 to 4 options is a toggle-button group, not a drop-down. Use the shared segmented choice. Longer lists stay drop-downs.
- Appearance sections use one setting per row. Keep related controls together, such as a slider with its number or a checkbox with its color picker. Details that apply only when a toggle is on are hidden when it is off; their values are kept.
- The same field uses the same sizing, spacing and control layout in every window.
- Record windows (Map Marker, Road, Territory) open at one default size from `scripts/atlas-record-window-enhancements.js`.
- Prefer deleting an old per-window rule over adding an `!important` override. Existing `!important` rules in the shared layers are transitional.
- Nothing is accepted until it is compared side by side across Map Marker, Road and Territory in live Foundry.

## Before opening a UI pull request

List every window audited and any exception with its reason. Update `tests/atlas-shared-ui-tokens.test.mjs` when a token changes.

New appearance rows use shared settings components and shared styles only. Window styles may position whole sections.
