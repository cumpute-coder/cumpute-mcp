import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { createInterface } from 'node:readline';

export const SERVER_INFO = {
  name: 'cumpute-mcp',
  version: '1.1.0',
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
    title: 'Quote Video Price',
    description:
      'Get an exact, free USD_MICRO price quote from Cumpute before submitting a 736p HD video with native synchronized audio ($0.04/s retail, down to $0.0267/s with bulk packs; 1 USD = 1,000,000 usdMicro). Read-only with no side effects and requires no API key.',
    annotations: {
      title: 'Quote Video Price',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        duration: {
          type: 'integer',
          enum: [3, 5, 7, 10],
          default: 3,
          description: 'Clip length in seconds (3, 5, 7, or 10). Free Telegram trial clips apply to 3s videos.',
        },
        mode: {
          type: 'string',
          enum: ['text2va', 'ref2va', 'fl2va'],
          default: 'text2va',
          description:
            'Video generation mode to quote: text2va (text-to-video), ref2va (1-3 reference images), or fl2va (first/last keyframe transition).',
        },
      },
    },
  },
  {
    name: 'cumpute_get_balance',
    title: 'Get Account Balance',
    description:
      'Check the authenticated Cumpute account credit balance (in usdMicro), remaining free 3s Telegram trial clips, and API key spend limits before submitting paid generations. Requires CUMPUTE_API_KEY. Read-only with no side effects.',
    annotations: {
      title: 'Get Account Balance',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'cumpute_generate_video',
    title: 'Generate AI Video',
    description:
      'Generate an unfiltered 736p HD AI video with native synchronized audio via Cumpute (H3 Turbo Spicy, $0.04/s retail / $0.0267/s bulk; 6 free 3s clips with a Telegram API key). Supports text2va (text-to-video), ref2va (image-to-video with 1-3 character/scene references), and fl2va (first/last frame interpolation). Consumes credits or one 3s free trial clip; returns job metadata, downloadUrl, and optional local file save / immediate remote shred results. Requires CUMPUTE_API_KEY.',
    annotations: {
      title: 'Generate AI Video',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      required: ['prompt'],
      properties: {
        prompt: {
          type: 'string',
          description: 'Detailed motion, scene, and native synchronized audio prompt (up to 12,000 characters).',
        },
        mode: {
          type: 'string',
          enum: ['text2va', 'ref2va', 'fl2va'],
          default: 'text2va',
          description:
            'Generation mode: text2va (T2V), ref2va (I2V & 1-3 reference consistency), or fl2va (first/last-frame transition). Auto-inferred from provided images when omitted.',
        },
        duration: {
          type: 'integer',
          enum: [3, 5, 7, 10],
          default: 3,
          description: 'Output video length in seconds (3, 5, 7, or 10). Default is 3 (eligible for free trial clips).',
        },
        orientation: {
          type: 'string',
          enum: ['portrait', 'landscape'],
          default: 'portrait',
          description: 'Aspect ratio preset: portrait (736x1280) or landscape (1280x736).',
        },
        referenceImages: {
          type: 'array',
          items: { type: 'string' },
          maxItems: 3,
          description: 'Up to 3 local file paths, HTTPS URLs, or data:image/... URIs for ref2va mode.',
        },
        firstFrame: {
          type: 'string',
          description: 'Opening keyframe local file path, HTTPS URL, or data:image/... URI (for fl2va mode).',
        },
        lastFrame: {
          type: 'string',
          description: 'Optional ending keyframe local file path, HTTPS URL, or data:image/... URI (for fl2va mode).',
        },
        seed: {
          type: 'integer',
          description: 'Optional deterministic integer seed for reproducible motion and framing.',
        },
        wait: {
          type: 'boolean',
          default: true,
          description:
            'When true (default), polls until completed or failed (up to 5 minutes). Set false to return jobId immediately and poll via cumpute_get_job.',
        },
        outputPath: {
          type: 'string',
          description: 'Optional local filesystem path to save the completed MP4 file when wait=true.',
        },
        shredAfterDownload: {
          type: 'boolean',
          default: false,
          description:
            'When true and outputPath is set, immediately hard-shreds the remote Cumpute job copy after saving locally.',
        },
      },
    },
  },
  {
    name: 'cumpute_list_jobs',
    title: 'List Video Jobs',
    description:
      'List recent non-shredded video jobs for the authenticated Cumpute account in reverse chronological order, with optional status filter, prompt search, and cursor pagination. Use this to recover past jobIds or check active/completed jobs. Requires CUMPUTE_API_KEY. Read-only.',
    annotations: {
      title: 'List Video Jobs',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 60,
          default: 20,
          description: 'Maximum number of jobs to return per page (1 to 60, default 20).',
        },
        status: {
          type: 'string',
          enum: ['queued', 'running', 'completed', 'failed'],
          description: 'Optional lifecycle status filter: queued, running, completed, or failed.',
        },
        q: {
          type: 'string',
          description: 'Optional case-insensitive substring filter matched against job prompts (max 80 chars).',
        },
        cursor: {
          type: 'string',
          description: 'Opaque pagination cursor returned as nextCursor from a previous cumpute_list_jobs call.',
        },
      },
    },
  },
  {
    name: 'cumpute_get_job',
    title: 'Get Job Status',
    description:
      'Retrieve current lifecycle status (queued, running, completed, failed), timing, error details, and output download/preview URLs for a specific Cumpute jobId. Safe to poll repeatedly; requires CUMPUTE_API_KEY. Read-only.',
    annotations: {
      title: 'Get Job Status',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      required: ['jobId'],
      properties: {
        jobId: {
          type: 'string',
          description: 'Unique Cumpute job identifier (e.g., job_...) returned by cumpute_generate_video or cumpute_list_jobs.',
        },
      },
    },
  },
  {
    name: 'cumpute_shred_job',
    title: 'Shred Job Media',
    description:
      'Permanently and irreversibly delete the remote video output, preview thumbnail, and prompt metadata for a Cumpute jobId. Destructive action — download the MP4 first if you need to keep a local copy. Requires CUMPUTE_API_KEY.',
    annotations: {
      title: 'Shred Job Media',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      required: ['jobId'],
      properties: {
        jobId: {
          type: 'string',
          description: 'Unique Cumpute job identifier (e.g., job_...) whose remote media and metadata will be permanently shredded.',
        },
      },
    },
  },
  {
    name: 'cumpute_list_presets',
    title: 'List Public Video Presets',
    description:
      'Browse public, approved remixable Cumpute video presets including titles, tags, durations, orientations, and example motion prompts for inspiration or prompt engineering. Read-only and requires no API key.',
    annotations: {
      title: 'List Public Video Presets',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          default: 12,
          description: 'Maximum number of public video presets to return (1 to 50, default 12).',
        },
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
    const headers = { 'user-agent': `cumpute-mcp/${SERVER_INFO.version}` };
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
      headers: { authorization: `Bearer ${key}`, 'user-agent': `cumpute-mcp/${SERVER_INFO.version}` },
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

    if (name === 'cumpute_get_balance') {
      return await apiJson('GET', '/v1/credits/balance');
    }

    if (name === 'cumpute_list_presets') {
      const limit = Math.max(1, Math.min(50, Number(args.limit || 12)));
      return await apiJson('GET', `/v1/public/jobs?limit=${limit}`, undefined, false);
    }

    if (name === 'cumpute_list_jobs') {
      const params = new URLSearchParams();
      params.set('modality', 'video');
      params.set('limit', String(Math.max(1, Math.min(60, Number(args.limit || 20)))));
      if (args.status) params.set('status', String(args.status));
      if (args.q) params.set('q', String(args.q).slice(0, 80));
      if (args.cursor) params.set('cursor', String(args.cursor));
      return await apiJson('GET', `/v1/jobs?${params.toString()}`);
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
