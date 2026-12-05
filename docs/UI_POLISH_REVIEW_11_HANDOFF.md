# UI polish, eleventh review: Details tab follow-up and header icons

Source: PO review on 2026-12-05 of the build that implements the tenth handoff (9 annotations, one three-window screenshot), PO answers, and reviewer observations marked "reviewer". Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, the tenth handoff, then this file; this file wins. The Road type work is in `docs/UI_POLISH_REVIEW_12_HANDOFF.md`. Nothing here is PO accepted until verified live in Foundry.

## 1. Details sections are not collapsible (annotations 1, 2)

In the new build the Map Marker identity section and the Territory Linked Journal section show the ▾ arrow and are collapsible (`data-atlas-section="collapsible"`, `legend role="button"`). The tenth handoff said Details sections only share the look.

- In the Details tab of all three windows, every section is static: no arrow, no `role="button"`, no `tabindex` on the legend, no collapsed summary, no stored open/closed state.
- Collapsible sections stay only where the PO approved them (Appearance).
- Add a test: no Details section has a collapsible attribute or arrow, in all three windows.

## 2. One border per section (reviewer)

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

## 5. Header icons (annotation 6; PO answers recorded)

The Atlas link icon next to the name works. All header icons are one shared component placed after the name, in this order: **Atlas link, Journal, Visibility, then connection icons, then the transport cluster**. Rules for every icon: 16 px, 24 px hit size, native tooltip style, an accessible name equal to the tooltip, keyboard focusable when clickable. The row is not capped at four icons; icons that do not apply are hidden (except the Journal icon, which is always shown). If the row is too narrow, it wraps below the subtitle; it never overlaps the Locate button or the menu.

**5.1 Journal icon (PO decision).** Shown in all three windows whether or not a Journal is linked.

| State | Icon | Colour (and shape, so colour is not the only signal) | Tooltip |
|---|---|---|---|
| No Journal linked | book, outline | muted | "No Journal linked" |
| Linked, at least one non-GM player can read it | book-open | green | "Journal: {name}" and the players list |
| Linked, no non-GM player can read it | book-open with a lock | amber | "Journal: {name}. GM only." |
| Linked but not found | book with a warning mark | red | "Journal not found" |

- "Can read it" means **at least one non-GM user has native Foundry permission Observer or higher** on the linked Journal, or on the linked Page when a Page is linked. Keep this rule in one function. Read it from the document; store nothing; Atlas never changes permissions.
- **The tooltip lists the players** who have access: one line per non-GM user with the permission level ("Alice: Observer", "Bob: Owner"). A user who gets access only through the default permission is listed too. Show at most eight lines, then "and N more".
- Clicking the icon opens the Journal (same as Open Journal). It updates when the linked field changes, before saving.

**5.2 Visibility icon (PO decision: read-only).** Eye when shown to players, eye-slash when hidden, from the same state the footer visibility button controls, so the two never disagree. The tooltip gives the exact state (for a Map Marker the discovery status: "Hidden from players: Undiscovered", "Shown: Seen / Visited", "Shown: Known through Lore"). It updates immediately when the footer button is used. It is not clickable; the footer button is the only place to change it.

