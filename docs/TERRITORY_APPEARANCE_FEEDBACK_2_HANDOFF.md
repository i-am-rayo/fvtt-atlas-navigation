# Territory Appearance, second review: implementation handoff

Source: PO review of rc.3.49 on 2026-12-03 (8 annotations) and PO answers the same evening. Nothing here is PO accepted until verified live in Foundry.

## Done in rc.3.50 (CSS only, `styles/atlas-layouts-territory.css`)

- Section order is Map preview, Region and label colors, Map label (annotation 7, partly).
- Font size and Icon size share one row; checkbox spacing is tighter (annotation 8, partly).
- Map label checkbox order is Icon, Name, Journal indicator / Kind, Parent, Area (annotation 5, order only). This CSS depends on the old checkbox positions; item 2 replaces the Linked Map Marker icon checkbox, so rework the rule when you do it.

## Remaining (needs a local checkout; these files are too large for the connector)

### 1. Remove Border outline (annotations 1 and 2)

Decision: Border outline and Outline color are redundant with the border color. Remove them.

- `scripts/territory-line-controls.js`: delete the `atlas-territory-line-outline` row and its two fields. Remove the outline from `previewTerritoryLine`.
- `scripts/territory-view-overlay.js`: stop drawing the outer outline stroke. Keep the colored line only, using the pattern.
- `scripts/territory-appearance-model.js`: keep accepting `regionBorderEnabled` and `regionBorderColor` so stored data stays valid, but nothing reads them any more. Do not remove them from the schema in this change.
- Remove the matching CSS (`.atlas-territory-line-outline`).
- Update the tests that pin the outline.

### 2. Territory icon source (annotations 3, 4 and 6)

PO decisions:

- One toggle replaces the "Linked Map Marker icon" checkbox, which is retired: **Off | Inherit from Map Marker | Font Awesome Free icon | Custom Foundry image**. Same toggle style as the Map Marker editor (four choices, so a toggle, not a drop-down).
- **Inherit from Map Marker** is shown only when the Territory has a linked Map Marker. Without one the toggle is Off | Font Awesome Free icon | Custom Foundry image.
- **Icon size stays available** for every source except Off, including Inherit. An inherited icon can still be sized for the Territory. The slider is hidden only when the source is Off.
- **Off** draws no icon.
- **Player visibility of the Territory's own icon is a GM checkbox**, "Show icon to players", shown only for Font Awesome Free icon and Custom Foundry image. It is unchecked by default, so nothing is published until the GM ticks it. An inherited icon keeps today's rule (the linked marker must be authorized for players) and has no checkbox.

Model (`scripts/territory-appearance-model.js`, sparse optional fields like the border fields):

- `iconSource`: `off`, `inherit`, `fa` or `foundry`.
- `iconId`: Font Awesome icon id, same catalog and validator as the Map Marker (`checkpointFontIcon`).
- `iconPath`: Foundry image path, same validation as the Map Marker custom image.
- `iconPlayerVisible`: boolean, stored only when `true`. Valid only with `fa` or `foundry`; reject or drop it for other sources.
- `iconSource` is the single source of truth. Keep `components` in sync for compatibility: it contains `icon` exactly when `iconSource` is not `off`. Readers of `components.includes("icon")` (the player label, the overlay, the Journal hit test) must keep working.
- Existing Territories with no `iconSource`: derive it. `components` contains `icon` gives `inherit` (shown only while a Map Marker is linked, else nothing); `components` without `icon` gives `off`. Do not rewrite stored data until the GM saves.
- Presets carry `iconSource` too; the default preset value is `inherit`. Validate that `fa` has an `iconId` and `foundry` has an `iconPath`, and drop the unused fields when the source changes. Presets never carry `iconPlayerVisible` as `true` by default.

UI (`scripts/atlas-territory-settings.js`, Region section after item 4):

- Row 1, full width: the Icon toggle above.
- Row 2 (only when the source is not Off): [picker or file selector, only for Font Awesome or Foundry image] | Icon size slider | [Show icon to players checkbox, only for Font Awesome or Foundry image]. The picker is the Map Marker one (`createCheckpointIconPicker`, plus the Foundry file picker), placed as in the Map Marker Marker row.
- Remove the old Linked Map Marker icon checkbox and the Icon size slider from "Map label".
- Changing the source or the checkbox stages like every other field; Cancel discards it.

Overlay (`scripts/territory-view-overlay.js`):

- `inherit`: current behavior, using the linked Map Marker's icon, sized by the Territory's `iconSize`.
- `fa` and `foundry`: draw the Territory's own icon, sized by `iconSize`. The GM always sees it. A player sees it only when `iconPlayerVisible` is `true` **and** the Territory's public name is shown to that player (the existing publication rules still apply; the checkbox never publishes a hidden Territory).
- `off`: no icon.

### 3. Preview line order (annotation 5)

The preview prints everything on one line. Match the Map Marker banner:

- Line 1: icon, name, Journal indicator.
- Line 2: type, parent, area.
- Respect the checkboxes, the icon source and the Banner display mode (Off hides both lines; On hover shows them on hover).

### 4. Section structure (annotation 7)

Target order, like the Map Marker editor: Map preview, then **Region**, then **Banner**.

- **Region:** Icon toggle row and its size row (item 2), region color, opacity, border pattern, Border, Border color.
- **Banner:** Banner display toggle, then (hidden when Off) label size, name color, name color border, name border color, then the components Name, Journal indicator, Kind, Parent, Area.

Today the Banner display toggle and the name colors are inside "Region and label colors" and the label size is inside "Map label". Move them. Keep the staged-until-Save behavior. Rework `styles/atlas-layouts-territory.css` to the new structure and drop the rules that only existed for the old one.

### 5. Less scrolling (annotation 8)

Goal: fewer empty spaces and less scrolling at the 630 x 720 default size.

- After items 2 to 4, check that each section fits in about two screens.
- Use the Map Marker row pattern: wide control | color | checkbox | color in one row.
- Hide controls that do not apply (Banner details when the banner is Off, as in Road; Icon size when the icon is Off).
- Remove the hint "Appearance changes are staged until Save Territory." if the footer already shows "No unsaved changes" and "Save Territory".

### Tests

- Outline controls are gone and the outline is not drawn.
- Icon source: Inherit hidden without a linked Map Marker; each source draws the right icon at the Territory's icon size; Off draws none; derivation for old data; `components` stays in sync; presets validate.
- Players: an inherited icon needs an authorized marker; an own icon is hidden from players by default, shown only with `iconPlayerVisible` and a published name, and never for a hidden or unshared Territory.
- Preview line order and Banner display behavior.
- Section order, and that nothing is lost when switching tabs.
