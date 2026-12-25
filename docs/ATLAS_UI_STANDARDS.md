# Atlas UI standards

Owner-approved direction, recorded 2026-11-17. Applies to the upcoming beta.8.55 follow-up and all future Atlas UI work. This document defines presentation contracts; it does not authorize gameplay changes, native document mutations, releases or migrations.

## Scope and precedence

Use these standards for Atlas-owned applications, dialogs, directories, settings and contextual controls. Reuse existing ApplicationV2/DialogV2 lifecycle, shared controls, validation, draft state and persistence handlers. Do not override unrelated Foundry or other-module UI. The November 24 #518 action order below supersedes the older far-right Delete rule, including historical handoffs and AGENTS.md. Existing permission, dirty-close, validation and explicit-confirmation protections remain.

## Shared component recipes

These recipes apply throughout Atlas. Use the existing helper or adapter at the point of use. Where a recurring pattern still has several implementations, consolidate equivalent callers as part of the same change. Keep editor-specific data and commit behavior in the caller.

| Need | Source to reuse | Caller configuration |
| --- | --- | --- |
| Atlas window and theme | Native ApplicationV2 or DialogV2 with `atlas-cartography`. [Cartography stylesheet](../styles/atlas-cartography.css) for tokens and shared layouts. | Window title, content, and lifecycle callbacks. Scope rules to Atlas-owned windows. |
| Header Locate or list pin | [Settings icon button](../scripts/settings-controls.js) and [shared icon CSS](../styles/atlas-ui.css). Use the [Map Marker header](../scripts/checkpoint-appearance-editor.js) as the named Locate reference. | Use `location-dot`, an accessible label identifying the record, and the existing locate callback for its stable Scene and record identity. Add visible **Locate** in a record header; list pins may stay icon-only. |
| Record overflow menus | [Shared menu styling](../styles/atlas-cartography.css) with the record editors as examples. | Use the hamburger trigger and **action labels only** in Road, Map Marker and Territory menus, per 2026-12-03 live feedback. Retain native light dismiss/Escape, accessible labels, preset, confirmation and permission handlers. |
| Visibility, edit and move | [Settings icon button](../scripts/settings-controls.js). | Use eye/eye-slash for current visibility and the existing edit or move glyph for contextual actions. Footer order is Show/Hide, other contextual actions, then Cancel and Save. Territory Show/Hide stages player boundary sharing. |
| Settings categories | [Settings category tabs](../scripts/settings-category-tabs.js) and shared segmented tab styling. | Supply a unique editor ID, ordered categories, initial selection and the activation callback. Keep draft state and reachable keyboard focus. |
| Fields, grouped choices and presets | [Field layout](../scripts/settings-layout.js), [select controls](../scripts/settings-select.js) and [settings controls](../scripts/settings-controls.js). | Pass field labels, selected IDs, and choices from the existing catalog. Use **Name** when the editor already identifies the record type. |
| Bounded size or numeric setting | [Paired range and number control](../scripts/settings-number-range.js). | Pass bounds, step, units and the draft callback. Validate numeric input at the existing commit boundary. |

### Locate example

The shared helper supplies the pin, accessible name, tooltip and compact icon styling. This example is for a settings row. A record header uses the visible Locate treatment linked above. Preserve the button helper's classes for icon-only use.

```js
import {createSettingsIconButton} from "./settings-controls.js";

const locate = createSettingsIconButton({
  icon: "location-dot",
  label: `Locate ${record.name}`,
  onClick: () => locateRecord(scene, record.id)
});
```

Here `locateRecord` is the caller's existing locate adapter. A Road uses its Road ID and Road locate action. A Territory uses its native Region ID and Territory locate action. A Map Marker uses its marker ID and Map Marker locate action. Locate pans or highlights without saving the draft. Use the owning editor's existing error handling and eligibility checks.

### Tabs with editor-specific panels

Road Settings and World Road Appearance share [`createSettingsCategoryTabs`](../scripts/settings-category-tabs.js). The helper owns tab selection and keyboard behavior. The caller supplies its categories and panels:

```js
const tabs = createSettingsCategoryTabs({
  id: editorId,
  modes: [["general", "Details"], ["style", "Appearance"]],
  active: "general"
});
root.appendChild(tabs.nav);
root.appendChild(tabs.addPanel("general", detailsPanel));
root.appendChild(tabs.addPanel("style", appearancePanel));
```

For another tabbed setting, change the editor ID, category keys and panels. Use the shared Atlas tab styling. Keep existing draft controls mounted when using this helper, and call `tabs.activate(key)` when a command needs to reveal a different panel.

### Paired slider and numeric entry

Road Appearance and Territory Appearance use [`createSettingsNumberRange`](../scripts/settings-number-range.js). This example uses the Territory label size bounds:

```js
const size = createSettingsNumberRange(draft.fontSize, {
  min: 10,
  max: 48,
  label: "Font size",
  unit: "px",
  onInput: fontSize => stageAppearance({ ...draft, fontSize })
});
sizeField.appendChild(size.element);
```

For an icon size or opacity, substitute the model's bounds, units, and draft field. The helper synchronizes both inputs. The caller updates the draft and preview, and uses `getValue()` at its existing Save boundary if the field is read on submit.

### Shared travel preset selector

Road and Region settings can reuse [`createTravelPresetSelect`](../scripts/settings-controls.js). It reads and groups the World travel preset catalog:

