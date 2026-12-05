# UI polish, eleventh review: Details tab follow-up and header status icons

Source: PO review on 2026-12-05 of the build that implements the tenth handoff (9 annotations, one three-window screenshot), plus reviewer observations marked "reviewer". Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, the tenth handoff, then this file; this file wins. Nothing here is PO accepted until verified live in Foundry. Items marked **PO to confirm** are proposals: implement them, list them in the PR, and make them easy to change.

## 1. Details sections are not collapsible (annotations 1, 2)

In the new build the Map Marker identity section and the Territory Linked Journal section show the ▾ arrow and are collapsible (`data-atlas-section="collapsible"`, `legend role="button"`). The tenth handoff said Details sections only share the look.

- In the Details tab of all three windows, every section is static: no arrow, no `role="button"`, no `tabindex` on the legend, no collapsed summary, no stored open/closed state.
- Collapsible sections stay only where the PO approved them (Appearance).
- Add a test: no Details section has a collapsible attribute or arrow, in all three windows.

## 2. One border per section (reviewer, same screenshot)

The Map Marker identity section draws an outer border and a second inner panel with its own background around Name, Type, Elevation and Discovery. Territory and Road sections have one border.

- Remove the inner panel. A section is one border, the title on it, and the fields directly inside, at the same padding in all three windows.
- Check the Linked Journal and Linked Map Marker sections for the same inner panel.

## 3. "Linked to: {Journal name}" next to the caption (annotations 3, 4)

The resolved name now sits below the Open Journal button (`small.atlas-linked-journal-resolved`). PO: move it next to the "Journal Entry or Page" caption, in the form "Linked to: {Journal name}".

- One row above the field: the caption on the left and, directly after it, **Linked to: The Eyrie** with the book icon, in the muted caption style, truncated with an ellipsis and with the full name and the raw UUID in the tooltip.
- If the Journal cannot be found: "Linked to: Journal not found", invalid style, stored value kept. If nothing is linked, the row shows only the caption.
- Remove the line under the button. Same component in all three windows.
- Territory only: also give the caption row the normal row gap below the source toggle; today the caption touches the toggle.

## 4. Discovery method spans the section (annotation 5)

The Automatic | Manual toggle is 258 px wide (`div.atlas-settings-banner-choice` inside `.atlas-marker-details-fields`) while the section is about 590 px wide. This is the same width problem as in the eighth handoff.

- The toggle spans the full content width of the section, two equal buttons; the hint under it spans the same width.
- Find the ancestor that limits the width and fix it there. Check every toggle in all three windows with the width test from the eighth handoff (toggle width equals the section content width).

## 5. Header status icons (annotation 6, PO to confirm the details)

The Atlas link icon next to the name works. PO wants two more icons as a standard, in all three windows, in one shared component placed after the name, in this order: **Atlas link, Journal, Visibility**.

**5.1 Journal icon.** Shown in all three windows (Territory, Map Marker, Road) whether or not a Journal is linked.

| State | Icon | Colour (and shape, so colour is not the only signal) | Tooltip |
|---|---|---|---|
| No Journal linked | book, outline | muted | "No Journal linked" |
| Linked, players can read it | book-open | green | "Journal: {name}. Players can read it." and the list below |
| Linked, GM only | book-open with a lock | amber | "Journal: {name}. GM only." |
| Linked but not found | book with a warning mark | red | "Journal not found" |

- "Players can read it" means the Journal (or the linked Page) has native Foundry permission Observer or higher for the default role, or for at least one non-GM user. Read the effective permission from the linked document; do not store anything.
- The tooltip lists who has access: "Everyone: Observer" or the user names with their level, only non-GM users, at most five names then "and N more". Atlas never changes permissions.
- Clicking the icon opens the Journal (same as Open Journal). Keyboard focusable with the same accessible name as the tooltip.
- It updates when the linked field changes, before saving.

**5.2 Visibility icon.** A read-only quick look at hidden or shown, from the same state the footer visibility button controls (so it never disagrees with it): eye when shown to players, eye-slash when hidden. Tooltip gives the exact state, for a Map Marker the discovery status ("Hidden from players: Undiscovered", "Shown: Seen / Visited", "Shown: Known through Lore"). It updates immediately when the footer button is used. It is not clickable in this build (the footer button stays the one place to change it).

