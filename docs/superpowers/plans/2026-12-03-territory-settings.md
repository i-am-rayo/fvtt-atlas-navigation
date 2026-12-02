# Territory Settings Option A — RC 3.34 acceptance candidate

## Approved scope

Inline Save Territory; General, Connections, Visibility, Boundary; native measured area; linked Map Marker name fallback; name/icon/kind/parent/journal/area components; independent font/icon size, icon left; editable World presets; preserve legacy public names.

## Implementation and evidence

The consolidated draft PR #551 targets main from codex/road-settings-redesign. Earlier increments added native name/color drafts, coordinated geographic classification, parent, Road override, association and publication changes, native clipped area, independent label/icon sizing, World defaults, player-facing presentation and explicit detail publication. Native geometry operations retain independent confirmations.

At source commit f7c2a63c85c9153d63631c9f6e5063b134073b78 (RC 3.33 metadata), stabilization run [1373](https://github.com/i-am-rayo/fvtt-atlas-navigation/actions/runs/46981777056) passed 1,464 tests (zero failed/skipped), syntax, architecture, serialized transportation browser regression, whitespace and exact branch manifest/archive verification. Run 1372 had five failures: outdated preset and terminology expectations and cascading Workspace fixture failures. The regression fixes add coverage for the fifth World editor and unconditional fixture cleanup without removing directory assertions.

RC 3.34 changes the package and manifest version and records this checklist. Require a fresh successful stabilization run for the final candidate commit before installation. No merge, tag, release or PO acceptance is implied.

## Install on a backed-up test world

Use the branch manifest: https://raw.githubusercontent.com/i-am-rayo/fvtt-atlas-navigation/refs/heads/codex/road-settings-redesign/module.json

Confirm Foundry v14 and Atlas version 0.3.13-rc.3.34 in the module manager. The branch is a moving development candidate, not a published release. Preserve a World backup and do not use a production Journey for initial tests.

## PO live test checklist

- [ ] GM: Open Workspace > Map directory > By Territory. Batch Edit and border analysis remain accessible where eligible; Roads and Map Markers views preserve icons, expandable rows, sorting, search, and Locate. No writes from navigation.
- [ ] GM: Open an existing linked Territory. Confirm four tabs, identity header, native area and classification. Test keyboard tabs, narrow window, scroll and focus. Rename/color/classification draft persists between tabs; Cancel leaves native document untouched; Save applies the intended fields once. Verify stale external edits reject a save and retain draft.
- [ ] GM: Select an eligible parent; reject cycles, incompatible parent and incompatible marker category. Confirm Road overrides (Auto/Include/Exclude), including clearing an override, do not change the road graph. Inspect spatial membership and explicit links; preserve original native Shapes and Behaviors.
- [ ] GM: Apply and edit each geographic preset; independently change font and icon sizes; confirm icon on the left, selected label components, marker-name fallback and no duplicate label. Edit World defaults via Settings > Presets > Territory Presets; existing Territories must not silently change.
- [ ] GM: Compare native square and hex area against known dimensions and disconnected/holed shapes. Confirm unavailable calibration fails closed. Check labels through zoom, canvas refresh and Scene switching.
- [ ] GM + player: Existing published aliases stay unchanged on rename until explicitly replaced. Test name and explored boundary independently. Parent publication uses only an eligible independently published parent's name. Disable parent publication before reparenting; reapprove explicitly afterward. Area permission explicitly discloses total extent, never additional geometry. Revocation of name or sharing clears detail grants on Territory Save. Hidden/unlinked/invalid Regions must not yield additional detail; fog still masks unexplored geometry.
- [ ] GM + player: Test each label component on/off, marker discovery, native Journal permission and Journal interaction, including a hidden/unavailable Journal and a revoked parent. Verify non-GM cannot access authoring or World preset editors. Visual hiding is not a guarantee of confidentiality for Scene flags already replicated by Foundry.
- [ ] GM: Boundary tab — preview only, Cancel, edit grid, convert/restore polygon, native settings and adopt changed boundary. Confirm no unauthorized movement, geometry or Behaviors changed by Save Territory. Verify canvas cleanup and modeless draft protection during pending writes.
- [ ] GM: Smoke test Road Settings, Map Marker Settings, travel preview, confirmation, mixed journey, interruption and recovery in a disposable World. No duplicate fares, time, Actor effects or history. Preserve recovery evidence on a conflict.

Record observed versus expected behavior, console errors, version, Scene/grid type and GM/player role. Stop dependent testing on any data-integrity, permission, or recovery failure. PO acceptance and merge/release authorization remain separate.

## Known verification limits

Automated DOM/grid fixtures are not Foundry live screenshots or native runtime acceptance. Inactive or mismatched hex grid calibration deliberately returns unavailable. Full area publication discloses total measured area by explicit GM opt-in. Snapshot validation protects against observed stale edits, not a server-side atomic cross-client compare-and-swap.
