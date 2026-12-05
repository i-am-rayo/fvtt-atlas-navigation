# UI polish, thirteenth review: Road type icon and carry-over

Source: PO answers on 2026-12-05. This short file amends the eleventh and twelfth handoffs and wins over them. Nothing here is PO accepted until verified live in Foundry.

## 1. Road type icon in the Road header (PO decision)

The eleventh handoff (item 5.3) said Roads have no connection icons. The PO wants a **Road type icon** now.

- Placed in the shared header icon row, after the Visibility icon (Road order: Atlas link if any, Journal, Visibility, Road type).
- The glyph shows the type's category: land (road or route), water (waves), air (plane or feather); use the closest glyphs in the bundled Font Awesome Free set and list the chosen ones in the PR. It is a neutral colour, not tinted with the terrain colour (the terrain colour and the line colour stay independent, see the twelfth handoff).
- Tooltip: "Road type: {type name} · {Land|Water|Air}" and the cost summary line used under the Road type select.
- Clicking it opens the World Road Types window on that type for GMs. If the Road has no assigned type it shows the Land fallback and the tooltip says "No Road type assigned (uses Land)".
- Same size, hit area, accessible name and keyboard behavior as the other header icons.
- It updates when the Road type select changes, before saving.
- Test: the Road header shows the icon with the right category and tooltip; changing the select updates it; it is hidden from nothing (always present for a Road).

## 2. Icon picker border carry-over (ninth handoff, item 1)

The PO still sees the border around the Choose icon control. That request is **item 1 of `docs/UI_POLISH_REVIEW_9_HANDOFF.md`** (annotations 1 and 2 of that review): remove the border and padding of `div.atlas-settings-icon-picker` in Territory and Map Marker. It is unknown whether the ninth handoff was ever implemented, so treat the whole ninth handoff as unverified.

- Check the three items of the ninth handoff in the browser first: (1) no border or padding on the icon picker wrapper, and no inline styles on it, in Territory and Map Marker (and any similar wrapper for the image file cell); (2) one caption size, weight and colour for every caption including the checkbox captions; (3) `docs/ATLAS_UI_STANDARDS.md` has the sections the ninth handoff lists and `styles/AGENTS.md` links it.
- Report in the PR which of the three were already done and which you fixed now. The icon button keeps its own 32 px control border, centered under "Choose icon".
- Keep the ninth handoff's tests (wrapper has no border or padding; icon row height is the caption plus a 32 px control; all captions identical).

## Process

Same as the eleventh handoff: screenshots of the Road header with the type icon and its tooltip, and of Territory and Map Marker Appearance with the icon picker, attached to the PR and looked at before reporting. Bump the version for each build.
