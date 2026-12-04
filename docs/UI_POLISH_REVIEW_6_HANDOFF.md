# UI polish, sixth review: handoff

Source: PO reviews of the fifth handoff build on 2026-12-04 (7 annotations in the morning, 11 more in the afternoon) and PO answers. The screenshots did not reach the reviewer, so the notes below come from the PO's text and the captured DOM. Nothing here is PO accepted until verified live in Foundry. This file supersedes the reset-icon and "Show icon to players" parts of `docs/UI_POLISH_REVIEW_5_HANDOFF.md` (sections 8 and 2 of the icon rules).

## Done in rc.3.60 (CSS only, `styles/atlas-layouts-sections.css`)

- **Sample beyond the preview:** `.atlas-record-preview-sample` was a fixed 80 px high, and the two-row banner spilled out of it. The Territory sample now has `min-height:96px; height:auto`, so it grows with its banner. If the dashed region box (`.atlas-territory-color-preview`) still draws outside the green map area, size it to its content or clip it at the sample; check this first.
- **"Hidden from players" note:** hidden with CSS. Remove the `<small>` from the markup too.
- **Reset icon position:** moved to the caption line. Now superseded (see item A): the reset icons are removed completely.

## A. Remove every reset button (PO, afternoon annotation 3)

PO: the reset buttons were in different places, and since the settings are so customizable they are not needed in any window.

- Remove the reset button and its marker (`atlas-settings-override`, the dot, the `Reset …` buttons) from Territory, Map Marker and Road, including the Opacity reset. Remove the matching CSS (`.atlas-settings-override` rules in `styles/atlas-layouts-sections.css`) and the code that builds them.
- Collapsed bars keep the one-line value summary but drop the "N changed" count.
- Do not remove how inheritance works: a field with no value still inherits from the preset. Only the way back to inheriting from the window is gone. List in the pull request which fields can no longer return to "inherit" from the window (Opacity is the main one) so the PO can decide whether the overflow menu (≡) needs a single "Reset appearance to preset" action later. Do not add it now.
- Update or delete the tests that pin the reset buttons.

## B. Show icon to players is removed (PO, annotation 6)

PO: the default should be to show the icon whenever the banner is on, so no checkbox.

- Remove the "Show icon to players" checkbox from the Territory settings. Remove its field, its tests and its strings. Keep `iconPlayerVisible` readable in stored data without breaking, but ignore it.
- Rule for players: a Territory's own icon (Font Awesome or Custom Foundry image) is shown to a player whenever the Territory's banner is shown to that player (Banner display On hover or Always, and the Territory name is shown to that player). Icon source Off draws no icon. An inherited icon keeps the rule that the linked Map Marker must be shown to players.
- The view-as-player toggle in the preview uses the same rule.
- Tell the PO in the pull request that this changes the earlier "unchecked by default" decision.

## C. "Include in banner" section (PO, annotations 1 and 2)

PO: the Territory banner checkboxes need the section heading so it is clear what they do, like the Map Marker's "Include in banner".

- In the Territory Banner section, put the Territory Type, Parent Territory and Area (unit²) checkboxes under the caption **Include in banner**, using the same markup and style as the Map Marker's "Include in banner" group (a captioned checklist at the bottom of the Banner section). The Territory name and Journal indicator are always on, so they do not appear.
- Hidden when Banner display is Off, like the rest of the banner details.

## D. Map Marker banner Territory drop-down (PO, annotation 4)

PO: the collapsible menu is not needed just to show a drop-down.

- Replace `details.atlas-checkpoint-banner-territory` (summary plus select) with a plain captioned select: caption **Territory**, the select below it at full row width, in the Include in banner area. Keep the explanatory text as a tooltip or help text under the select, not as a collapsible. Keep the same field, the same stored value, the same options ("None / No Territory" and the geographic Territories) and the player-safety note.
- A native select is allowed here because it has many options. Do not use toggle buttons.

## E. Centering and full-width toggles (PO, annotations 5 and 7)

