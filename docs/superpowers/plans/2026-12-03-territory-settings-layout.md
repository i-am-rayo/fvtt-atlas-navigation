# Territory Settings Layout Refinement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the PO-directed Territory Settings layout and interaction refinements in the existing Foundry v14 ApplicationV2 editor.

**Architecture:** Keep Territory editor presentation in atlas-territory-settings.js; reuse existing Map Marker/Road action, select, Journal, preset, and CSS patterns. Extend the existing pure appearance and Scene Journal models additively, keep RegionDocument/Scene writes behind explicit guarded actions, and preserve native geometry/recovery authority.

**Tech Stack:** JavaScript ES modules, Foundry v14 ApplicationV2/DialogV2, PIXI v8, Node.js built-in test runner, GitHub Actions.

**Spec:** docs/superpowers/specs/2026-12-03-territory-settings-layout.md

## Global Constraints

- Do not merge, tag, release, or change the PR base without PO approval.
- Keep PR #551 draft on codex/road-settings-redesign; do not force-push.
- No read-time writes or destructive migration; preserve legacy Region flags and Journal links.
- GM-only authoring/deletion; native Region permissions and Behaviors remain authoritative.
- No player disclosure from hidden Region metadata, private Journals, or unexplored geometry.
- Reuse shared Atlas CSS tokens and action controls; no runtime dependencies or frameworks.
- Keep Map Marker and Road editors unchanged except for shared behavior required by Territory Journal compatibility.

## Review Focus

- A direct Territory Journal is changed concurrently with another Road/Map Marker Journal link.
- A Territory with child Regions, an active transfer, invalid Atlas metadata, or generated Road ownership is offered for deletion.
- A hover label crosses multiple adjacent/disconnected Regions or appears behind native/manual Fog.
- Search filters out all records or leaves stale/empty alphabet groups visible.
- A preset is changed while the editor has a staged draft or another GM updates World presets.

## Task 1 — Extend the shared Journal association model

- [ ] Add tests proving old version-1 Journal records without territories remain valid and unchanged on read.
- [ ] Add tests for Territory Journal set/get/clear and stale-record protection.
- [ ] Extend atlas-journal-links.js with optional territories, Territory UUID lookup/set, and safe orphan cleanup after Region deletion.
- [ ] Verify Road and Map Marker Journal tests remain unchanged.

## Task 2 — Extend Territory appearance and overlay behavior

- [ ] Add failing model tests for Region border, name color/border, and Off/Hover/Always normalization.
- [ ] Extend territory-appearance-model.js additively and preserve legacy preset values.
- [ ] Extend territory-view-overlay.js to apply colors/borders and per-Territory display modes using PIXI v8 global pointer movement plus native Region polygon containment.
- [ ] Ensure labels remain behind native/manual Fog and Journal opening retains existing exploration and permission checks.
- [ ] Add overlay tests for always/hover/off, cleanup, and unchanged native Region data.

## Task 3 — Implement the Territory editor shell and Details/Appearance pages

- [ ] Add DOM tests for Locate + overflow header, Details/Appearance/Map Markers & Roads/Visibility tabs, and persistent footer.
- [ ] Add Details preset-type selection and direct-vs-Map-Marker Journal source controls.
- [ ] Move Region color and all label/outline controls into Appearance with a draft-only map preview.
- [ ] Move Paint/Edit Boundary to the persistent footer.
- [ ] Move Native Region Settings, conversion, restore, and adoption into the overflow menu; remove Smooth native polygon and the Boundary tab.
- [ ] Keep existing Save/Cancel, dirty state, stale snapshot, focus, and permission protections.

## Task 4 — Implement searchable, grouped Map Markers & Roads and safe actions

- [ ] Add tests for locale-aware A–E/F–J/K–O/P–T/U–Z/# grouping, omitted empty groups, collapsed defaults, and search.
- [ ] Add Map Marker and Road rows with Locate and Open Settings actions.
- [ ] Remove manual Road membership UI and ensure legacy overrides no longer affect geometry-derived directory membership without deleting their stored data.
- [ ] Add guarded Delete Territory action: reject dependent children/pending transfers/generated Regions, confirm native deletion, then clear only the deleted Territory Journal association.
- [ ] Add Save as preset and explicit Change preset behavior using existing World Territory presets; do not alter existing Territories when World presets change.

## Task 5 — Verify and stage the draft

