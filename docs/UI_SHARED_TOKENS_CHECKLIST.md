# Shared UI tokens and components checklist

Branch: `ui/shared-tokens`. Goal: one token layer and one component layer so every Atlas window shares the same font, sizes, colors, fields, checkboxes, sliders, swatches, buttons, tabs and footers.

## Decisions (PO, 2026-12-03)

- Font: Foundry's native font for now (no per-window `font-family`).
- Sizes: 16px titles, 13px body.
- #551 merged into main (squash `58e36dd`); this work lives in a separate PR.
- Nothing below is PO accepted until verified in live Foundry (GM, non-GM, 200% zoom).

## Feedback carried over from #551

Code for these items landed on main through #551 but was never live accepted. Each must stay satisfied while windows migrate to shared tokens. Tick a box only after live Foundry verification.

### Original feedback (16)

- [ ] 1. Use hamburger icon in record settings
- [ ] 2. Action labels with contextual help (visible help later superseded: names only)
- [ ] 3. Remove duplicate Save as preset heading
- [ ] 4. Use Map Marker segmented tabs as standard
- [ ] 5. Move Change preset into hamburger menu
- [ ] 6. Standardize Locate as pin and header label
- [ ] 7. Use Map Marker Name field as standard
- [ ] 8. Compact identity header with metadata and actions
- [ ] 9. Align Map Marker Border label
- [ ] 10. Compact Road line controls (pattern/color/border)
- [ ] 11. Map Marker Banner controls for Road name styling
- [ ] 12. Remove search from Territory Map Markers & Roads
- [ ] 13. Territory boundary edit icon
- [ ] 14. Remove Atlas linked from Territory header
- [ ] 15. Territory footer eye stages player boundary sharing until Save
- [ ] 16. Match Territory Appearance to Map Marker Appearance

### Follow-up feedback (5)

- [ ] 17. Same hamburger icon in Road Settings
- [ ] 18. Road Edit geometry / Add connection as footer icon controls
- [ ] 19. Territory Show/Hide first in footer
- [ ] 20. Show/Hide first in Map Marker footer and global order
- [ ] 21. Menu help below label and Change preset help (SUPERSEDED: menus show button names only)

### Live review, 2026-12-03 (12)

- [ ] 22. Territory Locate button must match Map Marker
- [ ] 23. Road hamburger button must match Map Marker
- [ ] 24. Road tabs typography; remove extraneous top rule
- [ ] 25. Road footer matches Map Marker boxed footer
- [ ] 26. Remove duplicate Details fieldset heading
- [ ] 27. Remove extra Territory outer container/margins
- [ ] 28. Remove extra Road scroll-panel nesting/margins
- [ ] 29. Road header metadata font size matches Map Marker
- [ ] 30. Territory hamburger closes on outside click/Escape
- [ ] 31. Territory menu labels only (no inline help)
- [ ] 32. Map Marker menu labels only (no inline help)
- [ ] 33. Module-wide typography and font size scale audit (all Atlas surfaces)

## Migration plan

- [ ] `styles/atlas-tokens.css` loaded first in `module.json`
- [ ] Shared component layer (`styles/atlas-components.css`) scoped to `.atlas-cartography`
- [ ] Map Marker editor and preset editor
- [ ] Road Settings
- [ ] Territory Settings
- [ ] Workspace / directories
- [ ] Navigation, Layers, Transport, Announcements, Journey Journal
- [ ] Canonical shared fields (Name, Visibility, Color, Slider, Checkbox)
- [ ] Consistency test in `tests/` (no hard-coded font-family, font-size, checkbox, swatch or number-input sizes outside token/component files)
- [ ] `AGENTS.md` rule: UI changes edit the token/component layer and list every window audited
- [ ] Reconcile `module.json` manifest/download URLs (currently point at the merged branch `codex/road-settings-redesign`)

## Open items

- Existing `--atlas-marker-*` variables should be renamed to `--atlas-*`, with aliases kept during migration. Their definition was not located in the files reviewed.
