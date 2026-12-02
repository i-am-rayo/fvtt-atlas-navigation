# Navigation Cartography — Option A (issue #552)

PO approved Option A. Baseline RC 3.28 (165c55a209ba1e155073551ed9dea6f5c452fc7c), draft #551, not yet merged. Isolated stacked branch. No release/merge authorization.

## Scope and sequence
1. Shared shell/identity, consistent tab positions, readable contextual actions, destination origin state and compact default height. Preserve internal tab IDs and native controller guards.
2. Method cards, roster and pace styling, metric cards, Playback/Directions. Reuse existing data projections; no calculations, fares, approval, Token/Journal or recovery changes.
3. Remaining adaptive disclosure, checkpoint/completed tab treatment, persistent final vs next-stop identity, approval dialog layout and detailed recovery presentation require further inspection and test coverage before candidate handoff.
4. Regression coverage: unit/DOM and browser, stage transitions, permission denial, map pick cancellation, mixed assignments, playback caps, checkpoint/continuous/rest/recovery, architecture/check/manifest. GM live test separately.

This first slice deliberately does not change approved travel decisions or add a persistence state machine. No new version or installation recommendation until complete. Native UI is not yet visually verified in Foundry.
