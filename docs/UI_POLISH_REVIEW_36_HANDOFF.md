# Road types, thirty-sixth review: confirmation dialogs, message placement, Navigation window size

Source: PO live test of build 0.3.13-rc.4 on 2026-12-25 (4 annotations and one general request) and PO decision of the same day on the deletion button colour. Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_34_HANDOFF.md`, `docs/PR_558_SUMMARY.md`, then this file; this file wins where they differ. Work on `feat/road-types-stage2` (draft PR #558). Installation for testing is `test-module.json` on this branch; keep its version identical to `module.json` and `package.json` on every build and keep CI verifying it. No merge, no tag, no release, no force-push. B4 behavior is unchanged. Process rules from handoffs 30 to 35 hold: no screenshot capture, no new Chromium baselines, keep the existing Chromium jobs green, the PO verifies visuals live and the report says what only the PO can verify.

Commit groups, small commits, CI between groups: (1) item 1; (2) item 2; (3) item 3; (4) item 4.

## 1. Navigation window opens too short

When the Navigation menu (the Navigation planner window) is opened it opens with a height that is too small, so the PO has to expand it every time.

- Measure and report the size this window opens at (width and height, in CSS px, for a typical viewport such as 1080 px tall) and the height its content needs, for each state the window can open in (empty planner, with a route, with several Journey stages).
- Set the default so the main content is visible without expanding: height follows the content up to a maximum of the visible viewport minus a margin, with scrolling inside the window body (header and footer stay visible). Keep the width as is unless the content is clipped.
- A size the GM has set by dragging is kept for the session; the default applies when the window is opened fresh.
- Check the other Atlas windows for the same problem (default height smaller than the content they show first) and report which were checked and the measured default and content heights; fix only those that clip their main content, using the shared window sizing rules.
- Tests: default height is content-driven and clamped to the viewport; the footer is visible without scrolling the window; a user-set size is kept.

## 2. Road type message placement and repetition (annotation 1)

In the Terrain window, "Choose a Road type before generating Terrain." renders as a narrow column on the side of the Road type select (about 16 px wide and 132 px tall), instead of under the field, and it repeats a message already shown below the Choose Road Type control.

- Show the message once, full width, directly below the Road type field (not beside it). Fix the layout in the shared inline validation and the Road type selection container so a message always wraps under its control and never becomes a side column.
- Remove the duplicate: when the Road type is missing, one message only. Keep the more specific one.
- Test the rendered geometry (the message is below the select, its width equals the field width, only one message exists for this error). Audit the other inline validation messages that sit inside a flex row of a control and report any with the same side column problem.

## 3. Confirmation dialogs: one clear format (annotations 2 and 3)

The confirmation dialogs (create Terrain, Delete Road, regenerate, Update or Leave Terrain, anchor connect and detach, and similar) read as plain paragraphs and contain technical details. Use one shared Atlas confirmation format for all of them. If a shared format already exists (the unsaved changes dialog of handoff 34 or the Terrain review dialogs), reuse and extend it; do not create a second one.

- **Content, simple:** a short question as the title line, then a few short grouped lines in plain words. Remove technical details: node IDs, Region IDs, colour codes such as #A4D6E9, raw revision numbers and similar. Show human names (Terrain name, Road name, Map Marker names), the kind and size in the Atlas measurement units, the Road type name and the movement costs in plain words (for example "Walk x1.50, Swim x3.00").
- **Create Terrain example:** title "Create Terrain “Name”?"; lines for Coverage and size, Road type and movement costs; one short note that overlapping Terrain can combine native movement costs (shortened); one short reassurance line that only one native Region is created and no Roads, nodes or Journeys change. When road nodes will be added (B4c), say so in one line.
- **Buttons:** Cancel (or the secondary choice) on the left, the main action on the right. The main action uses the **gold** primary style of the Save buttons, except for **deleting actions** (Delete Road, Delete Terrain, Delete Map Marker and any other confirmation whose main action deletes data), which use a **red** primary style with the same tone as the gold one: same height, radius, font, weight, padding, border style, hover, focus and disabled behavior, with the red chosen at the same saturation and lightness as the gold so the two look like one family, and the same text contrast. Add the red as a shared token pair (for example a danger primary background, hover and text) in the shared tokens and a danger variant of the shared primary button; no inline styles and no new `!important`. Non destructive confirmations (create, regenerate, update, connect, detach, save) stay gold. In the three choice unsaved changes dialog, Save is the gold primary on the right; Discard and Keep editing are secondary. Document the two variants in `docs/ATLAS_UI_STANDARDS.md` (when to use red).
- Make the primary label say the action briefly (for example "Create Terrain", "Delete Road", "Regenerate"). The Road Delete label "Delete Road and Confirmed Items" becomes "Delete Road" and a summary line shows what will be deleted from the boxes that are checked (item 4).
- Audit every Atlas confirmation and report each one with its old and new text length, the technical items removed, and whether its primary is gold or red. Update `docs/ATLAS_UI_STANDARDS.md` with the confirmation format.
- Tests: no node IDs, hex colours or raw IDs in any confirmation text; button order in every dialog; primary style gold or red as defined; the red and gold primaries have identical dimensions and the red meets the same contrast ratio as the gold.

## 4. Road Delete confirmation: clear checkboxes and a note (annotation 4)

The Delete Road dialog is long (6 Map Markers and 10 owned Terrain in the PO's example). The checkboxes are hard to see, it is unclear that the GM must tick them, and pressing Delete with unticked boxes does nothing.

- Present the dialog as grouped sections with headings and counts: **Map Markers linked to this Road (6)**, **Terrain deleted with this Road (10)**, **Terrain kept and marked out of date**. Lists sit in a scrolling area with a maximum height so the title and footer buttons stay visible without scrolling the whole dialog.
- Each section that needs a confirmation has one clearly visible checkbox row built from the shared checkbox component (visible box, clear label, hover and focus states), for example "Also delete these 6 Map Markers". Unticked means the items are kept (state this in the row text where useful).
- The red primary Delete Road button always works: if a required box is unticked, nothing is deleted and an inline note appears near the buttons ("Tick the boxes above to confirm deleting these items", or for the optional items state that they will be kept), the unticked rows are highlighted and focus moves to the first one. Define which boxes are required and which are optional, and keep the existing rules for what is deleted.
- A summary line above the buttons says exactly what Delete Road will delete with the current boxes (for example "Will delete: the Road, 6 Map Markers, 10 Terrain") and updates as boxes change.
- Keep the existing rechecks of native Region provenance before deletion and the rule that only unmodified generated Terrain owned by the Road is deleted.
- Tests: sections and counts, scroll area with visible footer at a tall list, required box note and highlight, summary line updates, nothing is deleted without confirmation, cancel writes nothing, red primary in this dialog.

## Process

Give measured values from tests (Navigation window default and content heights, message geometry, dialog button order and styles including the red and gold button sizes and contrast, dialog heights with the long list), the audit tables, and say what only the PO can verify live. Update the PR summary acceptance checklist with these items.

No new `!important`, no inline layout styles; stored field names and shapes unchanged except the approved v2 additive flag; never change existing native Region shapes, colours, Levels or Behaviors except through the explicit paths already defined; bump the version for each build; if CI fails, fix and rerun before reporting.
