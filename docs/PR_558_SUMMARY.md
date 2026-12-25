# Draft PR descriptions — merge preparation (no merge authorized)

These are proposed replacement descriptions for the two stacked PRs. They do
not change the GitHub PR bodies, authorize either merge, or assert live
acceptance of the integrated candidate.

## PR #558 — Road Types Stage 2 and Terrain authoring
**Base:** `ui/shared-tokens` (#556); **head:** `feat/road-types-stage2`.

### Scope

- Road Types catalog and Road Details: Land/Water/Air classification, type
  selection, named color dots, four-channel movement costs and a dedicated
  World type editor. Road line appearance remains independent of Terrain
  color; World appearance and Terrain list are distinct views.
- Shared Map Marker, Road, Territory and Terrain record controls, geometry,
  readable cost summaries and consistent selection/Locate/Pick on map rows.
  The Road editor placement and canvas focus lease are shared by Terrain
  picking; native minimize/maximize preserves prior window state.
- One modeless window per existing Scene/record or World record. List,
  linked-record, Workspace, World Settings and canvas Shift-click routes use
  the owning opener; reopening awaits native maximize, raises and focuses
  the existing frame without replacing the draft or tab. Native taskbar and
  window-menu behavior remain live acceptance checks. All guarded drafts use
  a common Save / Discard / Keep editing confirmation, with Save omitted when
  unavailable. Map Marker draft comparison uses actual authored fields,
  not native color-picker descendants or transient browse controls.
- B4a (PO live-tested on rc.3.261): explicit Create Terrain for Grid cells,
  Linear marker areas, and Along road using existing nodes. Native Region
  with additive v2 generated flag and the reviewed Road Type cost snapshot;
  no graph write in this path.
- B4b (rc.3.264): v2 Edit (name, rings/length, Road type and costs, Grid
  cells/Linear switching), explicit Regenerate preview/confirmation for the
  same Region, per-Terrain Road Save Update/Leave reporting, and read-only
  stale evidence detection. Fixed coverage/anchor IDs; manual geometry
  protects against regeneration. See [implementation](UI_POLISH_REVIEW_35_IMPLEMENTATION.md).
- B4c (rc.3.265): choose existing nodes, stage a junction by selecting a
  bend or double-clicking the Road. Only explicit GM Save with confirmed
  revision writes the existing create-junction operation via
  `applyRoadGeometryEdit` and `savePointEdits` before Region creation.
  A failed graph write creates no Region; a failed Region creation after
  graph success keeps the committed node IDs for retry. No automatic rollback,
  no nodes on Cancel/Discard, no approved Journey recalculation.

### Safety and acceptance

**Live acceptance: pending PO acceptance.**
The PO has verified the GM flows and successfully installed through the
feature-branch `test-module.json`. B4a was explicitly PO live-tested
successfully on **0.3.13-rc.3.261**. These are PO reports, not a claim that
every individual checklist subcase or the new rc.4 candidate has been accepted.

Still to confirm live: non-GM behavior, 200% UI scaling, Foundry's native
taskbar and window-menu close paths, and approved Journey preservation.
The newly changed direct Map Marker review and Road Delete confirmation
also require PO testing before integration. No merge is authorized here.

- No v1 Terrain migration, no writes on reads/previews/drag, no automatic
  Journey recalculation, no changes to native Region name, color, Levels,
  visibility or Behaviors outside the explicitly authorized Save/Edit/
  Regenerate paths. The versioned Scene Atlas flag remains graph authority.
  Preserve Map Marker IDs, approved itinerary and recovery evidence;
  active/recoverable approved Journeys block B4c if their revision would
  be invalidated. Regeneration changes only native shapes and Atlas provenance.
- PO decisions (2026-12-25): direct Map Marker connect/detach/relocate
  shares the Handoff 31 Terrain review, including independent marker areas:
  confirm affected anchors before graph Save; offer Update/Leave after a
  geometry-only Save. No Terrain affected means no extra review. Hand edits
  remain protected and are named in skipped regeneration results.
- Road Delete retains the existing explicitly confirmed native deletion policy.
  The confirmation separates unmodified generated Regions owned by the Road
  (delete) from covering-only Terrain owned elsewhere and hand-edited or
  unresolved Terrain (retain, out of date on read). Recheck native provenance
  before deletion. No approved Journey changes.
- Check current [PR CI](https://github.com/i-am-rayo/fvtt-atlas-navigation/pull/558/checks)
  for the exact head, including architecture, syntax/undefined variables,
  Node, both existing Chromium fixtures, whitespace and publication.
  No screenshots or new Chromium baselines; measured geometry assertions
  are retained. CI is not live acceptance.
- This preparation sets manifest and download to main. **The branch's
  raw manifest is not an installer for the branch archive** anymore. For
  PO candidate testing, back up the World and install via the separate
  [test installer manifest](https://raw.githubusercontent.com/i-am-rayo/fvtt-atlas-navigation/refs/heads/feat/road-types-stage2/test-module.json).
  Its download targets this branch, and CI checks its metadata and publication.
  Do not install or update the candidate via the main-targeted module.json.
  Keep this test installer until the PO separately approves the final
  merge-preparation commit below. Main installation links remain canonical.

## PR #556 — Shared UI tokens and integrated Atlas candidate
**Base:** `main`; **head:** `ui/shared-tokens`.
The existing PR is the foundation for #558, not a claim that #558 has been merged.

- Shared native-font tokens, 16 px titles, 13 px body, 12 px labels, 32 px
  controls, common appearance fields and sections, record tabs, icon choices,
  footers and standard Map Marker/Road/Territory layouts. Consistent preview
  collapse, footer actions, label/icon controls, accessibility and player secrecy.
- [Shared UI checklist](UI_SHARED_TOKENS_CHECKLIST.md), [standards](ATLAS_UI_STANDARDS.md)
  and [build log](UI_SHARED_TOKENS_BUILDS.md) govern the base changes.
- Once #558 has PO acceptance and explicit merge authorization, its Road
  Types/Terrain B4a–B4c, picker and window safety work described above would
  become part of this stacked PR. Verify the actual resulting #556 diff and
  CI against main. Until then, #556 does not contain the follow-on work.
- PO selected **0.3.13-rc.4** for the combined main candidate.
  "Publish" means merge into main only after explicit PO merge approval.
  No tag, GitHub release, force push or merge is authorized in this run.

## Final merge preparation — proposal only; not applied

**Do not execute this cleanup or merge until the PO accepts the live
candidate and explicitly approves the preparation.** The current branch is
`0.3.13-rc.4.5` (review 36 candidate) and retains its test installer for PO testing.

The last commit on `feat/road-types-stage2` before merging #558 must:

1. Prefer removing the temporary `test-module.json` (for example,
   `git rm test-module.json`) and removing **only** the dedicated branch
   installer test ("test installer downloads its own branch, never main")
   in `tests/release-manifest.test.mjs`. Keep the canonical main manifest
   regression, the conditional generic test-installer validation in
   `tools/verify-published-module.sh`, and all publication fixtures in
   `tools/test-published-module.sh`. Preserve the runtime byte comparisons,
   version assertions, archive integrity checks, Chromium jobs, architecture
   and undefined-variable checks.
2. Leave the temporary test manifest only if an explicitly approved
   alternative proves that no CI or installation/publication check depends
   on the feature branch after merging into either `ui/shared-tokens` or
   `main`. The current feature-specific test manifest and regression cannot
   pass unchanged on main; retaining them as-is is **not** a merge option.
   Removal is the recommended minimal cleanup; do not weaken any verification.
3. Confirm `module.json` contains exactly:
   - `version`: `0.3.13-rc.4`
   - `manifest`: `https://raw.githubusercontent.com/i-am-rayo/fvtt-atlas-navigation/refs/heads/main/module.json`
   - `download`: `https://github.com/i-am-rayo/fvtt-atlas-navigation/archive/refs/heads/main.zip`
   - `package.json` version must also be `0.3.13-rc.4`.
     If an approved portable test manifest is retained, its version and
     all non-URL metadata must remain identical to `module.json`.
4. Run `npm run check`, `npm run architecture:check`,
   `bash tools/test-published-module.sh` and `git diff --check`.
   Push the final preparation commit normally (never force-push) and require
   green #558 CI including the published manifest/archive comparison.
   Verify the PR base is still `ui/shared-tokens` and the intended diff
   contains no unapproved migration, Journey or native Region writes.
5. **Only after explicit PO merge authorization**, merge #558 into
   `ui/shared-tokens`, verify the resulting #556 diff and green CI, then
   merge #556 into `main` under PO authority. Verify main's version,
   canonical URLs and published archive/CI on the actual integrated head.
   "Publish" means integration into main, not a tag or GitHub release.

This document describes pending work, not an executed cleanup. The test
installer remains in the feature branch until the PO is ready for step 1.

## PO live checklist (back up the World first)

- [x] Prior PO confirmation: installed successfully via branch
  [test-module.json](https://raw.githubusercontent.com/i-am-rayo/fvtt-atlas-navigation/refs/heads/feat/road-types-stage2/test-module.json)
  and verified GM flows (including B4a on rc.3.261).
- [ ] Before testing this candidate, keep a recoverable World/Scene/Region/
  Atlas flags/Journey backup and install using the same test-module.json URL.
  Verify the exact candidate module version; use a disposable World for
  destructive/failure scenarios.
- [ ] Review 36: open Navigation empty, with a route, in active/rest/checkpoint/completed Journey states; check viewport clamp, body scrolling, visible header/footer and session user resizing. Verify map-pick prompt and other initial windows at normal and enlarged UI scales.
- [ ] Review 36: missing Road type shows one full-width field message, Save unavailable, and other inline range errors wrap below their control.
- [ ] Review 36: verify dialog Cancel/secondary on left, gold action on right, red for deletion, and Save/Discard/Keep editing behavior. Check short, grouped confirmation text and all names.
- [ ] Review 36: Delete Road long lists, required confirmations, summary, no writes on Cancel or missing confirmation, retained versus deleted Terrain.
- [ ] Compare Road, Territory and Marker settings side by side at standard,
  narrow and 200% UI scale; native theme, tabs and 32 px controls, accessible
  focus, Markers/Start/End Locate, 3:1 split and read-only boxes, color dots
  aligned to first line and long-name wrap, no clipping.
- [ ] Create and Edit Marker: open, change nothing, close via X/Escape/Cancel/
  taskbar/window menu; no unsaved prompt. Edit name/color, Keep editing,
  revert, Discard and Save; real changes prompt and failed Save retains draft.
- [ ] Minimize a dirty Road and Marker; Shift-click each on canvas then reopen
  from directory, linked settings, Workspace and menu. Verify same window,
  tab, draft, native restore, raise and keyboard focus; no duplicate. Repeat
  Territory, Generate/Edit Terrain, Road Types, preset catalogs and Party
  Transportation; verify native taskbar/window menu. Canvas picking preserves
  already minimized windows and restores those it minimized on every exit.
- [ ] B4a: create Grid cells on hex and square, Linear and Along road
  existing nodes; verify native Region geometry/cost, Area/length units,
  correct flags and no graph write. Cancel and reopen; v1 stays unchanged.
- [ ] B4b: edit name, size, Road type/costs, Grid cells ↔ Linear; confirm
  regeneration preview, cancel and confirm; verify same Region ID and
  preserved name/color/Levels/visibility/Behaviors except explicitly edited
  values. Hand-edit native shape, check protected geometry; change Road and
  choose Update vs Leave, verify per-Terrain report and stale status on read
  without native writes. Test missing anchors/stale revisions and native edits.
- [ ] B4c: stage a bend and a Road-interior junction with pointer/keyboard;
  confirm proposed nodes in Save, verify one graph revision before Region,
  same Road shape/length and Map Marker/approved Journey IDs. Cancel or close
  before graph commit leaves no nodes, stale revision/non-GM prevents writes.
  Simulate native Region create failure in test World; committed junctions
  remain, retry uses their IDs without duplicate nodes. Test refusal when an
  active/recoverable Journey would be invalidated.
- [ ] Direct Map Marker operations: move an independent Grid-cell anchor
  with no Road; choose Update and Leave, check hand-edited Terrain is skipped.
  Connect/detach a Terrain anchor (including v1 Circle and v2 Grid/Linear);
  Cancel the named confirmation and verify no graph write. Connect/detach
  successfully and verify the unchanged native Region and read-only stale
  status where saved anchor/path or geometry evidence no longer matches.
  Check an unrelated Marker shows no additional Terrain review.
- [ ] Road Delete: use a Road with unmodified owned generated Terrain,
  hand-edited owned Terrain and a corridor owned by another Road that covers
  the deleted Road. Confirm the distinct deletion and retention groups.
  Cancel leaves graph, Regions and Journey unchanged; confirm deletes only
  the unmodified owned Region, retains affected others out of date and
  leaves unrelated Regions and approved Journey untouched.
- [ ] Non-GM: no authoring/write permission or unpublished metadata; test
  existing Journey approval, playback and recovery without recalculation.
- [ ] Specifically confirm 200% UI scale, native taskbar and window-menu
  close paths, and preservation of an approved Journey through edits,
  Road Delete and Terrain regeneration.
- [ ] After approval of #558 and separate authorization to merge, retest #556
  on the integrated diff, main manifest/archive and all CI before any release.
