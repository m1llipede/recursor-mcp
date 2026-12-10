---
name: recursor-mcp
description: Control Recursor Desktop live via MCP (presets, parameter sweeps, A/B crossfader, raw/FX split wipe, Hairline 2 HUD toggle, 1-click clip recording, display routing, and PNG capture).
---

# Recursor MCP Automation Skill

Use the `recursor-mcp` tools to automate Recursor Desktop (`127.0.0.1:5711`) for live show cueing, preset tours, and marketing or social video recording.

## Workflow

1. **Check connection first**:
   - Call `recursor_health` before sending scene commands. If `ready` is false, launch Recursor Desktop and wait a few seconds.
2. **Pin to the target monitor before recording**:
   - Call `recursor_set_display` with `{ display: "primary", fullscreen: true }` when recording on the primary laptop screen.
   - Call `recursor_set_skin` with `{ skin: "hairline2" }` when matching official Hairline 2 marketing visuals.
3. **Allow feedback loops to bloom after preset switches**:
   - After `recursor_load_preset`, wait roughly 1.5 to 2.5 seconds before capturing screenshots or starting a recording so recursive trails fill the buffer.
4. **Recording clean demos and reels**:
   - **Full UI tour**: Leave HUD visible (`recursor_set_hud({ hidden: false })`), load preset, wait 2 seconds, then sweep a hero control with `recursor_animate_param` or perform a live before/after wipe with `recursor_animate_split_wipe`.
   - **Clean visual output**: Hide UI with `recursor_set_hud({ hidden: true })` before calling `recursor_screenshot`, or trigger `recursor_clip_record({ command: "start", aspect: "16:9" })` (or `"9:16"` for Shorts/Reels) and finish with `recursor_clip_record({ command: "stop" })`.
5. **Cleanup**:
   - Always restore HUD (`recursor_set_hud({ hidden: false })`) and disable temporary split wipes when done so the workstation is ready for manual play.
