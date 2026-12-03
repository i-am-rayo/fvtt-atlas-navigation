# Territory Appearance, second review: implementation handoff

Source: PO review of rc.3.49 on 2026-12-03 (8 annotations). Nothing here is PO accepted until verified live in Foundry.

## Done in rc.3.50 (CSS only, `styles/atlas-layouts-territory.css`)

- Section order is now Map preview, Region and label colors, Map label (annotation 7, partly).
- Font size and Icon size share one row; the checkbox spacing is tighter (annotation 8, partly).
- Map label checkbox order is Icon, Name, Journal indicator / Kind, Parent, Area (annotation 5, order only).

## Remaining (needs a local checkout; these files are too large for the connector)

### 1. Remove Border outline (annotations 1 and 2)

Decision: Border outline and Outline color are redundant with the border color. Remove them.

- `scripts/territory-line-controls.js`: delete the `atlas-territory-line-outline` row and the two fields. Remove the outline from `previewTerritoryLine`.
- `scripts/territory-view-overlay.js`: stop drawing the outer outline stroke. Keep the colored line only, using the pattern.
- `scripts/territory-appearance-model.js`: keep accepting `regionBorderEnabled` and `regionBorderColor` so stored data stays valid, but nothing reads them any more. Do not delete them from the schema in this change.
- Remove the matching CSS (`.atlas-territory-line-outline`) from `styles/atlas-layouts-territory.css`.
- Update the tests that pin the outline.

### 2. Territory icon source (annotations 3, 4 and 6)

Today the Linked Map Marker icon checkbox only appears as a plain option. New behavior, same toggle style as the Map Marker editor:

- Icon: `Inherit from Map Marker` | `Font Awesome Free icon` | `Custom Foundry image`.
- If the Territory has no linked Map Marker, hide `Inherit from Map Marker` and default to the next choice. Hide the whole icon row when the Icon component is off.
- Model: add sparse fields to `territory-appearance-model.js`: `iconSource` (`inherit` default, `fa`, `foundry`), `iconId` (Font Awesome id, same catalog as the Map Marker) and `iconPath` (Foundry image path). Validate them like the other optional fields and add tests.
- UI: reuse the Map Marker icon picker (`createCheckpointIconPicker`) and file picker, placed in the same row as Size and Color as in the Map Marker Marker row.
- Overlay: when `iconSource` is not `inherit`, draw the Territory's own icon instead of the linked Map Marker icon; keep the existing size and player-visibility rules.
- Replace the "Linked Map Marker icon" checkbox with this control. The Icon component in `components` still switches the icon on or off.

### 3. Preview line order (annotation 5)

The preview prints everything on one line. Match the Map Marker banner:

- Line 1: icon, name, Journal indicator.
- Line 2: type, parent, area.
- Respect the checkboxes and the Banner display mode (Off hides both lines; On hover shows them on hover).

### 4. Section structure (annotation 7)

Target order, like the Map Marker editor: Map preview, then **Region** (icon source, region color, opacity, border pattern, Border, Border color), then **Banner** (Banner display toggle, label size, name colors, components). Today the Banner display toggle and name colors live inside "Region and label colors" and the label size inside "Map label". Move them so Region holds everything about the shape and its icon, and Banner holds everything about the label. Keep the same staged-until-Save behavior.

### 5. Less scrolling (annotation 8)

Goal: fewer empty spaces and less scrolling at the 630 x 720 default size.

- After items 2 to 4, check that each section fits in about two screens.
- Use the Map Marker row pattern: wide control | color | checkbox | color in one row.
- Hide controls that do not apply (for example Banner details when the banner is Off, as in Road).
- Remove the hint paragraph "Appearance changes are staged until Save Territory." from the middle of the form if the footer already shows "No unsaved changes" and "Save Territory".

### Tests

- Outline controls are gone and the outline is not drawn.
- Icon source choices: Inherit hidden without a linked Map Marker; each source draws the right icon; players see only an approved icon.
- Preview line order and Banner display behavior.
- Section order and that nothing is lost when switching tabs.
