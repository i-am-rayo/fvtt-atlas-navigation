# Shared UI tokens: build log

Test manifest: `https://raw.githubusercontent.com/i-am-rayo/fvtt-atlas-navigation/refs/heads/ui/shared-tokens/module.json`

None of these builds is PO accepted. Live Foundry verification (GM, non-GM, 200% zoom) is outstanding; see `UI_SHARED_TOKENS_CHECKLIST.md`.

| Build | Content |
| --- | --- |
| rc.3.40 | Token file loaded first and component layer loaded last. Native Foundry font, 13px body, 16px titles. One size for text fields, selects, buttons, checkboxes, number boxes and color swatches. |
| rc.3.41 | Root-level UI font variables so Workspace, Journey Journal, Fog and Announcements follow the native font. Road Settings and Road canvas dock titles at 16px. Shared legend size. |
| rc.3.42 | One size for tabs (36px), section panels (12px padding, 7px radius), identity tiles (48px), footers (8px padding and gap), overflow buttons (2rem) and textareas. |

## Known transitional items

- The component layer uses `!important` on color swatches to beat older per-window rules. Remove once those rules are deleted.
- Preview labels intentionally keep Arial because they mimic the canvas label.
- Name field and label markup still differs between Map Marker, Territory and Road.
