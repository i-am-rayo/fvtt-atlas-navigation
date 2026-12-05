# UI polish, fifth review: handoff

Source: PO review of rc.3.57 and rc.3.58 on 2026-12-04 (9 annotations, plus screenshots of the Territory preview next to the scene) and PO answers the same morning. Nothing here is PO accepted until verified live in Foundry.

The files involved are large (`scripts/atlas-territory-settings.js`, `scripts/territory-view-overlay.js`, `scripts/checkpoint-appearance-editor.js`), so this is for a local checkout.

## 1. Checkbox pattern (annotations 1 to 3)

PO rule: every checkbox is **caption above, box below, both centered**, like every other field. The Journal indicator checklist already does this. The Border and Label outline cells in a control pair still render box left and caption right (a 112 x 32 px cell).

- rc.3.58 added the rule in `styles/atlas-layouts-sections.css` (`label:has(> input[type="checkbox"])` as a centered column, `order:1` on the box, a 96 px column for the cell beside a color). It does not reach those cells. Find the rule that beats it (the Map Marker per-window styles for `.atlas-marker-field` and `.atlas-checkpoint-border-inline` are the likely cause) and fix it at the source, not with another `!important`.
- Verify in all three windows. The checkbox sits on the same line as the 32 px field next to it, and the caption is centered over it.

## 2. Shared names across the three windows (annotations 5 and 6)

One name for the same setting everywhere. Put the strings in one module and import them (for example `scripts/settings-labels.js`), not as copies per window:

- **Label text color** replaces "Region name color" (Territory). Map Marker already says "Label text color"; Road uses the same.
- **Label outline** (checkbox) and **Outline color**: unchanged, already the same in all three.
- **Label size**: unchanged.

Stored field names do not change. Only the visible text moves.

## 3. Banner components (annotation 4)

PO decisions:

- **Territory name and Journal indicator are always on** when Banner display is On hover or Always, like the Map Marker. Remove their two checkboxes. The backend default is on for both. Ignore any stored `false` for them (treat as on), and do not rewrite stored data until the GM saves.
- The Journal indicator is still drawn only when the Territory has a linked Journal.
- Remaining checkboxes, in this order, with these captions: **Territory Type** (was Kind), **Parent Territory** (was Parent), **Area (unit²)** (was Area).
- **Area unit:** follow the **scene's grid unit**, with a real superscript two: `Area (km²)`, `Area (mi²)`. If the scene has no unit text, use `units²`. Build the text in one helper (for example `areaUnitLabel(scene)`) so a later Atlas unit setting only replaces that helper. PO: Atlas will control this setting later.
- Rename "Kind" to "Territory Type" in every user-visible string (settings, previews, scene text, tooltips, docs, language file). Keep stored keys such as `kind` unchanged so saved data keeps working. Use "Territory Type" everywhere, not "Geographic Type".

## 4. Map Marker icon row (annotations 7 to 9)

- Move the "Icon" caption above the toggle, like Territory.
- The icon picker button (Font Awesome) is centered in its cell with a small caption above it: **Choose icon**.
- For Custom Foundry image, the path field and Browse button sit in a cell with the caption **Image file** above. Territory uses the same two captions (it currently shows "Custom Foundry image" over its button).
- Same caption style as "Size (12-64 px)": small, muted, above the control.

## 5. Preview must match the scene (PO: last item)

Problem: the Territory preview does not match what the scene shows. The preview prints "Reshara" and "Continent · 116,041 km²" as two centered lines; the scene prints "Reshara · Continent · 116,041 km²" as one line. The Map Marker scene banner is the model: line 1 is the name with the Journal indicator, line 2 is smaller ("City · Reshara · 430 m").

PO direction: the information, its order, the font sizes and the styles follow the Map Marker settings closely, and the preview equals the scene.

- **One renderer.** Create one function that builds the Territory banner (DOM and styles), used by the settings preview and by the scene overlay (`territory-view-overlay.js`). The preview must never use its own markup or sizes. If the scene needs a text-based path, share the data and the style tokens instead.
- **Row 1:** `{Icon} {Name} {Journal indicator}`. **Row 2:** `{Territory Type} · {Parent Territory} · {Area (unit²)}`, joined by the middle dot, in the order of the checkboxes, skipping what is off or empty (no parent, no trailing dots).
- **Sizes:** the same ratio of row 2 to row 1 as the Map Marker banner; row 1 uses Label size; text color, outline color and the outline on/off from the Label settings; the same shadow and alignment as the Map Marker banner.
- **Behavior:** Banner display Off hides it; On hover shows it on hover; Always shows it. The same in the preview and in the scene.
- **Preview content:** the region fill, border (pattern, color), opacity, icon (any source) and the banner, as drawn in the scene at the same scale of text. A mismatch between the preview and the scene is a bug.
- **Compact:** make the frozen preview shorter (about 96 to 112 px) so it takes less of the window while pinned. Hide the helper sentence "Hover or focus the sample to preview hover-only labels…" (show it as a tooltip or a small help icon instead). Do this for Territory, Map Marker and Road.

## 6. Consistency fixes (PO approved)

- The Map Marker banner list says "Road name" and "Type: None / No Territory". Likely a copy of the Road wording. Use "Marker name" and "Territory".
- The Map Marker preview and the window header show broken-image text ("Ma|") when the Foundry image path does not load. Add a fallback icon.

