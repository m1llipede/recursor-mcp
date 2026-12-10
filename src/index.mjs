#!/usr/bin/env node
import http from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';

const BASE_URL = (process.env.RECURSOR_CONTROL_URL || 'http://127.0.0.1:5711').replace(/\/+$/, '');

async function requestBridge(path, opts = {}) {
  const controller = new AbortController();
  const timeoutMs = opts.timeoutMs || 35000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: opts.method || 'GET',
      headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { raw: text }; }
    if (!res.ok) {
      throw new Error(data?.error || `Recursor bridge returned HTTP ${res.status}`);
    }
    return data;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`Timed out connecting to Recursor at ${BASE_URL} after ${timeoutMs}ms.`);
    }
    if (/ECONNREFUSED|fetch failed/i.test(err?.message || '')) {
      throw new Error(`Recursor Desktop is not reachable at ${BASE_URL}. Launch Recursor Desktop first and retry.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function sendCmd(action, params = {}, timeoutMs = 35000) {
  const data = await requestBridge('/cmd', {
    method: 'POST',
    body: { action, params },
    timeoutMs,
  });
  if (data && data.ok === false) {
    throw new Error(data.error || `Recursor command "${action}" failed`);
  }
  return data;
}

function jsonText(obj) {
  return { content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }] };
}

function createRecursorServer() {
  const server = new McpServer({
    name: 'recursor-mcp',
    version: '1.0.0',
  });

  server.registerTool('recursor_health', {
    description: 'Check whether Recursor Desktop is running and ready for AI automation commands.',
  }, async () => jsonText(await requestBridge('/health')));

  server.registerTool('recursor_get_state', {
    description: 'Read current Recursor preset, active deck, crossfader, skin, HUD visibility, split wipe, recorder state, and shader parameters.',
  }, async () => jsonText(await sendCmd('get_state')));

  server.registerTool('recursor_list_presets', {
    description: 'List all user and factory presets available in Recursor.',
  }, async () => jsonText(await sendCmd('list_presets')));

  server.registerTool('recursor_load_preset', {
    description: 'Load a named Recursor preset into both decks and the mixer.',
    inputSchema: {
      name: z.string().min(1).describe('Preset name from recursor_list_presets'),
    },
  }, async ({ name }) => jsonText(await sendCmd('load_preset', { name })));

  server.registerTool('recursor_randomize', {
    description: 'Randomize Deck A, Deck B, or load a random preset across both decks.',
    inputSchema: {
      deck: z.enum(['all', 'a', 'b']).optional().describe('Target deck ("all", "a", or "b")'),
    },
  }, async ({ deck }) => jsonText(await sendCmd('randomize', { deck: deck || 'all' })));

  server.registerTool('recursor_set_params', {
    description: 'Set one or more shader, feedback, transform, VHS, or color parameters on the active Recursor deck.',
    inputSchema: {
      values: z.record(z.union([z.number(), z.boolean(), z.string()])).describe('Map of parameter names to values, e.g. { zoom: 1.04, rgbSplit: 0.35 }'),
    },
  }, async ({ values }) => jsonText(await sendCmd('set_params', { values })));

  server.registerTool('recursor_animate_param', {
    description: 'Smoothly ease a numeric Recursor parameter from one value to another over durationMs for recorded video sweeps.',
    inputSchema: {
      param: z.string().min(1).describe('Numeric parameter key (e.g. zoom, rotation, feedbackDecay, rgbSplit, hueShift, glow)'),
      from: z.number().optional().describe('Optional start value (defaults to current parameter value)'),
      to: z.number().describe('Target end value'),
      durationMs: z.number().int().min(100).max(30000).optional().describe('Sweep duration in milliseconds (default 1500)'),
    },
  }, async ({ param, from, to, durationMs }) => jsonText(
    await sendCmd('animate_param', { param, from, to, durationMs }, (durationMs || 1500) + 10000),
  ));

  server.registerTool('recursor_set_crossfader', {
    description: 'Move the A/B crossfader smoothly between Deck A (0.0) and Deck B (1.0).',
    inputSchema: {
      value: z.number().min(0).max(1).describe('Crossfader position between 0 and 1'),
    },
  }, async ({ value }) => jsonText(await sendCmd('set_crossfader', { value })));

  server.registerTool('recursor_set_split_wipe', {
    description: 'Enable or disable the before/after Raw vs FX split wipe and position its divider.',
    inputSchema: {
      enabled: z.boolean().describe('True to turn split wipe on, false to turn it off'),
      ratio: z.number().min(0.05).max(0.95).optional().describe('Divider X ratio from 0.05 to 0.95'),
    },
  }, async ({ enabled, ratio }) => jsonText(await sendCmd('set_split_wipe', { enabled, ratio })));

  server.registerTool('recursor_animate_split_wipe', {
    description: 'Smoothly glide the Raw vs FX split wipe across the output window for demo videos.',
    inputSchema: {
      from: z.number().min(0.05).max(0.95).optional().describe('Starting ratio (default 0.15)'),
      to: z.number().min(0.05).max(0.95).optional().describe('Ending ratio (default 0.85)'),
      durationMs: z.number().int().min(200).max(30000).optional().describe('Sweep duration in ms (default 2000)'),
      keepOpen: z.boolean().optional().describe('Keep split wipe visible at end (default true)'),
    },
  }, async (args) => jsonText(
    await sendCmd('animate_split_wipe', args, (args.durationMs || 2000) + 10000),
  ));

  server.registerTool('recursor_set_hud', {
    description: 'Hide or show all Recursor UI panels so clean fullscreen output fills the screen.',
    inputSchema: {
      hidden: z.boolean().describe('True to hide all UI controls, false to restore UI'),
    },
  }, async ({ hidden }) => jsonText(await sendCmd('set_hud', { hidden })));

  server.registerTool('recursor_set_skin', {
    description: 'Switch Recursor visual theme between hairline2, hairline, or standard.',
    inputSchema: {
      skin: z.enum(['hairline2', 'hairline', 'standard']).describe('Skin identifier'),
    },
  }, async ({ skin }) => jsonText(await sendCmd('set_skin', { skin })));

  server.registerTool('recursor_set_display', {
    description: 'Move Recursor to the primary laptop screen ("primary") or another display index, optionally entering native fullscreen.',
    inputSchema: {
      display: z.union([z.literal('primary'), z.number().int().min(0)]).optional().describe('"primary" for main laptop screen, or zero-based display index'),
      fullscreen: z.boolean().optional().describe('True to enter native OS fullscreen on that display'),
    },
  }, async (args) => jsonText(await sendCmd('set_display', args)));

  server.registerTool('recursor_clip_record', {
    description: 'Control Recursor built-in 1-click social clip recorder (16:9 or 9:16 with optional corner tag).',
    inputSchema: {
      command: z.enum(['start', 'stop', 'status']).describe('Recorder action'),
      aspect: z.enum(['16:9', '9:16']).optional().describe('Video aspect ratio'),
      tag: z.boolean().optional().describe('Show corner credit tag'),
    },
  }, async (args) => jsonText(await sendCmd('clip_record', args)));

  server.registerTool('recursor_audio_synth', {
    description: 'Toggle or set Recursor generative Audio Synth state.',
    inputSchema: {
      enabled: z.boolean().optional().describe('Desired state; omit to toggle'),
    },
  }, async (args) => jsonText(await sendCmd('audio_synth', args)));

  server.registerTool('recursor_freeze', {
    description: 'Toggle or set input Freeze while feedback keeps evolving.',
    inputSchema: {
      enabled: z.boolean().optional().describe('Desired state; omit to toggle'),
    },
  }, async (args) => jsonText(await sendCmd('freeze', args)));

  server.registerTool('recursor_screenshot', {
    description: 'Capture a PNG screenshot of the live Recursor window, optionally saving directly to outputPath.',
    inputSchema: {
      outputPath: z.string().optional().describe('Optional file path to save the PNG on disk'),
      includeImage: z.boolean().optional().describe('Return image content block to the model (default true when outputPath is omitted)'),
    },
  }, async ({ outputPath, includeImage }) => {
    const wantImage = includeImage ?? !outputPath;
    const res = await sendCmd('screenshot', { outputPath, includeBase64: wantImage });
    const content = [{ type: 'text', text: JSON.stringify({ ok: res.ok, path: res.path, width: res.width, height: res.height }) }];
    if (wantImage && res.base64) {
      content.push({ type: 'image', data: res.base64, mimeType: 'image/png' });
    }
    return { content };
  });

  return server;
}

async function runHttp(port) {
  const srv = http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath !== '/mcp') {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    const mcp = createRecursorServer();
    res.on('close', () => {
      try { transport.close(); } catch {}
      try { mcp.close(); } catch {}
    });
    await mcp.connect(transport);
    await transport.handleRequest(req, res);
  });
  srv.listen(port, '127.0.0.1', () => {
    console.error(`[recursor-mcp] Streamable HTTP listening on http://127.0.0.1:${port}/mcp`);
  });
}

async function main() {
  const httpIdx = process.argv.indexOf('--http');
  if (httpIdx !== -1) {
    const rawPort = process.argv[httpIdx + 1];
    const port = rawPort && /^\d+$/.test(rawPort) ? parseInt(rawPort, 10) : parseInt(process.env.MCP_HTTP_PORT || '5721', 10);
    await runHttp(port);
    return;
  }
  const server = createRecursorServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[recursor-mcp] Fatal error:', err);
  process.exit(1);
});
