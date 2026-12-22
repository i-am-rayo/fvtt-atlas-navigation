# Handoff 34.2 — draft close audit

The common policy is `settings-close-guard.js`: actual starting/last-saved
values, one confirmation, Save/Discard/Keep editing, no Save when unavailable,
and no dismissal on failed persistence. For native ApplicationV2 editors the
window X is captured when dirty, and Escape and taskbar/window-menu dismissal
go through their overridden close method. Explicit Cancel goes through that
same method. A native DialogV2 editor uses the same guard and submits its
normal primary save callback **before** allowing native dismissal. Clean
dismissal has no prompt. Closing the confirmation itself means Keep editing.

| Window or modal | X | Escape | Cancel | Taskbar/window menu | Automated evidence |
|---|---|---|---|---|---|
| Road Settings | Shared X | Close | Close | Close | road-settings-window.test.mjs; settings-close-guard.test.mjs |
| Map Marker Settings, create/edit | Shared X | Close | Close | Close | checkpoint-appearance.test.mjs; settings-close-guard.test.mjs |
| Map Marker preset editor | Shared X | Close | Close | Close | checkpoint-preset-editor.test.mjs; settings-close-guard.test.mjs |
| Territory Settings | Shared X | Close | Close | Close | atlas-territory-settings.test.mjs; settings-close-guard.test.mjs |
| Territory Presets | Shared X | Close | Close | Close | settings-close-guard.test.mjs; shared close wiring |
| Road Types World appearance | Shared X | Close | Close | Close | travel-preset-settings.test.js; road-appearance-settings.test.mjs |
| Road Types add/edit modal | Shared X | Close | Close | Close | travel-preset-settings.test.js; transport-dialog.html |
| Legacy World Road Appearance (no registered launcher) | Shared X | Close | Close | Close | road-appearance-settings.test.mjs |
| Generate/Edit Terrain | Shared X | Close | Close | Close | scene-config.test.mjs; settings-close-guard.test.mjs |
| Scene Workspace: discovery radius, travel rules, journey playback | Shared X | Close | No dedicated Cancel; section navigation guarded | Close | settings-close-guard.test.mjs, navigation-transport-settings.test.mjs |
| Party Transportation assignments | Shared X | Close | Close | Close | navigation-group-transport-settings.test.mjs |
| Transportation method, all scopes | Shared X | Close | Close | Close | navigation-transport-settings.test.mjs; navigation-controller.test.mjs; transport-dialog.html |
| Crew assignment and crew policy | Shared X | Close | Close | Close | navigation-group-transport-settings.test.mjs; transport-dialog.html |
| Journal association, Road/Marker legacy rename/edit, Road/Region travel preset | Shared X | Close | Close | Close | guardedSettingsInput contract in settings-close-guard.test.mjs and transport-dialog.html |
| Map Marker Change preset / Save as World preset | Shared X | Close | Close | Close | same modal contract; checkpoint-preset-editor.test.mjs |
| Public/geographic Territory and Territory/Marker association | Shared X | Close | Close | Close | same modal contract |
| Territory name/classification and smoothing, legacy Terrain resize | Shared X | Close | Close | Close | same modal contract |
| Legacy fallback Map Marker placement metadata | Shared X | Close | Close | Close | road-canvas.test.mjs; same modal contract |
| Road drawing / point editing dock | Shared X | Canvas capture → Close | Close | Close | road-editor-dock.test.mjs; road-canvas.test.mjs; road-point-redo.test.mjs |
| Territory boundary custom dock | N/A | Shared | Shared | N/A | territory-authoring-canvas.test.mjs |

The existing Chromium transport fixture tests real DOM pointer, native
keyboard events and close dispatch with a faithful DialogV2 fixture. The
actual Foundry taskbar, window-menu and global Escape routing for **each**
native ApplicationV2/DialogV2 window still requires a live PO pass; the
automated tests prove shared close dispatch and representative window
implementations, not Foundry's internal taskbar integration. A custom
canvas dock has no native menu.

Excluded deliberately: Atlas Layers (auto-save personal presentation
preferences), Announcement Previews (read only), Map Marker/Transportation
catalog lists (each action edits a separate guarded window), Navigation
Planner/Journey (approval/recovery workflow, no record Save/Cancel draft),
map pick prompt and Terrain pick dock (no native save; transient selection
returns to the owning guarded editor), one-shot graph connect/merge/link
commands, bulk apply/delete, territory batch selection/recovery and
boundary analysis (select command parameters, then separately confirm;
not a record settings draft). Native Foundry Scene/Token configuration
sheets are not Atlas-owned windows. Canvas teardown is a forced cleanup,
not an implicit Save. Territory batch paint Stage is a transient action,
not a native Save; the close prompt omits Save for this mode.
