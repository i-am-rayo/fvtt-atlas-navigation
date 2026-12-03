# Territory fill opacity and border line: implementation handoff

Status: data model, helpers and tests are on `ui/shared-tokens`. Rendering and editor wiring are not done yet. Nothing here is PO accepted.

## PO decisions (2026-12-03)

- A Territory with no value of its own uses the global Atlas Layers value.
- Range stays 0 to 50%.
- The Atlas Layers sliders remain as the global value and player-side preference.
- Territory presets carry an opacity as well.
- The opacity applies to players too.
- The Territory border gets the same controls as the Road line: on or off, color, and pattern (solid, dashed, dotted). The existing "Region color border" checkbox is the outline around the border line and stays separate.

## Done

- `scripts/territory-appearance-model.js`: `fillOpacity` (null or 0..0.5), `lineEnabled`, `lineColor`, `linePattern`. Stored only when they differ from the default, so existing Territories and presets are unchanged. Helpers: `territoryFillOpacity(appearance, fallback)` and `territoryLineStyle(appearance)`.
- `scripts/territory-line-pattern.js`: `linePatternMetrics(pattern, width)` and `dashSegments(points, {dash, gap, maxSegments})`.
- `tests/territory-fill-opacity-and-line.test.mjs`.

## Remaining wiring (large files; need a local checkout)

The GitHub connector used for this work rewrites whole files and truncates reads of files over about 30 KB, so these three were not edited.

### 1. `scripts/territory-view-overlay.js`, `sync()`

- Read `territoryAppearance` before the fill block (it is read after it today).
- Replace the fill opacity with `territoryFillOpacity(territoryAppearance, broad ? continentFillOpacity : settlementFillOpacity)`. Keep the existing `> 0 && <= .5` guard.
- Replace the border block with `territoryLineStyle(territoryAppearance)`:
  - `enabled === false`: draw neither the line nor its outline.
  - Line color: `style.color ? nativeRegionColorNumber(style.color) : color`.
  - Solid: unchanged calls to `outline(...)`.
  - Dashed or dotted: `linePatternMetrics(style.pattern, width)` then `dashSegments(path, {...metrics, maxSegments})`; draw each segment with moveTo/lineTo and one stroke using `cap: "round"`; if `dashSegments` returns null, fall back to the solid `outline(...)`.
  - The outline (the border of the border) stays solid and keeps using `regionBorderEnabled` and `regionBorderColor`.
- Share one segment budget across the overlay (about 20000) and add a PIXI v7 branch matching the existing `outline()` fallback.

### 2. `scripts/atlas-territory-settings.js`, Appearance tab

Use the Road line order (see `scripts/road-appearance-settings.js`):

- Row 1, full width: Border pattern toggle (Solid, Dashed, Dotted) using `createSettingsSegmentedChoice`.
- Row 2: Region color | Opacity (slider with number box, 0 to 50%, shared `createSettingsNumberRange`) | Border (checkbox) | Border color.
- Row 3: Border outline (renamed from Region color border) | Outline color.
- Name row unchanged.
- Opacity stages like every other appearance field: `change("fillOpacity", value)`; "Use Atlas Layers value" clears it to null.
- Layout classes already exist in `styles/atlas-layouts-territory.css`; add the new rows there.

### 3. `scripts/territory-preset-settings.js` and `scripts/atlas-layers.js`

- Preset editor: show the same Opacity and Border controls per kind.
- Atlas Layers: label the two sliders as the default for Territories without their own opacity.

### 4. Tests

- Overlay: per-territory opacity beats the global value; absent uses it; `lineEnabled: false` draws no line; dashed falls back to solid over budget; player projection draws the same fill.
- Settings: opacity and pattern stage until Save and round-trip through `validateTerritoryAppearance`.
