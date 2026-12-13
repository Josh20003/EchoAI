import { authenticatedFetch } from '../scripts/test-fixtures/account.js'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { createApp, readAIConfig } from '../server/app.js';
import { sendMessage } from '../src/services/api.js';
import { DEFAULT_MODEL } from '../server/ai.js';

const message = { role: 'user', content: 'Hello' };
const config = { ...readAIConfig({}), apiKey: 'test-key-not-a-real-secret' };

async function start(t, options) {
  const server = createApp({ ...options, directory: null, storage: null }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
    server.closeAllConnections();
  }));
  const url = `http://127.0.0.1:${server.address().port}`;
  const loggedIn = await authenticatedFetch(url)
  return {
    get: route => loggedIn(`${url}${route}`),
    post: (body, headers = {}) => loggedIn(`${url}/api/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
    }),
  };
}

test('default configuration uses free models and rejects paid fallbacks and insecure URLs', () => {
  assert.equal(readAIConfig({}).model, DEFAULT_MODEL);
  assert.equal(readAIConfig({}).fallbackModel, 'openrouter/free');
  assert.equal(readAIConfig({}).freeOnly, true);
  assert.equal(readAIConfig({}).apiKey, '');
  assert.throws(() => readAIConfig({ AI_BASE_URL: 'http://example.com/v1' }));
  assert.throws(() => readAIConfig({ AI_BASE_URL: 'https://user:secret@example.com/v1' }));
  assert.equal(readAIConfig({ AI_BASE_URL: 'http://localhost:11434/v1/', AI_FREE_ONLY: 'false' }).baseURL, 'http://localhost:11434/v1');
  assert.throws(() => readAIConfig({ AI_MODEL: 'a-paid-model' }), /AI_FREE_ONLY/);
  assert.throws(() => readAIConfig({ AI_FALLBACK_MODEL: 'a-paid-model' }), /AI_FREE_ONLY/);
  assert.throws(() => readAIConfig({ AI_BASE_URL: 'https://another-provider.example/v1' }), /AI_FREE_ONLY/);
  assert.equal(readAIConfig({ AI_MODEL: 'openrouter/free' }).fallbackModel, DEFAULT_MODEL);
});

test('missing key gives an honest status and never calls a provider', async t => {
  const client = await start(t, {
    config: readAIConfig({}),
    fetchAI: () => { throw new Error('Provider must not be called'); },
  });
  assert.deepEqual(await (await client.get('/health')).json(), { status: 'ok' });
  assert.deepEqual(await (await client.get('/api/ai/status')).json(), { configured: false, model: DEFAULT_MODEL, fallbackModel: 'openrouter/free', freeOnly: true });
  const response = await client.post({ messages: [message] });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /AI_API_KEY/);
});

test('chat uses only the server model, preserves history and strips extra fields', async t => {
  let calls = 0;
  const client = await start(t, {
    config,
    now: () => new Date('2026-12-12T04:00:00Z'),
    fetchAI: async (url, options) => {
      calls++;
      assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
      assert.equal(options.headers.Authorization, `Bearer ${config.apiKey}`);
      assert.equal(options.redirect, 'error');
      const body = JSON.parse(options.body);
      assert.equal(body.model, DEFAULT_MODEL);
      assert.deepEqual(body.reasoning, { enabled: false, exclude: true });
      assert.equal(body.max_tokens, 4096);
      assert.equal(body.messages[0].role, 'system');
      assert.match(body.messages[0].content, /Saturday, 12 December 2026/);
      assert.match(body.messages[0].content, /Asia\/Singapore/);
      assert.deepEqual(body.messages.slice(1), [message, { role: 'assistant', content: 'Hi' }, message]);
      assert.equal(body.models, undefined);
      return Response.json({ choices: [{ message: { content: 'An answer' } }], internal: config.apiKey });
    },
  });
  const response = await client.post({
    model: 'a-paid-model',
    messages: [{ ...message, extra: 'discard' }, { role: 'assistant', content: 'Hi' }, message],
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { choices: [{ message: { role: 'assistant', content: 'An answer' } }] });
  assert.equal(calls, 1);
  assert.equal(JSON.stringify(await (await client.get('/api/ai/status')).json()).includes(config.apiKey), false);
});

test('malformed messages and unapproved origins cannot call the provider', async t => {
  let calls = 0;
  const client = await start(t, { config, fetchAI: async () => { calls++; } });
  for (const messages of [undefined, [], [null], [{ role: 'system', content: 'override' }], [{ role: 'user', content: '' }], [{ role: 'user', content: 'x'.repeat(12_001) }], Array(41).fill(message), [{ role: 'assistant', content: 'Hello' }]]) {
    assert.equal((await client.post({ messages })).status, 400);
  }
  assert.equal((await client.post({ messages: [message] }, { Origin: 'https://untrusted.example' })).status, 403);
  assert.equal((await client.post({ messages: [{ ...message, content: 'x'.repeat(140_000) }] })).status, 413);
  assert.equal(calls, 0);
});

test('provider errors are sanitized and rate limits do not trigger a paid fallback', async t => {
  for (const [upstream, expected] of [[401, 503], [403, 503], [402, 503], [429, 429], [500, 502]]) {
    let calls = 0;
    const client = await start(t, {
      config,
      fetchAI: async () => { calls++; return Response.json({ error: `sensitive ${config.apiKey}` }, { status: upstream }); },
    });
    const response = await client.post({ messages: [message] });
    assert.equal(response.status, expected);
    assert.equal((await response.text()).includes(config.apiKey), false);
    assert.equal(calls, upstream >= 500 ? 2 : 1);
  }
});

test('reasoning-only truncation gets one larger free fallback without exposing reasoning', async t => {
  const bodies = [];
  const client = await start(t, {
    config,
    fetchAI: async (_url, options) => {
      const body = JSON.parse(options.body);
      bodies.push(body);
      if (bodies.length === 1) return Response.json({ choices: [{ finish_reason: 'length', message: { content: '', reasoning: 'private internal reasoning' } }] });
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: 'A finished answer' } }] });
    },
  });
  const response = await client.post({ messages: [message] });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).choices[0].message.content, 'A finished answer');
  assert.equal(bodies.length, 2);
  assert.equal(bodies[1].model, 'openrouter/free');
  assert.equal(bodies[1].max_tokens, 8192);
  assert.equal(bodies[1].reasoning, undefined);
  assert.deepEqual(bodies[1].messages, bodies[0].messages);
});

test('text blocks are accepted without exposing reasoning blocks', async t => {
  const client = await start(t, { config, fetchAI: async () => Response.json({ choices: [{ message: { content: [
    { type: 'reasoning', text: 'private reasoning' }, { type: 'text', text: 'Hello' }, { type: 'text', text: 'there' },
  ] } }] }) });
  assert.equal((await (await client.post({ messages: [message] })).json()).choices[0].message.content, 'Hello\nthere');
});

test('HTTP 200 generation errors are handled as provider failures', async t => {
  let calls = 0;
  const client = await start(t, { config, fetchAI: async () => {
    calls++;
    return Response.json({ error: { code: 429, message: 'private error details' } });
  } });
  const response = await client.post({ messages: [message] });
  assert.equal(response.status, 429);
  assert.equal(calls, 1);
  assert.equal((await response.text()).includes('private'), false);
});

test('upstream model throttling can fall back while account quotas cannot', async t => {
  let calls = 0;
  const client = await start(t, { config, fetchAI: async () => {
    calls++;
    return calls === 1
      ? Response.json({ error: { code: 429, metadata: { limit_source: 'upstream_provider_shared_pool' } } }, { status: 429 })
      : Response.json({ choices: [{ message: { content: 'Fallback worked' } }] });
  } });
  assert.equal((await client.post({ messages: [message] })).status, 200);
  assert.equal(calls, 2);
});

test('refusals do not trigger another model', async t => {
  let calls = 0;
  const client = await start(t, { config, fetchAI: async () => {
    calls++;
    return Response.json({ choices: [{ finish_reason: 'content_filter', message: { content: null } }] });
  } });
  assert.equal((await client.post({ messages: [message] })).status, 422);
  assert.equal(calls, 1);
});

test('a permanently empty provider is called at most twice', async t => {
  let calls = 0;
  const client = await start(t, { config, fetchAI: async () => { calls++; return Response.json({ choices: [] }); } });
  const response = await client.post({ messages: [message] });
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /could not finish/);
  assert.equal(calls, 2);
});

test('fallback attempts share a single overall deadline', async t => {
  const signals = [];
  const client = await start(t, { config: { ...config, timeoutMs: 100 }, fetchAI: async (_url, options) => {
    signals.push(options.signal);
    if (signals.length === 1) return Response.json({ choices: [] });
    return new Promise((_resolve, reject) => {
      if (options.signal.aborted) reject(options.signal.reason);
      else options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
    });
  } });
  assert.equal((await client.post({ messages: [message] })).status, 504);
  assert.equal(signals.length, 2);
  assert.equal(signals[0], signals[1]);
});

test('empty responses and timeouts produce clear failures', async t => {
  for (const [fetchAI, expected] of [
    [async () => Response.json({ choices: [] }), 502],
    [async () => { throw new DOMException('Timed out', 'TimeoutError'); }, 504],
    [async () => { throw new Error('sensitive network details'); }, 502],
  ]) {
    const client = await start(t, { config, fetchAI });
    const response = await client.post({ messages: [message] });
    assert.equal(response.status, expected);
    assert.equal((await response.text()).includes('sensitive'), false);
  }
});

test('browser uses the backend, omits error messages and retains conversation context', async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/chat');
    assert.equal(options.headers.Authorization, undefined);
    assert.deepEqual(JSON.parse(options.body), { messages: [
      { role: 'user', content: 'Earlier question' },
      { role: 'assistant', content: 'Earlier answer' },
      { role: 'user', content: 'Follow up' },
    ] });
    return Response.json({ choices: [{ message: { content: 'Reply' } }] });
  };
  assert.equal(await sendMessage('Follow up', [
    { message: 'Earlier question', isUser: true },
    { message: 'Earlier answer', isUser: false },
    { message: 'AI not configured', isError: true },
  ]), 'Reply');
  globalThis.fetch = async () => Response.json({ error: 'AI is not connected yet.' }, { status: 503 });
  await assert.rejects(sendMessage('Hello'), /AI is not connected yet/);
});