**5.3 Connection icons (PO decision).**
- **Map Marker:** a **Road** icon when the marker is connected to one or more Roads (tooltip lists the Road names; click opens that Road's settings, with a short menu if there are several), and a **Territory** icon when the marker is linked to a Territory (tooltip shows the Territory name; click opens its settings).
- **Territory:** a **Map Marker** icon when a Map Marker is linked (tooltip shows the marker name; click opens its settings).
- **Road:** no connection icons in this build.
- Icons are hidden when there is no connection.

**5.4 Transport cluster (Map Marker only, PO decision).** One icon per travel category that is available at this marker: land, water, air. It shows if the marker offers at least one travel method of that category, and shows once per category however many methods there are: three land methods give one land icon.

- Source: the Map Marker's transport offers (the data behind its Transport tab; Scene `checkpointTransportOffers`), with each method's category (surface land, water or air) taken from the World transportation method. Read only; do not infer from Roads.
- Icons: land is a cart, water a boat, air a plane (use the closest glyphs in the bundled Font Awesome Free set; list the chosen ones in the PR).
- The tooltip of each icon is a simple list of the methods in that category at this marker (name only, one per line, at most eight then "and N more").
- Clicking an icon opens the marker's Transport tab. The three icons stay together as one cluster after the other icons, in the order land, water, air.

The warning icon is not approved; do not build it.

## 6. Territory identity gets the classification (annotation 9)

Merge Geographic classification into **Territory identity**, like Map Marker identity.

- One section, title "Territory identity": Name (full width), then Territory Type and Parent Territory side by side, equal columns.
- Delete the hint "Classification leaves publication and boundaries as they are."
- Parent Territory is disabled for this Territory today without a reason. Add the tooltip with the reason (read the actual rule in the code and state it in the PR), and the same disabled style as other disabled controls.
- The Details tab of Territory is then: Territory identity, Linked Map Marker, Linked Journal Entry or Page.

## 7. Road identity and Road type (annotations 7, 8)

The Road Details tab has one section called "Details" with only Name. PO: the title is redundant inside the Details tab, and the drop-down to change the road type is missing.

- Rename the section **Road identity**, the same pattern as Map Marker identity and Territory identity.
- Contents: Name, then **Road type**. The type select, its behavior, the Road menu and the Appearance tab line are specified in `docs/UI_POLISH_REVIEW_12_HANDOFF.md` (Road types). Implement that file's Stage 1 together with this item.
- The tab is short: Road identity and Linked Journal Entry or Page. Do not add content to fill it.

## 8. Territory header name size (reviewer)

In the three-window screenshot the Territory name ("Reshara") is larger than the Map Marker and Road names. The standard is title 16 px.

- Use the same header component and the same title size, subtitle size, icon size and height in all three windows. Add the computed font size of the header name to the cross-window test.

## 9. Unsaved status on a clean window (reviewer)

In the same screenshot the Map Marker and Territory footers show "Unsaved changes" while Road does not. The tenth handoff says a clean window shows no status.

- Confirm in the browser whether those two windows were really edited. If not, find what marks them dirty on open (a normalised or defaulted value, such as the Journal source or the elevation number, is the likely cause) and fix it so that opening a window never marks it dirty.
- Keep the existing test and add one for each window with a linked Journal.

## Process

- Attach Chromium baseline screenshots of the Details tab in the three windows with a linked Journal in each; the three Journal icon states; the Journal tooltip with the players list; a Map Marker with Road, Territory and transport icons and one transport tooltip open; a Territory with its Map Marker icon. Look at them before reporting. Do not mark an item done on a passing test alone.
- Keep stored field names and values; do not rewrite data until the GM saves.
- Bump the version for each build.

## Tests

- No Details section is collapsible in any window; every section has one border and no inner panel.
- The Journal row shows "Linked to: {name}" beside the caption, truncates, and shows the not-found state; nothing is shown under the Open Journal button.
- Every toggle in all three windows spans its section's content width (including Discovery method).
- The header icon row is one shared component; the Journal icon has the four states and the players list; the visibility icon matches the footer button state and updates when it is used; every icon has an accessible name; the row never overlaps the buttons at narrow widths.
- Connection icons: Map Marker shows Road and Territory icons only when connected; Territory shows the Map Marker icon only when linked.
- Transport cluster: one icon per category with at least one method; three land methods give one land icon; the tooltip lists them; no icon when there are none.
- Territory identity holds Name, Territory Type and Parent Territory; there is no separate Geographic classification section.
- The header name size is identical in the three windows.
- Opening each window, with a linked Journal, shows no unsaved status.
