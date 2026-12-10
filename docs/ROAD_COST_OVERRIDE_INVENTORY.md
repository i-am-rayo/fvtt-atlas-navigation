# Road movement-cost override inventory — Handoff 20, group C

Status: engineering inventory and implementation boundary, not PO live acceptance. Recorded against `feat/road-types-stage2` after group B CI. **This document is committed before any group C implementation.**

## Authority and owner decisions

- Road-specific cost adjustments belong to one Scene Atlas Road record, as a sparse `movementCostOverrides` map keyed by native direct movement-action ID. The World Road type remains a reusable default; only explicit Road Settings **Save** persists changes. A value matching its inherited World type value is not an override.
- Never write on read, mutate a World type when editing a Road, add or alter native Region shapes, colors, elevation/Levels, Behaviors, or silently change approved Journey decisions. The Road override influences **Atlas estimated route cost only** through the existing fallback cost path, not native TokenDocument movement authority or previously confirmed Journey history.
- Existing `movementCosts` World type and native cost provenance/Behavior payloads are **not** Road override storage. No automatic native Region sync. Separate explicit World Road type cost changes must report affected Roads, and warn of customized Roads.
- No unknown-action removal: preserve opaque but syntactically valid historical action keys when saving supported actions; ignore unknown actions for current-system cost evaluation. Reject invalid cost values and unknown storage fields.

## Source inventory

| Area | Current contract | Group C change |
|---|---|---|
| `scripts/atlas-model.js` `validateAtlas` | Strict schema v3 named Roads; v4 Checkpoints; v5 `travelPresetId`; v6–8 appearance; v9 `playerVisible`; v10 independent Checkpoints. Rejects unrecognized Road keys. `createEmptyAtlas` remains v3. | Introduce explicitly authored v11 preserving v1–v10 reads. v11 Road has sparse validated `movementCostOverrides` map (empty when inherited). No read-triggered migration; upgrade only on a GM commit that authors an override. |
| `scripts/atlas-model.js` upgrade functions | `upgradeAtlasCheckpoints`, `upgradeAtlasTravelPresets`, `upgradeAtlasRoadAppearance`, `upgradeAtlasRoadTextAppearance`, `upgradeAtlasCheckpointAppearance`, `upgradeAtlasPlayerVisibility`, `upgradeAtlasIndependentCheckpoints` recognize legacy up to v10. v9 → v10 blocks duplicate checkpoint identities at same Node. | Treat v11 as already upgraded in each reader/upgrade helper; new explicit v11 upgrade based on v10 and preserve IDs/revisions, Road geometry/appearance and checkpoint references. Do not bypass v9 duplicate-identity guard. |
| `scripts/road-model.js` | New Road construction owns stable `id`, `name`, travel preset/appearance/visibility by schema. Rename/reshape/merge/delete operations preserve known record attributes where spreads are used. | New v11 Road starts with `movementCostOverrides: {}`. Audit every Road record construction and merge for preservation; no extra metadata on lower schema versions. |
| `scripts/road-storage.js` | `saveChange` checks GM + Scene update permission and revision, validates full next Atlas and performs one Scene flag write. `saveRoadSettings` writes name/appearance/visibility/type in one update. | Add optional sparse map only here; ensure v10+ migration explicit; stale same-record protection includes map. Keep revision check and no extra writes. No writes in previews or cancel. |
| `scripts/main.js` Road Settings | Road Details selects `atlasRoadPresetId` and shows World movement costs readonly; existing DialogV2 Save stages via `persistRoadSettings`. Per-record conflict check compares name, visibility, type, appearance; follow-on Journal write is separately guarded. | Use shared editable 2x2 grid and Reset to Road type. Stage independent values, highlight `Custom`, confirm changed type when overrides exist, preserve draft on cancel/failure, add map to same-record conflict and save verification. |
| `scripts/road-type-details.js` | `createRoadMovementCosts` renders readonly inherited actions, default `Native` for absent; no local Road input. | Expose transient edit/read/reset model with sparse diffs from selected World type. Keep native action IDs and global ordering; unsupported saved actions retained and warned. |
| `scripts/atlas-movement-cost-grid.js` | Handoff 20 shared pure/render-only 2×2 cost range+number, x1 baseline, model `read`; Road type and Terrain generator use it. | Reuse in Road Details, no second cost UI framework; input events never persist documents. |
| `scripts/navigation-foundry.js` `calculateSceneRoadRoute` | `defaultMultiplier(leg)` derives chosen action cost from `road.travelPresetId` World preset. `roadCostsExist` gates terrain-aware Atlas cost measurement; `createRegionCostMeasurement` handles map Region slices and Road fallback. Native/manual Region costs may fail closed to distance-only. | For a Road leg use valid sparse override for requested action first, else Road type action/default multiplier, else x1. Keep fallback inside native Region slices unchanged. Never change native Token path or already-approved Journey costs. Do not activate terrainAware for unrelated records. |
| `scripts/native-movement-cost.js`, `scripts/generated-region.js` | Native Region Behaviors have explicit snapshots and provenance flags; create/apply/refresh are separately confirmed. Existing native shapes/Levels and unrelated Behaviors protected. | **No group C writes to these adapters.** Road overrides are independent Atlas-only projected costs. |
| `scripts/player-overlay-model.js` | Road public projection whitelists only allowed ID, label, visible flag, road type ID, appearance. | Do **not** add custom GM cost map to player projection. |
| `scripts/navigation-transport-transitions.js` | Travel surface derives from Road type category, not movement multiplier. | No change to eligibility, approval, transport allocation, pace, Journal or fares. |

