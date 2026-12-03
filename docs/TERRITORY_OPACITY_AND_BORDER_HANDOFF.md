# Territory fill opacity and border line: implementation handoff

Status: data model, helpers and tests are on `ui/shared-tokens`. Rendering and editor wiring are not done. Nothing here is PO accepted.

## PO decisions (2026-12-03)

- Range is 0 to 50%.
- A Territory can set its own opacity. The opacity applies to players too.
- Territory presets carry an opacity as well.
- Without its own value, a Territory uses its preset's opacity, else the built-in default (22% Continent, 12% every other kind).
- The player's Atlas Layers opacity slider is a **multiplier that only lowers**. Effective opacity = Territory opacity x Layers value. Example: the GM sets one Territory to 40% and another to 20%; a player sets Layers to 25%; the player sees 10% and 5%. Layers at 100% shows the GM values unchanged.
- The Territory border gets the same controls as the Road line: on or off, color, and pattern (solid, dashed, dotted). The existing "Region color border" checkbox is the outline around that border line and stays separate. Rename its label to "Border outline".

## Done

- `scripts/territory-appearance-model.js`: `fillOpacity` (null or 0..0.5), `lineEnabled`, `lineColor`, `linePattern`; stored only when different from the default. Helper `territoryLineStyle(appearance)`.
- `scripts/territory-fill-opacity.js`: `effectiveTerritoryFillOpacity(appearance, {tierDefault, playerScale})`, `playerOpacityScale(value)`, `DEFAULT_TERRITORY_FILL_OPACITY`.
- `scripts/territory-line-pattern.js`: `linePatternMetrics(pattern, width)` and `dashSegments(points, {dash, gap, maxSegments})`.
- `tests/territory-fill-opacity-and-line.test.mjs`, including the 40% / 20% / 25% example.

## Remaining wiring (large files; need a local checkout)

The GitHub connector used so far rewrites whole files and truncates reads of files over about 30 KB, so these were not edited.

### 1. `scripts/territory-view-overlay.js`, `sync()`

- Read `territoryAppearance` before the fill block (it is read after it today).
- Tier default: the preset's `fillOpacity` for the Territory's kind (`readTerritoryPresets().presets[kind]`), else `DEFAULT_TERRITORY_FILL_OPACITY` (`continent` for the broad tier, `other` otherwise).
- Fill opacity: `effectiveTerritoryFillOpacity(territoryAppearance, {tierDefault, playerScale})`. Keep the existing `> 0 && <= .5` guard.
- `sync()` option names: replace `continentFillOpacity` and `settlementFillOpacity` with a single `playerScale` (0..1). Update every caller, which today is `scripts/atlas-layers.js` and wherever the overlay is synced.
- Border: use `territoryLineStyle(territoryAppearance)`.
  - `enabled === false`: draw neither the line nor its outline.
  - Line color: `style.color ? nativeRegionColorNumber(style.color) : color`.
  - Solid: unchanged `outline(...)` calls.
  - Dashed or dotted: `linePatternMetrics(style.pattern, width)`, then `dashSegments(path, {...metrics, maxSegments})`; draw every segment with moveTo/lineTo and one stroke with `cap: "round"`. If `dashSegments` returns null, fall back to the solid `outline(...)`.
  - The outline (the border of the border) stays solid and keeps using `regionBorderEnabled` and `regionBorderColor`.
- Share one segment budget across the overlay (about 20000) and add a PIXI v7 branch matching the existing `outline()` fallback.

### 2. `scripts/atlas-layers.js` and `scripts/atlas-layer-preferences.js`

- Replace the "Continent fill" and "Settlement fill" sliders with one slider, for example "Territory fill": 0 to 100%, default 100%. It scales the GM opacity and cannot raise it.
- Preference schema: replace `continentFillOpacity` (.22) and `settlementFillOpacity` (.12) with `territoryFillScale` (default 1). Bump `ATLAS_LAYERS_VERSION`. The old values were absolute opacities, so do not carry them over; start at 1.
- Update the tests that pin the old keys.

### 3. `scripts/atlas-territory-settings.js`, Appearance tab

Follow the Road line order (see `scripts/road-appearance-settings.js`):

- Row 1, full width: Border pattern toggle (Solid, Dashed, Dotted) using `createSettingsSegmentedChoice`.
- Row 2: Region color | Opacity (slider with number box, 0 to 50%, shared `createSettingsNumberRange`) | Border (checkbox) | Border color.
- Row 3: Border outline (renamed from Region color border) | Outline color.
- Name row unchanged.
- Opacity stages like every other appearance field: `change("fillOpacity", value)`. A "Use default" action clears it to null.
- Layout classes exist in `styles/atlas-layouts-territory.css`; add the new rows there.

### 4. `scripts/territory-preset-settings.js`

- Show the same Opacity and Border controls per kind.

### 5. Tests

- Overlay: own opacity beats the preset, the preset beats the built-in default, `playerScale` multiplies; `lineEnabled: false` draws no line; dashed falls back to solid over budget; a player projection draws the same fill as the GM at scale 1.
- Layers: the single scale slider round-trips; the old keys are gone.
- Settings: opacity and pattern stage until Save and round-trip through `validateTerritoryAppearance`.
