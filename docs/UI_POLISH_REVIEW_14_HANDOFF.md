# UI polish, fourteenth review: Road type picker, header icon spacing, transport glyph, Marker identity row

Source: PO review on 2026-12-05 of the build that implements the twelfth and thirteenth handoffs (4 annotations). The annotations were captured at about 13:54 JST, so they may show an earlier build than rc.3.85; confirm the installed build and say so in the PR. Read `styles/AGENTS.md`, `docs/ATLAS_UI_STANDARDS.md`, the twelfth and thirteenth handoffs, then this file; this file wins. Nothing here is PO accepted until verified live in Foundry.

## 1. Road identity: category toggle, filtered Road type, movement costs (annotation 1)

PO proposal: in Road Settings, Road identity becomes Name, then a **Land | Water | Air** toggle, then the Road type select filtered by that toggle, then the movement-cost sliders (Walk, Fly, Swim, Burrow), customizable for the particular Road if desired. The reviewer agrees with the structure.

**1.1 Category toggle (build now).** Standard full-width three-button toggle above the Road type select. It starts on the category of the Road's current type (Land when no type is assigned). It only filters the list.

**1.2 Filtered Road type select (build now).** Lists only the types of the chosen category, plain text options. When the GM switches category, stage the first type of that category (the catalog's first entry, or a type marked as default if the catalog has one) so the form is never in an invalid state; nothing is saved until Save, and the existing keep-or-reset-look prompt still runs when a custom look exists. The "None (Land fallback)" entry appears as the first option of Land only and is labelled "No type (uses Land)". The terrain colour dot and the cost summary stay in the line below the select. The select, its stored field (`atlasRoadPresetId` / `travelPresetId`) and its behavior are unchanged; the toggle is not stored.

**1.3 Movement costs, read-only (build now).** Below the select, a section **Movement cost** showing the type's multipliers (the same movement modes the Road type editor shows, for example Walk, Fly, Swim, Burrow) with the standard range-plus-number control, disabled, and one line under the section: "Values from {type name}. ×1.00 is normal; higher is slower." Modes the type does not set show "Native" instead of a number. Label them **Movement cost**, not speed, because the stored values are cost multipliers (higher means slower). Use the same range and number limits as the Road type editor.

**1.4 Per-Road customization (PO to confirm; do not build in this UI branch).** The reviewer's view: a per-Road override of movement costs is a data and behavior change, not a layout change. Routing, transport compatibility and generated terrain Regions read the type's values today, and a Road-level override would need a new stored field in the Scene Road record, a rule for who wins (Road override, then type), and a decision on generated Regions (which keep their own snapshots). Two cheaper alternatives already exist: edit the type for every Road that uses it, or use "Save as Road type…" (twelfth handoff Stage 2) to give one Road its own type. Recommendation: do not add a per-Road override unless the PO has a case that those two cannot cover. If the PO still wants it, handle it as a separate design spike with a tracking issue, together with Stage 2. Until then the sliders in 1.3 stay disabled, with a link "Edit Road type…" that opens the Road Types window on this type.

## 2. Header icon spacing (annotation 2)

In the header the Atlas link icon sits farther from the next icon than the other icons are from each other. In the DOM the link icon is a sibling of the name, and the other icons are inside `.atlas-record-header-icons` with nested wrapper spans.

- One flex container for all header icons, including the link icon, with one gap token for every icon. Remove the nested wrapper `span`s around each icon.
- The gap between the name and the first icon is the same token as the gap between icons, or one documented larger value, the same in all three windows.
- Add a test: the distance between consecutive icon boxes is identical across the row in all three windows.

## 3. Land transport glyph (annotation 3)

The land transport icon is a shopping cart (`fa-cart-shopping`). The PO wants something that represents land transport, not a shop.

- Replace it with a land-transport glyph from the bundled Font Awesome Free set. Preferred: a horse (mounts, carriages). Check the bundled subset and put the three best candidates (for example horse, a wagon or caravan glyph, a route glyph) next to each other in one PR screenshot at 16 px, say which one you chose and why, and keep the choice in one constant so it is easy to change.
- Water (boat) and air (plane) stay. All three must read clearly at 16 px next to each other.
- Update the tooltip and accessible name: use "Land transport" instead of the name of a single method for the category label; the tooltip body still lists the methods.

## 4. Map Marker identity: Type next to Name (annotation 4)

Move Type onto the same row as Name to save space.

- Row 1: Name and Type, two columns (Name about 60 percent, Type about 40 percent, both 32 px controls, captions above). Below 480 px width they stack.
- Row 2: Elevation (slider and number) at full width. Row 3: Discovery method toggle at full width.
- Keep the Type select's tooltip (the type is independent of the preset) and the grouped options.
- Territory identity keeps Name on its own row and Type and Parent Territory side by side, as accepted. Road identity follows item 1.

## Process

- Attach screenshots of: the Road identity section (all three categories, an unassigned Road, a Road with a custom look); the header icon row in all three windows; the three transport glyph candidates; the Map Marker identity section. Look at them before reporting. Do not mark an item done on a passing test alone. Say which screenshots you could not inspect.
- Keep stored field names and values; no writes on read; do not rewrite data until the GM saves. Never change native Region shapes, colours, Levels or Behaviors.
- Bump the version for each build.

## Tests

- The category toggle filters the Road type select, starts on the current type's category, and is not stored; switching category stages the first type of that category and nothing is written until Save.
- The Road type select writes only the existing preset field; the keep-or-reset-look prompt still appears when the Road has a custom look.
- The Movement cost section shows the type's values, disabled, with "Native" for unset modes.
- Header icon gaps are identical across the row in the three windows; no wrapper spans remain.
- The land transport icon is not a shopping cart; its tooltip lists the methods.
- Map Marker Name and Type share a row at normal width and stack when narrow.
