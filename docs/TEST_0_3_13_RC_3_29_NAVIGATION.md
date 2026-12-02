# RC 3.29 Navigation Cartography — live acceptance

Prerequisite: green CI including candidate archive verification. Install in a backed-up test World, not during a Journey. Verify Foundry v14 and module version 0.3.13-rc.3.29. Stacked on Road Settings RC 3.28, not merged.

- Open Navigation with/without explorer. Verify origin, Map Marker choices, disabled reasons, map pick and Cancel. Resize narrow and wide; footer and tabs remain readable and keyboard accessible.
- Choose a valid route; collapse/reopen destination, change method, switch tabs, verify draft/scroll/focus and assignments. Check no route, invalid seats/crew, not traveling and mixed pace. No Scene/Actor/Journal/time mutation on preview.
- Walk then repeat with hired/owned mixed transport. Review transport confirmation; Back to plan preserves allocations, no travel/fare/time writes. Check independent fare rounding and mounts, current vs future legs. Confirm explicitly.
- While moving inspect Journey, Playback and Directions. Pause/resume; test daily rest, continuous passenger rest and playback cap/lock. No repeated fare, rest or time. Check checkpoint continuation vs final completion and Journal history.
- Reload/canvas redraw during travel; verify recovery evidence and disabled travel on conflict. Recover only verified progress; review/forget requires existing GM workflow. Completed route cannot replay. Non-GM sees no private planner.
- Report screenshots of empty/selected/mixed/active/checkpoint/recovery/completed states and relevant console/Journal evidence. Report clipping or unintended native changes. Acceptance remains pending.
