# Map Marker editor — 0.3.13-rc.3.24 candidate

Draft from main 67279381074a044d07dde5d4cd8c3ef1ec046f76. Product Owner approval and live Foundry v14 verification required before merge/release.

## Scope and compatibility

- Details, Appearance, Location, Transport; Discovery method stays in Details. Elevation moves to Location. Appearance preview is first; label metadata controls collapse when labels are off. Native linked Territory styling retains text controls. Existing draft save, cancel, permission, confirmation and native Region actions remain authoritative.
- Marker and label outlines have independent toggles and colors. Optional labelBorderEnabled/labelBorderColor fields preserve legacy default black outline without writes on read. World presets retain styling without capturing Scene-specific Territory IDs. Player projection carries only permitted style fields.
- Example: Dirwest / City · Valecor · 10 m / Millstone-Dirwest Road. Missing or unauthorized metadata is omitted. Road remains separately filtered.
- Discovery no longer creates terrain reveal discs or clears manual Hide cells. Previously authored discovery knowledge, native fog, explicit brush states and actual token travel survey are not deleted. Cells previously visible only through a legacy marker-radius projection may become hidden; legacy radius values remain readable for compatibility, not active. Native terrain Region generation remains a separate feature.

## PO live acceptance checklist

1. Backup a disposable world; install candidate only after CI and manifest/archive verification. Confirm version, edit existing and new markers, switch all tabs, keyboard navigate, resize window, test narrow widths, cancel dirty changes and reopen.
2. Verify marker and label outline toggles/colors independently, numeric sliders, native theme contrast, icon library/custom image and live preview. Save/reopen, apply World preset, save as new preset and replace existing only with confirmation.
3. Test label off/hover/always, zoom, long names, each optional metadata field, missing Road/Territory; check no clipping or overlap. Compare GM and player clients. Confirm linked native Territory name and access remain unchanged.
4. Discover an unknown marker automatically and through lore; use an old nonzero radius marker too. Confirm the marker becomes known but no surrounding fog opens solely due to discovery; authored Hide cells remain hidden. Move the explorer and confirm actual survey still works. Test native fog separately.
5. Confirm Location retains elevation, road linking/detaching and native Terrain Region operations. Existing geometry and Behaviors remain untouched by preview. Confirm transport cards, add/edit/remove and draft cancel/save.
6. Verify non-GM cannot author; hidden Roads and Territories do not leak via labels. Test independent editors and same-record stale save protection. Check reload and unrelated journey state.
