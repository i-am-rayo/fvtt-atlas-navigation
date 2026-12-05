# UI polish, tenth review: Details tab handoff

Source: PO review on 2026-12-05 of the Details tab (and Location tab) in Territory, Map Marker and Road Settings (19 annotations and a three-window screenshot), and PO answers. The Appearance tab is accepted and is the standard for borders, captions, toggles and spacing (see `docs/ATLAS_UI_STANDARDS.md`). The remaining tabs are reviewed one at a time; this file covers Details. Nothing here is PO accepted until verified live in Foundry.

## 1. Territory Details

**1.1 Atlas link becomes an icon next to the name (annotations 5, 6, 7).** Replace the Atlas / Territory Type / Parent facts list (`dl.atlas-territory-settings-facts`) with a chain icon (`fa-link`) placed right after the Territory name in the window header (`.atlas-territory-identity`). Its tooltip and accessible name read "Linked to Atlas Territory". Remove the "Atlas / Linked" row from the Details tab. A Territory that is not linked shows no icon.

**1.2 Territory Type and Parent are not repeated (annotation 4).** Remove them from the facts area; they are edited in Geographic classification below.

**1.3 Remove Atlas link moves into the hamburger menu (annotation 3).** Remove the "Remove Atlas link" block (`div.atlas-territory-settings-action`) from the Details tab. Add **Remove Atlas link…** to the Territory menu, above Delete Territory…, with the shared menu item component (icon `fa-link-slash`, danger style). Keep the same confirmation, the same wording of the consequence ("Keeps the native Region and its Shapes. Existing Map Marker associations are protected.") and the same behavior. The item is shown only for a linked Territory.

**1.4 Territory identity section.** After 1.1 to 1.3 only the Name field remains. Drop the section's long explanatory paragraph or reduce it to one short line. Do not keep a section with one field and a paragraph: use the same section style as the other Details sections.

**1.5 Territory Type and Parent Territory side by side (annotation 9).** In Geographic classification, one row, two equal columns, captions above, 32 px selects. Drop below 480 px width to one column.

**1.6 Linked Map Marker.** Unchanged except that it uses the same section style (item 5).

## 2. One Journal component in all three windows (annotations 8, 10, 14)

PO: the Journal association must be the same across the settings windows. Today Territory has a drop-down inside "Journal association", while Map Marker and Road show "Linked Journal Entry or Page" with a UUID field.

Build one shared `createLinkedJournalField` and use it in Territory, Map Marker and Road:

- Section title: **Linked Journal Entry or Page** (the Road and Map Marker wording, now also in Territory). One shared section style.
- Territory only: a source toggle above the field, standard toggle buttons (not a drop-down), three choices: **None | Journal Entry or Page | Map Marker Journal**. Map Marker and Road have no source toggle: they always use the field.
- **Map Marker Journal is disabled** when the Territory has no Linked Map Marker, with the tooltip "Link a Map Marker first". If a stored value says Map Marker Journal but no marker is linked, show it unselected with a short notice; do not rewrite stored data.
- The field, caption and button are the same in all three windows: caption "Journal Entry or Page", input with a short placeholder, **Open Journal** button below it (disabled when empty).
- One short help line under the field, the same in all three windows, and it says dropping works: "Paste a Journal link, or drag a Journal Entry or Page here." Player access stays native: add one more short sentence only if it is still needed after the PO reads it; do not keep the current two-sentence paragraph.
- Remove the inline styles on the Road field and button (`style="width:100%; margin…"`); layout comes from the shared stylesheet.
- The stored fields and the drop behavior do not change.
- **Show the name, not only the UUID (added by the reviewer, PO to confirm).** Once a Journal or Page is linked, show its resolved name (for example "Atlas Journey — Paedor") and a Journal icon above or inside the field, with the raw UUID in a tooltip. The Map Marker window currently shows a bare `JournalEntry.vGsKs4cWKdHXIS3V`, which is hard to read. If the UUID cannot be resolved, show "Journal not found" with the field marked invalid (inline message, shared validation style), and keep the stored value.

## 3. Map Marker Details

**3.1 Remove the Preset field and its hint (annotation 12).** "Preset / City / Apply reusable defaults, then customize…" is removed from Details. Change preset… and Save as preset… stay in the hamburger menu, and the assigned preset stays in storage. If the preset name is useful, it may appear in the Change preset… menu item's title, not in the form.

