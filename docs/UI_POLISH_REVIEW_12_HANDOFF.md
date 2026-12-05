# UI polish, twelfth review: Road types (merging Surface Presets and Road Appearance)

Source: PO decision on 2026-12-05. Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, the eleventh handoff, then this file. Stage 1 is built together with the eleventh handoff item 7. Stage 2 is a separate, later change on its own branch after Stage 1 is verified live. Nothing here is PO accepted until verified live in Foundry.

## Why

The module has two World catalogs that GMs see as one idea ("what kind of road is this"):

| | Surface preset (menu "Surface Presets") | Road appearance (menu "Road Appearance") |
|---|---|---|
| Stored | World `corridorTravelPresets` (v3); each Road stores `travelPresetId` | World `roadAppearanceDefaults` (v2): Land, Water and Air profiles |
| Holds | name, category (land, water, air), terrain Region colour, movement-cost multipliers | line colour, width, opacity, pattern, label visibility, label text colour |
| Used for | travel and routing, transport compatibility, terrain Regions | how the road line and name are drawn on the map |
| Resolution | the Road's preset | the preset's category picks the profile; unassigned is Land; a per-Road Scene override wins |

Problems: a Dirt Road and a Stone Road look the same on the map (same category profile) unless every road is overridden; two windows with the same Land / Water / Air tabs and no explanation; the Road settings Details tab shows neither.

**PO decisions:** merge them into **Road types**. The line colour and the terrain Region colour stay independent on purpose: the line colour is for colour-coding roads on the map view, the terrain colour belongs to the terrain view and what kind of road it is. No "match terrain colour" option.

## Model

A **Road type** has two parts:

1. **Travel**: category, movement costs, terrain Region colour (today's surface preset, unchanged).
2. **Map look**: line colour, width, opacity, pattern, label visibility, label text colour. Inherits the category default unless the type has its own look (Stage 2).

Resolution order, strongest first: this Road's own override, the Road type's look (Stage 2), the category default, Land.

Unchanged rules: no native Region shape, colour, Level or Behavior is ever changed by editing or assigning a Road type; presets are shared within the World; stable preset IDs; deleting a type in use is blocked; no writes on read.

## Stage 1: one window, one picker (no stored data changes)

**1.1 One World window "Road Types".** Replace the two World menu entries (and the two shortcuts in `atlas-scene-workspace.js`: "Surface Presets" and "Road Appearance") with one entry, **Road Types**. Keep the two stored catalogs and their registrations as they are.

- Land | Water | Air standard toggle.
- Top section per category: **Default look** (the existing category profile, using the same controls as the Road Appearance tab: line pattern toggle, width, opacity, colour, label visibility, label text colour).
- Below it, **Road types** in that category: a list with the terrain colour dot, name, cost summary, **Edit** and **Delete**, and an Add button. The existing preset editor, validation, cost handling and usage-preflight on delete are reused as they are. A row also says "Look: Land default".
- Fix the layout problems in the two old windows: one section level (no "Land Road Overlay" section containing a "Road settings" section), one short sentence per section instead of the long upper-case paragraphs, shared section, caption, toggle and button styles, one Save button using the standard `{icon} Save` wording, and the status component from the tenth handoff.
- Save behavior: saving writes each catalog through its existing writer. Multiwindow save rules (#444) keep applying.

**1.2 Road Settings, Road identity.** Under Name, add **Road type**: the select bound to the stored `travelPresetId` (the hidden `atlasRoadPresetId` select is unhidden; no second field). Options grouped Land, Water, Air, each with the terrain colour dot.

- Under the select, a read-only line: category and cost summary (for example "Land · walk ×1.25, fly ×1.00, swim ×3.00"), and for GMs a link **Edit Road types…** that opens the World window on that type.
- Changing the type does what "Change preset…" does today (read the code and say in the PR what it does). If the Road has its own appearance override, ask once: **Keep my custom look** or **Reset to the new type's look**. Native Regions and Behaviors are not touched.

**1.3 Road menu.** Remove "Change preset…" from the Road hamburger menu: the Road type select replaces it. The Map Marker and Territory menus keep Change preset… and Save as preset…. ("Save as Road type…" comes in Stage 2.)

**1.4 Road Settings, Appearance tab.** At the top, one line shows where the look comes from: "Look: Land default" or "Look: customized for this Road", with a **Reset to default look** button (the existing reset). No other change to the accepted Appearance tab.

**1.5 Wording.** "Surface preset" and "Travel preset" disappear from labels, titles and tooltips; use **Road type**. Menu and window title: "Road Types".

## Stage 2: type-specific look (separate branch, after Stage 1 is verified)

- Additive schema: `corridorTravelPresets.schemaVersion` 4 adds an optional `appearance` per preset: `null` (inherit the category default) or the same six validated fields as the category profile. v1 to v3 catalogs are normalised in memory only; nothing is written on read; strict validation rejects unknown fields; export and import carry it. Update `docs/DATA_MODEL.md` and `docs/ARCHITECTURE.md`.
- Road type editor gets two sections: **Travel** and **Map look** (toggle "Use Land default look | Custom look", then the standard appearance controls).
- The resolution order above applies in the canvas renderer; per-Road Scene v7 overrides stay valid and win.
- Road menu gets **Save as Road type…**: creates a new type from the Road's current look and its current type's travel values, with the standard name dialog.
- Appearance tab line becomes "Look: from {type name}" and Reset restores that look.
- A confirmation before saving an edit to a type's look that is used by N roads: "This changes the look of N roads." with the Roads not overridden only.
- Open a tracking issue for Stage 2 when Stage 1 merges.

## Process

- Attach Chromium baseline screenshots of the Road Types window (all three categories), Road Settings Details and Appearance tabs with an inherited look and with a customized look, and the type-change prompt. Look at them before reporting. Do not mark an item done on a passing test alone.
- Keep stored field names and values; do not rewrite data until the GM saves.
- Bump the version for each build.

## Tests (Stage 1)

- One Road Types entry replaces the two old entries and the two workspace shortcuts; the word "Surface preset" does not appear in the UI.
- The window reads and writes the two existing catalogs; saving writes the same stored shapes as before; opening writes nothing.
- The Road type select writes `travelPresetId` only; changing type with an override shows the prompt; native Regions and Behaviors are unchanged.
- The Road menu has no Change preset…; Marker and Territory menus still have it.
- Appearance tab shows the source line and Reset restores the default look.
- Layout: single section level, shared components, no long upper-case paragraphs.
