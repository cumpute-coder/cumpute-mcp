import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createJsonRpcHandler } from '../src/server.mjs';

test('MCP initialize + tools/list works with zero env vars and advertises annotations on all 7 tools', async () => {
  const handle = createJsonRpcHandler({ apiKey: '' });
  const init = await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
  assert.equal(init.result.serverInfo.name, 'cumpute-mcp');
  assert.equal(init.result.serverInfo.version, '1.1.0');

  const list = await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  const tools = list.result.tools;
  const names = tools.map((t) => t.name);
  assert.deepEqual(names, [
    'cumpute_quote',
    'cumpute_get_balance',
    'cumpute_generate_video',
    'cumpute_list_jobs',
    'cumpute_get_job',
    'cumpute_shred_job',
    'cumpute_list_presets',
  ]);
  for (const tool of tools) {
    assert.ok(tool.title, `${tool.name} missing title`);
    assert.ok(tool.annotations, `${tool.name} missing annotations`);
    assert.equal(typeof tool.annotations.readOnlyHint, 'boolean');
    assert.equal(typeof tool.annotations.destructiveHint, 'boolean');
    for (const [propName, prop] of Object.entries(tool.inputSchema?.properties || {})) {
      assert.ok(prop.description, `${tool.name}.${propName} missing description`);
    }
  }
  const shred = tools.find((t) => t.name === 'cumpute_shred_job');
  assert.equal(shred.annotations.destructiveHint, true);
  assert.equal(shred.annotations.readOnlyHint, false);
});

test('cumpute_list_jobs and cumpute_get_balance query Cumpute API cleanly', async () => {
  const calls = [];
  const fakeFetch = async (url, init = {}) => {
    calls.push({ method: init.method || 'GET', url, auth: init.headers?.authorization });
    if (url.includes('/v1/jobs?')) {
      return new Response(JSON.stringify({ jobs: [{ jobId: 'job_1', status: 'completed' }], hasMore: false }), {
        status: 200,
      });
    }
    if (url.endsWith('/v1/credits/balance')) {
      return new Response(JSON.stringify({ availableMicro: 500000, freeTrialRemaining: 6 }), { status: 200 });
    }
    return new Response('not found', { status: 404 });
  };

  const handle = createJsonRpcHandler({ apiKey: 'h3_live_test', apiBase: 'https://cumpute.xyz', fetchImpl: fakeFetch });

  const jobsRes = await handle({
    jsonrpc: '2.0',
    id: 10,
    method: 'tools/call',
    params: { name: 'cumpute_list_jobs', arguments: { limit: 5, status: 'completed', q: 'neon' } },
  });
  assert.equal(jobsRes.result.isError, false);
  assert.ok(calls[0].url.includes('modality=video'));
  assert.ok(calls[0].url.includes('limit=5'));
  assert.ok(calls[0].url.includes('status=completed'));
  assert.ok(calls[0].url.includes('q=neon'));

  const balRes = await handle({
    jsonrpc: '2.0',
    id: 11,
    method: 'tools/call',
    params: { name: 'cumpute_get_balance', arguments: {} },
  });
  assert.equal(balRes.result.isError, false);
  assert.equal(JSON.parse(balRes.result.content[0].text).freeTrialRemaining, 6);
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
