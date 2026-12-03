# Road Settings implementation plan — approved Option A (#550)

Product Owner approved Option A and native implementation on 2026-12-02. Draft RC 3.28 verification branch; not approved for installation until checks pass. No merge or release without approval.

**Baseline:** RC 3.27, commit cd8ab5939373ea24c89a48a64475b482524fe2ad, draft PR #549. Isolated branch because main lacks accepted Cartography changes.

**Goal:** native Road Settings with Details, Appearance, Map Markers and Terrain Regions. Distance appears only below Road name; independent Road label fill and outline colors.

## Implementation gates
1. Header, fixed tabs, preview-first appearance, optional textBorderColor (legacy black outline), GM/player rendering, editor-scoped delegated actions.
2. Locate to header, Delete to light-dismiss overflow, geometry/connection into Details, visibility and Save/Cancel to footer.
3. Improve connected marker rows, named add/empty state, managed/other Region sections, accessible priority reorder through existing authority.
4. Test and harden save lifecycle: retain draft on failure, same-record conflicts, partial Journal write and post-save canvas handoff.
5. Browser regression, npm run check, npm run architecture:check, git diff --check, CI and manifest/archive verification, then aligned version and PO checklist.

## Constraints
Local GitHub DNS blocked; no full checkout or Node/browser verification yet. RC 3.28 version and branch URLs staged for CI; no installation recommendation until checks pass. Initial isolated appearance-model regression passed. Full Node/browser/architecture and live Foundry verification remain required. The branch is intentionally stacked on the unmerged accepted Map Marker PR to preserve that candidate; no merge or release authorized. Figma/MagicPath not runtime dependencies.
