import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
// @ts-expect-error 브라우저와 같이 쓰는 순수 JS
import { expect, finish, hoursToTell, jung, result } from '../public/app.js';
import { handle } from '../src/index.ts';
import { baseOf } from '../src/survey.ts';

const chicken = { slug: 'x', price: 16487, hours: 10.4, days: 28.5, share: 37 / 58.7, filed: 1310 };

test('30분에 가게 앞에서 보일 손님', () => {
  // 5,000만원 / 16,487원 / 28.5일 = 106.4명, 10.4시간 가운데 30분, 배달 아닌 몫 63%
  const e = expect(5000, chicken, 1800);
  assert.ok(Math.abs(e.x - 3.225) < 0.01, String(e.x));
  assert.deepEqual([e.lo, e.hi], [0, 7], '푸아송 95%');
  assert.deepEqual([expect(1, chicken, 60).lo, expect(1, chicken, 60).hi], [0, 0]);
  const big = expect(100000, { ...chicken, price: 1000 }, 1800); assert.ok(big.lo < big.x && big.x < big.hi);
});

test('세던 기록은 시각으로 끝낸다', () => {
  assert.equal(finish({ t0: 0, taps: [1] }, 59_000), null);
  assert.deepEqual(finish({ t0: 0, taps: [5, 1799, 2500] }, 9_000_000), { at: 0, sec: 1800, n: 2 }, '늦게 돌아와도 30분까지만');
  assert.deepEqual(finish({ t0: 1000, taps: [5, 9] }, 601_000), { at: 1000, sec: 600, n: 2 });
});

test('正 자와 결과 글', () => {
  assert.equal(jung(0), ''); assert.equal(jung(7).split('<svg').length - 1, 2); assert.equal(jung(7).split('<path').length - 1, 7);
  const r = result([{ at: 0, sec: 1800, n: 4 }], chicken, 5000);
  assert.match(r, /들은 말대로면/); assert.match(r, /공시 평균대로면/); assert.ok(!/NaN|undefined|거짓|추천/.test(r));
  assert.ok(!/공시 평균대로면/.test(result([{ at: 0, sec: 1800, n: 4 }], { ...chicken, filed: null }, null)));
});

test('여러 번 센 것은 합치고, 얼마나 더 세야 갈리는지 말한다', () => {
  const h = hoursToTell(5000, 1310, chicken)!, a = expect(1310, chicken, h * 3600), b = expect(5000, chicken, h * 3600);
  assert.ok(a.hi < b.lo && h > 0.5, String(h)); assert.equal(hoursToTell(2000, 2000, chicken), null);
  const one = { at: 0, sec: 1800, n: 3 };
  assert.match(result([one], chicken, 5000), new RegExp(`모두 ${h}시간쯤`));
  const many = result(Array(h * 2).fill(one), chicken, 5000); assert.ok(!many.includes('겹칩니다')); assert.match(many, new RegExp(`>${h * 6}명<`));
  assert.match(result([one], chicken, 1320), /가르기 어렵습니다/);
});

test('조사 평균은 업종을 따르고 없으면 전체', () => {
  assert.equal(baseOf('커피').price, 5704); assert.equal(baseOf('없는업종').n, 3138); assert.equal(baseOf(undefined).n, 3138);
});

const b = { slug: 'low', name: '<i>낮은집', named: 5, trials: 24, services: 3, weekAnswers: 1, weekSources: [] };
const kv: Record<string, string> = {
  gen: JSON.stringify({ week: '2026-12-20', questions: [{ slug: 'restaurant-brands-best-general-7', text: '창업?', services: 6, sources: [], brands: [b, { ...b, slug: 'nofile' }] }] }),
  ftc: JSON.stringify({ low: { brand: 'a', corp: 'b', kind: '치킨', host: null, cost: null, stores: { yr: '2025', brand: 'a', corp: '', kind: '치킨', stores: 9, opened: 1, ended: 2, cancelled: 0, transferred: 0, avgSales: 157200 } } }),
};
const env = { GENRANK_API_KEY: '', KV: { get: async (k: string) => kv[k] ?? null, put: async () => {} }, ASSETS: { fetch: async () => new Response('') } };
const get = async (p: string) => { const r = await handle(new Request('https://d.test' + p), env); return { r, t: await r.text() }; };

test('앱 화면 주소', async () => {
  for (const p of ['/ask/low', '/count/low', '/my']) {
    const { r, t } = await get(p);
    assert.equal(r.status, 200, p); assert.match(t, /name="robots" content="noindex"/); assert.ok(!t.includes('<i>') && !/undefined|NaN|\[object/.test(t.replace(/<i><\/i>/, '')) || p === '/count/low', p);
    assert.match(r.headers.get('content-security-policy')!, /connect-src 'self'; manifest-src 'self'/);
  }
  for (const p of ['/ask/zzz', '/count/zzz', '/ask/nofile', '/count/nofile', '/my/x']) assert.equal((await get(p)).r.status, 404, p);
  assert.ok(!/\/ask\/|\/count\/|\/my/.test((await get('/sitemap.xml')).t));
  const ids = (t: string, re: RegExp) => [...t.matchAll(re)].map((m) => m[1]);
  assert.deepEqual(ids((await get('/ask/low')).t, /data-id="([^"]+)"/g), ids((await get('/b/low')).t, /type="checkbox"[^>]*data-k="([^"]+)"/g), '상담 중과 질문지는 같은 칸을 쓴다');
});

test('설치에 필요한 파일이 모두 있다', async () => {
  const m = JSON.parse(readFileSync('public/app.webmanifest', 'utf8')); assert.equal(m.display, 'standalone');
  const { t } = await get('/');
  const files = [...m.icons.map((i: { src: string }) => i.src), ...[...t.matchAll(/(?:href|src)="(\/[^"]+\.[a-z0-9]+)"/g)].map((x) => x[1]), ...[...readFileSync('public/style.css', 'utf8').matchAll(/url\(([^)]+)\)/g)].map((x) => x[1]), '/sw.js', '/bell.mp3'];
  for (const f of files) assert.ok(existsSync('public' + f), f);
});
