import { request as httpRequest } from 'node:http';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { generateMemeCaptions, generateMemeImage, parseCaptionSuggestions, resolveImageProtocol } from './ai.js';
import { createMemeServer } from './app.js';
import { classifyByokHost, PRESET_BYOK_HOSTS } from './byok-hosts.js';
import { loadConfig } from './config.js';
import { createGuardedLookup, createSafeFetch } from './safe-fetch.js';
import { isPrivateIp, UnsafeUrlError, validateExternalUrl } from './ssrf.js';

describe('SSRF guard', () => {
  it('blocks private, loopback, metadata, and non-HTTPS URLs', async () => {
    expect(isPrivateIp('127.0.0.1')).toBe(true);
    expect(isPrivateIp('10.0.0.5')).toBe(true);
    expect(isPrivateIp('169.254.169.254')).toBe(true);
    expect(isPrivateIp('172.16.5.1')).toBe(true);
    expect(isPrivateIp('192.168.1.1')).toBe(true);
    expect(isPrivateIp('::1')).toBe(true);
    expect(isPrivateIp('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateIp('8.8.8.8')).toBe(false);

    await expect(validateExternalUrl('http://api.openai.com/v1')).rejects.toThrow(UnsafeUrlError);
    await expect(validateExternalUrl('https://localhost/v1')).rejects.toThrow(UnsafeUrlError);
    await expect(validateExternalUrl('https://169.254.169.254/latest')).rejects.toThrow(UnsafeUrlError);
    await expect(
      validateExternalUrl('https://evil.example/v1', {
        lookupFn: async () => [{ address: '127.0.0.1' }],
      }),
    ).rejects.toThrow(UnsafeUrlError);

    const ok = await validateExternalUrl('https://api.openai.com/v1', {
      lookupFn: async () => [{ address: '104.18.7.192' }],
    });
    expect(ok.hostname).toBe('api.openai.com');
  });
});

describe('SSRF guard: IPv6 literals embedding IPv4', () => {
  const blocked = [
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:169.254.169.254',
    '::ffff:a9fe:a9fe',
    '64:ff9b::7f00:1',
    '64:ff9b::a9fe:a9fe',
    '::127.0.0.1',
    '::7f00:1',
    '::10.0.0.5',
  ];

  it.each(blocked)('isPrivateIp blocks %s', (ip) => {
    expect(isPrivateIp(ip)).toBe(true);
  });

  it.each(blocked)('validateExternalUrl rejects https://[%s]/ without DNS lookup', async (ip) => {
    await expect(validateExternalUrl(`https://[${ip}]/v1`)).rejects.toThrow(UnsafeUrlError);
  });

  it('still allows public IPv4 and IPv6 addresses, including embedded public IPv4', async () => {
    expect(isPrivateIp('::ffff:8.8.8.8')).toBe(false);
    expect(isPrivateIp('64:ff9b::808:808')).toBe(false);
    expect(isPrivateIp('2606:4700:4700::1111')).toBe(false);
    const ok = await validateExternalUrl('https://[2606:4700:4700::1111]/v1');
    expect(ok.hostname).toBe('[2606:4700:4700::1111]');
  });
});

describe('AI parsers & protocol detection', () => {
  it('extracts JSON caption suggestions even inside fenced markdown', () => {
    const raw = '```json\n{"suggestions":[{"layout":"top-bottom","top":"周一早上","bottom":"灵魂已离线","tag":"职场"},{"layout":"top-caption","top":"我以为五分钟能改完的 bug","bottom":"","tag":"吐槽"}]}\n```';
    const list = parseCaptionSuggestions(raw);
    expect(list).toHaveLength(2);
    expect(list[0]).toEqual({ layout: 'top-bottom', top: '周一早上', bottom: '灵魂已离线', tag: '职场' });
    expect(list[1]).toEqual({ layout: 'top-caption', top: '我以为五分钟能改完的 bug', bottom: '', tag: '吐槽' });
  });

  it('auto-detects chat image protocol for OpenRouter and images protocol for OpenAI', () => {
    expect(
      resolveImageProtocol({ baseUrl: 'https://openrouter.ai/api/v1', apiKey: 'k', model: 'google/gemini-2.5-flash-image' }),
    ).toBe('chat');
    expect(
      resolveImageProtocol({ baseUrl: 'https://api.openai.com/v1', apiKey: 'k', model: 'gpt-image-1' }),
    ).toBe('images');
    expect(
      resolveImageProtocol({ baseUrl: 'https://api.siliconflow.cn/v1', apiKey: 'k', model: 'black-forest-labs/FLUX.1-schnell' }),
    ).toBe('images');
  });
});

describe('meme4u HTTP server', () => {
  let tmpDir: string;
  let baseUrl: string;
  let server: ReturnType<typeof createMemeServer>;
  const fakePngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  beforeAll(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), 'meme4u-srv-'));
    await writeFile(path.join(tmpDir, 'index.html'), '<!doctype html><html><head><title>meme4u</title></head><body>ok</body></html>');
    await writeFile(path.join(tmpDir, 'og-image.png'), Buffer.from(fakePngB64, 'base64'));

    const config = loadConfig({
      STATIC_DIR: tmpDir,
      AI_BASE_URL: 'https://mock-ai.example/v1',
      AI_API_KEY: 'sk-site-test',
      AI_VISION_MODEL: 'gpt-4o-mini',
      AI_IMAGE_MODEL: 'gpt-image-1',
      AI_CAPTION_DAILY_LIMIT: '2',
      AI_IMAGE_DAILY_LIMIT: '1',
      AI_RATE_LIMIT_PER_MIN: '10',
    });

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith('/chat/completions')) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    imagePrompt: 'a sleepy office cat staring at a laptop, no text',
                    suggestions: [
                      { layout: 'top-bottom', top: '周一早九', bottom: '精神离职', tag: '职场' },
                      { layout: 'top-caption', top: '刚坐下就想下班', bottom: '', tag: '共鸣' },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.startsWith('https://api.siliconflow.cn/v1/images/generations')) {
        const reqBody = JSON.parse(String(init?.body ?? '{}')) as { image_size?: string };
        if (reqBody.image_size !== '1024x1024') {
          return new Response(JSON.stringify({ error: { message: 'missing image_size' } }), { status: 400 });
        }
        return new Response(JSON.stringify({ images: [{ url: 'https://cdn.siliconflow.example/out.png' }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url === 'https://cdn.siliconflow.example/out.png') {
        return new Response(Buffer.from(fakePngB64, 'base64'), {
          status: 200,
          headers: { 'content-type': 'application/octet-stream' },
        });
      }
      if (url.endsWith('/images/generations')) {
        return new Response(JSON.stringify({ data: [{ b64_json: fakePngB64 }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('Not found', { status: 404 });
    };

    server = createMemeServer({
      config,
      aiDeps: {
        fetchFn: mockFetch,
        urlOptions: { lookupFn: async () => [{ address: '1.1.1.1' }] },
      },
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(tmpDir, { recursive: true, force: true });
  });

  it('serves /healthz, static HTML, and AI status without leaking keys', async () => {
    const hz = await fetch(`${baseUrl}/healthz`);
    expect(hz.status).toBe(200);
    expect(await hz.text()).toBe('ok');

    const html = await fetch(`${baseUrl}/`);
    expect(html.status).toBe(200);
    expect(html.headers.get('cache-control')).toContain('stale-while-revalidate');

    const statusRes = await fetch(`${baseUrl}/api/ai/status`);
    expect(statusRes.status).toBe(200);
    const status = (await statusRes.json()) as Record<string, unknown>;
    expect(status.captionEnabled).toBe(true);
    expect(status.imageEnabled).toBe(true);
    expect(JSON.stringify(status)).not.toContain('sk-site-test');
  });

  it('enforces daily quota for site free tier while allowing BYOK after quota exhaustion', async () => {
    const imgUrl = `data:image/png;base64,${fakePngB64}`;
    const headers = { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.10' };

    const r1 = await fetch(`${baseUrl}/api/ai/caption`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ imageDataUrl: imgUrl, locale: 'zh', style: 'work' }),
    });
    expect(r1.status).toBe(200);
    const j1 = (await r1.json()) as { suggestions: unknown[]; remainingDaily: number };
    expect(j1.suggestions).toHaveLength(2);
    expect(j1.remainingDaily).toBe(1);

    const r2 = await fetch(`${baseUrl}/api/ai/caption`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ imageDataUrl: imgUrl, locale: 'zh', style: 'work' }),
    });
    expect(r2.status).toBe(200);

    // 3rd site-tier request hits daily quota (limit = 2)
    const r3 = await fetch(`${baseUrl}/api/ai/caption`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ imageDataUrl: imgUrl, locale: 'zh', style: 'work' }),
    });
    expect(r3.status).toBe(429);

    // Same IP with BYOK succeeds without consuming site quota
    const rByok = await fetch(`${baseUrl}/api/ai/caption`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        imageDataUrl: imgUrl,
        locale: 'zh',
        style: 'work',
        byok: { baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-user-key', model: 'gpt-4o-mini' },
      }),
    });
    expect(rByok.status).toBe(200);
    const jByok = (await rByok.json()) as { mode: string };
    expect(jByok.mode).toBe('byok');
  });

  it('generates meme image + captions from prompt', async () => {
    const res = await fetch(`${baseUrl}/api/ai/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.20' },
      body: JSON.stringify({ prompt: '周一早上的打工人小猫', locale: 'zh', style: 'work' }),
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { imageDataUrl: string; suggestions: unknown[] };
    expect(data.imageDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(data.suggestions.length).toBeGreaterThan(0);
  });

  it('handles DeepSeek text-only API cleanly for captioning and image generation', async () => {
    const imgUrl = `data:image/png;base64,${fakePngB64}`;
    const byok = { baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-ds-test', model: 'deepseek-chat' };

    const genRes = await fetch(`${baseUrl}/api/ai/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.30' },
      body: JSON.stringify({ prompt: '打工人猫', locale: 'zh', style: 'work', byok }),
    });
    expect(genRes.status).toBe(400);
    const genErr = (await genRes.json()) as { error: { code: string } };
    expect(genErr.error.code).toBe('IMAGE_PROVIDER_UNSUPPORTED');

    const capNoTopic = await fetch(`${baseUrl}/api/ai/caption`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.30' },
      body: JSON.stringify({ imageDataUrl: imgUrl, locale: 'zh', style: 'work', byok }),
    });
    expect(capNoTopic.status).toBe(400);
    const capErr = (await capNoTopic.json()) as { error: { code: string } };
    expect(capErr.error.code).toBe('VISION_NOT_SUPPORTED');

    const capWithTopic = await fetch(`${baseUrl}/api/ai/caption`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.30' },
      body: JSON.stringify({ imageDataUrl: imgUrl, locale: 'zh', style: 'work', topic: '周一早九困到翻白眼的猫', byok }),
    });
    expect(capWithTopic.status).toBe(200);
  });

  it('supports SiliconFlow image_size request and { images: [{ url }] } response with octet-stream PNG', async () => {
    const res = await fetch(`${baseUrl}/api/ai/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.40' },
      body: JSON.stringify({
        prompt: '周一打工人小猫',
        locale: 'zh',
        style: 'work',
        byok: {
          baseUrl: 'https://api.siliconflow.cn/v1',
          apiKey: 'sk-sf-test',
          model: 'Qwen/Qwen2.5-VL-72B-Instruct',
          imageModel: 'black-forest-labs/FLUX.1-schnell',
          imageProtocol: 'images',
        },
      }),
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { imageDataUrl: string };
    expect(data.imageDataUrl).toMatch(/^data:image\/png;base64,/);
  });
});

describe('cross-site POST guard on /api/ai/*', () => {
  let server: ReturnType<typeof createMemeServer>;
  let port: number;
  let upstreamCalls = 0;
  const img = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const body = JSON.stringify({ imageDataUrl: img, locale: 'zh', style: 'work' });

  beforeAll(async () => {
    const config = loadConfig({
      STATIC_DIR: os.tmpdir(),
      AI_BASE_URL: 'https://mock-ai.example/v1',
      AI_API_KEY: 'sk-site-test',
      AI_VISION_MODEL: 'gpt-4o-mini',
      AI_RATE_LIMIT_PER_MIN: '100',
      AI_CAPTION_DAILY_LIMIT: '100',
      ALLOWED_ORIGINS: 'https://tools.example.com',
    });
    const mockFetch: typeof fetch = async () => {
      upstreamCalls += 1;
      return new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify({ suggestions: [{ layout: 'top-caption', top: 'ok', bottom: '', tag: 't' }] }) } }] }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    };
    server = createMemeServer({
      config,
      aiDeps: { fetchFn: mockFetch, urlOptions: { lookupFn: async () => [{ address: '1.1.1.1' }] } },
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  function post(headers: Record<string, string>): Promise<{ status: number; text: string }> {
    return new Promise((resolve, reject) => {
      const req = httpRequest(
        { host: '127.0.0.1', port, path: '/api/ai/caption', method: 'POST', headers: { 'content-length': String(Buffer.byteLength(body)), ...headers } },
        (res) => {
          let text = '';
          res.on('data', (chunk) => (text += chunk));
          res.on('end', () => resolve({ status: res.statusCode ?? 0, text }));
        },
      );
      req.on('error', reject);
      req.end(body);
    });
  }

  it('rejects a text/plain POST from a foreign Origin without calling the upstream', async () => {
    const before = upstreamCalls;
    const res = await post({ 'content-type': 'text/plain', origin: 'https://evil.example', host: `127.0.0.1:${port}` });
    expect([403, 415]).toContain(res.status);
    expect(upstreamCalls).toBe(before);
  });

  it('rejects a JSON POST from a foreign Origin (403) and a same-origin non-JSON POST (415)', async () => {
    const before = upstreamCalls;
    const foreign = await post({ 'content-type': 'application/json', origin: 'https://evil.example', host: `127.0.0.1:${port}` });
    expect(foreign.status).toBe(403);
    const plain = await post({ 'content-type': 'text/plain', origin: `http://127.0.0.1:${port}`, host: `127.0.0.1:${port}` });
    expect(plain.status).toBe(415);
    const nullOrigin = await post({ 'content-type': 'application/json', origin: 'null', host: `127.0.0.1:${port}` });
    expect(nullOrigin.status).toBe(403);
    expect(upstreamCalls).toBe(before);
  });

  it('still serves same-origin JSON, no-Origin JSON (curl), and configured ALLOWED_ORIGINS', async () => {
    const before = upstreamCalls;
    const host = `127.0.0.1:${port}`;
    const sameOrigin = await post({ 'content-type': 'application/json; charset=utf-8', origin: `http://${host}`, host });
    expect(sameOrigin.status).toBe(200);
    const noOrigin = await post({ 'content-type': 'application/json', host });
    expect(noOrigin.status).toBe(200);
    const allowed = await post({ 'content-type': 'application/json', origin: 'https://tools.example.com', host });
    expect(allowed.status).toBe(200);
    expect(upstreamCalls).toBe(before + 3);
  });
});

