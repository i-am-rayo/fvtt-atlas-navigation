# Territory Settings Layout Refinement — 2026-12-03

**Status:** Product Owner-directed implementation scope for draft PR #551. This records the December 2 annotations and December 3 layout refinements; it is not live acceptance.

## Goal

Make Territory Settings follow the established Map Marker and Road editor shell so GMs can edit Territory identity, presentation, linked content, and visibility without a long mixed form or scattered boundary actions.

## Approved layout

- Persistent tabs: **Details**, **Appearance**, **Map Markers & Roads**, **Visibility**. Remove the Boundary tab.
- Identity header: Territory icon/name/type/area, named **Locate** button, and hamburger/overflow menu.
- Overflow actions: **Save as preset…**, **Native Region settings**, applicable polygon-to-grid conversion and boundary recovery/adoption actions, and **Delete Territory…**. Remove **Smooth native polygon** entirely.
- Persistent footer: **Paint / edit boundary** on the left beside dirty status; **Cancel** then **Save Territory** on the right. The footer remains visible on every tab.
- Details: Territory name, geographic type/parent, an explicit **Change preset…** control, and Journal source selection. Journal source is either a direct Journal Entry/Page or a selected Map Marker Journal; only show the marker picker for the latter.
- Appearance: live preview first; native Region color; independent Region outline enable/color; Territory name color; independent name outline enable/color; label/banner mode **Off / On hover / Always**; retain font/icon size and component visibility controls.
- Map Markers & Roads: compact search field; separate Map Marker and Road lists; locale-aware alphabetical ranges **A–E, F–J, K–O, P–T, U–Z, #**; omit empty ranges; groups are collapsible and initially collapsed. Each row has Locate and Open Settings actions.
- Visibility retains its existing independent player-publication controls.

## Behavior and data constraints

- Road membership is inferred from native Territory geometry. Remove manual override controls and stop applying legacy roadOverrides to the directory projection; do not silently delete or rewrite existing legacy flag data.
- Journal links extend the existing version-1 Scene-level atlasJournalLinks record with an optional territories map. Old records without it remain valid and are not written on read. Existing Road and Map Marker links remain unchanged.
- A direct Territory Journal and a Map Marker Journal are mutually exclusive sources for the Territory Journal selector. The marker picker is only visible for the Map Marker source.
- Territory appearance remains additive and backward-readable. Missing new appearance fields normalize in memory only; no write-on-read migration.
- Appearance preview, search, list expansion, tab changes, and Locate are read/presentation-only. Native Region color and Territory flags are committed only through the existing guarded Save boundary.
- Delete is a GM-only native Region deletion with explicit confirmation and fresh permission/identity checks. Refuse deletion while child Territories depend on the target, while a guarded transfer is pending, or for Atlas-generated Road Regions. Explain that the native Region Shapes, Behaviors, and Region flags are removed; separate Map Markers and Roads remain. Clear the deleted Territory's direct Journal association after the Region deletion, preserving unrelated links.
- Boundary conversion, restore, and adoption retain their existing previews, stale-state checks, confirmation, and recovery behavior; only their location in the UI changes.

## Acceptance evidence

Automated tests cover legacy Journal records, Territory Journal add/change/remove, legacy Road override ignoring without data mutation, appearance normalization and rendering modes, search/grouping/empty ranges, row actions, footer/menu placement, guarded deletion, keyboard tabs, and existing save/dirty/permission/recovery protections. Live Foundry GM/non-GM visual and permission testing remains a separate PO acceptance gate.