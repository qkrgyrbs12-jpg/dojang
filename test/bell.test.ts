import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error 브라우저와 같이 쓰는 순수 JS
import { board, pace, readMan, readSet } from '../public/bell.js';
import { handle } from '../src/index.ts';

const set = readSet(() => null);

test('매출을 손님 간격으로', () => {
  const one = { price: 10000, hours: 10, days: 30 }, a = pace(5000, one), b = pace(1310, one);
  assert.deepEqual([a.times.length, Math.round(a.every)], [167, 216]);
  assert.deepEqual([b.times.length, Math.round(b.every)], [44, 824]);
  assert.ok(a.times.at(-1)! < 36000);
  assert.equal(pace(1, one).times.length, 0, '하루 한 번이 안 되면 울리지 않는다');
  assert.ok(pace(100000, { ...one, price: 1000 }).dense);
});

test('적은 매출과 가정 읽기', () => {
  for (const [s, v] of [['5,000', 5000], ['3천', 3000], ['1억 2천', 12000], ['0', null], ['abc', null], ['20억', null], [null, null]] as const) assert.equal(readMan(s), v, String(s));
  const g = (o: Record<string, string>) => readSet((k: string) => o[k] ?? null);
  assert.deepEqual(g({ price: '8,000', hours: '12', days: '26' }), { price: 8000, hours: 12, days: 26 });
  assert.deepEqual(g({ price: '0', hours: '99', days: 'x' }), { price: 14309, hours: 10.6, days: 27.7 });
  assert.deepEqual(readSet((k: string) => ({ hours: '10.5' } as Record<string, string>)[k] ?? null, { price: 5704, hours: 11.4, days: 28 }), { price: 5704, hours: 10.5, days: 28 });
});

test('종 화면은 출처를 가르고 이름을 글자로만 쓴다', () => {
  const b = { slug: 'x', name: '<b>"가', avg: 157200, yr: '2025', week: '2026-12-20' };
  const h = board(b, { man: 5000, who: 'heard' }, set);
  assert.match(h, /들은 말대로면/); assert.match(h, /126명/); assert.match(h, /33명/); assert.match(h, /3\.8배/);
  assert.match(h, /2025년 공시\(2024년 실적\)/);
  assert.ok(!h.includes('<b>"가') && !/undefined|NaN|\[object|null</.test(h));
  assert.match(board(b, { man: 5000, who: 'ex' }, set), /예로 월 5,000만원이면/);
  const none = board({ ...b, avg: null, yr: null }, { man: 5000, who: 'heard' }, set);
  assert.match(none, /평균매출 금액이 없어/); assert.ok(!/공시 평균은|NaN|null년/.test(none));
  assert.match(board({ ...b, avg: 1200000 }, { man: 5000, who: 'heard' }, set), /공시 평균이 <strong>2\.0배/);
});

const brand = (slug: string, name: string) => ({ slug, name, named: 5, trials: 24, services: 3, weekAnswers: 1, weekSources: [] });
const filing = (name: string, avgSales: number | null) => ({ brand: name, corp: name, kind: '치킨', host: null, cost: null, stores: { yr: '2025', brand: name, corp: '', kind: '치킨', stores: 9, opened: 1, ended: 2, cancelled: 0, transferred: 0, avgSales } });
const kv: Record<string, string> = {
  gen: JSON.stringify({ week: '2026-12-20', questions: [{ slug: 'restaurant-brands-best-general-7', text: '창업?', services: 6, sources: [], brands: [brand('low', '낮은집'), brand('high', '높은집'), brand('none', '빈집')],
    claims: [{ slug: 'high', k: 'sales', v: 60000, per: 'y', q: ['연매출은 ', '6억원', '입니다'], by: 'ChatGPT' }] }] }),
  ftc: JSON.stringify({ low: filing('낮은집', 157200), high: filing('높은집', 480000), none: filing('빈집', null) }),
};
const env = { GENRANK_API_KEY: '', KV: { get: async (k: string) => kv[k] ?? null, put: async () => {} }, ASSETS: { fetch: async () => new Response('') } };
const get = async (p: string) => { const r = await handle(new Request('https://d.test' + p), env); return { r, t: await r.text() }; };

test('종 주소', async () => {
  assert.match((await get('/bell/low?m=5000')).t, /들은 말대로면[\s\S]*106명[\s\S]*28명[\s\S]*치킨집 172곳/);
  assert.match((await get('/bell/high')).t, /이번 주 AI 말대로면[\s\S]*월 5,000만원/);
  assert.match((await get('/bell/low')).t, /예로 월 5,000만원이면/);
  assert.match((await get('/bell/low?m=abc')).t, /읽지 못했습니다/);
  assert.match((await get('/bell/none?m=3000')).t, /평균매출 금액이 없어/);
  assert.equal((await get('/bell/zzz')).r.status, 404);
  const { t } = await get('/bell/low?m=5000');
  assert.match(t, /canonical" href="https:\/\/d\.test\/bell\/low"/, '들은 말은 대표 주소에 넣지 않는다');
  assert.ok(!/<title>[^<]*5,?000/.test(t));
  const { r } = await get('/bell?b=low&m=5%2C000');
  assert.equal(r.status, 303); assert.equal(r.headers.get('location'), '/bell/low?m=5%2C000');
  assert.equal((await get('/bell')).r.headers.get('location'), '/');
});

test('월 2,000만원에 못 미치는 곳은 이름과 계산을 모두 밝힌다', async () => {
  const { r, t } = await get('/pace');
  assert.equal(r.status, 200);
  assert.match(t, /2곳 중 1곳/); assert.match(t, /낮은집/); assert.match(t, /1,310만원/); assert.match(t, /하루 28명/);
  assert.ok(!t.includes('높은집'));
  assert.match((await get('/')).t, /부른 2곳 중 <strong>1곳<\/strong>은 가맹점 평균매출이/);
  const map = (await get('/sitemap.xml')).t;
  assert.ok(map.includes('/pace') && map.includes('/bell/low') && !map.includes('/bell/none'));
});
