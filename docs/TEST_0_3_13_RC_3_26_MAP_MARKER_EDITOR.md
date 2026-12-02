# RC 3.26 — Option A presentation separation

PO authorized rebuilding the presentation during beta. This is an iteration on PR #549, not a migration or change in Scene/World/Actor authority. The original in-chat navy/brass design is the visual reference. The existing editor controls, draft snapshot, validation, native Region actions, transport pricing, permissions and Save/Cancel callbacks remain the owners of behavior.

- Dedicated stylesheet loaded after shared styles; scoped editor layout, compact formatting grids, independent field labels, accessible keyboard tabs, retained native icon picker, explicit section spacing and responsive wrapping. No runtime frontend dependency.
- Real browser fixture now catches bootstrap errors and exercises actual placed-marker DOM and computed palette, tab navigation, draft preservation, section gaps and narrow layout, in addition to existing transportation assertions. CI is required; a mock browser is not a live Foundry visual comparison.
- Follow the RC 3.25 live test checklist. Compare the four tabs to the original concept in a disposable Foundry v14 world at normal/narrow widths, including D&D5e and Foundry theme styles. Confirm no duplicated elevation, collapsed transport offers, no writes before Save, and GM/non-GM access.

The CI browser harness serves the repository over loopback HTTP and awaits the actual PASS/FAIL result through Chromium DevTools with a bounded deadline. Startup failures, uncaught exceptions and timeouts fail CI; all assertions remain required.