- [ ] Update relevant unit, DOM, integration, architecture, and recovery tests.
- [ ] Run focused tests, full npm test, npm run check, npm run architecture:check, syntax, and git diff --check through repository CI.
- [ ] Review the complete PR diff and CI results; correct regressions without weakening tests.
- [ ] Align package/module version and branch manifest/archive URLs for the next RC only after implementation tests are green.
- [ ] Keep the PR draft and provide the PO a GM/non-GM live Foundry acceptance checklist. Do not claim live acceptance or release.
## Implementation report — RC 3.35 draft

The experimental General / Connections / Boundary tab UI has been replaced, not run in parallel. The new editor has Details, Appearance, Map Markers & Roads, and Visibility. Header Locate and the accessible overflow surface share the Map Marker navy/brass tokens. Persistent Paint / edit boundary lives left of Cancel and Save Territory. The overflow menu exposes native settings, conversion/recovery, GM-confirmed deletion and Save as preset. There is no Smooth native polygon action or editable Road membership override in this UI.

Details stages native name, geographic kind and parent, a Change preset action and a mutually exclusive direct Journal Entry/Page versus selected Map Marker Journal source. It also retains the semantically linked Map Marker picker for labels. Appearance stages color, Region fill, Region border, label color/border, name/icon sizing, components and Off / Hover / Always banner mode. The native Region color and Atlas presentation fill color update together. Visibility supports native Region visibility and separate publication permissions. Changes render in preview before the guarded Save boundary.

The Map Markers & Roads page uses the existing geometry-derived membership adapters, native details/summary collapsibles, nonempty locale-aware A–E / F–J / K–O / P–T / U–Z / # sections, search, and native Locate / Settings callbacks. No synthetic Road membership is shown when canvas geometry is unavailable. Legacy overrides may remain stored but no longer affect projection.

Deletion uses Foundry's native RegionDocument.delete with explicit confirmation, current Region identity and full native snapshot checks, GM and delete permissions, dependent-child refusal, generated-Region refusal, Journey/recovery/brush/transfer guards, then clears the deleted Territory's Journal association while retaining unrelated Scene links. Scene Journal association and native Region commits are separate documents; partial failures preserve drafts and require review rather than claiming atomicity.

Tests added/updated for the new shell, journal staging/save/stale data, native visible checkbox, accessible styles and alphabetical grouping. All QA status claims are commit-specific: stabilization run [1475 tests, green through all steps at source SHA 8342f3d](https://github.com/i-am-rayo/fvtt-atlas-navigation/actions/runs/47009618002) verifies implementation before the version bump. Require a fresh green run on the RC 3.35 candidate SHA for release-manifest parity; automated fixtures are not Foundry runtime acceptance.

### GM and player acceptance checklist

- [ ] Back up a disposable Foundry v14 World, install the branch manifest, verify version 0.3.13-rc.3.35 and open a manual native linked Territory
- [ ] Compare Map Marker Settings and Territory Settings at 100% and 200% scaling: window navy/brass, focus, hover, enabled/disabled states and scroll
- [ ] Verify header Locate minimizes and highlights without edits; overflow remains keyboard-accessible; footer Paint is persistent on all tabs
- [ ] Exercise Details native name/type/parent, apply type preset, direct Journal Entry and Page UUID, Map Marker Journal, linked Map Marker picker; Cancel keeps Scene and native Region unchanged
- [ ] Exercise Appearance four colors and borders, font/icon sizes, component toggles and Banner Off/Hover/Always over geometry and fog
- [ ] Verify alphabet ranges include only nonempty groups, begin collapsed, search narrows entries, Locate/Open Settings work for Roads and Map Markers, and no manual Road overrides appear
- [ ] Test stale native and Scene Journal updates against a second GM editor; ensure no blind overwrite, lost draft, or unexpected Scene write
- [ ] Confirm Save as preset changes only the selected World geographic default and does not rewrite existing Territories
- [ ] Confirm Delete Territory is blocked by a dependent child, generated Region, active Journey/recovery, pending transfer or stale native edit; confirmed deletion preserves Roads and Map Markers
- [ ] Test boundary Paint, polygon conversion, restore, external adoption and native Region settings with shapes, Behaviors and fog preserved
- [ ] Test GM vs player publication and native visibility independently, including Journal native permissions and parent/area confidentiality
- [ ] Smoke test Journey preview/approval/movement/recovery, keeping charges, World time and Journal history unchanged by any Territory preview

**Release gate:** draft PR remains open; no merge, tag, publish or PO acceptance is implied. The CI candidate is not accepted until the PO completes live tests and approves release actions.
