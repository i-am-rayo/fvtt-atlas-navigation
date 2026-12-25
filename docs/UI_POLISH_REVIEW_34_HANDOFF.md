# Road types, thirty-fourth review: reuse open windows, close only prompts when changed, read-only values

Source: PO feedback of 2026-12-22 (2 annotations and 2 general requests). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_33_HANDOFF.md`, `docs/ROAD_BREAKPOINT_INVENTORY.md`, then this file; this file wins where they differ. Complete handoff 33 first if any of its groups is not done and green, and say so. Work on `feat/road-types-stage2` (draft PR #558). B4 (saving the new Terrain kinds and writing road junctions) stays LOCKED. Process rules from handoffs 30 to 33 hold: no screenshot capture, no new Chromium baselines, keep the existing Chromium jobs green, the PO verifies visuals live and the report says what only the PO can verify.

Commit groups, small commits, CI between groups: (1) item 1; (2) item 2; (3) item 3; (4) item 4.

## 1. Any entry point reuses and raises the open window

Handoff 33 item 3 already requires one window per record. The PO restates the behavior for every way a settings window can be opened: shift right click on a Road or Map Marker, and any other way a settings window opens (lists, buttons, menus, Locate flows, taskbar). If the window for that record is already open in any state, it is restored if minimized, brought to the front and focused, and no second window opens.

- Extend the audit of handoff 33 to Edit Terrain (one per Terrain Region), the Terrain window for a Road, Road Types preset editors, Scene Workspace and any other Atlas window with a record, and report each entry point that was checked.
- The existing window keeps its tab and unsaved draft.
- If handoff 33 already satisfies this, say which tests prove each entry point and add the missing ones; do not duplicate code.

## 2. Closing prompts only when something changed

Closing any Atlas window must not ask to save or discard when nothing changed. If nothing changed, the window closes normally. Only when there are unsaved changes does it ask for confirmation.

- **Dirty means different from the starting values.** Compare the current draft with the snapshot taken when the window opened or was last saved, field by field. Typing a value and changing it back is clean. Opening, switching tabs, scrolling, previews, defaults filled in automatically (for example the default Terrain name) and reading data never make a window dirty.
- Applies to every Atlas window with Save and Cancel or a draft: Road Settings, Map Marker settings, Generate Terrain, Edit Terrain, Road Types preset editors and the others found in the audit. The close button, the Escape shortcut, the Cancel button and closing from the taskbar or the window menu all follow the same rule.
- When dirty, show one native confirmation with three choices: **Save**, **Discard** and **Keep editing**. Keep editing leaves the window as it was. Discard closes without writing. Save runs the normal save and closes only if it succeeded. If Save fails or is disabled (for example new Terrain while B4 is locked), the window stays open and says why; do not offer Save when it cannot work.
- One shared helper decides dirtiness and shows the dialog; no per-window copies. Fix at the source so new windows inherit it.
- Tests: clean close for each window type through each close path; dirty close shows the dialog; the three choices; typing and reverting is clean; auto-filled defaults are clean; Save failure keeps the window open.

## 3. Read-only values look different from captions (annotation 1)

In Edit Terrain the read-only rows (Terrain coverage, From Map Marker, To Map Marker, and similar rows) are hard to tell apart from their captions: both are plain text, differing only by colour and size. Give read-only values a visible container so the eye separates the label from the content.

- **Chosen default (PO may change it after live review):** a read-only value box. It has the same height (32 px), width and radius as an input, a subtle filled background (slightly different from the window and from editable inputs), no strong border and no focus ring, normal text weight and the normal text colour, with the Locate icon inside at its right edge. The caption stays small and muted above it. Editable inputs keep their stronger border and fill, so editable and read-only fields are also easy to tell apart.
- Make it a shared style or component, not Terrain only, and use it wherever a read-only value is shown in Atlas windows (selected node rows, Edit Terrain rows, other read-only rows found in the audit). Use existing colour tokens; if a token is missing, add one in the shared tokens and document it in `docs/ATLAS_UI_STANDARDS.md`. No inline layout styles, no new `!important`.
- Report the tokens and measured box sizes. Test that read-only values render inside the box with the right height, and that the caption is not inside it.

## 4. Colour dot next to the name in the Terrain list (annotation 2)

In the Terrain tab of Road Settings the colour dot sits above each Terrain name. It must sit on the same line, directly before the name (vertically centered on the first line of the name). Fix it in the shared linked-row identity styles (`atlas-road-linked-identity`) so the Map Markers list and any similar list use the same arrangement. Check long names that wrap: the dot stays beside the first line. Test the geometry (dot and name share a row, dot size unchanged, gap consistent).

## Process

Give measured values from tests (read-only box height and width, dot and name positions, the dialog behavior per close path), the audit of windows and entry points, and say what only the PO can verify live. Update `docs/ATLAS_UI_STANDARDS.md` with the three new standards (one window per record that raises on reopen, close prompt only when changed, read-only value box).

No new `!important`, no inline layout styles; stored field names and shapes unchanged except the approved v2 additive flag; never change existing native Region shapes, colours, Levels or Behaviors except through the explicit regenerate or Save Terrain paths already defined; bump the version for each build; if CI fails, fix and rerun before reporting.

## Tests

- Reopening a record by every entry point restores, raises and focuses the existing window and keeps its draft.
- Dirty tracking and the close dialog as in item 2, for every window type and close path.
- Read-only value box geometry and style; caption outside the box.
- Terrain list rows: dot beside the name, also with a long name.
