# Recursor MCP Server (`@playoptix/recursor-mcp`)

Model Context Protocol (MCP) server for controlling the **Recursor** desktop VJ synthesizer from AI assistants, automation scripts, and video capture pipelines.

Supports both standard `stdio` transport (default for Claude, Antigravity, Cursor) and modern Streamable HTTP (`--http`, MCP v2 transport) over `127.0.0.1`.

## How It Connects

Recursor Desktop exposes a local control bridge strictly bound to `127.0.0.1:5711` (override via `RECURSOR_CONTROL_PORT`). Launch Recursor Desktop, then connect any MCP client to this server to drive presets, crossfaders, shader parameters, before/after split wipes, HUD visibility, 1-click clip recording, display placement, and screenshots.

Download Recursor Desktop releases directly from GitHub:
https://github.com/m1llipede/recursor-releases

Official website:
https://recursor.art/

## Quick Start

```bash
git clone https://github.com/m1llipede/recursor-mcp.git
cd recursor-mcp
npm install
```

### Claude / Antigravity / Cursor (`stdio`)

Add to your MCP configuration:

```json
{
  "mcpServers": {
    "recursor-mcp": {
      "command": "node",
      "args": ["/absolute/path/to/recursor-mcp/src/index.mjs"]
    }
  }
}
```

### Streamable HTTP Mode

```bash
node src/index.mjs --http 5721
# Serves MCP endpoint at http://127.0.0.1:5721/mcp
```

## Tools

- `recursor_health`: Check whether Recursor Desktop is running and ready for commands.
- `recursor_get_state`: Read active preset, deck, crossfader, skin, HUD state, recorder state, and key parameters.
- `recursor_list_presets`: List all presets available in Recursor's dropdown.
- `recursor_load_preset`: Load any named preset cleanly.
- `recursor_randomize`: Trigger RND on Deck A, Deck B, or both decks.
- `recursor_set_params`: Set live shader and mixer parameters (zoom, rotation, feedbackDecay, rgbSplit, hueShift, contrast, saturation, brightness, glow, vhsRgbSplit, vhsBleed, bloom, and more).
- `recursor_animate_param`: Smoothly ease any numeric parameter from one value to another over `durationMs` (ideal for recorded sweeps).
- `recursor_set_crossfader`: Move the A/B crossfader between `0.0` (Deck A) and `1.0` (Deck B).
- `recursor_set_split_wipe`: Enable or disable the raw/FX split wipe and set divider position (`0.05` to `0.95`).
- `recursor_animate_split_wipe`: Smoothly wipe the raw/FX divider across the frame for demo videos.
- `recursor_set_hud`: Hide or show the full UI so clean visual output fills the window.
- `recursor_set_skin`: Switch between `hairline2`, `hairline`, and `standard`.
- `recursor_set_display`: Move Recursor to `primary` (laptop display) or another monitor index and toggle native fullscreen.
- `recursor_clip_record`: Start, stop, or inspect the built-in `16:9` or `9:16` clip recorder.
- `recursor_audio_synth`: Toggle or check the built-in generative Audio Synth.
- `recursor_freeze`: Toggle input freeze while feedback continues running.
- `recursor_screenshot`: Capture the current Recursor window as a PNG (optionally saving directly to a file path).

## Companion Agent Skill

Copy `skill/SKILL.md` into your agent skills folder as `recursor-mcp/SKILL.md` so assistants follow best practices when timing feedback loops, sweeping split wipes, and recording clean videos.

## License

MIT