## Validation and compatibility

- All stored maps: plain object (not array/null in v11), at most 24 actions, keys `^[A-Za-z0-9_.-]{1,128}$`, finite values `0.1 <= n <= 10`. Only sparse differences from effective inherited Road type are saved; unsupported keys remain syntactically validated but are not applied by current-system UI.
- World type action values may be absent: effective baseline is x1.00. A custom x1.00 can be meaningful if the World type is non-neutral; do not remove it solely because it equals one.
- A v1–v10 Scene must load **unchanged**; v10 records without the new field inherit Road type costs. v11 is created only by an explicit GM Save involving the new setting, with complete v10 upgrade if needed. Reject unsupported future schemas; no silent downgrade.
- Cancellation, invalid values, missing selected Road type, stale Road or Scene revision, concurrent edits, non-GM, and save failures preserve the existing Scene/World documents and the dialog draft. Unknown native action keys should be retained, not rendered as editable sliders when unsupported.
- A changed **World Road type's** costs affect Atlas Road estimates for inherited Roads. Roads with any custom cost key should be counted separately in the confirmation; existing native Region Behaviors retain their original costs and provenance, without a write.

## Planned focused tests

1. v1–v10 read-only compatibility and v11 strict field/key/value validation, including malformed maps, old IDs and unknown native actions; no auto migration or Scene writes.
2. New Road defaults, Road rename/reshape/merge preservation, explicit Save + revision conflict, non-GM/permission and Cancel/Reset handling.
3. Full Road Details flow: World inherited action values, custom overrides independent of World type, change Type confirmation, custom style indicator, x1 override against non-neutral World default, and unknown keys preserved.
4. Navigation uses Road-specific overridden action first; other actions/roads use World defaults; no native movement/Region mutation; existing Region fallback and approved Journey paths unaffected.
5. World Road type change confirmation counts known Roads, counts customized Roads separately, reports incomplete Scene reads without false certainty and never updates native Regions.
6. Chromium Road Details custom/Reset/type-change screens and existing transportation/recovery baselines; GM/non-GM PO live Save/Edit/Delete remains pending.

## Risk and release gates

**Highest risk:** strict schema migration corrupting an old Scene, silently dropping a custom cost on Road rename/merge, or changing a committed Journey/native Behavior. Block group C release if a true old Scene cannot upgrade without duplicate checkpoint reconciliation, if a native action is unsupported, or if an existing Road's same-record revision changed. Green tests are developer verification, not PO acceptance.
