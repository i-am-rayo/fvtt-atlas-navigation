# UI polish, fifteenth review: Road type section and the false unsaved-changes prompt

Source: PO review on 2026-12-05 of rc.3.88 (5 annotations). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, the twelfth and fourteenth handoffs, then this file; this file wins. Nothing here is PO accepted until verified live in Foundry. Items marked **PO to confirm** are the reviewer's reading of an ambiguous annotation: implement them, list them in the PR, and keep them easy to change.

## 1. Movement cost as a 2×2 grid (annotation 1)

The four cost controls stack in one column (the fieldset is about 375 px high). Make them a 2×2 grid to save space.

- Row 1: Walk | Fly. Row 2: Swim | Burrow. Two equal columns, caption above each control, the range and the number on one 32 px row, the × unit after the number.
- Same grid rule as the other two-column rows (Name and Type, Territory Type and Parent Territory): stacks to one column below 480 px.
- Unset values keep showing "Native". The controls stay disabled (fourteenth handoff item 1.3). The hint line ("Values from {type}…") stays under the grid, one line.

## 2. "Edit Road type…" is unclear (annotation 2)

The PO does not know what the button opens.

- Rename it to say what it does and its scope: **Edit {type name} for all Roads…** (for example "Edit River for all Roads…"). Add the tooltip "Opens {type name} in Road Types. Changes apply to every Road that uses it."
- It opens the World Road Types window on that category tab with that type's editor open (not just the window). Show it only to GMs. If the Road has no type, show **Choose a Road type** wording and do not show the button.
- Style: the standard secondary button, left aligned under the cost grid, 32 px.

## 3. Remove the duplicated summary line (annotation 3)

The line "Water · walk ×1.00, fly ×1.00, swim ×1.00, burrow ×1.00" repeats what the sliders show. Delete the text. Keep the terrain colour dot, placed to the left of the Road type select on the same row (the dot is outside the select, not inside the options, as agreed). Remove the `div.atlas-road-look-source` row.

## 4. Road type section and A–Z order (annotation 4, PO to confirm the first part)

The annotation says "move this to the Movement Cost section instead", and its target is the Road type select. Reviewer's reading: the whole type picker belongs with the costs.

- Road identity then holds only **Name**.
- A new section **Road type** holds, in order: the Land | Water | Air toggle, the Road type select (with the colour dot), the 2×2 Movement cost grid with its caption "Movement cost", the hint line, and the **Edit {type} for all Roads…** button. The separate "Movement cost" fieldset goes away.
- Road Details tab is then: Road identity, Road type, Linked Journal Entry or Page. All static sections in the shared style.
- If the PO meant something else (for example only the colour dot), the PO will say so; keep the structure in one place so it is easy to change.

**A–Z order (PO decision).** Sort the Road type select alphabetically within the chosen category: locale-aware, case-insensitive. The unassigned entry "No type (uses Land)" stays first in Land. Sorting separates names such as "River" and "Calm River"; that is accepted. The order of the lists inside the Road Types window is not changed by this item (**PO to confirm** whether to sort those too).

## 5. Closing a clean window shows "You have unsaved changes" (annotation 5)

The PO changed nothing, closed a settings window, and got the prompt (Save changes / Discard changes / Continue editing). This is the same fault as the earlier clean-window report (eleventh handoff item 9), and the new Road type controls may have made it worse. It is a defect, not a layout item, and the highest priority in this file.

- Reproduce in the browser for every window: Territory, Map Marker, Road, and the Road Types window. Open, touch nothing, close. Repeat after switching tabs, after opening and closing the Journal field, and after toggling the Road type category and back. Record which windows and steps prompt, and what field is considered changed (log the field name from the dirty comparison while debugging, remove the logging afterwards).
- Likely causes to check: a field normalised or defaulted on open after the snapshot is taken; the category toggle or other non-stored controls counted as form data; disabled range and number inputs; a staged select value written on render; fields written by the header icons.
- Fix: one `isDirty()` function per window, computed by comparing the current staged values with the snapshot taken after the first full render, ignoring controls marked as not stored. The close prompt, the footer "Unsaved changes" status and the Save button state all use that same function, so they cannot disagree. Changing a value and changing it back returns to clean.
- Do not change the wording or the three buttons of the Foundry prompt.
- Add tests for every window: open and close without a prompt; edit one field, prompt appears; revert it, no prompt; switching tabs and toggling the category alone never marks the window dirty; with a linked Journal in each window.
- Say in the PR what was wrong. Do not mark this done on tests alone: the PO verifies it live.

## Process

- Attach screenshots: the Road type section for Land, Water and Air and for an unassigned Road; the 2×2 grid at normal and narrow width; the button tooltip. Look at them before reporting, and say which you could not inspect.
- Keep stored field names and values (the category toggle is not stored; no writes on read); never change native Region shapes, colours, Levels or Behaviors; no per-Road cost override; do not start Stage 2.
- Bump the version for each build.

## Tests

- The movement cost controls are a 2×2 grid at normal width and one column below 480 px.
- The button shows the type name and scope, opens the Road Types window with that type's editor, and is hidden for non-GMs and for Roads without a type.
- The summary line is gone; the colour dot sits beside the select.
- Road identity holds only Name; the Road type section holds toggle, select, grid, hint and button; the select is sorted A–Z per category with "No type (uses Land)" first in Land.
- No clean window shows the close prompt, in any window, tab or state listed in item 5; editing and reverting a field returns to clean; the prompt, the footer status and the Save state agree.