**3.2 Discovery method becomes toggle buttons (annotation 13).** **Automatic | Manual**, standard full-width toggle. Keep the one-line explanation under it, shortened: "Automatic: found by explorer proximity. Manual: the GM reveals it." Drop the sentence about surrounding terrain, or move it to a tooltip.

**3.3 Elevation moves to Details (annotation 16).** Move the Elevation (m) slider and number (the Atlas elevation setting) from Location to Details, below Name and Type. Same control, same unit text, same stored field, same synchronized slider and number. The header subtitle keeps reading it.

**3.4 Name and Type** stay as they are. Order in Details: Name and Type, Elevation, Discovery method, Linked Journal Entry or Page.

## 4. Road Details

**4.1 Remove the Travel preset row (annotation 15).** "Travel preset / Dirt Road / Applies to this Road when saved…" is removed. Change preset… stays in the hamburger menu.

**4.2 Name and Linked Journal** remain, in the shared section style. The tab will be short; do not fill the space with new content, and do not stretch the sections.

## 5. One section style in every tab (annotation 14)

PO: the Details tab borders differ from the Appearance tab; the Appearance tab border is the standard.

- Every section (fieldset) in every tab of all three windows uses the shared section style from the Appearance tab: same border color, width, radius, padding, margin, title style. Details sections are not collapsible unless the PO asks; they only share the look.
- Remove inline styles and per-window rules that set borders or padding on sections (for example `atlas-road-detail-card` with `border:1px solid var(--color-border-light-tertiary,#666)`, and the Map Marker "Road connection" and "Generated travel terrain" blocks).
- Add a Chromium baseline for the Details tab of the three windows and a test: every section in the three windows has the same computed border, radius and padding as an Appearance section.

## 6. Footer sits at the bottom in every window (annotation 11)

Compared with Territory and Road, the Map Marker footer (Cancel, Save Marker and the icon buttons) moves up: on tabs with short content it sits just under the content instead of at the bottom of the window.

- The three windows share one layout: header, tabs, a scrolling tab area that takes the free height, and the footer at the bottom edge of the window.
- Fix it in the shared window layout, not with per-tab heights. Check every tab of all three windows with short and with long content, and after resizing the window.
- Add a test: the footer's bottom edge equals the window content's bottom edge in every tab.

## 7. Location tab (PO decision)

The PO keeps the three sections on the **Location** tab: Road connection, Geographic Territory & travel terrain, Generated travel terrain. Only Elevation moves to Details (item 3.3). The Location tab is reviewed after Details. Its sections use the shared section style (item 5).

## 8. Unsaved changes indicator (found by the reviewer, PO to confirm)

In the PO's three-window screenshot, all three footers show "Unsaved changes" next to the buttons, including windows the PO had not edited.

- Check in the browser whether the indicator shows on a clean window. If it does, that is a bug.
- The indicator appears only after a real change, disappears after Save or Cancel, and one shared component draws it in the three windows (same text, position and style).
- Save is disabled while nothing has changed. Cancel stays enabled.
- Add a test: opening each window shows no indicator and a disabled Save; editing one field shows the indicator and enables Save.

## Notes for later tabs (not part of this build)

- Tab names differ between windows ("Map Markers & Roads" in Territory, "Map Markers" in Road, "Terrain Regions" in Road). Review the names when each tab is reviewed and choose one wording list, as in Appearance.
- The footer's left icon buttons differ per window (visibility, edit or move, link). They are icon-only; keep the order the UI standards already define and give each a tooltip.

## Process

- Attach the Chromium baseline screenshots for the Details tab and the Location tab of the three windows (and the hamburger menu with Remove Atlas link…) to the PR and look at them before reporting. Do not mark an item done on a passing test alone.
- Keep stored field names; do not rewrite stored data until the GM saves.
- Bump the version for each build.

## Tests

- Territory header shows the chain icon with the tooltip only for a linked Territory; the Details tab has no facts list and no Remove Atlas link block; the menu has Remove Atlas link… with the confirmation.
- Territory Type and Parent Territory share one row.
- The Journal field is the same shared component in all three windows; Territory has a three-button source toggle; Map Marker Journal is disabled without a linked Map Marker; a linked Journal shows its name; an unresolved UUID shows "Journal not found" and keeps the stored value.
- Map Marker Details has no Preset field, a Discovery toggle, and Elevation; Location has no Elevation.
- Road Details has no Travel preset row.
- All sections in all tabs of the three windows share the same computed border, radius and padding; no inline section styles remain.
- The footer bottom edge equals the window content bottom edge in every tab of every window.
- The unsaved-changes indicator and Save state follow item 8.
