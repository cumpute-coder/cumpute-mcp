import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { createInterface } from 'node:readline';

export const SERVER_INFO = {
  name: 'cumpute-mcp',
  version: '1.0.0',
};

const DEFAULT_API_BASE = 'https://cumpute.xyz';

function mimeForPath(filePath) {
  const ext = extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

export function resolveImageInput(role, value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) throw new Error(`Empty image input for role "${role}"`);
  if (trimmed.startsWith('data:image/')) {
    return { role, dataUri: trimmed };
  }
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return { role, url: trimmed };
  }
  const bytes = readFileSync(trimmed);
  const mime = mimeForPath(trimmed);
  return { role, dataUri: `data:${mime};base64,${bytes.toString('base64')}` };
}

export const TOOLS = [
  {
    name: 'cumpute_quote',
    description:
      'Get an exact free USD_MICRO price quote from Cumpute before generating a 736p HD video with native synced audio ($0.04/s retail, $0.0267/s bulk).',
    inputSchema: {
      type: 'object',
      properties: {
        duration: { type: 'integer', enum: [3, 5, 7, 10], default: 3 },
        mode: { type: 'string', enum: ['text2va', 'ref2va', 'fl2va'], default: 'text2va' },
      },
    },
  },
  {
    name: 'cumpute_generate_video',
    description:
      'Generate an unfiltered 736p HD AI video with native synchronized audio via Cumpute (H3 Turbo Spicy, $0.04/s retail / $0.0267/s bulk; 6 free 3s clips with Telegram API key). Supports text2va (T2V), ref2va (1-3 refs), and fl2va (first/last frame).',
    inputSchema: {
      type: 'object',
      required: ['prompt'],
      properties: {
        prompt: { type: 'string', description: 'Video and native synced audio prompt (max 12,000 chars).' },
        mode: {
          type: 'string',
          enum: ['text2va', 'ref2va', 'fl2va'],
          default: 'text2va',
          description: 'text2va (T2V), ref2va (I2V & 1-3 ref consistency), or fl2va (first/last-frame transition).',
        },
        duration: { type: 'integer', enum: [3, 5, 7, 10], default: 3 },
        orientation: { type: 'string', enum: ['portrait', 'landscape'], default: 'portrait' },
        referenceImages: {
          type: 'array',
          items: { type: 'string' },
          maxItems: 3,
          description: 'Up to 3 local file paths, HTTPS URLs, or data:image/... URIs for ref2va.',
        },
        firstFrame: { type: 'string', description: 'Opening frame file path, URL, or dataUri (for fl2va).' },
        lastFrame: { type: 'string', description: 'Optional ending frame file path, URL, or dataUri (for fl2va).' },
        seed: { type: 'integer' },
        wait: {
          type: 'boolean',
          default: true,
          description: 'Wait and poll until completed (default true). Set false to return jobId immediately.',
        },
        outputPath: {
          type: 'string',
          description: 'Optional local file path to save the downloaded MP4 when wait=true.',
        },
        shredAfterDownload: {
          type: 'boolean',
          default: false,
          description: 'Immediately DELETE remote job copy after saving outputPath.',
        },
      },
    },
  },
  {
    name: 'cumpute_get_job',
    description: 'Check status and output URLs for a Cumpute jobId.',
    inputSchema: {
      type: 'object',
      required: ['jobId'],
      properties: {
        jobId: { type: 'string' },
      },
    },
  },
  {
    name: 'cumpute_shred_job',
    description: 'Immediately hard-shred a Cumpute job media copy and scrub metadata.',
    inputSchema: {
      type: 'object',
      required: ['jobId'],
      properties: {
        jobId: { type: 'string' },
      },
    },
  },
  {
    name: 'cumpute_list_presets',
    description: 'Browse public remixable Cumpute video presets and prompt examples.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 12 },
      },
    },
  },
];