```js
const preset = createTravelPresetSelect({
  selectedId: road.travelPresetId,
  name: "atlasRoadPresetId",
  noneLabel: "None (Land fallback)"
});
presetRow.appendChild(preset);
```

For a Region, supply its own current preset ID, form field name, and accurate meaning for the unassigned option. The owning editor validates and saves the selected ID. For a Map Marker appearance preset, use `createCheckpointPresetSelect`, which takes the separate marker preset catalog.

### Visibility with a record-specific draft

Use [`createSettingsIconButton`](../scripts/settings-controls.js) as the shared presentation. Follow the [Map Marker footer](../scripts/checkpoint-appearance-editor.js) for state and placement:

```js
const visibility = createSettingsIconButton({
  icon: shown ? "eye" : "eye-slash",
  label: shown ? "Hide this Road from players" : "Show this Road to players",
  onClick: stageVisibilityChange
});
visibility.setAttribute("aria-pressed", String(shown));
footerActions.prepend(visibility);
```

`stageVisibilityChange` is the owning editor's existing draft action, including its confirmation and eligibility checks. On a Territory, use boundary sharing as the state and say so in the label. Refresh the glyph, accessible label, and pressed state together when the draft changes.

### Before adding a similar setting

1. Find the nearest existing caller and its shared control, styling, model and write path.
2. Reuse those sources and pass the new record identity, options and callbacks through the existing boundaries.
3. If multiple equivalent callers require a presentation change, migrate them together. Keep user-facing labels, tab behavior, focus, and confirms consistent.
4. Verify the equivalent settings side by side. Record any intentional exception and why it is needed.

## Action vocabulary and order

Use consistent bundled monochrome icons (existing Font Awesome Free assets where available), not platform-dependent emoji artwork. The owner's emoji describe meaning. Contextual actions use shared icons with tooltips and accessible names that identify the item. Safe primary actions and Cancel/Back use visible labels. Section, tab, field and navigation labels remain text.

| Action | Icon meaning | Placement and behavior |
| --- | --- | --- |
| Locate / Show on map | Map pin | Named in record headers and first in applicable contextual lists. Transient pan/highlight only |
| Visibility | Eye when shown; eye-slash when hidden | First contextual action in record editor footers. In contextual lists it follows Locate. |
| Settings | Gear | Third left action; opens configuration |
| Edit / Paint / Modify in Scene / Move / Change | Pencil | Fourth left action; invokes existing edit workflow |
| Save | Floppy disk + visible action name | Final safe primary action on the right, after Cancel/Back |
| Delete | Trash | Separated danger action or named overflow away from the primary cluster; confirmation defaults to Cancel and identifies the item |
| Link | Chain link | Contextual action, before the right save/delete group |
| Unlink | Broken chain | Contextual action; never relabel Delete as Unlink |
| Add / New / Create | Plus | Beside its named section or an explicitly named creation menu |

Footer layout: [Locate] [Visibility] [Settings] [Edit] [contextual actions] [separated Delete] … [Cancel/Back] [Save item]. Atlas-owned native DialogV2 dialogs share the Atlas Cartography surface via explicit `classes: ["atlas-cartography"]`; native Foundry and third-party windows remain unchanged.
Use only applicable actions; do not add no-op buttons to fill slots. DOM and keyboard order must match visual order. For item rows, put the applicable action group at the far right of that row; preserve ordering within the group. Destructive actions retain a distinct gap/separator and danger styling.

Additional common mappings: Duplicate = copy; Refresh = circular arrow; Import = inward arrow; Export = outward arrow; Reset to defaults = undo; Close = X. These actions require distinct accessible labels and tooltips. Reset and Refresh must not be interchangeable. A regeneration action may use circular arrows but must say “Regenerate …” and keep its existing preview/confirmation.

Visibility accessible text must communicate both state and operation (for example, “Hide Dirwest from players; currently shown”) and a consistent pressed-state model. Remove redundant visible Shown/Hidden text only where the state icon is present. Never use icon/color alone as the accessible name.

“Save as preset” is distinct from Save current item. Use a left-side contextual preset command with an explicit accessible label and tooltip, or a named menu entry; do not present two indistinguishable floppy buttons. Preserve create-new versus overwrite choice, scope and confirmation. Native dialog Cancel/close/dirty-draft handling must remain available; do not remove cancellation safety merely to achieve the icon layout. Cancel/Back is visibly named immediately before the primary action and retains the existing dirty-close guard.

## One action-button size

Reuse createAtlasIconButton / createSettingsIconButton and styles/atlas-ui.css. Adopt the existing standard 2rem square action target and separately sized 0.8rem glyph for Atlas action buttons, including toolbar, footer, inline plus, picker and transportation controls. Centralize tokens instead of adding per-window overrides. Icons are centered, with consistent border, padding, hover, disabled and visible keyboard-focus treatment. Do not shrink hit targets to shrink glyphs. Text zoom must remain usable; never reduce targets below 24 CSS px.

Inside native Foundry fieldset legends, the same 2rem target / 0.8rem Font Awesome glyph applies to Add Land Travel Method, Add Map Marker and Generate Region. Prefer one sufficiently scoped shared CSS selector (including the icon pseudo-element where relevant) over per-dialog inline dimensions or `!important`. Record actual computed styles at standard and 200% text zoom before declaring #406 visually resolved. [Live checklist](TEST_0_3_11_DEV_1_ISSUE_406.md).

This applies to UI action glyphs, not configurable map markers, map labels or decorative artwork. Keep units and content typography separate from action icon sizing.

