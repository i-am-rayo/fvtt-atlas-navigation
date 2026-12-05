# Road types, Stage 2: starter set, environment and road type, migration

Source: PO decisions on 2026-12-05. This file replaces the "Stage 2" section of `docs/UI_POLISH_REVIEW_12_HANDOFF.md` and the A–Z note about water types. Do not start it before the fifteenth handoff is implemented and the PO has verified it live. Work on its own branch created from the verified head of `ui/shared-tokens` (suggested name `feat/road-types-stage2`) with its own draft PR; this is a data change, not a layout change. Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/DATA_MODEL.md`, `docs/ARCHITECTURE.md`, the twelfth and fifteenth handoffs, then this file; this file wins. The module is unpublished: backward compatibility is a temporary migration aid and is removed in Phase B.

## Goals

- System agnostic: neutral names, costs are multipliers on the movement actions the active game system registers (Walk, Fly, Swim, Burrow in the starter set; actions the system does not register are skipped).
- Easy for a GM right away: a small number of controls, sensible defaults, no list of dozens of presets.
- Useful for transport: routing and transport compatibility keep using only the category (land, water, air) and the movement costs. Groups, variants and labels never affect routing.

## Decisions (PO)

- **Water and air** are one entity each, with one property: **Calm | Turbulent | Rough**. No river, lake, sea, ocean, canal or marsh types; the GM decides what the water is.
- **Land** has two dimensions: **Environment** (Desert, Forest, Ice, Mountain, Plains, Swamp) and **Road type** in five tiers: **Open terrain** (no path), **Natural path** (an unexplored natural way or an animal trail), **Trail** (human-made, unpaved), **Road** (official link, gravel or graded), **Paved road** (stone, city-grade).
- Defaults for a new Road: Land, Plains, Open terrain.
- 36 concrete presets are generated (30 land, 3 water, 3 air). Costs are not computed live. Routing, terrain Regions, Region association flags, the usage-blocked delete and the Road's stored preset id work unchanged.
- The PO's current data is migrated to the closest new presets, then the compatibility code is deleted.

## Phase A: schema, starter set, picker, migration tool

**A1. Schema (additive).** `corridorTravelPresets.schemaVersion` 4 adds optional fields per preset: `group` (a label, for land the Environment), `variant` (a label, for land the Road type, for water and air the property), `rank` (optional integer 0–99 that orders variants inside a group; absent means A–Z), and `appearance` (`null` or the six validated line fields, as in the twelfth handoff Stage 2). Older catalogs are normalised in memory only; nothing is written on read; strict validation rejects unknown fields; export and import carry the new fields. Update `docs/DATA_MODEL.md` and `docs/ARCHITECTURE.md`. Presets without `group` and `variant` are shown under the group "Other" with their own name as the variant.

**A2. Starter set generator.** One generator builds the 36 presets from two small tables, so the numbers live in one place and are easy to change.

- Ids and names: land `land-{environment}-{tier}` named "{Environment} — {Road type}" (for example "Forest — Trail"); water `water-calm|turbulent|rough` named "Calm Water", "Turbulent Water", "Rough Water"; air `air-calm|turbulent|rough` named "Calm Air", "Turbulent Air", "Rough Air". Names are unique inside each category.
- Land Walk cost = 1 + environment penalty × (1 − tier improvement), rounded to the 0.25 control step. Environment penalty: Plains 0, Forest 0.50, Ice 0.50, Desert 0.75, Mountain 0.75, Swamp 1.00. Tier improvement: Open terrain 0, Natural path 0.25, Trail 0.50, Road 0.75, Paved road 1.00. Resulting Walk costs: Plains all ×1.00; Forest 1.50, 1.50, 1.25, 1.25, 1.00; Desert and Mountain 1.75, 1.50, 1.50, 1.25, 1.00; Ice 1.50, 1.50, 1.25, 1.25, 1.00; Swamp 2.00, 1.75, 1.50, 1.25, 1.00 (Open terrain to Paved road). These are starting values the GM can edit.
- Other land actions: Fly ×1.00; Swim keeps the existing land value in `travel-preset-model.js`; Burrow follows the environment penalty (the existing land presets show the pattern: read them and keep values consistent). State what you chose in the PR.
- Water and air costs: Calm is neutral (×1.00 on every action); Turbulent and Rough reuse the condition modifiers the code already applies to water (`addMissingRecommendedWaterPresets`); read them and say so in the PR. If none exist for air, use the same deltas.
- Colours (terrain Region colour): land hue by environment, using the existing values (Plains `#8CAB65`, Forest `#4F9068`, Desert `#D5B66A`, Mountain `#8E8880`, Ice `#9BCADC`, Swamp `#77634E`), lightness factor by tier (Open terrain ×1.12, Natural path ×1.06, Trail ×1.00, Road ×0.94, Paved road ×0.88); water base `#4B9FBF` and air base `#869AC8` with the existing condition factors (Calm ×1.12, Turbulent ×0.94, Rough ×0.76).
- New Worlds are seeded with only these 36 presets. The 39 old built-ins are no longer seeded.

