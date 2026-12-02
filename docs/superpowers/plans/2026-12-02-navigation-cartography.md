# Navigation Cartography — Option A (issue #552)

PO approved Option A. Baseline RC 3.28 (165c55a209ba1e155073551ed9dea6f5c452fc7c), draft #551, not yet merged. Isolated stacked branch. No release/merge authorization.

## Scope and sequence
1. Shared shell/identity, consistent tab positions, readable contextual actions, destination origin state and compact default height. Preserve internal tab IDs and native controller guards.
2. Method cards, roster and pace styling, metric cards, Playback/Directions. Reuse existing data projections; no calculations, fares, approval, Token/Journal or recovery changes.
3. Remaining adaptive disclosure, checkpoint/completed tab treatment, persistent final vs next-stop identity, approval dialog layout and detailed recovery presentation require further inspection and test coverage before candidate handoff.
4. Regression coverage: unit/DOM and browser, stage transitions, permission denial, map pick cancellation, mixed assignments, playback caps, checkpoint/continuous/rest/recovery, architecture/check/manifest. GM live test separately.

This first slice deliberately does not change approved travel decisions or add a persistence state machine. No new version or installation recommendation until complete. Native UI is not yet visually verified in Foundry.

## RC 3.29 continuation

Destination disclosure keeps route context visible, retains open state and focus, and does not hide blockers. Stable tabs at checkpoint/completion/native recovery, approved current-leg method/convoy display, recovery evidence card, scoped approval styling and Navigation DOM browser regression are implemented. Straight walking can start directly; Travel Route has a review suffix only where existing transport approval applies. No gameplay authority or confirmation semantics changed. Version and branch URLs are aligned; acceptance pending CI and live testing. Further polish (persistent original A and final B across all tabs, all-leg editing redesign and additional adaptive summaries) remains open, not claimed complete.