## 7. Stop style regressions (PO approved, do in this pass)

Several recent reports were old per-window rules overriding the shared ones (the checkbox layout, the cut-off Region title, the stretched color rows).

- Delete the superseded rules in the per-window style files (`styles/atlas-marker-editor.css`, `styles/road-settings-dialog.css`, `styles/atlas-territory-settings.css`, `styles/atlas-cartography.css` where it styles appearance rows). The shared styles in `styles/atlas-layouts.css`, `atlas-layouts-territory.css` and `atlas-layouts-sections.css` are the one source for rows, toggles, color fields, checkboxes, sections and the frozen preview.
- Remove the leftover `!important` rules and the "transitional" comments that go with them, one at a time, checking each window. The hidden state of a collapsed section may keep its one `!important` until the builders stop setting inline `display`.
- Add a visual check: a screenshot of each of the three windows' Appearance tab at 630 x 720 px (all sections open, and all collapsed), compared with an approved baseline, so an override like these is caught before a PO sees it. This needs the Chromium step in CI to work, which failed earlier with DBus errors after the Node tests passed. Fix that step first (start Chromium headless with the flags that avoid DBus, or use the Playwright browser). If that cannot be done in this pass, add the check as a local script and say so.
- Update `styles/AGENTS.md` with the rule: new appearance rows use the shared styles only.

## 8. Overridden fields and reset (PO approved, do in this pass)

Territories inherit from a preset, and Opacity already has a reset icon.

- Mark every field that differs from the preset (or default) with a small dot beside its caption, and give it the same reset icon as Opacity. Reset removes the override so it inherits again. Cover Territory first (icon source and size, border pattern and color, opacity, region color, label size, label text color, label outline), then Map Marker and Road where they inherit.
- A collapsed section's bar shows its value summary plus the count of overridden fields, for example "Dashed · 15% · #d282e8 · 2 changed". Count against the preset, not against the saved state.
- The footer "Unsaved changes" state stays about unsaved edits; do not mix the two. Use a different mark for unsaved (the Save button highlight) than for overridden (the dot).
- Reuse one component for the dot and the reset icon.

## 9. View as player (PO approved, do in this pass)

A toggle next to the frozen preview: **GM | Player**. Player shows the Territory the way a player sees it.

- Apply the same rules the scene uses for players: the Territory's own icon only with Show icon to players on (and an inherited icon only if the linked Map Marker is shown to players); the player opacity multiplier from Player Layers; the banner only if the Territory's name is shown to players; the banner components that players may see.
- Use the same renderer as item 5 with a "viewer" input, never a second code path.
- The toggle is a two-choice toggle button (not a drop-down), and the choice is only for the preview. It is not stored.
- Hide the toggle when the Territory is not visible to players at all, and show a short note instead ("Hidden from players").

## 10. Worth doing soon (PO approved, same handoff)

- **Accessibility pass.** Check the contrast of muted captions and hints against the navy background (target 4.5:1 for text) and fix the muted token if it fails. Checkbox and toggle hit areas are at least 24 x 24 px. Collapsible section titles expose open or closed state (`aria-expanded`, already set) and name the region they control (`aria-controls`). The focus ring is visible on toggles, sliders, color fields and section titles. Motion respects `prefers-reduced-motion` if any is added.
- **Inline validation.** A bad hex value, an empty required field or an out-of-range number shows a message next to the field and marks it (and keeps Save from writing the bad value). It does not silently snap back. Messages are in the language file.
- **Preview zoom.** A **Near | Far** toggle next to the preview shows how the banner and region look at two map zoom levels, since text size on the map changes with zoom. Preview only, not stored. Place it with the View as player toggle so both fit in the compact frozen preview.
- **Language file.** Move the new visible strings (Territory Type, Parent Territory, Area (unit²), Label text color, Choose icon, Image file, Marker name, Territory, validation messages, the preview toggles) into `lang/en.json` and read them from there. The visible-text test (below) reads that file.

## Not in this handoff

Applying an appearance to all Territories of a type needs its own design and a confirmation step. Keep it for a separate branch.

## Tests

- Checkbox cells in all three windows render the caption above the box, centered.
- Territory settings no longer offer Name or Journal indicator checkboxes; the banner always shows them (Journal only with a linked Journal); old stored `false` is ignored.
- `areaUnitLabel` for "km", "mi", "ft", empty and unusual units.
- The preview markup and the scene overlay come from the same renderer; the same inputs give the same text, order and classes, for GM and for player viewers.
- Territory Type, Parent Territory and Area (unit²) appear in the order of the checkboxes and are omitted when empty.
- Visible strings contain no "Kind", "Region name color" or "Road name" in Territory and Map Marker settings.
- No superseded appearance rules remain in the per-window style files; the visual baselines for the three windows pass (or the local script runs, per item 7).
- Overridden fields show the dot and reset; reset inherits again; the collapsed summary counts overrides; unsaved and overridden states are separate.
- View as player: hidden Territory shows the note; the Territory's own icon follows Show icon to players; the opacity multiplier applies; the toggle is not saved.
- Validation: invalid hex, empty and out-of-range values show the message and are not saved.
- The muted caption token passes 4.5:1; hit areas are at least 24 px; section titles have `aria-controls`.
- Near | Far changes only the preview.
