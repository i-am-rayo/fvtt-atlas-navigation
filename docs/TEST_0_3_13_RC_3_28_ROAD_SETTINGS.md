# RC 3.28 — Road Settings design and Cartography standard

Status: draft verification candidate, not accepted. Source base RC 3.27 (PR #549); PO approved Option A (#550). Main and accepted baseline unchanged.

- Four native tabs; identity holds travel preset and saved native Grid distance once. No separate Authored Road distance row.
- Preview-first Appearance, independent text and text-border colors; old Road records retain black outline and are not written on read. World profiles support the same optional color.
- Header Locate and native overflow Delete, Details geometry/connection actions, named Add Map Marker/Generate Region, footer visibility/Cancel/Save and dirty status.
- Compact marker rows, generated terrain priority and other association sections; arrows and drag use existing Scene routing-order authority. Native Region geometry/Behaviors and Journal access remain unchanged.
- Save waits for persistence, prevents double submit and serializes Road Settings saves within the same GM client per Scene; cross-client CAS remains unsupported by existing Scene flag storage. Journal preflight precedes road write; partial/ambiguous writes halt retry and dependent actions, preserve draft and require inspection. No rollback guesses.
- Root AGENTS.md records permanent module-wide design system; shared palette includes identity and map preview tokens.

## PO live checklist (only after CI verification)
1. Open a Road: identity name/preset/distance once, no duplicate distance card. Switch all tabs, check width, 200% scaling, long names, keyboard focus.
2. Locate, overflow outside click/Escape, Cancel delete; geometry and Add connection follow existing guards. Visibility staged until Save.
3. Change name, line style, text color, text border; preview updates, Cancel preserves saved values, Save/reopen persists all, GM and non-GM hover/always labels render correctly. Verify old black-outline Roads and World defaults.
4. Connected marker and Region list counts/empty states, Locate/settings/delete confirmation, Region priority keyboard/drag, native edit blocks regeneration; no native geometry/Behavior/permission changes.
5. Open two different Road editors and two for the same Road; independent saves retain both, conflicting same-record saves block; child updates and tab switches preserve drafts. Invalid Journal and failed write keep editor open; inspect persisted state on ambiguous failures before retry. No dependent canvas action until verified save.
6. Verify Map Marker theme and other Atlas/native windows remain unaffected; GM/non-GM access and existing travel behavior unchanged.

Automated browser fixture is not a live Foundry screenshot. No merge/tag/release without explicit authorization.