## Numeric sliders and direct entry

Every bounded numeric slider has a synchronized numeric input immediately beside it and a visible unit where applicable. Use the existing shared scripts/settings-number-range.js control/model, or native Foundry range-picker if it already provides this behavior; do not build competing controls.

Use one shared width token for numeric entry across Atlas (initial design value: 5rem), with the same box sizing, height and alignment. The 5rem value is a design starting point, not an owner-specified measurement; validate legitimate longest values, negative values, decimals and text zoom before finalizing the global token. Do not introduce per-panel widths. Responsive layouts may wrap the pair as a unit; keep entry readable.

Retain min/max/step, units, nullable values, conversions and deliberately different slider-versus-number bounds. Reject invalid/nonfinite/out-of-range/step-invalid input at the existing save boundary; never silently save an earlier slider value. Updating either control synchronizes the other and any local preview without recursive event loops or new persistence. Preserve existing explicit commit boundaries for client settings and live controls. No schema migration or rounding of stored values on open.

## Forms, presets and customization

Use “Customization” consistently for Road Style and Checkpoint Marker & labels tabs. Use “Banner” consistently for user-facing checkpoint name/detail presentation, including Off / On hover / Always. Persisted field/API names need not change. Distinguish the marker itself from its banner.

After creation, preset editing displays the current preset identity and a Change preset action using the pencil convention. Reuse the checkpoint preset selection pattern for other applicable Atlas preset selectors. Keep an explicit None/inherited/default state and existing validation. Selecting an item preset does not edit the World preset. Saving current settings as a preset is a separate action with create/overwrite choices. Creation forms may retain their initial preset selector.

In Road Settings, the existing **Travel preset** field appears before **Road name** and mirrors the Map Marker current-name/visible **Change preset…** control on the same line (never a stacked value or icon-only pencil). The selected value remains staged until the Road's explicit Save; **None (Land fallback)** remains honest, and unavailable World IDs must be visibly flagged rather than displayed as None. No selector action modifies World presets or native Region Behaviors. [#411 live test](TEST_0_3_11_DEV_5_ISSUE_411.md).

Use consistent label/control alignment, row spacing, section headings and color-picker dimensions. Settings-only previews are draft-driven and do not mutate live documents. Window initial dimensions should expose ordinary controls and preview on supported desktop sizes, bounded by the viewport. Keep tabs and footer accessible, avoid horizontal scrolling, and allow a single predictable content scroll region on smaller screens. Do not promise no scrolling at every zoom/viewport, continually resize on every input, or overwrite user-resized dimensions.


