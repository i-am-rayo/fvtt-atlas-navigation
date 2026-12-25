# Road types, twentieth review: Terrain, editable costs, shared controls

Source: PO live test on 2026-12-06 of the build from handoffs 18 and 19 (9 annotations plus PO decisions). Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, `docs/UI_POLISH_REVIEW_19_HANDOFF.md`, then this file; this file wins. Work on `feat/road-types-stage2` (draft PR #558). Nothing here is PO accepted until verified live. Break points on roads are NOT in this round (see handoff 21).

Commit groups, in this order; CI must pass between groups: A (items 1 to 3), B (item 4), C (items 5 and 6, inventory first).

## 1. Road type editor layout (annotation 9)

Undo the side-by-side row from handoff 19. Stack the fields, each at full width, in this order: Environment select; its custom text box (when Custom... is chosen); Road type select on its own row; its custom text box with **Place after** to the right of it (when Custom... is chosen); Name shown. Placeholders stay "Enter environment name" and "Enter road type name".

Also: cost number boxes always show two decimals (1.00, 1.75, 3.00); when Environment or Road type is incomplete, Name shown shows nothing (empty), and the existing inline message stays.

## 2. Header icons (annotations 2 and 3)

All record header icons (Road settings, Map Marker identity, Territory header and every other user of the shared header-icon component) use one shared, borderless, transparent style with hover and focus-visible states. The Map Marker icon button currently shows Foundry's default button border; fix this in the shared component, not per icon.

The player-visibility eye (eye / eye-slash) becomes a toggle button with a tooltip and aria-pressed ("Visible to players" / "Hidden from players"). Find where player visibility is edited today and reuse that exact path: the existing confirmation (`confirmAtlasVisibilityChange`), the same save or staging behavior and the same permissions (GM only; read-only icon for others). Do not add a second write path. The icon and any existing visibility control stay in sync.

## 3. Standard "+" add button (annotations 4 and 5)

Create one shared icon-only add button (32 px, plus glyph, tooltip and aria-label with the specific action, for example "Add Map Marker"). Replace the text add buttons in settings sections: Map Markers, Terrain (formerly Associated Regions), Road Types Add, and every other add in settings that lists records. Empty lists show a one-line hint ("No Map Markers yet. Use + to add one."). List every button you changed in the PR and every add you deliberately left alone, with the reason.

## 4. Terrain generation (annotations 6 to 8, PO decisions)

Wording:
- "Region" becomes **Terrain** in Atlas wording for these travel-cost areas: the section "Terrain (N)" in Road Settings, the + tooltip "Add terrain", the dialog title, buttons and messages. The review step still states it creates a native Foundry Region. "Territory" is NOT used (it means geography in Atlas).
- "Region shape" becomes **Terrain coverage** with the options **Around Map Marker** and **Along road** (replaces "Area around one Map Marker" and "Path between two Map Markers").
- Around Map Marker: width label "Radius (grid cells)". Along road: "Reach each side (grid cells)" with the hint "Terrain extends this far on both sides of the road." Along road still uses the existing From and To Map Marker selects in this round.

Costs:
- Remove the checkbox "Apply movement costs in Foundry (optional)". Creating terrain always creates one native Modify Movement Cost Behavior, and the review dialog says so.
- Add a **Road type** select (for the matching category) and the shared editable movement cost grid (same component as the Road type editor, two-decimal values, no Override checkbox). It starts from the chosen type's costs; the GM may change any action. The Behavior and the saved cost snapshot use the values shown.
- Allow costs for Around Map Marker too: lift the corridor-only restriction in `saveGeneratedNativeRegion`, `applyGeneratedRegionMovementCost` and related checks, keeping every other safety check.
- If every value is x1.00, create no Behavior and say so in the review dialog.
- "Refresh cost from type" (`updateGeneratedRegionMovementCost`) must not silently overwrite custom values: detect a snapshot that differs from its type and make the confirmation say so.
- Check how Foundry v14 combines overlapping Modify Movement Cost Behaviors and how Atlas's terrain priority order treats a marker terrain on top of a road terrain; report what you found and add one hint line in the dialog if overlap changes the result.
- Remove dead legacy single-action cost code only if nothing reachable still uses it; otherwise list it.
- Never change an existing Region's shape, colour, Levels or Behaviors.

## 5. Editable costs on a Road (annotation 1) - inventory first

The Road Details Movement cost grid becomes editable for every Road, whatever its type: the same shared grid, two decimals. Edits count toward Atlas journey cost on that Road.

This needs a new stored Road field (for example `movementCostOverrides`, a map from action to cost, only for actions that differ from the type). Before coding, write `docs/ROAD_COST_OVERRIDE_INVENTORY.md` (a few pages): the Atlas data version and validators that must change, where Road costs are read for journeys, previews and summaries, how tolerant read and "no writes on read" will hold, and what an older module version does with the new field. Commit the inventory, then implement.

Behavior:
- A Road with overrides shows a small "Custom costs" marker and a **Reset to type** action; the hint line reads "Values from {type name}; edited actions are custom."
- Changing a Road's Road type while it has custom costs asks first ("Changing the type resets this Road's custom costs.") with Change and Cancel. Without custom costs nothing is asked. Changing category, type or environment still never changes Road appearance.
- Unknown overrides (for example an action the system no longer provides) are kept but ignored.

## 6. Editing a Road type's costs (PO decision)

When the GM saves a Road type whose costs changed, confirm first: "N Roads in this World use this type. Saving changes their travel costs." with Save and Cancel (N counts every readable Scene; say "at least N" when some Scenes cannot be read). There is no "only new Roads" option: a global Road type change applies to all Roads that use it. Roads with their own custom costs keep those custom values; say how many such Roads there are. The confirmation adds: "Existing terrain Regions and their Behaviors are not changed." Saving an editor with unchanged costs asks nothing.

## Process

Screenshots to attach and inspect: Road type editor stacked (Custom open for both fields); Road Settings header with all icons, including the eye toggle in both states; a settings list with the + button and an empty list hint; Road Types window with +; Terrain dialog for Around Map Marker and for Along road (with Road type select and cost grid, one value edited); Road Details with custom costs and the Reset to type action; the Road type change confirmation; the Road type cost-change confirmation (N Roads). Say which you could not inspect.

Keep stored field names (new Road field aside); no writes on read; no new `!important`, no inline layout styles; bump the version for each build. The PO verifies live: Save of every dialog; the eye toggle; creating terrain with edited costs and checking the native Behavior in Foundry; Road costs reaching journey costs.

## Tests

- Editor field order and stacking; two-decimal values; empty Name shown.
- Header icons share one borderless style; the eye toggle uses the existing visibility confirmation and permissions.
- The shared add button, its labels and the empty hints.
- Terrain wording and coverage options; no "Territory" or "Region shape" text; the checkbox is gone; the Behavior is always created; all x1.00 creates none; Around Map Marker accepts costs; edited costs reach the Behavior and the snapshot; refresh does not overwrite custom values silently.
- Road overrides: validators, round trip, tolerant read without write, journey cost uses overrides, reset, type change confirmation, unknown actions ignored.
- Road type cost change confirmation with the right N and the custom-cost count; no prompt when costs are unchanged.
