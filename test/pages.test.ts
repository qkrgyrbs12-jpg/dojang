import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, readBudget } from '../src/index.ts';
import { kinds, uniq } from '../src/pages.ts';

const EVIL = '<script>alert("1")</script>&\'';
const b = (slug: string, name: string, named: number) => ({ slug, name, named, trials: 24, services: 3, weekAnswers: 1, weekSources: ['x.kr'] });
const filing = (brand: string, total: number | null, opened = 1, ended = 9) => ({ brand, corp: '(주)가나', kind: '치킨', host: null, cost: { yr: '2025', brand, corp: '', kind: '치킨', total, fee: 0, edu: 0, deposit: 0, etc: 0 }, stores: { yr: '2024', brand, corp: '', kind: '치킨', stores: 9, opened, ended, cancelled: 0, transferred: 0, avgSales: 360000 } });
const gen = { week: '2026-12-20', questions: [
  { slug: 'restaurant-brands-best-general-7', text: '창업하기 좋은 곳?', services: 6, sources: [], brands: [b('가나', '가나치킨', 9), b('evil', EVIL, 5), b('no', '없는공시', 1)] },
  { slug: 'q2', text: '맛있는 곳?', services: 6, sources: [{ domain: 'x.kr', answers: 1 }], brands: [b('가나', '가나치킨', 20), b('dara', '다라치킨', 2)] },
] };
const ftc = { 가나: filing('가나치킨', 120000), evil: filing(EVIL, 50000, 9, 1), dara: filing('다라', null) };
const env = (kv: Record<string, string>) => ({ GENRANK_API_KEY: '', KV: { get: async (k: string) => kv[k] ?? null, put: async () => {} }, ASSETS: { fetch: async () => new Response('img') } });
const full = env({ gen: JSON.stringify(gen), ftc: JSON.stringify(ftc) });
const get = async (p: string, e = full) => { const r = await handle(new Request('https://d.test' + p), e); return { r, t: await r.text() }; };

test('이름에 태그가 있어도 글자로만 나온다', async () => {
  for (const p of ['/', '/b/evil', '/c/' + encodeURIComponent('치킨'), '/sheet?b=evil', '/q/restaurant-brands-best-general-7']) {
    const { r, t } = await get(p);
    assert.equal(r.status, 200, p);
    assert.ok(!t.includes('<script>alert') && t.includes('&lt;script&gt;'), p);
    assert.ok(!/undefined|NaN|\[object|null/.test(t), p);
  }
  assert.match((await get('/')).r.headers.get('content-security-policy')!, /script-src 'self'/);
});

test('없는 브랜드는 404, 잘못된 주소도 안내', async () => {
  for (const p of ['/b/zzz', '/c/zzz', '/q/zzz', '/x', '/b/%E0%A4%A', '/b/a/b']) { const { r, t } = await get(p); assert.equal(r.status, 404, p); assert.match(t, /다시 고르기/); }
});

test('자료가 없거나 깨지면 503', async () => {
  assert.equal((await get('/', env({}))).r.status, 503);
  assert.equal((await get('/', env({ gen: '{', ftc: '{}' }))).r.status, 503);
});

test('쪽마다 제목과 설명과 공유 그림이 다르다', async () => {
  const pages = await Promise.all(['/', '/b/dara', '/b/evil', '/how', '/c/'].map((p) => get(p)));
  const pick = (re: RegExp) => new Set(pages.map(({ t }) => re.exec(t)?.[1]));
  assert.equal(pick(/<title>(.*?)<\/title>/).size, 5);
  assert.equal(pick(/name="description" content="(.*?)"/).size, 5);
  assert.match(pages[1]!.t, /og:image" content="https:\/\/d\.test\/og\/dara\.png/);
});

test('창업 질문을 먼저 쓰고, GenRank 링크와 측정 주를 단다', async () => {
  const { t } = await get('/b/' + encodeURIComponent('가나'));
  assert.match(t, /24개 가운데 9개/);
  assert.match(t, /genrank\.com\/ko-kr\/q\/restaurant-brands-best-general-7/);
  assert.match(t, /2026년 12월 20일/);
  assert.match((await get('/b/dara')).t, /손님이 묻는 말/);
});

test('질문지는 3장까지, 예산은 공유 주소에 넣지 않는다', async () => {
  const { r, t } = await get('/sheet?b=evil&b=evil&b=no&b=dara&b=' + encodeURIComponent('가나') + '&budget=5%2C000');
  assert.equal((t.match(/data-sheet=/g) ?? []).length, 3);
  assert.equal(r.headers.get('cache-control'), 'private, no-store');
  assert.ok(!/data-url="[^"]*budget/.test(t));
  assert.equal((await get('/sheet')).r.status, 400);
  assert.match((await get('/sheet?budget=5000&b=' + encodeURIComponent('가나'))).t, /예산을 넘는 금액/);
});

test('예산 읽기', () => {
  assert.equal(readBudget('5,000'), 5000);
  for (const s of [null, '', '-1', 'abc', '1.5', '99999999']) assert.equal(readBudget(s), null);
});

test('사이트맵에는 공시가 이어진 브랜드만', async () => {
  const { t } = await get('/sitemap.xml');
  assert.ok(t.includes('/b/dara') && !t.includes('/b/no<') && !t.includes('<script>'));
});

test('읽기 말고는 받지 않는다', async () => {
  assert.equal((await handle(new Request('https://d.test/', { method: 'POST' }), full)).status, 405);
});

test('같은 공시를 두 이름으로 불러도 한 번만 센다', () => {
  const d = { gen, ftc: { ...ftc, dara: ftc.가나 } };
  assert.deepEqual(uniq(d, ['가나', 'dara', 'evil', 'no']), ['가나', 'evil', 'no']);
  assert.equal(kinds(d)[0]![1].length, 2);
});
