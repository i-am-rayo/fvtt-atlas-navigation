# RC 3.31 — Playback and pause feedback

Draft candidate. CI and PO acceptance required.

- Playback: estimated real duration prominent; one range and numeric input; movement/rest metrics and overnight alternative; verify 0.5–30 s/h, invalid inputs, no rests, narrow window and keyboard focus.
- Paused Foundry: Travel Route prompts for World-wide unpause; Cancel leaves World and draft unchanged. Confirm unpauses via native GM API and proceeds to normal approval. Cancel journey review does not re-pause the World.
- Non-GM, stale route/Scene, blocked recovery and automatic canvas continuation must not unpause. Existing journey guards remain mandatory.
- Test GM and player clients, World time, Journal, fares, rest and native movement. No release or merge authorized.
