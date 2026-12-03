# Shared UI tokens: build log

Test manifest: `https://raw.githubusercontent.com/i-am-rayo/fvtt-atlas-navigation/refs/heads/ui/shared-tokens/module.json`

None of these builds is PO accepted. Live Foundry verification (GM, non-GM, 200% zoom) is outstanding; see `UI_SHARED_TOKENS_CHECKLIST.md`.

| Build | Content |
| --- | --- |
| rc.3.40 | Token file loaded first and component layer loaded last. Native Foundry font, 13px body, 16px titles. One size for text fields, selects, buttons, checkboxes, number boxes and color swatches. |
| rc.3.41 | Root-level UI font variables so Workspace, Journey Journal, Fog and Announcements follow the native font. Road Settings and Road canvas dock titles at 16px. Shared legend size. |
| rc.3.42 | One size for tabs (36px), section panels (12px padding, 7px radius), identity tiles (48px), footers (8px padding and gap), overflow buttons (2rem) and textareas. |
| rc.3.43 | Unselected tabs 400 and selected 700 in every strip (Territory unselected tabs were 600). One tab-strip container. Road header spacing matches Map Marker and Territory. Labeled Locate no longer clipped by the 2rem icon-button width. |
| rc.3.44 | One field-label style (12px, 600) for Map Marker fields, Territory labels and Road form-groups; checkbox rows keep body text. |

## Cross-window review (do this for every pass)

A change is not done until Map Marker Settings, Road Settings and Territory Settings are compared side by side in Foundry for:

- Window title and identity block: size, weight, padding, gap to tabs
- Tabs: height, weight (selected 700, others 400), strip padding
- Header buttons: Locate width, hamburger size
- Section panels: padding, radius, legend style
- Field labels, inputs, selects, textareas: label style, height, padding
- Checkboxes, sliders with number box, color swatches
- Footer: padding, button heights, Save and Cancel style

Then spot-check Layers, Navigation and Workspace.

## Known transitional items

- The component layer uses `!important` on color swatches to beat older per-window rules. Remove once those rules are deleted.
- Preview labels intentionally keep Arial because they mimic the canvas label.
- Road form-groups still lay out label and control in a row (Foundry native); Map Marker and Territory stack them. Changing Road to stacked fields needs its markup reviewed first.