describe('outbound fetch pins the connect-time address (DNS rebinding)', () => {
  const publicThenPrivate = () => {
    let calls = 0;
    return async () => {
      calls += 1;
      return [{ address: calls === 1 ? '104.18.7.192' : '127.0.0.1', family: 4 }];
    };
  };

  function lookupOnce(resolve: Parameters<typeof createGuardedLookup>[0], all = false) {
    return new Promise<{ error: Error | null; address?: unknown }>((done) => {
      createGuardedLookup(resolve)('rebind.example', { all }, (error, address) => done({ error, address }));
    });
  }

  it('guarded lookup rejects private, mapped, NAT64 and mixed answers, and passes public ones', async () => {
    for (const address of ['127.0.0.1', '169.254.169.254', '::1', '::ffff:7f00:1', '64:ff9b::7f00:1', '10.0.0.5']) {
      const out = await lookupOnce(async () => [{ address }]);
      expect(out.error).toBeInstanceOf(UnsafeUrlError);
    }
    const mixed = await lookupOnce(async () => [{ address: '104.18.7.192' }, { address: '127.0.0.1' }], true);
    expect(mixed.error).toBeInstanceOf(UnsafeUrlError);
    const empty = await lookupOnce(async () => []);
    expect(empty.error).toBeInstanceOf(UnsafeUrlError);

    const single = await lookupOnce(async () => [{ address: '104.18.7.192' }]);
    expect(single.error).toBeNull();
    expect(single.address).toBe('104.18.7.192');
    const all = await lookupOnce(async () => [{ address: '2606:4700:4700::1111' }], true);
    expect(all.error).toBeNull();
    expect(all.address).toEqual([{ address: '2606:4700:4700::1111', family: 6 }]);
  });

  it('safeFetch refuses a hostname that is public at validation time but private at connect time', async () => {
    const resolve = publicThenPrivate();
    const validated = await validateExternalUrl('https://rebind.example/v1', { lookupFn: resolve });
    expect(validated.hostname).toBe('rebind.example');
    await expect(createSafeFetch(resolve)('https://rebind.example/v1/chat/completions')).rejects.toThrow(UnsafeUrlError);
  });

  it('safeFetch refuses non-HTTPS URLs and private IP literals without resolving', async () => {
    const neverResolve = async () => {
      throw new Error('should not resolve');
    };
    await expect(createSafeFetch(neverResolve)('http://api.openai.com/v1')).rejects.toThrow(UnsafeUrlError);
    await expect(createSafeFetch(neverResolve)('https://[::ffff:7f00:1]/v1')).rejects.toThrow(UnsafeUrlError);
    await expect(createSafeFetch(neverResolve)('https://127.0.0.1/v1')).rejects.toThrow(UnsafeUrlError);
  });

  it('every AI call site uses the guarded fetch by default', async () => {
    const endpoint = { baseUrl: 'https://rebind.example/v1', apiKey: 'k', model: 'm', protocol: 'images' as const };
    const deps = {
      urlOptions: { lookupFn: async () => [{ address: '104.18.7.192' }] },
      connectResolver: async () => [{ address: '127.0.0.1' }],
    };
    await expect(
      generateMemeCaptions({ imageDataUrl: 'data:image/png;base64,AAAA', locale: 'en', style: 'auto' }, endpoint, deps),
    ).rejects.toThrow(UnsafeUrlError);
    await expect(generateMemeImage('a cat', endpoint, deps)).rejects.toThrow(UnsafeUrlError);
  });

  it('server/ai.ts has no bare fetch fallback left', () => {
    const source = readFileSync(new URL('./ai.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/\?\? fetch\b/);
  });
});

describe('BYOK is not an open relay', () => {
  const img = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const okPayload = JSON.stringify({ choices: [{ message: { content: JSON.stringify({ suggestions: [{ layout: 'top-caption', top: 'ok', bottom: '', tag: 't' }] }) } }] });

  async function withServer<T>(
    fetchFn: typeof fetch,
    env: Record<string, string>,
    run: (call: (byok: Record<string, string>, path?: string) => Promise<{ status: number; text: string }>) => Promise<T>,
  ): Promise<T> {
    const config = loadConfig({ STATIC_DIR: os.tmpdir(), AI_RATE_LIMIT_PER_MIN: '100', AI_BYOK_RATE_LIMIT_PER_MIN: '100', ...env });
    const server = createMemeServer({ config, aiDeps: { fetchFn, urlOptions: { lookupFn: async () => [{ address: '1.1.1.1' }] } } });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    try {
      return await run(async (byok, path = '/api/ai/caption') => {
        const body = path === '/api/ai/caption' ? { imageDataUrl: img, locale: 'zh', style: 'work', byok } : { prompt: 'cat', locale: 'zh', style: 'work', byok };
        const res = await fetch('http://127.0.0.1:' + port + path, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.77' },
          body: JSON.stringify(body),
        });
        return { status: res.status, text: await res.text() };
      });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  it('refuses custom or malformed base URLs without contacting them while human verification is unavailable', async () => {
    let calls = 0;
    const fetchFn: typeof fetch = async () => {
      calls += 1;
      return new Response(okPayload, { status: 200, headers: { 'content-type': 'application/json' } });
    };
    await withServer(fetchFn, {}, async (call) => {
      for (const baseUrl of ['https://evil.example/v1', 'https://api.openai.com.evil.example/v1', 'https://api.openai.com:8443/v1', 'http://api.openai.com/v1', 'https://user@api.openai.com/v1', 'not a url']) {
        const res = await call({ baseUrl, apiKey: 'sk-x' });
        expect(res.status, baseUrl).toBe(400);
        expect(res.text).toContain('BYOK_HOST_NOT_ALLOWED');
      }
      const image = await call({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-x', imageBaseUrl: 'https://evil.example/v1' }, '/api/ai/generate');
      expect(image.status).toBe(400);
      expect(image.text).toContain('BYOK_HOST_NOT_ALLOWED');
    });
    expect(calls).toBe(0);
  });

  it('accepts every preset host and operator-listed extra hosts', async () => {
    const fetchFn: typeof fetch = async () => new Response(okPayload, { status: 200, headers: { 'content-type': 'application/json' } });
    expect(PRESET_BYOK_HOSTS).toContain('api.deepseek.com');
    expect(classifyByokHost('https://api.deepseek.com/v1')).toBe('trusted');
    await withServer(fetchFn, { BYOK_EXTRA_HOSTS: ' Proxy.Example.com ' }, async (call) => {
      for (const baseUrl of [
        'https://openrouter.ai/api/v1',
        'https://api.siliconflow.cn/v1',
        'https://api.openai.com/v1',
        'https://dashscope.aliyuncs.com/compatible-mode/v1',
        'https://proxy.example.com/v1',
      ]) {
        expect((await call({ baseUrl, apiKey: 'sk-x' })).status, baseUrl).toBe(200);
      }
    });
  });

  it('does not echo connection error text or upstream error bodies', async () => {
    const failing: typeof fetch = async () => {
      throw new Error('connect ECONNREFUSED 10.1.2.3:443 internal-host.corp');
    };
    await withServer(failing, {}, async (call) => {
      const res = await call({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-x' });
      expect(res.status).toBe(502);
      expect(res.text).toContain('UPSTREAM_NETWORK');
      expect(res.text).not.toMatch(/ECONNREFUSED|10\.1\.2\.3|internal-host/);
    });
    const rejecting: typeof fetch = async () =>
      new Response(JSON.stringify({ error: { message: 'secret upstream detail: account acct_123' } }), { status: 500, headers: { 'content-type': 'application/json' } });
    await withServer(rejecting, {}, async (call) => {
      const caption = await call({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-x' });
      expect(caption.text).toContain('UPSTREAM_ERROR');
      expect(caption.text).not.toContain('acct_123');
      const image = await call({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-x', imageProtocol: 'images' }, '/api/ai/generate');
      expect(image.text).not.toContain('acct_123');
    });
  });
});

describe('custom BYOK hosts require a Turnstile token', () => {
  const img = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const okPayload = JSON.stringify({ choices: [{ message: { content: JSON.stringify({ suggestions: [{ layout: 'top-caption', top: 'ok', bottom: '', tag: 't' }] }) } }] });
  const turnstileEnv = { TURNSTILE_SITE_KEY: 'site-key', TURNSTILE_SECRET_KEY: 'secret-key' };

  async function withServer(
    env: Record<string, string>,
    run: (ctx: { call: (byok: Record<string, string>, extra?: Record<string, unknown>, path?: string) => Promise<{ status: number; text: string }>; upstream: () => number; verifications: () => number }) => Promise<void>,
  ): Promise<void> {
    let upstream = 0;
    let verifications = 0;
    const fetchFn: typeof fetch = async (input, init) => {
      if (String(input).startsWith('https://challenges.cloudflare.com/')) {
        verifications += 1;
        const ok = String(init?.body ?? '').includes('good-token');
        return new Response(JSON.stringify({ success: ok }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      upstream += 1;
      return new Response(okPayload, { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const config = loadConfig({ STATIC_DIR: os.tmpdir(), AI_RATE_LIMIT_PER_MIN: '100', AI_BYOK_RATE_LIMIT_PER_MIN: '100', ...env });
    const server = createMemeServer({ config, aiDeps: { fetchFn, urlOptions: { lookupFn: async () => [{ address: '1.1.1.1' }] } } });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    try {
      await run({
        upstream: () => upstream,
        verifications: () => verifications,
        call: async (byok, extra = {}, path = '/api/ai/caption') => {
          const body = path === '/api/ai/caption' ? { imageDataUrl: img, locale: 'zh', style: 'work', byok, ...extra } : { prompt: 'cat', locale: 'zh', style: 'work', byok, ...extra };
          const res = await fetch('http://127.0.0.1:' + port + path, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.88' },
            body: JSON.stringify(body),
          });
          return { status: res.status, text: await res.text() };
        },
      });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  const custom = { baseUrl: 'https://llm.customer.example/v1', apiKey: 'sk-x' };

  it('calls a custom host only after the Turnstile token verifies', async () => {
    await withServer(turnstileEnv, async ({ call, upstream, verifications }) => {
      const ok = await call(custom, { turnstileToken: 'good-token' });
      expect(ok.status).toBe(200);
      expect(upstream()).toBe(1);
      expect(verifications()).toBe(1);
    });
  });

  it('rejects a custom host with a missing or invalid token and never contacts it', async () => {
    await withServer(turnstileEnv, async ({ call, upstream }) => {
      for (const extra of [{}, { turnstileToken: 'bad-token' }, { turnstileToken: 42 }]) {
        const res = await call(custom, extra);
        expect(res.status).toBe(403);
        expect(res.text).toContain('TURNSTILE_FAILED');
      }
      const image = await call({ ...custom, imageBaseUrl: 'https://img.customer.example/v1' }, {}, '/api/ai/generate');
      expect(image.status).toBe(403);
      expect(upstream()).toBe(0);
    });
  });

  it('still refuses non-HTTPS, non-443, userinfo and malformed hosts even with a valid token', async () => {
    await withServer(turnstileEnv, async ({ call, upstream }) => {
      for (const baseUrl of ['http://llm.customer.example/v1', 'https://llm.customer.example:8443/v1', 'https://u:p@llm.customer.example/v1', 'ftp://x', 'nonsense']) {
        const res = await call({ baseUrl, apiKey: 'sk-x' }, { turnstileToken: 'good-token' });
        expect(res.status, baseUrl).toBe(400);
        expect(res.text).toContain('BYOK_HOST_NOT_ALLOWED');
      }
      expect(upstream()).toBe(0);
    });
  });

  it('needs no token for preset hosts or operator-listed extra hosts', async () => {
    await withServer({ ...turnstileEnv, BYOK_EXTRA_HOSTS: 'llm.partner.example' }, async ({ call, upstream, verifications }) => {
      expect((await call({ baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-x' })).status).toBe(200);
      expect((await call({ baseUrl: 'https://llm.partner.example/v1', apiKey: 'sk-x' })).status).toBe(200);
      expect(upstream()).toBe(2);
      expect(verifications()).toBe(0);
    });
  });

  it('refuses custom hosts outright when Turnstile is not configured on the server', async () => {
    await withServer({}, async ({ call, upstream }) => {
      const res = await call(custom, { turnstileToken: 'good-token' });
      expect(res.status).toBe(400);
      expect(res.text).toContain('BYOK_HOST_NOT_ALLOWED');
      expect(upstream()).toBe(0);
    });
  });
});
