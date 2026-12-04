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

## 6. Consistency fixes found in review (confirm in the pull request)

These are not yet approved by the PO. Do them only if trivial and say so in the pull request:

- The Map Marker banner list says "Road name" and "Type: None / No Territory". Likely a copy of the Road wording. Suggested wording: "Marker name" and "Territory".
- The Map Marker preview and the window header show broken-image text ("Ma|") when the Foundry image path does not load. Add a fallback icon.

## Tests

- Checkbox cells in all three windows render the caption above the box, centered.
- Territory settings no longer offer Name or Journal indicator checkboxes; the banner always shows them (Journal only with a linked Journal); old stored `false` is ignored.
- `areaUnitLabel` for "km", "mi", "ft", empty and unusual units.
- The preview markup and the scene overlay come from the same renderer; the same inputs give the same text, order and classes.
- Territory Type, Parent Territory and Area (unit²) appear in the order of the checkboxes and are omitted when empty.
- Visible strings contain no "Kind", "Region name color" or "Road name" in Territory and Map Marker settings.
