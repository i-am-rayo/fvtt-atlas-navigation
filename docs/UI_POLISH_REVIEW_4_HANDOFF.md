# UI polish, fourth review: handoff

Source: PO review of rc.3.52 on 2026-12-03 (screenshots of collapsed and open Territory Appearance) and PO answers the same evening. Nothing here is PO accepted until verified live in Foundry.

## Done in rc.3.53 (CSS and script only)

- **Frozen preview, like a spreadsheet's first row:** the Map preview is an opaque band in the window's own background color. It reaches 16 px past its box on every side, so scrolled sections never show beside, above or under it, and a soft shadow marks its lower edge. The color is measured from the nearest opaque ancestor (`--atlas-frozen-bg`).
- **Collapsed sections:** a 48 px bar with room for the title and 8 px between bars, so collapsed sections no longer touch or overlap.

## Remaining: one control per row, all three windows in one pass

PO decision: change **Territory, Map Marker and Road together** in one pass, not Territory first. The windows must end up with the same rows, widths and spacing, so build the row pattern once in the shared settings controls (`scripts/settings-*.js` and the shared styles) and use it from all three windows. Do not copy it per window.

The four-column rows are too tight now that sections collapse. In the open Territory Region and Banner sections the reset icon touches the Region color field, and the Label outline checkbox and its color do not line up. Scrolling is handled by collapsing, so spend the space on legibility.

### Row pattern (all windows)

- Every row: label above the control, 32 px control height, 8 px between rows, the same hex field and swatch width.
- One setting per row. Put two controls on one row only when they are one thing: a slider with its number and reset icon, or a checkbox with the color it enables (`[checkbox Border] [Border color field and swatch]`).
- A group of checkboxes (the label components) is one wrapping row of checkboxes with labels beside them, not a grid with a lonely last item.
- Check each window at the 630 px default width.

### Territory

- **Region:** Icon toggle row; Icon picker and Icon size row (only when the icon is not Off); Border pattern toggle; Opacity row (slider, number, %, reset icon); Region color row; Border row with its color.
- **Banner:** Banner display toggle; Label size row; Region name color row; Label outline row with its color; the components row.

### Map Marker

- **Marker section:** icon type toggle; icon picker and Size row; Marker color row; Border row with its color. These are the same rows as above; the current five-column Marker row is split.
- **Banner section:** Banner display toggle; Label size row; Name color row; Label outline row with its color; the components row.

### Road

- **Road line section:** each setting (width, color, pattern, opacity if present) on its own row, using the same slider, number and reset pattern.
- **Road name section:** the same Banner pattern as above.
- Keep the Road wording and the hiding rules (banner details hidden when the banner is Off).

Follow the existing section titles and the order each window already has. If a window has a control not listed here, give it its own row and say so in the pull request.

This combines with the earlier polish handoff (`docs/UI_POLISH_REVIEW_3_HANDOFF.md`): control sizing, Foundry color field, and the creating or editing mode on each window.

### Tests

- No control overlaps another at 630 px in any of the three windows; the reset icon and the color field have separate space.
- The three windows use the same row height, label position and field widths.
- The components row wraps without leaving one checkbox alone on a row.
- Collapsed bars are at least 48 px and do not overlap.
- Saving and cancelling keep every value, including those in collapsed sections.
