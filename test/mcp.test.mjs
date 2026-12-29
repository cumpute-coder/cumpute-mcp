import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createJsonRpcHandler } from '../src/server.mjs';

test('MCP initialize + tools/list advertises all Cumpute tools', async () => {
  const handle = createJsonRpcHandler({ apiKey: 'h3_live_test' });
  const init = await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
  assert.equal(init.result.serverInfo.name, 'cumpute-mcp');

  const list = await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  const names = list.result.tools.map((t) => t.name);
  assert.ok(names.includes('cumpute_generate_video'));
  assert.ok(!names.includes('cumpute_generate_image'));
  assert.ok(names.includes('cumpute_quote'));
  assert.ok(names.includes('cumpute_shred_job'));
});

test('cumpute_generate_video submits, polls, downloads MP4, and shreds remote copy', async () => {
  const calls = [];
  const outPath = join(tmpdir(), `cumpute-mcp-test-${Date.now()}.mp4`);
  const fakeFetch = async (url, init = {}) => {
    calls.push({ method: init.method || 'GET', url });
    if (url.endsWith('/v1/video') && init.method === 'POST') {
      return new Response(JSON.stringify({ job: { jobId: 'job_mcp_1', status: 'queued' } }), { status: 202 });
    }
    if (url.endsWith('/v1/jobs/job_mcp_1') && (!init.method || init.method === 'GET')) {
      return new Response(JSON.stringify({ job: { jobId: 'job_mcp_1', status: 'completed' } }), { status: 200 });
    }
    if (url.endsWith('/v1/jobs/job_mcp_1/file')) {
      return new Response(new Uint8Array([0x00, 0x00, 0x00, 0x18]), { status: 200 });
    }
    if (url.endsWith('/v1/jobs/job_mcp_1') && init.method === 'DELETE') {
      return new Response(JSON.stringify({ shredded: true }), { status: 200 });
    }
    return new Response('not found', { status: 404 });
  };

  const handle = createJsonRpcHandler({
    apiKey: 'h3_live_test',
    apiBase: 'https://cumpute.xyz',
    fetchImpl: fakeFetch,
    pollIntervalMs: 1,
  });

  const res = await handle({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: {
      name: 'cumpute_generate_video',
      arguments: {
        prompt: 'Warm cinematic motion',
        duration: 3,
        wait: true,
        outputPath: outPath,
        shredAfterDownload: true,
      },
    },
  });

  assert.equal(res.result.isError, false);
  const parsed = JSON.parse(res.result.content[0].text);
  assert.equal(parsed.job.status, 'completed');
  assert.equal(parsed.saved.bytes, 4);
  assert.equal(parsed.shredded.shredded, true);
  assert.equal(readFileSync(outPath).byteLength, 4);
  rmSync(outPath, { force: true });
  assert.equal(calls.some((c) => c.method === 'DELETE'), true);
});
