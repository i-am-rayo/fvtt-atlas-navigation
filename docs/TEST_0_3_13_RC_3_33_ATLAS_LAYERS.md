# RC 3.33 — Atlas Layers Option A

PO-approved design; draft implementation requires CI and live acceptance.

- GM: three mutually exclusive Road display modes, Territory filters, names, appearance disclosure, numeric opacity 0–50%, Road hover, published Territory preview and explicit reset.
- Player: only Territory filters, published names and local appearance controls; no GM modes or preview. Verify hidden/unpublished Territory data is not exposed.
- Preview is temporary and does not publish; exit restores saved preferences. Preferences are client-local, not Scene or Region writes.
- Verify keyboard radio navigation, focus, disclosure, numeric invalid input, narrow viewport and 200% scaling; reset cancellation and confirmation; rapid changes, reopen and role changes.
- Design reference: https://userpilot.com/blog/navigation-ux/; shared Atlas Cartography tokens and native controls.

No release or merge authorized.