- **Choose icon** (the caption and the icon button) is centered in its cell, in Territory and in Map Marker. The same for **Image file** (Browse).
- The Map Marker icon-type toggle (Default dot, Font Awesome Free icon, Custom Foundry image) spans the full row width, like the Territory icon source toggle, not 368 px. All toggle buttons in all three windows share the same full-row width rule.

## F. One caption style and one wording list (PO, annotations 8 to 11)

PO: different wording and different looks for the same thing. Check every menu and choose one standard that applies to all.

- **One caption component.** All field captions in the three windows ("Icon source" in Territory, "Icon" in Map Marker, "Size", "Choose icon", and all others) use the same component and token: one font size, one weight, one color (the muted caption token), same spacing to the control. Today Map Marker's "Icon" is a bright `label` and Territory's "Icon source" is a muted `span`. Build one `createSettingsCaption(text, {for})` helper in the shared settings controls and use it everywhere. A `label for` keeps the accessible link.
- **One wording list.** Create a single module (`scripts/settings-labels.js`, the same one as item 2 of the fifth handoff) with every shared caption and option, and import it from all three windows. Proposed standard (PO to confirm in review):
  - Icon (one caption in all windows; was "Icon source" and "Icon")
  - Options: Off | Inherit from Map Marker | Font Awesome Free icon | Custom Foundry image (Map Marker uses "Default dot" in place of Off; keep it)
  - Choose icon | Image file | Icon size (px)
  - Label size | Label text color | Label outline | Outline color
  - Banner display: Off | On hover | Always
  - Border | Border color | Border pattern: Solid | Dashed | Dotted
  - Opacity | Region color (Territory only)
  - Include in banner
  - Territory Type | Parent Territory | Area (unit²) | Marker name | Territory
- Audit every visible string in Territory, Map Marker and Road Appearance for an inconsistent name for the same setting, and list what was changed in the pull request. Strings come from `lang/en.json`.
- Unit sizes: same unit text in every size caption ("px"), the same hint style, the same capitalization (sentence case).

## G. Show icon to players, position and the save button

- Superseded by item B for "Show icon to players".
- **Save button icon.** The Territory footer's "Save Territory" has no icon. Map Marker's "Save marker" has the floppy-disk icon. Use the same button component in all three windows (Territory, Map Marker, Road): `fa-floppy-disk` icon, then the label, same height, same placement, same states. Do not restyle `.atlas-territory-save` separately.

## Process: stop breaking things

PO: "We fix some stuff but we break others." Before handing a build back:

- Run the Chromium baselines for the three windows (all sections open and all collapsed) and look at the result, not only at whether the test passed.
- Attach those screenshots to the pull request.
- Go through every annotation of the last review and tick each one against the screenshot.
- Add a baseline for each of these cases: the preview sample with a two-row banner, the Territory Banner section with Include in banner, the Map Marker banner with the plain Territory select, and the icon rows in both windows.
- Add one visual consistency test: for the same shared caption, the same computed font size, weight and color in all three windows.

## Tests

- The preview sample is at least 96 px high and contains the region box and the banner (nothing drawn outside it) with a two-row banner.
- No reset button or `atlas-settings-override` element exists in any of the three windows; the collapsed bar shows the value summary without a count.
- No "Hidden from players" note and no "Show icon to players" checkbox are rendered. A Territory's own icon shows to a player exactly when its banner shows to that player; Off draws none; an inherited icon still needs a shown Map Marker.
- Territory Banner section has an "Include in banner" group with Territory Type, Parent Territory and Area (unit²) and no Name or Journal checkbox.
- The Map Marker banner has a captioned Territory select with no `details` wrapper and the same stored value.
- Choose icon and Image file are centered in their cells; the icon-type toggle spans the full row in Map Marker.
- Every shared caption comes from the one caption helper and wording module; no window has its own copy of a shared string.
- Save Territory, Save marker and the Road save button use the same component and icon.
