import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, isStale, readBudget } from '../src/index.ts';
import { kinds, moved, tally, uniq } from '../src/pages.ts';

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

test('명단의 숫자는 같은 셈에서 나오고, 계산과 GenRank 링크를 함께 적는다', async () => {
  assert.deepEqual(tally({ gen, ftc }), { all: ['가나', 'evil', 'no'], filed: ['가나', 'evil'], more: ['가나'] });
  const { r, t } = await get('/gap');
  assert.equal(r.status, 200);
  assert.match(t, /끝난 가맹점이 더 많은 1곳/);
  assert.match(t, /끝난 곳 9\(종료 9, 해지 0\)에서 새로 연 곳 1을 빼면 8곳/);
  assert.match(t, /뺀 1개: 없는공시/);
  assert.match(t, /genrank\.com\/ko-kr\/e\//);
  assert.ok(!/undefined|NaN|\[object/.test(t));
  assert.match((await get('/')).t, /부른 2곳 중 <strong>1곳/);
});

test('달라진 브랜드는 주별 답변으로 견주고, 지난 측정이 없으면 없다고 한다', async () => {
  const q = { ...gen.questions[0]!, brands: [b('가나', '가나치킨', 9), { ...b('evil', EVIL, 5), weekAnswers: 0 }] };
  const g = { ...gen, questions: [q, gen.questions[1]!], prev: { week: '2026-12-13', named: { [q.slug]: ['evil'] } } };
  const m = moved({ gen: g, ftc }, q)!;
  assert.deepEqual([m.before, m.now, m.came.map((x) => x.slug), m.left.map((x) => x.slug)], [1, 1, ['가나'], ['evil']]);
  const alias = { ...ftc, evil: ftc.가나 };
  assert.deepEqual([moved({ gen: g, ftc: alias }, q)!.came.length, moved({ gen: g, ftc: alias }, q)!.left.length], [0, 0], '이름만 다르게 부른 것은 달라진 것이 아니다');
  const e = env({ gen: JSON.stringify(g), ftc: JSON.stringify(ftc) });
  const { t } = await get('/week', e);
  assert.match(t, /새로 나온 1곳/); assert.match(t, /2026년 12월 13일/); assert.ok(!t.includes('<script>alert'));
  assert.match((await get('/week')).t, /아직 견줄 지난 측정이 없습니다/);
});

test('새 주를 오래 못 받으면 화면에 알린다', async () => {
  assert.equal(isStale('2026-12-20', Date.parse('2026-12-31')), false);
  const r = await handle(new Request('https://d.test/how'), full, Date.parse('2027-01-05'));
  assert.match(await r.text(), /새 주 측정을 아직 받지 못해 2026년 12월 20일/);
});

test('자료 모양이 어긋나도 오류 대신 안내가 나온다', async () => {
  const { r, t } = await get('/', env({ gen: '{"week":"2026-12-20","questions":[]}', ftc: '{}' }));
  assert.equal(r.status, 503); assert.match(t, /자료를 불러오지 못했습니다/);
});
