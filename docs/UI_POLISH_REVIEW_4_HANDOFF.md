# UI polish, fourth review: handoff

Source: PO review of rc.3.52 on 2026-12-03 (screenshots of collapsed and open Territory Appearance). Nothing here is PO accepted until verified live in Foundry.

## Done in rc.3.53 (CSS and script only)

- **Frozen preview, like a spreadsheet's first row:** the Map preview is an opaque band in the window's own background color. It reaches 16 px past its box on every side, so scrolled sections never show beside, above or under it, and a soft shadow marks its lower edge. The color is measured from the nearest opaque ancestor (`--atlas-frozen-bg`).
- **Collapsed sections:** a 48 px bar with room for the title and 8 px between bars, so collapsed sections no longer touch or overlap.

## Remaining: one control per row (Territory first)

The four-column rows are too tight now that sections collapse. In the open Region and Banner sections the reset icon touches the Region color field, and the Label outline checkbox and its color do not line up. Scrolling is handled by collapsing, so spend the space on legibility.

PO direction: some sections go one setting per row. Use this layout, then check it at the 630 px default width:

- **Region:** Icon toggle row; Icon picker and Icon size row (only when the icon is not Off); Border pattern toggle; Opacity row (slider, number, %, reset icon); Region color row (hex field and swatch); Border row: `[checkbox Border] [Border color field and swatch]` together.
- **Banner:** Banner display toggle; Label size row (slider and number); Region name color row; Label outline row: `[checkbox Label outline] [Outline color field and swatch]` together; then the components (Name, Journal indicator, Kind, Parent, Area) as one wrapping row of checkboxes with labels beside them, not a grid with a lonely last item.
- Every row: label above the control, 32 px control height, 8 px between rows, the same hex field and swatch width.
- Keep two controls on one row only when they are one thing, as in a slider with its number, or a checkbox with the color it enables.
- Apply the same row pattern to Map Marker and Road afterwards, so the three windows match.

This combines with the earlier polish handoff (`docs/UI_POLISH_REVIEW_3_HANDOFF.md`): control sizing, Foundry color field, and the creating or editing mode on each window.

### Tests

- No control overlaps another at 630 px; the reset icon and color field have separate space.
- The components row wraps without leaving one checkbox alone on a row.
- Collapsed bars are at least 48 px and do not overlap.
