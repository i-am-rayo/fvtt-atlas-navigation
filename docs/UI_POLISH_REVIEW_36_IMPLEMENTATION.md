# Review 36 implementation and acceptance evidence

## Group 1 — modeless window sizing

Navigation previously requested 900×480 px and both map and marker selection
unconditionally expanded a short window to 900 px (or viewport minus 90).
Its native ApplicationV2 now uses width 900 and height "auto" with a shared
96 px viewport inset. There is no explicit forced resize on selection or
rerender. The actual native user resize remains the authority for session
position/size. The navigation shell separates the content scroll from its
identity, tabs and footer. The map destination instruction prompt also uses
auto height instead of its 150 px fixed frame.

The existing Chromium transport job mounts the actual Navigation stage
renderers in a Foundry-shaped flex frame at 1920×1080 and measures the old
480 px configuration, unconstrained content, new initial size, scroll region,
footer and a 600 px manual height across rerender. It is not a licensed
Foundry runtime; native resizing, docking and scaling remain PO checks.

Modeless window source audit (fixed sizes are existing defaults at a normal
viewport; content varies by record and catalog):

| Window | Current width × initial height | Main content access / disposition |
| --- | --- | --- |
| Navigation | 900 × auto | Changed; scroll body only |
| Destination map prompt | 330 × auto | Changed; no clipped fixed 150 px instruction |
| Atlas Layers | 460 × 640 | Existing dedicated scroll body and footer |
| Road / Map Marker / Territory Settings | 630 × 720 | Shared record window, scroll body and persistent footer |
| Generate/Edit Terrain | 630 × 720 | Shared record size; scroll form body |
| Scene Workspace | 1040 × 720 | Existing viewport-clamped constructor and directory scroll host |
| Road Types catalog | 690 × 630 | Existing category scroll host |
| Road Appearance (legacy) | 560 × 670 | Category scroll host; no current launcher |
| Map Marker Presets | 740 × 650 | Existing scrolling catalog |
| Map Marker Preset editor | 720 × 740 | Existing clamped constructor and scroll panels |
| Territory Presets | 600 × 680 | Existing scrolling body and Save outside |
| Transportation Presets | 810 × 690 | Existing category scroll host |
| Party Transportation | 790 × 700 | Existing scrolling tab body |
| Announcement Previews | 540 × 610 | Preview list; native window content scroll |
| Road, Marker and Terrain canvas editor dock | 360 × auto | Existing native position/height, not a settings window |

The audit distinguishes intentional scroll from actual clipping. Existing
record/browser fixtures remain in force. Dialog confirmations are addressed
separately in groups 3–4. No stored state or Journey writes changed.


Chromium CI run 51718578515 (rc.4.1), CSS pixels at 1920×1080:

| Navigation state | Old window | Unconstrained height | New height | Body content |
| --- | ---: | ---: | ---: | ---: |
| Empty | 900×480 | 414.45 | 414.45 | 219 |
| Route | 900×480 | 1226.31 | 984 | 1030 |
| Moving | 900×480 | 938.25 | 938.25 | 742 |
| Rest choice | 900×480 | 1081.11 | 984 | 885 |
| Checkpoint | 900×480 | 532.28 | 532.28 | 315 |
| Completed, five legs | 900×480 | 870.59 | 870.59 | 719 |

All six footers stayed visible; the manually set 600 px height survived
each rerender. Other measured renderer heights (default/natural):
map prompt 150/157.31 (fixed), Layers 640/924.53, Marker Presets
650/2633.55, Territory Presets 680/5132.25, Road Types 630/2054.28,
Road Appearance 670/1006.63, Transportation Presets 690/1764, Party
Transportation 700/523.09. Catalog overflow is already scrollable.

## Group 2 — validation

The Terrain Road type select shares a grid with the colour swatch; the
message was auto-placed in the narrow swatch column. Save eligibility and
live preview separately emitted less specific versions of the same warning.
The field is now the single source of the required-type message, reused
by eligibility and preview; the existing preview deduplication suppresses
the identical footer message. The missing swatch no longer reserves a
select column.

| Inline validation site | Disposition |
| --- | --- |
| Terrain Road type | Full grid row; one warning |
| Number/range inputs (including Terrain width, movement costs and map appearance) | Replace absolute overlay and bottom margin with in-flow full-width wrapped row |
| Settings required/colour inputs | Shared message spans grids; wraps in control pair |
| Terrain name, preview, cost and node notices | Existing block or stacked control; shared wrap protection |
| Linked Journal | Its existing resolved caption is outside the input pair; preserve semantics |
| Road Types catalog error | Existing separate block |
