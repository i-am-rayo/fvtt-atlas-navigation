# UI polish, seventh review: handoff

Source: PO review on 2026-12-04 (afternoon, 10 annotations plus one screenshot of the Region section) of the build that implements the sixth handoff, and PO answers the same evening. Nothing here is PO accepted until verified live in Foundry. Where this file disagrees with the fifth or sixth handoff, this file wins.

## PO decisions confirmed

- When Banner display is Off, the Icon controls are hidden (item 1).
- Map Marker elevation stays an Atlas value for now (Location > Elevation, shown as "Elevation (m)"). It is not linked to Foundry. A later issue (#557) may back it with the native Map Note; do not start that here.

## Check first: which build did the PO test?

Several captured DOMs in this review still show things the sixth handoff removed: the "4 changed" count in a collapsed Region bar, the reset button on Icon source, and a Territory save button with no icon. The PO's screenshot of the Region section has no reset buttons. So some captures may come from an older installed build. Before working on items 6 to 7, confirm the installed version in the PR, and re-check those items against the current build.

## 1. Icon moves from Region to Banner (PO, annotation 1)

PO: the icon is part of the banner, not of the region color or outline.

- **Region** keeps: Border pattern, Opacity, Region color, Border (checkbox) with Border color.
- **Banner** gets, in this order: Banner display, **Icon** (Off | Inherit from Map Marker | Font Awesome Free icon | Custom Foundry image), Choose icon or Image file with Icon size (px), then Label size, Label text color, Label outline with Outline color, then **Include in banner**.
- When Banner display is Off, the Icon controls are hidden with the other banner details (confirmed by the PO), because an icon is drawn only when the banner is shown (sixth handoff, item B).
- Update the collapsed summaries: Region no longer lists the icon; Banner does (for example "Always · Font Awesome · 15px · #ffffff").
- The frozen preview, the scene renderer and the stored field names do not change. Only where the controls sit.
- Map Marker and Road keep their own order; do not change them.

## 2. The icon picker is centered (PO report)

In the Region screenshot, "Choose icon" and its button sit at the left of their cell. They must be centered in the cell, caption and button both, and the same in Map Marker. Same for "Image file" and its Browse button. Also check the Border row: the "Border" caption sits a few pixels higher than "Border color" in the screenshot; both captions must share one baseline.

## 3. All section outlines are the same (PO, annotation 2)

Territory sections have a light outline; Map Marker and Road sections do not. Apply the Territory section outline to every collapsible section in all three windows through the shared section style (`styles/atlas-layouts-sections.css`), not through per-window rules. Same border color, width, radius and padding. Frozen preview included.

## 4. The section arrow stays next to the title (PO, annotations 3 and 4)

PO: when a section is closed with a summary, the arrow jumps to the far right of the summary. It must always sit right after the title ("Region ▸", "Banner ▾"), open or closed, with or without a summary, in all three windows.

- Today the arrow and the summary are both in `legend::after`. Split them: the legend holds the title and the arrow only. Show the summary as its own muted line inside the closed section (a real element, not a pseudo-element), under the title, ellipsized on one line.
- Update the test that pins `attr(data-atlas-summary)` accordingly.
- Keep the legend as the button (`role=button`, `aria-expanded`, `aria-controls`).

## 5. One hamburger menu (PO, annotations 5 to 7)

PO: the Map Marker menu is the ideal one, for every window, whatever its content. Nice width, spacing between items, all labels aligned to the left edge ("Change preset…", "Save as preset…"); "Delete marker…" must be left aligned too, not centered.

- Build one shared menu component (button ☰ plus popover list) and use it in Territory, Map Marker and Road. Width 192 px, same item height, padding and gap as the Map Marker menu today, text left aligned, danger style for Delete only.
- The content stays per window: Change preset…, Save as preset…, then Delete marker… / Delete Territory… / Delete Road….
- Fix the left alignment of the Delete item (its button class `atlas-marker-labeled-action` centers its label).
- The ☰ button in the captured DOM has an empty `popovertarget`; confirm the menu opens from keyboard and mouse in all three windows, and closes on Escape and on outside click.

## 6. Header subtitle (PO, annotation 8)

Under the name in the window header, each window shows the type and one measure, in one format:

- Territory: `{Territory Type} · {area} km²` (the scene's grid unit).
- Road: `{Road type} · {length} km` (the scene's grid unit).
- Map Marker: `{Marker type} · {elevation} {unit}`, for example "City · 430 m". The value is the **Atlas elevation setting** (Location > Elevation), and the unit is the one that setting already shows ("Elevation (m)"). It does not use the scene unit and does not read any Foundry document. Show nothing after the type when no elevation is set.
- Build it with one shared helper (type, measure, unit text) so the three windows cannot drift apart. The Map Marker unit text comes from the same place as the Elevation control's caption, so a later change to that unit (or to a Foundry-backed elevation) changes the subtitle with it.

## 7. One Save button name (PO, annotations 9 and 10)

PO: the Save button is the same in every Atlas window: `{icon} Save {Menu}` with a capital first letter of each word.

- Labels: **Save Marker**, **Save Territory**, **Save Road**. Change "Save marker" to "Save Marker". Use the `fa-floppy-disk` icon in all three.
- One shared component. The aria-label and the title match the visible text.
- If the captured Territory button still has no icon in the current build, that is a bug: it means `atlas-territory-save` is still a separate button.

## Process

- Attach the Chromium baseline screenshots for all three windows (all open, all collapsed, hamburger menu open) to the PR, and look at them before reporting.
- Do not report an item as done when only a test passes: say what you saw in the screenshot.
- Add baselines for: Region and Banner open with the icon in Banner; all three sections collapsed with a summary; the hamburger menu in each window.
- Bump the version for each build.

## Tests

- The Icon controls are inside the Banner section and not inside Region; hidden when Banner display is Off.
- Region and Banner collapsed summaries match the new content.
- Choose icon and Image file are centered in their cells; the Border and Border color captions share a baseline.
- Every collapsible section in the three windows has the same computed border, radius and padding.
- The arrow is the last child of the title, open or closed; the summary is a separate element.
- The hamburger menu is one component with the same width, item height and left alignment in all three windows; Delete is left aligned.
- The header subtitle shows type and measure in all three windows; the Map Marker subtitle shows the Atlas elevation with the unit of the Elevation control, and nothing after the type when there is none.
- Save buttons read Save Marker, Save Territory and Save Road, all with the floppy-disk icon.