export function createCumputeToolExecutor(options = {}) {
  const apiBase = (options.apiBase || process.env.CUMPUTE_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '');
  const getApiKey = () => (options.apiKey ?? process.env.CUMPUTE_API_KEY ?? '').trim();
  const fetchImpl = options.fetchImpl || fetch;
  const pollIntervalMs = options.pollIntervalMs ?? 3000;
  const maxPollMs = options.maxPollMs ?? 300_000;

  async function apiJson(method, path, body, requireKey = true) {
    const headers = { 'user-agent': 'cumpute-mcp/1.0.0' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const key = getApiKey();
    if (requireKey) {
      if (!key) {
        throw new Error(
          'CUMPUTE_API_KEY is not set. Sign in with Telegram (6 free 3s clips) or wallet at https://cumpute.xyz/account to mint an h3_live_... key.',
        );
      }
      headers.authorization = `Bearer ${key}`;
    } else if (key) {
      headers.authorization = `Bearer ${key}`;
    }
    const res = await fetchImpl(`${apiBase}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { raw: text };
    }
    if (!res.ok) {
      throw new Error(`Cumpute API HTTP ${res.status} on ${method} ${path}: ${JSON.stringify(parsed)}`);
    }
    return parsed;
  }

  async function pollUntilTerminal(jobId) {
    const deadline = Date.now() + maxPollMs;
    while (Date.now() < deadline) {
      const res = await apiJson('GET', `/v1/jobs/${encodeURIComponent(jobId)}`);
      const status = res?.job?.status;
      if (status === 'completed' || status === 'failed') return res.job;
      await new Promise((r) => setTimeout(r, pollIntervalMs));
    }
    throw new Error(`Timed out waiting for job ${jobId}`);
  }

  async function downloadJobFile(jobId, outputPath) {
    const key = getApiKey();
    const res = await fetchImpl(`${apiBase}/v1/jobs/${encodeURIComponent(jobId)}/file`, {
      headers: { authorization: `Bearer ${key}`, 'user-agent': 'cumpute-mcp/1.0.0' },
    });
    if (!res.ok) {
      throw new Error(`Failed downloading job ${jobId}: HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(outputPath, buf);
    return { outputPath, bytes: buf.byteLength };
  }

  return async function callTool(name, args = {}) {
    if (name === 'cumpute_quote') {
      const duration = Number(args.duration || 3);
      return await apiJson(
        'POST',
        '/v1/quote',
        {
          version: 1,
          requestId: `mcp_quote_${Date.now()}`,
          modality: 'video',
          spec: { duration, mode: args.mode || 'text2va' },
        },
        false,
      );
    }

    if (name === 'cumpute_list_presets') {
      const limit = Math.max(1, Math.min(50, Number(args.limit || 12)));
      return await apiJson('GET', `/v1/public/jobs?limit=${limit}`, undefined, false);
    }

    if (name === 'cumpute_get_job') {
      return await apiJson('GET', `/v1/jobs/${encodeURIComponent(String(args.jobId))}`);
    }

    if (name === 'cumpute_shred_job') {
      return await apiJson('DELETE', `/v1/jobs/${encodeURIComponent(String(args.jobId))}`);
    }

    if (name === 'cumpute_generate_video') {
      const inputs = [];
      if (args.firstFrame) inputs.push(resolveImageInput('first_frame', args.firstFrame));
      if (args.lastFrame) inputs.push(resolveImageInput('last_frame', args.lastFrame));
      if (Array.isArray(args.referenceImages)) {
        for (const ref of args.referenceImages.slice(0, 3)) {
          inputs.push(resolveImageInput('reference_image', ref));
        }
      }
      const mode =
        args.mode ||
        (args.firstFrame ? 'fl2va' : inputs.length > 0 ? 'ref2va' : 'text2va');
      const canvas = args.orientation === 'landscape' ? [1280, 736] : [736, 1280];
      const submit = await apiJson('POST', '/v1/video', {
        model: 'h3-turbo-spicy',
        mode,
        duration: Number(args.duration || 3),
        canvas,
        prompt: String(args.prompt),
        ...(inputs.length > 0 ? { inputs } : {}),
        ...(typeof args.seed === 'number' ? { seed: args.seed } : {}),
      });

      const jobId = submit?.job?.jobId;
      if (args.wait === false || !jobId) return submit;

      const finalJob = await pollUntilTerminal(jobId);
      const out = { job: finalJob, downloadUrl: `${apiBase}/v1/jobs/${encodeURIComponent(jobId)}/file` };
      if (finalJob.status === 'completed' && args.outputPath) {
        out.saved = await downloadJobFile(jobId, String(args.outputPath));
        if (args.shredAfterDownload) {
          out.shredded = await apiJson('DELETE', `/v1/jobs/${encodeURIComponent(jobId)}`);
        }
      }
      return out;
    }

    throw new Error(`Unknown tool: ${name}`);
  };
}

export function createJsonRpcHandler(options = {}) {
  const executeTool = createCumputeToolExecutor(options);

  return async function handleMessage(msg) {
    if (!msg || msg.jsonrpc !== '2.0') return null;
    const { id, method, params } = msg;

    if (method === 'notifications/initialized') return null;

    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params?.protocolVersion || '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      };
    }

    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }

    if (method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
    }

    if (method === 'tools/call') {
      try {
        const result = await executeTool(params?.name, params?.arguments || {});
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
            isError: false,
          },
        };
      } catch (err) {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
            isError: true,
          },
        };
      }
    }

    if (id !== undefined) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
    }
    return null;
  };
}

export function startStdioServer(options = {}) {
  const handleMessage = createJsonRpcHandler(options);
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const msg = JSON.parse(trimmed);
      const reply = await handleMessage(msg);
      if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
    } catch (err) {
      process.stdout.write(
        `${JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: err instanceof Error ? err.message : 'Parse error' },
        })}\n`,
      );
    }
  });
}
