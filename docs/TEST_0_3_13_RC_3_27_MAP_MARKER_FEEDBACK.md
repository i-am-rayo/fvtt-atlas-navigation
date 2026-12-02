# RC 3.27 — Map Marker feedback and Cartography window theme

PO feedback of 2026-12-02 (nine annotated screenshots):

1. Only Automatic and Manual authorable methods in placed markers and World preset editor. Persisted `gm` remains the Manual identifier. Old `lore` records/knowledge retain their existing meaning on read and unrelated saves; deliberately changing the method writes the selected method. Discovery does not reveal terrain.
2. Locate and Delete marker are text-bearing actions, not fixed-size icon-only squares.
3. Overflow is a native auto popover with outside-click and Escape dismissal; clicking an action closes it. No document event listener or prototype patch.
4. Banner Territory shows its selected name in a collapsed disclosure and exposes the native select on request. Selection is a draft, distinct from geographic association.
5. Native Atlas DialogV2 and Atlas application windows opt into the shared Cartography palette via a class; no global Foundry/third-party styling.
6. Geographic Territory status identifies the linked Region(s) clearly. Generated travel terrain is a separate section; no generated terrain does not mean no geographic association. Existing links, shapes, Behaviors, Journal access and geometry stay unchanged.

## PO live verification

- Open The Eyrie at ordinary and narrow widths. Locate icon/text and Delete overflow action fit; outside click (map or another Atlas tab), Escape and invoking a command dismiss menu. Delete still requires confirmation; cancel it.
- Verify Automatic/Manual only in placed markers and World presets; change, cancel, save, reopen, and check a legacy Lore marker is not automatically revealed or migrated on unrelated edits.
- Appearance: show banner, open Territory disclosure, choose a containing Territory, preview, Cancel and reopen; then Save and reopen. Turning banner Off must retain the staged selection. Neither changes geographic association.
- Location: confirm The Eyrie linked geographic Territory and no generated terrain appear as distinct statuses. Test linked/unlinked and generated/no-generated combinations; only explicitly approved link/unlink modifies the native Region association.
- Open unsaved-changes, Link Territory, Review Association, preset, delete, visibility, Road, Journey and transportation dialogs. Check navy/brass, legible labels, keyboard focus and close/cancel defaults. Native Foundry Journal and Region sheets must retain their native styles.
- Confirm no GM/non-GM access regression; run the prior RC 3.26 checklist for any affected features.

CI exercises browser-native DOM and options, not a full live Foundry/D&D5e rendering. Do not merge or release without PO acceptance.