**Map Marker type is not a preset-selection command.** Changing a placed marker's Type must not automatically apply any World preset, reassign the current preset ID, or reset appearance, discovery, Journal, transportation or visibility drafts. Only an explicit **Change preset** selection can apply another preset's defaults; Save/Cancel remain the commit boundary. See [issue #412 test checklist](TEST_0_3_10_DEV_1_ISSUE_412.md).

### GM language and menu scope

Use **Add Territory**, **Add Road**, **Add Map Marker** and **By Territory / All Roads / All Map Markers** in Atlas Workspace. Show display categories as **Land / Water / Air**, while preserving stored lowercase surface IDs. Use **Map Marker Presets** for World marker defaults and short, distinct menu tasks for **Transportation Presets**, **Surface Presets**, **Road Appearance**, and **Announcement Previews**. The menu copy must identify explicit GM save/application boundaries and must not imply that World presets retroactively rewrite placed markers or native Region Behaviors. Genuine in-world categories such as Security Checkpoint and all internal `checkpoint*` keys remain unchanged. [#410 live checklist](TEST_0_3_10_DEV_3_ISSUE_410.md).

## Navigation, lists and state

Center labels horizontally and vertically inside navigation buttons. Directory view controls must be visibly grouped and labeled as views/filters, with a strong selected state, keyboard support and appropriate semantics. Keep Add actions separate from filter controls.

Place row actions inline at the far right without losing nesting indentation or the disclosure hit area. Action clicks must not toggle the row disclosure. Preserve open groups, search/filter values, scroll, focus and window position through ordinary actions/rerenders. Locate must not strand the Workspace minimized or change Scene. On narrow screens wrap actions within the same item rather than overlap names.

Placed Map Marker Settings uses one persistent bottom footer outside the scrolling tab body: [Locate] [staged visibility] [Move] [Save as preset…] [separated Delete Map Marker] on the left, and [Cancel] [Save Map Marker] on the right. Locate only invokes the existing transient Atlas camera/focus callback and does not leave the editor or change its draft; new unsaved markers must disable Locate with an explanatory accessible label. The preset Save remains an independent World confirmation. [#415 live checklist](TEST_0_3_11_DEV_4_ISSUE_415.md).

Sort checkpoint display lists A–Z with locale-aware comparison and deterministic ties; never reorder the graph or stored checkpoint sequence for a visual sort. Native Region priority lists remain in priority order and retain drag/keyboard semantics.

### Explicit manual Show/Hide approval

Manual Road, Map Marker, party knowledge and Territory boundary Show/Hide actions must identify the exact item, the affected player-facing channel, and the independent permissions they **do not** change. Use native v14 `DialogV2.confirm` with a `div` content root and safe text nodes for user-authored names. **Direct** directory changes confirm before existing GM/revision-checked persistence; **staged** editor eye controls confirm a draft-only change and must never commit until Save. Cancel, Escape or X is a no-op, and repeated clicks must not duplicate writes. Automatic discovery and rendering are not manual approval flows. Display icons depict the current shown/hidden state with matching accessible state. [#409 live checklist](TEST_0_3_10_DEV_2_ISSUE_409.md).

## Ownership and player safeguards

UI reorganizations must retain the beta.8.55 banner contract: existing showRoadName remains canonical; additive banner fields use existing owners, one explicitly selected eligible native Region, no cached names or automatic nearest-territory choice. Selected details are visible to GM and players for shown checkpoints, subject to existing hidden Road/Region filtering. Do not grant Journal access, publish Region geometry, infer confidentiality from UI filtering, or introduce write-on-read. World presets never blindly copy Scene Region IDs.

Every new/modified UI PR must identify the controls audited, exceptions and reasons, and test the applicable shared standards. Runtime acceptance requires actual Foundry v14 evidence; unit tests alone are not live acceptance.

## Follow-up standards: Map Markers, directories and editors

The owner’s post-beta.8.58 annotations establish the following additional presentation direction. See [UI_STANDARDIZATION_BETA8_58_HANDOFF.md](UI_STANDARDIZATION_BETA8_58_HANDOFF.md) for numbered instructions and acceptance tests.

- Use **Map Marker** / **Map Markers** for the generic entity formerly called Checkpoint. “Point of Interest” is a possible alternative, but Map Marker is the selected recommendation because it also covers travel/service stops. Retain specific in-world category names such as Security Checkpoint, Toll Gate and Milestone. Rename user-facing labels/help/tooltips/accessible text and current user documentation; preserve internal checkpoint identifiers, schemas, flags, API names, import/export keys and historical evidence. No blind global replacement or rename migration.
- Search belongs at the right of Atlas list toolbars, with a magnifier at the input's right and an accessible label. Filters and A–Z/Z–A sort belong at the left; wrap responsively. Use shared controls and existing search timing. Audit all Atlas-owned equivalents.
- Group long selectors by meaningful domain categories and sort labels within groups. Reuse the existing Map Marker type taxonomy everywhere. Territory options use real ancestry and readable paths, with a no-continent group; never fabricate membership. Ordered enums, route order, history and Region priority are explicit exceptions to alphabetization.
- Distinguish entity names, secondary type metadata and compact counts. Expandable rows need visible chevrons; parent row actions stay aligned regardless of expansion. Use named collection sections (Settlements, Other territories, Roads, Map Markers) and indentation rather than pretending Roads are geographic peers of villages. Counts use a documented unique-ID projection.
  Group the label, optional type and read-only unique-ID counts inside the same wrapping summary identity area, before every action/shortcut. Keep the right-side controls outside that identity group. Narrow layouts wrap metadata without changing count definitions, native disclosure semantics or item focus order. See [#408 checklist](TEST_0_3_11_DEV_2_ISSUE_408.md).
- Contextual lists use bordered panels/fieldsets with title, count and adjacent plus; contents and empty state live inside the boundary.
- Settings changes names and configuration. Pencil Edit means map geometry/position changes where applicable. Undo uses a curved-back arrow; Redo uses a curved-forward arrow. Keep history draft-scoped and distinct from Reset defaults.
- Editor help has a short purpose sentence and readable gesture/key rows. Explain “unconnected end” and similar concepts in plain language; verify gestures against current code. Movement modes need a visible instruction/control dock.
  Canvas editor title bars may move only their own client-side controls; moving or resizing must not invoke map painting/point edits, mutate drafts, or commit native documents. Keep the title keyboard reachable (arrows to reposition), viewport-clamp it, and dispose input/resize listeners with the existing session. Prefer existing native ApplicationV2 for new editors; a transient DOM painter should retain its original lifecycle instead of nesting a competing application. Keep dynamic status to counts/selection/hover and put full batch-transfer warnings immediately before Stage/Save. [#407 GM test checklist](TEST_0_3_11_DEV_3_ISSUE_407.md).
- A child operation that minimizes an open Workspace must restore that same window on completion/cancel/clean close, preserving view state. Track ownership of minimization; do not resurrect user-closed windows or override manual window choices.
- Footers stay at the bottom of the application window outside the scrolling content, with stable placement across tabs. Do not fix them to the browser viewport or cover preview/content.
- Place related color swatches beside their controlling checkbox/select when practical, preserving the color when disabled. Road border swatch stays visible; changing its draft color does not turn the border on. Apply consistent spacing, accessible names and responsive wrapping.
- Dynamic Road territory banner text is exploratory, not approved persistence semantics. Obtain a reviewable design decision about anchor, overlaps and player filtering before implementation.

**Map Marker Banner information layout (#414):** Keep the existing Banner Display selector and Banner Text Color swatch in a single responsive row with separate accessible labels and tab stops, matching Road and World preset presentation. Banner Off disables subordinate controls without clearing drafted color; preview and explicit Save retain their existing ownership and validation. [v14 test matrix](TEST_0_3_11_DEV_6_ISSUE_414.md).

**World presets UI batch (#419, #421–#423):** In the Workshop Settings provide one Presets destination with links to existing GM World editors, retaining focus/context. World Road Appearance, Transportation and Surface catalog collections all use Land | Water | Air tabs (not new stored categories). Preserve independently mounted forms and active category on rerender, keyboard arrows/Home/End and visible tab focus, and do not write or clear drafts on tab switch. A category-specific plus belongs beside the Surface Presets legend; Water retains all existing subdivisions. Road Appearance keeps one Save below independently scrollable categories and must reveal invalid hidden form values rather than silently omit validation. [Batch v14 checklist](TEST_0_3_11_DEV_7_WORLD_CATALOG_BATCH.md).

**World Map Marker preset editor parity (#420):** Share the placed Map Marker compact icon chooser rather than permanently expanding a gallery. Group World Customization fields into Map Marker settings, Banner information and read-only Map preview, with matching labels, shared slider/color controls and an always-visible bottom Save. Preview only portable World preset draft inputs and generic sample text. Do **not** read Scene IDs, imply a native Region, auto-apply World defaults to placed Map Markers, or add the proposed border-enabled field before #413's validated legacy/runtime contract. [Owner v14 checklist](TEST_0_3_11_DEV_8_ISSUE_420.md).

**Contextual native Atlas tools (#418):** The Atlas Workspace Settings no longer carries an Advanced map operations disclosure. The existing **Map directory → Tools** buttons open the original Territory, Road and Map Marker management views without rewriting their GM permissions, native save/recovery boundaries, or stored state. Preserve the unique Hex/Grid Batch, valid interrupted-transfer **Resume / Roll Back**, legacy graph and marker discovery links. Never remove native recovery access merely to simplify Settings; test route parity and v14 GM/non-GM behavior. [#418 capability matrix](TEST_0_3_11_DEV_9_ISSUE_418.md).

**Map Marker border enabled (#413):** Pair a clearly labeled **Map Marker border** checkbox and **Map Marker border color** swatch on one responsive row in both placed Map Marker Settings and World preset editor, matching Road border controls. Off hides only the applicable marker artwork border and disables—but never resets—the retained color input. On restores the same saved/draft color. Legacy appearances without the flag render as before; GM/player canvas and previews must match dot, bundled Font Awesome and custom image behavior. This is an appearance attribute, not native Region geometry or player visibility. [v14 acceptance](TEST_0_3_11_DEV_10_ISSUE_413.md).

**Map Directory views (#418 correction, dev.11):** Provide only By Territory, All Roads and All Map Markers as routine navigation; don't append a duplicate Tools selector. Show read-only **native Region color** beside Territory, **resolved Road appearance color** beside Road, and **selected dot/Font Awesome/SVG/custom image** beside Map Marker. Road titles show count of explicitly attached Map Markers; Marker titles show actual configured transportation method names. No arrow/disclosure on a record with no nested Road markers or transportation methods. Preserve title/metadata before actions and accessible per-record controls. Exceptional GM native batch, interrupted transfer recovery, border analysis and legacy graph operations remain contextual and non-mutating on view. [Owner acceptance](TEST_0_3_11_DEV_11_DIRECTORY_VIEWS.md).

**Context titles and keyboard tab parity (#289 / scoped #216):** The visible Road, Map Marker, native Terrain Region and Territory Settings header identifies the last **committed** item name (not an unsaved draft). On an authorized external rename and subsequent render/update, refresh native ApplicationV2 header text via public APIs, not raw HTML insertion. Saved Map Marker windows are distinguished by Scene and stable marker IDs. On tabbed GM authoring forms prefer the shared `createSettingsCategoryTabs`; otherwise implement correct tablist/tab roles, roving tabindex, selected state, Left/Right/Home/End, restored focus and no write on tab switch. The Group transportation editor reuses existing mounted tabs rather than maintaining a second keyboard controller. [v14 checklist](TEST_0_3_11_DEV_12_EDITOR_TITLES_TABS.md).

**Multiple Map Marker Settings / Road banners (#442):** GM may open several differently named saved Map Marker Settings windows in one Scene and save them **sequentially** without reopening, provided each marker's own settings remain unchanged externally. Rebase the next Save onto the latest Scene Atlas revision only after its original target snapshot and related flags are unchanged; same-marker conflicts remain explicit, non-destructive, and retain the draft. Don't turn this into an unsafe global-revision bypass or claim atomic multi-GM edits. The hover quick-info includes only marker identity, optional elevation and Journal cue: **Road name** is controlled exclusively by the explicit Map Marker banner checkbox. [v14 acceptance](TEST_0_3_11_DEV_13_ISSUE_442.md).

**Multiwindow settings consistency (#444):** A GM may keep open settings for independent Map Markers, Roads, Territories, World Map Marker presets, Surface presets, transportation methods, and D&D5e Groups and save them **sequentially** without closing unrelated windows. Re-read the current target snapshot just before Save; if it matches the editor's initial target, merge current unrelated catalog/Scene records and write through the existing authorized owner. If the same record, Group, or mode changed, show an actionable conflict and retain the draft. Whole-world singleton Rules/Playback forms intentionally refuse stale saves rather than guessing a merge; Road appearance defaults use Land/Water/Air scope. Treat new-object creation and topology/native Region editing conservatively. Do not claim atomic multi-GM edits or auto-save on tab/preview. [GM/non-GM test](TEST_0_3_11_DEV_14_ISSUE_444.md).

**Road / Transportation settings keyboard tab parity (Milestone 01 #216, dev.15):** Road Settings now uses the existing client-only `createSettingsCategoryTabs` controller so its General, Customization, Map Markers and Terrain Regions tabs have proper `tablist` / `tab` / `tabpanel` roles, selected states and roving focus. The native Road ApplicationV2 form and mounted staged controls are unchanged. DialogV2 clones Transportation method forms; reconnect Left/Right/Home/End keyboard support in the existing post-clone tab wiring, with one focusable selected tab and hidden inactive panels. No tab click, key press, hover or form preview invokes a writer. Scope is deliberately a UI-only **subset** of broad issue #216, which stays open for other native Token/Scene editor parity. [Foundry test checklist](TEST_0_3_11_DEV_15_ISSUE_216.md).

**Token/Group accessibility (#216, dev.16):** Group Actor transportation shortcuts use the shared 2rem icon action and accessible tooltip. Each Group member's repeated fields are scoped by a native fieldset/legend naming that Actor; Token explorer assignment Save results use an accessible live status. Do not couple native Token sheet Save with Atlas's separate Scene/Actor assignment Save.

**Editor tab/action parity (#216, dev.17):** Four Map Marker Settings pages retain mounted drafts and support Left/Right/Home/End navigation with accessible tab/panel IDs. Workspace travel rules/playback tabs expose tab/panel associations without changing lazy rendering. Road Editor footer orders Locate/Undo/Redo/Cancel before its explicit final Save in keyboard order. Linked Terrain Region geometry/regenerate/delete icon actions use shared 2rem Atlas action targets with Delete marked dangerous; native Region modification protections remain unchanged.

**Multi-window native identity and status (#289/#216, dev.18):** Independent Territory Settings windows use distinct Scene/Region application IDs; native Region rename events refresh only their own visible title. Territory Settings exposes one active tabpanel with accessible tab controls and preserves the existing per-page lazy render. A new Road Editor shows the staged Road name in its native title, and the current point/draft status uses a screen-reader-readable status role. These presentation changes do not modify the Save/Cancel boundary.

**Milestone 01 exit parity (`0.3.11-dev.19`):** Territory tab highlights must match their actual `aria-selected` state. Use CSS intrinsic auto-fit for modeless-window reflow at enlarged Foundry UI scale; browser-wide @media queries alone do not account for a narrow dock. Do not override shared 2rem Atlas icon targets in Workspace collection rows. Road point authoring titles display the saved Road's name from a read-only draft state. Live GM and non-GM 200% UI-scale acceptance remains required.

**Canvas authoring surface standard (#216, 2026-11-19 dev.20):** Modeless canvas-authoring docks (Paint Territory, Road control points/new Road, linked Map Marker Road movement, and independent Map Marker relocation) use a compact frameless dark panel, a keyboard-focusable draggable/arrow-movable `Atlas · …` heading, concise purpose/status lines, a labeled two-column **Shortcuts** section with truthful gestures, and a text-labeled Cancel/Save action row. Keep mode-specific names (Road vs independent Map Marker) and do not offer a Save button where an existing map-click confirmation is the authoritative commit. Maintain accessible region naming and bounded viewport positions; painting/moving the editor header never mutates drafts or native documents. Atlas **Settings** windows remain native ApplicationV2 editors; this styling standard concerns *canvas authoring* only.

**Dev.21 correction to canvas standard:** The painter-style Road/Map Marker panel is *visually* frameless, but its Foundry v14 ApplicationV2 **must retain `window.frame:true` and `positioned:true`** for native floating placement; only the header chrome is hidden with scoped CSS. The app must never flow into or displace Foundry's settings/sidebar pane. The on-panel Shortcuts replace redundant **startup informational** toasts only; gameplay warnings/confirmations and save-result feedback remain.

### Party-owned transportation — 0.3.12-dev.1

A native D&D5e Group Actor supplies the list of members; World transportation presets supply stable profile IDs and default travel values. The Group-only editor is the **same transportation dialog entrypoint** with an explicit scope, and edits are staged until the Group's Save action. Display pooled counts as **Quantity Available**. Optional capacity, speed, upkeep, purchase price and GM note may inherit World values; distinguish explicitly entered zero from absent overrides. Do not render a second mutable World preset editor inside each Group Actor row. Later travel-type cards/Remove and unique mount `Assigned To` require their separate versioned, owner-tested changes.

**Party transportation parity, dev.2:** Display live native Group members as compact Land/Water/Air travel rows, plus Other NPCs/Needs Setup. PC travelers remain counted without an editable PC tab. Use `createAtlasIconButton` for accessible Edit and Remove/Re-enable; the latter stages an Atlas Group-only `enabled` choice, requires confirmation before exclusion and does not remove Actors from D&D5e native Group membership. The Edit action opens the exact shared Transportation General/Services(disabled)/Ownership form and its World preset selector/Quantity Available; Apply is draft-only, Group Save remains authoritative. Sea versus inland Water is intentionally NOT inferred from Actor names or legacy three-surface World presets. Assigned personal mounts (#459) are tracked as a separate gameplay eligibility contract.

### Party resource presentation — 0.3.12-dev.3

In **Land / Water / Air** lists, use `Actor name  [flex spacer]  NPC role (if relevant)  [Edit]  [Vehicle Remove]` on a single accessible header row, with concise quantity/transport summary on a second line. At narrower widths, ellipsize names before hiding controls. The NPC role selector takes the place of an Atlas-only Delete: choose a nontraveling role or edit native D&D 5e Group membership, rather than pretending to delete a native Actor. Vehicle opt-out remains a confirmed staged Group setting action.

Reuse the **same General/Services(disabled)/Ownership editor** as Map Marker for Group-only data. Show the two Party fields—World profile and Quantity Available—but do not add a second visible forest of "Customize" checkboxes. Treat user edits to an inherited speed/capacity/note/upkeep control as Group-only overrides, while untouched controls continue inheriting World values; Reset restores inherited values. Hide irrelevant World-owned crew and sale fields, and preserve existing override metadata and staged Save/cancel safety.

**0.3.12-dev.4 Party-owned profile picker:** A single native select opens with `No linked World profile`, followed by labeled `Land`, `Water`, and `Air` optgroups (when populated), with names sorted A–Z per group and no repeated `(Land)` suffix. The stored value is the World profile's stable ID. `Quantity Available` uses the shared synchronized range slider + whole-number input, minimum 1, maximum 100, step 1. Preserve the Group draft and Save/Cancel boundaries.

**0.3.12-dev.5 — Assigned To for unique mounts.** In the Party-owned transportation shared General editor, an NPC explicitly classified as **Rideable Mount** with `Quantity Available=1` may select `Assigned To` from eligible native Group travelers by Actor ID. Display `Name · Actor ID` to distinguish duplicate names; `None — shared mount` preserves shared availability. Show the assignee in the compact resource summary. Do not silently assign or clear anyone: changing a personal mount to a pool, excluded resource or nonmount requires clearing `Assigned To` explicitly before saving. Missing/removed/nontraveling assignees remain identifiable and block saves, not automatically replaced. `Assigned To` reserves a single seat in prospective Atlas method eligibility, but **is not boarding, Token movement or individual Actor ownership**. Keep GM-only staging and distinct child Apply/parent Save.


**0.3.12-dev.6 Party Transportation/Navigation feedback (#459, #457).** Party-owned Transportation uses persistent **Land | Water | Air | NPC | Need Setup** tabs with the shared accessible tab helper (Arrow/Home/End, aria relationships, one visible category, mounted draft fields). The NPC tab has Companions/Passengers, Crew, Pack Animals, Not Traveling; unconfigured NPCs remain under Need Setup, whose label displays **! (count)** when needed. A Companion/Passenger alone reveals a native **Needs seat** checkbox. Disabled/absent World-profile editing must not be suggested for nontransporting NPCs. The live Group roster, not Atlas, owns removal; do not show an Atlas trash/delete action for any Party resource. Preserve an explicit restore path for previously excluded v5/v6 resources. The contextual footer names **Transportation Presets**, offers Refresh at left, and puts an accessible floppy-disk Save action at the far right. Child dialog Apply never commits the Group World setting.

Navigation's Traveling party UI includes PC and NPC checkboxes, counts **PCs | NPCs**, and separates **seats needed** from characters accompanying the group. Zero-seat companions are still selectable. All subset selections remain previews only until a separate native Group/explorer can lawfully travel. The `Mounted (general)` method combines compatible native mount resources with assigned mount reservations, and displays an inline FYI describing that the slowest mount sets convoy speed. Do not use transient Foundry notification banners for static editing instructions or speed guidance.

### RC 3.25 — Map Marker compact editor follow-up
PO requested the in-chat navy/brass Option A appearance. The placed marker editor uses scoped design tokens, four tabs, persistent identity and Locate at the top, a named overflow for preset/delete actions, staged visibility/Move and Cancel/Save in the footer. This supersedes the earlier placed-marker-only footer arrangement; other editors keep their existing contract. The banner display is a segmented control backed by the existing draft select; shared label styles remain editable for linked Territories even if the marker banner is off. Native controls and permissions remain unchanged. Transport offer disclosure is presentation-only, collapsed initially, with existing Edit/Remove actions outside the disclosure.

## Atlas Cartography shared theme (RC 3.27)

Use the shared palette and common window/control rules in `styles/atlas-cartography.css` for Atlas-owned ApplicationV2 and DialogV2 windows. Opt in at the call site with the public `classes` option; never patch Foundry prototypes or style unrelated windows by their title. Specialized layouts remain in their own stylesheets. Text-bearing buttons must not use the fixed-size icon-only control classes. Native auto popovers provide light dismissal and Escape. Geographic Territory association, selected banner Territory label, and Atlas-generated travel terrain are independent and must be presented separately.

## 2026-12-02 — module-wide Cartography editor contract

The root [AGENTS.md](../AGENTS.md#atlas-cartography--permanent-module-wide-ui-standard-2026-12-02) records the PO-approved shared palette, editor shell, tab behavior, spacing targets, action hierarchy and accessibility/verification requirements. It supersedes conflicting historical presentation-only rules for redesigned record editors. The CSS source of truth is `styles/atlas-cartography.css`; do not copy palette values into per-editor files. Accepted Map Marker RC 3.27 is the visual baseline. Road Settings Option A (#550), including single distance metadata and independent label outline color, is approved but not yet live accepted. Apply these standards prospectively throughout Atlas without altering native authority or claiming legacy screens already conform.


### 2026-12-03 — PO live review corrections (RC 3.39)

**Menu names only** supersedes the previous show-help-under-each-menu-label rule for Road, Territory and Map Marker. Keep contextual help inside forms, accessible control names, dangerous-action confirmation dialogs and native `popover="auto"` light-dismiss and Escape.

**Module typography:** All Atlas-owned interactive editors, Workspace, exploration palette and Atlas-authored Journey presentation share the accepted Map Marker baseline: `system-ui, sans-serif`, `13px` body text and approximately `1.45` line height. Use `--atlas-ui-font` and `--atlas-ui-size` with scoped Atlas selectors. Semantic heading sizes, user-configured PIXI/map labels, Font Awesome icon faces and native Foundry/third-party applications deliberately retain their respective typography.

**Record editors:** Shared 48px identity tile, 1.35rem title, 13px metadata and named Locate; 32px hamburger, regular-weight inactive tabs with a bold selected tab and no extra Road separator, single outer content inset, persistent Map Marker-style boxed footer. Hide duplicated Road Details legend visually but preserve the accessible fieldset name. Verify narrow and 200% zoom behavior plus staged Save/Cancel, menu dismissal, keyboard/focus, player secrecy and GM permissions in live Foundry.

## Shared record appearance controls

- **Captions** use `createSettingsCaption` above the control, in sentence case with the shared muted caption tokens.
- **Checkbox cells** center the caption above a checkbox sized by `--atlas-checkbox-size`.
- **Toggles** use the full-width shared segmented choice for two to four options. Longer lists use a select.
- **Sections** use one outline. Appearance disclosure arrows follow the title, and collapsed values have their own summary line.
- **Hamburger menus** use shared menu items with aligned icon and label columns. Delete is last and uses the trash icon.
- **Save buttons** use the shared floppy-disk component and the labels Save Marker, Save Territory and Save Road.
- **Header subtitles** show the record type and one measure.
- **Appearance wording** is owned by `settings-labels.js` and `lang/en.json`. Use Icon, Choose icon, Image file, Icon size (px), Label size, Label text color, Label outline, Outline color, Banner display, Border, Border color, Border pattern, Opacity, Region color, Include in banner, Territory Type, Parent Territory, Area (unit²), Marker name and Territory. The Banner choices are Off, On hover and Always. Border patterns are Solid, Dashed and Dotted. Icon sources are Off, Inherit from Map Marker, Font Awesome Free icon and Custom Foundry image. Map Marker uses Default dot.
- **Territory icon** follows the visibility of its banner. Inherited icons also depend on Map Marker visibility. Appearance controls have no reset buttons.

## Review 15: A–Z named list ordering

Named lists and selects use `sortAtlasByLabel`, `compareAtlasLabels`, or `alphabetizeSettingsOptions` from `scripts/settings-select.js`. The shared collator reads the current Foundry language, ignores case/accents and orders numbers naturally (Road 2 before Road 10). Sort visible names only; leave stored IDs, arrays and serialized values untouched. Neutral options such as None, Unclassified and Automatic / none remain first. Group headings and entries sort separately.

Preserve **meaningful order** for category and state toggles, tabs, Walk/Fly/Swim/Burrow, Journey legs, approved travel/route path sequence, ranked Regions, drag-reordered maps, and any GM-requested Z–A directory order. The icon picker's curated original quick picks retain their original order, while the searchable catalog is A–Z. Legacy water Road Types remain grouped by water body until the separately gated Stage 2 migration.

## Handoff 32 — Terrain field presentation (PO 2026-12-21)

Terrain **create and edit** use the shared native `createSettingsFieldRow`
form-group treatment, with **caption above the full-width control**, matching
Road Settings. This supersedes the Handoff 29 caption-left Terrain exception.
Name, coverage, Road type, Map Marker, Start/End node, shape, rings, Length
and read-only edit rows all follow the same stacked form. The paired
slider/number/unit/cell equivalence stays on one control line; invalid field
messages remain below their own input, not in the footer. All other record
editor layouts are unchanged.

### Record window identity (handoffs 33–34)

All Atlas modeless record entry points must reuse their existing Scene/record or World record instance, including pending first renders. Restore a minimized window and raise it without repainting its draft or switching its tab. Use the owning record opener; the native taskbar uses the same open application. A genuinely closed record can open fresh. Terrain retains one active preview owner.

### Handoff 34 entry-point audit

Canvas Shift-right-click delegates to the Road/Map Marker shared actions (including promise/error propagation); Road directory, Map Marker directory, linked Territory/Marker settings, Road-linked Terrain Add/Edit, Workspace and World preset menus delegate to the same owning entry points. H33 registry tests cover same/different records, opening/minimized instances and close/reopen; H34 checks both canvas routes and the shared list/menu routes. Native taskbar interaction and focus are PO live checks.

### Unsaved-close policy (handoff 34)

Use `settings-close-guard.js` for the shared Save, Discard, Keep editing confirmation. Capture an effective field/draft snapshot after defaults are filled; selecting a tab, previewing or reverting a value is not an edit. A clean close does not prompt. A disabled Save is not offered; failed saves keep the editor open. Native record close, Cancel and modal dismissal route through the same guard. Explicit native gameplay/geometry confirmations are not unsaved-draft prompts.

### Read-only values (handoff 34)
Use the shared `readOnly: true` field option or `markSettingsReadOnlyValue` for
a display-only value, including a selected node. Caption remains outside the box.
32px height and 5px radius use the existing control tokens. The quieter
`--atlas-marker-panel` fill contrasts with window and editable field fills;
normal text uses `--atlas-marker-text`. Locate remains a 32px action inside
the right edge. Display values are not focus targets.

### Confirmation primary variants (review 36)

Use the shared Atlas confirmation content and native dialog adapter in
`settings-confirmation-content.js`. Preserve native callbacks, default safety
action and modal lifecycle. The secondary/cancel controls precede the primary
in DOM and visual order. The shared `atlas-editor-primary` uses gold for
create, update, connect, detach, regenerate and save; add
`atlas-editor-primary-danger` only for explicit deletion. Its shared background and
ink tokens match the gold HSL saturation/lightness and provide at least the
gold text contrast. Both variants share dimensions, shape, hover, focus and
disabled behavior. Keep technical storage identifiers out of user-facing copy.