**5.3 Rules for all header icons.** 16 px, one shared component, one hit size (24 px), tooltips use the native tooltip style, and every icon has an accessible name. A maximum of four icons in the row; hide the icons that do not apply instead of showing them disabled, except the Journal icon, which is always shown.

**5.4 Other quick icons the reviewer suggests (PO to choose; implement only those the PO approves):**
- **Warning** (amber triangle, shown only when something needs attention): a broken Journal link, a Map Marker linked to a missing Territory, a Road with a missing connection. Tooltip lists the problems.
- **Road connected** (marker only): shows when the Map Marker is connected to a Road; tooltip names the Road.
- **Preset** (tooltip only, no icon in the row): show the assigned preset name in the Change preset… menu item title, now that the Preset field is gone from the form.

## 6. Territory identity gets the classification (annotation 9)

Merge Geographic classification into **Territory identity**, like Map Marker identity.

- One section, title "Territory identity": Name (full width), then Territory Type and Parent Territory side by side, equal columns.
- Delete the hint "Classification leaves publication and boundaries as they are." (the same decision as for the introduction paragraph).
- Parent Territory is disabled for this Territory today without a reason. Add the tooltip with the reason (for example "Set automatically from the native Region hierarchy"; read the actual rule in the code and say what it is in the PR), and the same disabled style as other disabled controls.
- The Details tab of Territory is then: Territory identity, Linked Map Marker, Linked Journal Entry or Page.

## 7. Road identity: add the road type, drop the redundant title (annotations 7, 8)

The Road Details tab has one section called "Details" with only Name. PO: the title is redundant inside the Details tab, and the drop-down to change the road type is missing (it disappeared when the Travel preset row was removed in the tenth build; the select is still in the DOM, hidden).

- Rename the section **Road identity**, the same pattern as Map Marker identity and Territory identity.
- Contents: Name, then **Road type**, a select bound to the same stored field as the hidden `atlasRoadPresetId` select (grouped options as they are today: Land, Water…). Unhide that control; do not create a second field.
- Changing the Road type must behave exactly as "Change preset…" does today, including any confirmation or reset of travel or appearance values. Read the code, say in the PR what it does, and show the same confirmation before applying.
- **PO to confirm:** the hamburger item "Change preset…" for Roads then duplicates the select. Keep it until the PO decides; if the PO agrees, remove it from the Road menu (the Map Marker and Territory menus keep it).
- The tab is short: Road identity and Linked Journal Entry or Page. Do not add content to fill it.

## 8. Territory header name size (reviewer)

In the three-window screenshot the Territory name ("Reshara") is larger than the Map Marker and Road names. The standard is title 16 px.

- Use the same header component and the same title size, subtitle size, icon size and height in all three windows. Add the computed font size of the header name to the cross-window test.

## 9. Unsaved status on a clean window (reviewer)

In the same screenshot the Map Marker and Territory footers show "Unsaved changes" while Road does not. The eighth item of the tenth handoff says a clean window shows no status.

- Confirm in the browser whether those two windows were really edited. If not, find what marks them dirty on open (a normalised or defaulted value, such as the Journal source or the elevation number, is the likely cause) and fix it so that opening a window never marks it dirty.
- Keep the existing test and add one for each window with a linked Journal.

## Process

- Attach Chromium baseline screenshots of the Details tab in the three windows, with a linked Journal in each, one with players able to read it, one GM only, one with nothing linked, and the Journal icon tooltip open. Look at them before reporting. Do not mark an item done on a passing test alone.
- Keep stored field names and values; do not rewrite data until the GM saves.
- Bump the version for each build.

## Tests

- No Details section is collapsible in any window; every section has one border and no inner panel.
- The Journal row shows "Linked to: {name}" beside the caption, truncates, and shows the not-found state; nothing is shown under the Open Journal button.
- Every toggle in all three windows spans its section's content width (including Discovery method).
- The header icon row is one shared component; the Journal icon has the four states; the visibility icon matches the footer button state and updates when it is used; every icon has an accessible name.
- Territory identity holds Name, Territory Type and Parent Territory; there is no separate Geographic classification section.
- Road identity holds Name and Road type; changing the type follows the Change preset… behavior; the field name is unchanged.
- The header name size is identical in the three windows.
- Opening each window, with a linked Journal, shows no unsaved status.
