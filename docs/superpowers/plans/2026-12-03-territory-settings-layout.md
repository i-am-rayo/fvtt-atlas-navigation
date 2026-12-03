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