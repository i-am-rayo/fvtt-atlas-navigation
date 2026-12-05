# UI polish, fifteenth review: Road sections, A–Z lists and the false unsaved-changes prompt

Source: PO review on 2026-12-05 of rc.3.88 (5 annotations) and PO answers. Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, the twelfth and fourteenth handoffs, then this file; this file wins. Nothing here is PO accepted until verified live in Foundry.

## 1. Road Details structure (annotations 1 to 4, PO decision)

Road Details tab, three static sections in the shared style:

**Road identity**
- Name (full width).
- Category: the Land | Water | Air toggle, full width. It starts on the category of the Road's current type (Land when no type is assigned) and only filters the Road type list below. It is not stored.

**Movement cost**
- Road type: the select, filtered by the category above, with the terrain colour dot to its left on the same row (the dot is outside the select; options are plain text). Sorted A–Z (item 3). "No type (uses Land)" is the first entry of Land. Switching category stages the first type of that category in A–Z order, nothing is saved until Save, and the keep-or-reset-look prompt still runs when the Road has a custom look.
- The cost controls as a **2×2 grid**: Walk | Fly, then Swim | Burrow. Two equal columns, caption above, the range and the number on one 32 px row, the × unit after the number. Stacks to one column below 480 px. They stay disabled; unset values show "Native".
- One hint line under the grid: "Values from {type}. ×1.00 is normal; higher is slower."
- Button **Edit {type name} for all Roads…** (for example "Edit River for all Roads…"), standard secondary 32 px button, left aligned, with the tooltip "Opens {type name} in Road Types. Changes apply to every Road that uses it." It opens the World Road Types window on that category tab with that type's editor open. GMs only. A Road with no type shows no button.
- Remove the line "Water · walk ×1.00, fly ×1.00…" (`div.atlas-road-look-source`); the sliders replace it. Remove the separate "Movement cost" fieldset that sits below the identity section today.

**Linked Journal Entry or Page** stays as it is.

No per-Road cost override, no Stage 2.

## 2. The false unsaved-changes prompt (annotation 5)

The PO changed nothing, closed a settings window, and got the prompt (Save changes / Discard changes / Continue editing). This is the same fault as the earlier clean-window report (eleventh handoff item 9), and the new Road type controls may have made it worse. It is a defect, not a layout item, and the highest priority in this file.

- Reproduce in the browser for every window: Territory, Map Marker, Road, and the Road Types window. Open, touch nothing, close. Repeat after switching tabs, after opening and closing the Journal field, and after toggling the Road category and back. Record which windows and steps prompt, and what field is considered changed (log the field name from the dirty comparison while debugging, remove the logging afterwards).
- Likely causes to check: a field normalised or defaulted on open after the snapshot is taken; the category toggle or other non-stored controls counted as form data; disabled range and number inputs; a staged select value written on render; fields written by the header icons.
- Fix: one `isDirty()` function per window, computed by comparing the current staged values with the snapshot taken after the first full render, ignoring controls marked as not stored. The close prompt, the footer "Unsaved changes" status and the Save button state all use that same function, so they cannot disagree. Changing a value and changing it back returns to clean.
- Do not change the wording or the three buttons of the Foundry prompt.
- Say in the PR what was wrong. Do not mark this done on tests alone: the PO verifies it live.

## 3. Every list is sorted A–Z (PO decision)

PO: every list in the module should be sorted A–Z so it is easy to navigate.

- One shared helper compares labels with `Intl.Collator` using the Foundry language (case-insensitive, accent-insensitive, numeric-aware, so "Road 2" comes before "Road 10"). Every list uses it; no list implements its own sort.
- Applies to: all selects and their option groups (groups A–Z, options A–Z within a group), the Road type select and the lists in the Road Types window (types within a category), the Map Marker type and preset lists, Territory presets, Parent Territory and Linked Map Marker selects, transportation methods and their tooltip lists, the Journal reader lists in tooltips (player names), the Map directory lists of Territories, Roads and Map Markers where they are not already a user-chosen order, and any other list of named items. Include the icon picker's search results by label unless the bundled order is curated; say which in the PR.
- Pinned entries stay first, outside the sort: "None", "Unclassified", "No type (uses Land)", "Automatic / none", "General / Unspecified", and similar neutral defaults.
- Not sorted, because the order carries meaning: tabs, toggles with a natural order (Off / On hover / Always, Near / Far, Land / Water / Air, GM / Player), movement modes (Walk, Fly, Swim, Burrow), ranked Region order, Journey legs and route order, and drag-ordered lists the GM arranges.
- In the PR, list every list you sorted and every list you left in a meaningful order, with the reason. The PO reviews that list.
- Record the rule in `docs/ATLAS_UI_STANDARDS.md` (one short section) and add an architecture test that fails when a select builder or list renderer bypasses the shared helper, or when a rendered list in the Chromium fixtures is not sorted.

## Process

- Attach screenshots: the Road Details tab for Land, Water and Air and for an unassigned Road; the 2×2 grid at normal and narrow width; the button tooltip; a sorted select with groups; the Road Types window. Look at them before reporting, and say which you could not inspect.
- Keep stored field names and values (the category toggle is not stored; no writes on read); never change native Region shapes, colours, Levels or Behaviors.
- Bump the version for each build.

## Tests

- Road identity holds Name and the Category toggle; the Movement cost section holds the Road type select, dot, 2×2 grid, hint and button; no separate cost fieldset and no summary line remain.
- The cost controls are a 2×2 grid at normal width and one column below 480 px.
- The button shows the type name and scope, opens the Road Types window with that type's editor, and is hidden for non-GMs and for Roads without a type.
- The category toggle filters the select, is not stored, and switching it writes nothing until Save.
- No clean window shows the close prompt, in any window, tab or state listed in item 2; editing and reverting a field returns to clean; the prompt, the footer status and the Save state agree.
- Every list in the Chromium fixtures is sorted by the shared helper, except the documented meaningful-order lists; pinned entries come first.