**A3. Pickers.**
- Road Settings, Movement cost section: Land shows an **Environment** select (A–Z) and a **Road type** select (tier order by `rank`); Water and Air show the **Calm | Turbulent | Rough** toggle (severity order). The category toggle, the colour dot, the 2×2 cost grid, the hint and the "Edit {type} for all Roads…" button stay as in the fifteenth handoff. The environment and the toggles are not stored separately: they select a preset id, which is what the Road stores.
- Presets in other groups (custom ones): the Environment select lists their group labels too (A–Z; "Other" last); a group with a single entry shows that entry as the Road type.
- Header Road type icon tooltip: "Road type: {Environment} · {Road type} · Land" or "Road type: {Property} · Water".
- Road Types window: Land tab lists types under plain, non-collapsible group headings (Environment, A–Z; tiers by rank); Water and Air tabs list the three properties. The type editor gets **Travel**, **Map look** (inherit the category default or custom) and **Classification** (Group and Variant, free text with suggestions from existing values, and Rank).
- Sorting follows the shared helper (fifteenth handoff item 3), with the meaningful-order exceptions: tiers and conditions by rank or severity.

**A4. Type-specific map look.** As in the twelfth handoff Stage 2: optional per-type `appearance`; resolution order Road override, type look, category default, Land; menu item **Save as Road type…** on Road; confirmation when an edit affects N roads. Terrain colour and line colour stay independent.

**A5. Migration tool (explicit GM action, never automatic).** A banner in the Road Types window, shown only to GMs when old built-in presets exist, with a **Migrate old road types…** button. It opens a dialog:

1. Preview table: old type, new type, number of Roads, Regions and other references per old type, across all Scenes (count only; Scenes the GM cannot read are listed as skipped).
2. A **Download backup** button that exports the affected World catalog and the affected Scene road records and Region association flags to a JSON file. Apply is disabled until the backup was downloaded or the GM ticks "I do not need a backup".
3. **Apply**: writes the new catalog, rewrites the stored preset id on Roads and on Atlas Region association flags, reports counts, and is idempotent (running again changes nothing). Native Region shapes, colours, Levels and Behaviors are never written. Unmapped (custom) presets are kept and listed; the GM may map each to a new type or keep it.
4. After apply, old built-in presets with zero remaining references are removed from the catalog through the existing usage-checked delete; any that are still referenced stay and are listed.

Mapping (old preset to new preset):

| Old | New |
|---|---|
| Stone Road | Plains — Paved road |
| Gravel Road | Plains — Road |
| Dirt Road | Plains — Trail |
| Forest Trail | Forest — Trail |
| Muddy Trail | Swamp — Trail |
| Grassland | Plains — Open terrain |
| Desert Dunes | Desert — Open terrain |
| Beach Sand | Desert — Open terrain |
| Rocky Scree | Mountain — Open terrain |
| Snowfield | Ice — Open terrain |
| Ice | Ice — Open terrain |
| Clear Skies | Calm Air |
| Turbulent Air | Turbulent Air |
| Calm Waters | Calm Water |
| Rough Seas | Rough Water |
| any water body (River, Lake, Sea, Ocean, Canal, Marsh / Swamp), base or Calm | Calm Water |
| any water body, Turbulent | Turbulent Water |
| any water body, Rough | Rough Water |

The dialog shows where the new cost differs from the old one (for example Beach Sand: Walk ×1.25 becomes ×1.75) so the GM sees what will change.

**Inventory before building.** Find every place that stores or reads a travel preset id and handle each in the migration or say why not: Scene road records (Scene Atlas flag), Region association flags (`travelPreset`), native Behavior provenance snapshots (never rewritten; reading must tolerate an unknown id by showing the recorded name and values), Journey and transport records, route legs, saved or exported data, and tests and fixtures. List them in the PR.

## Phase B: remove the compatibility (after the PO confirms the migration)

Only after the PO has run the migration on the real data and says so, in a separate commit group:
- Delete the migration tool, the old built-in definitions, the old-id color and cost tables and the old "add recommended" helpers.
- Keep the tolerant read of an unknown preset id (provenance, imported data): it shows the recorded name and values and never crashes.
- Update docs and tests.

## Process

- Attach screenshots of: Road Settings for Land (several environments and tiers), Water and Air; the Road Types window (all tabs, group headings); the type editor; the migration dialog with the preview table and the result; the banner. Say which you could not inspect. Do not mark the migration done on tests alone: the PO runs it on real data from the backup.
- Keep stored field names; no writes on read; never change native Region shapes, colours, Levels or Behaviors.
- Bump the version for each build.

## Tests

- Schema v4 normalises older catalogs in memory, writes nothing on read, rejects unknown fields, round-trips export and import.
- The generator produces exactly 36 unique ids and names with the costs and colours above; new Worlds are seeded with them; a Road created in a new World defaults to Plains, Open terrain.
- The pickers map Environment and Road type, or the property toggle, to the stored preset id; custom groups appear; ordering follows rank and severity; everything else uses the shared A–Z helper.
- Migration: every old built-in maps as in the table; Roads, Region association flags and counts match the preview; idempotent; backup file restores the previous state; native Region data and Behaviors are byte-for-byte unchanged; unmapped presets survive.
- Routing and transport compatibility results are identical before and after migration for the same Roads (category and costs aside from the intended cost changes shown in the preview).
- Phase B: no reference to the old built-in ids remains; unknown ids are read tolerantly.
