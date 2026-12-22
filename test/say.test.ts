import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/index.ts';
import { refresh } from '../src/refresh.ts';
// @ts-expect-error 브라우저와 같이 쓰는 순수 JS
import { heard, claimsIn, match, slips, stampText } from '../public/say.js';

const short = (s: string) => heard(s).map((c: { k: string; per?: string; v: number }) => `${c.k}${c.per ?? ''} ${c.v}`).join(', ');
const f = { yr: '2025', stores: 6, opened: 0, gone: 3, avg: 157214, cost: 88300, costYr: '2025' };
const names = [{ slug: 'mok', names: ['목동버거'] }, { slug: 'mega', names: ['메가커피'] }, { slug: 'uji', names: ['우지'] }, { slug: 'juk', names: ['본죽'] }, { slug: 'jukbi', names: ['본죽&비빔밥'] }];

test('상담 자리의 말에서 무엇이 얼마인지 찾는다', () => {
  for (const [s, want] of [
    ['매출은 한 달에 5천만 원 정도 나옵니다. 창업비는 1억이면 됩니다', 'salesm 5000, cost 10000'],
    ['월 5천은 나오고 폐점은 거의 없어요', 'salesm 5000, gone 0'], ['매출이 월 오천만 원은 나와요', 'salesm 5000'], ['견적이 1억 나왔어요', ''],
    ['월 삼천은 가져가세요', 'profitm 3000'], ['월 천만 원은 남아요', 'profitm 1000'],
    ['일억 이천만 원 들어요', 'cost 12000'], ['8천만 원이면 차릴 수 있어요', 'cost 8000'], ['연매출 4억 찍습니다', 'salesy 40000'],
    ['저희 폐점은 거의 없어요', 'gone 0'], ['폐점률 1프로예요', 'gone null'], ['작년에만 새로 연 매장이 100개예요', 'opened 100'], ['전국에 매장 500개 있습니다', 'stores 500'],
  ] as const) assert.equal(short(s), want, s);
});

test('무엇의 숫자인지 모르면 버린다', () => {
  for (const s of ['평당 200만원이에요', '이천에도 매장이 있어요', '본사 매출은 6,147억 원입니다', '12월에 뵙겠습니다', '']) assert.equal(short(s), '', s);
});

test('AI 답변에서는 어느 브랜드인지 분명한 숫자만 고른다', () => {
  const pick = (s: string) => claimsIn(s, names).map((c: { slug: string; k: string; v: number }) => `${c.slug} ${c.k} ${c.v}`);
  assert.deepEqual(pick('1. **버거**: 목동버거는 8평에서 월평균 매출 5000만원이라는 사례가 있습니다.'), ['mok sales 5000']);
  assert.deepEqual(pick('| **메가커피** | 역세권 | 평균 연매출은 약 **4억 1,287만 원**, 공개 부담금은 약 **8,014만 원** |'), ['mega sales 41287', 'mega cost 8014']);
  assert.deepEqual(pick('#### 목동버거\n가맹점 수는 **6곳**입니다.\n## 다른 이야기\n가맹점 수는 90곳입니다.'), ['mok stores 6']);
  assert.deepEqual(pick('본죽&비빔밥 창업비용은 1억 215만원입니다.'), ['jukbi cost 10215'], '긴 이름이 먼저');
});

test('이름이 빠진 문장, 견준 차이, 업종 평균은 버린다', () => {
  for (const s of ['## 카페\n- . 공정위 데이터 기준 가맹점 수 4,500개 이상, 가맹점 연평균 매출 약 4.1억 원', '#### 목동버거\n매장당 매출은 메가커피보다 1억 1,897만 원 높아요.', '떡볶이 업종의 폐점률은 약 22%입니다.', '가맹점 수 400개 이상으로 좁히면 1위는 목동버거다.', '도우지역 매장 300개'])
    assert.deepEqual(claimsIn(s, names), [], s);
});

test('어느 해 숫자인지 다르면 다르다고 하지 않는다', () => {
  const g = { ...f, stores: 54, avg: 1200000 };
  const line = '목동버거: 2023년 무렵 자료 기준으로 월평균매출 5,111만원으로 1위였습니다. 가맹점이 24개 정도로 적어서 높게 잡힌 결과입니다.';
  const got = claimsIn(line, names);
  assert.equal(got.length, 2);
  for (const c of got) { const m = match(c, g); assert.equal(m.mark, '없음'); assert.match(m.ask, /어느 해/); }
  const [t] = claimsIn('목동버거 가맹점이 326개로 집계된 자료가 있습니다(시기가 다른 자료라 순위는 바뀔 수 있어요).', names);
  assert.equal(match(t, { ...f, stores: 492 }).mark, '없음');
  assert.equal(match({ k: 'sales', v: 41287, per: 'y', yr: '2025' }, { ...f, avg: 388440 }).mark, '없음', '공시한 해와 실적 해가 헷갈리는 말');
  assert.equal(match({ k: 'stores', v: 326, yr: '2024' }, { ...f, stores: 492 }).mark, '다름');
  assert.equal(match({ k: 'stores', v: 6, yr: '2025' }, f).mark, '같음');
});

test('공시와 맞댄 결과와 되물을 말', () => {
  const m = match({ k: 'sales', v: 5000, per: 'm', one: true }, f);
  assert.equal(m.mark, '다름'); assert.equal(stampText(m), '3.8배'); assert.match(m.filed, /한 달 1,310만원/); assert.match(m.ask, /나머지 매장/);
  assert.equal(stampText(match({ k: 'cost', v: 8830 }, f)), '같음'); assert.equal(stampText(match({ k: 'cost', v: 8600 }, f)), '비슷');
  assert.match(match({ k: 'gone', v: 0 }, f).ask, /3곳/); assert.equal(match({ k: 'gone', v: 0 }, { ...f, gone: 0 }).mark, '같음');
  assert.equal(match({ k: 'sales', v: 3000, per: 'm' }, { ...f, avg: null }).mark, '없음'); assert.equal(match({ k: 'profit', v: 1000 }, f).mark, '없음');
  assert.equal(match({ k: 'stores', v: 5 }, { ...f, stores: null, gone: null }).mark, '없음');
});

test('말로 한 금액에는 쉼표를 넣고, 「공시」를 두 번 쓰지 않는다', () => {
  assert.match(slips('순수익은 월 천만 원은 남아요', f).join(''), /<mark>1,000만 원<\/mark>/);
  const empty = { yr: null, stores: null, opened: null, gone: null, avg: null, cost: null, costYr: null };
  const h = ['순수익은 월 천만 원은 남아요', '매출은 월 오천만 원', '창업비는 1억', '매장 500개 있습니다', '폐점은 없어요'].flatMap((x) => slips(x, empty)).join('');
  assert.equal(h.match(/class="slip"/g)?.length, 5); assert.ok(!/<\/b> 공시/.test(h));
});

test('쪽지에 넣는 말은 글자로만 나온다', () => {
  const h = slips('<img src=x onerror=1> 매출은 월 5천만 원', f).join('');
  assert.ok(!h.includes('<img') && h.includes('&lt;img') && h.includes('<mark>5천만 원</mark>'));
});

const brand = { slug: 'mok', name: '목동버거', named: 3, trials: 24, services: 1, weekAnswers: 1, weekSources: [] };
const cost = { yr: '2025', brand: '목동버거', corp: '가', kind: '패스트푸드', total: 88300, fee: 0, edu: 0, deposit: 0, etc: 0 };
const ftc = { mok: { brand: '목동버거', corp: '가', kind: '패스트푸드', host: null, cost, stores: { yr: '2025', brand: '', corp: '', kind: '', stores: 6, opened: 0, ended: 0, cancelled: 0, transferred: 0, avgSales: 157214 } } };
const claim = { slug: 'mok', k: 'sales', v: 5000, per: 'm', one: true, q: ['목동버거는 월평균 매출 ', '5000만원', '이라는 <b>사례'], by: 'Claude' };
const q = { slug: 'restaurant-brands-best-general-7', text: '창업?', services: 6, sources: [], brands: [brand] };
const get = async (p: string, claims?: unknown[]) => {
  const gen = JSON.stringify({ week: '2026-12-20', questions: [{ ...q, ...(claims ? { claims } : {}) }] });
  const r = await handle(new Request('https://d.test' + p), { GENRANK_API_KEY: '', KV: { get: async (k: string) => (k === 'gen' ? gen : JSON.stringify(ftc)), put: async () => {} }, ASSETS: { fetch: async () => new Response('') } });
  return { r, t: await r.text() };
};

test('첫 화면과 질문지와 맞대기 쪽에 AI 가 한 말이 나온다', async () => {
  for (const p of ['/', '/b/mok', '/say', '/say?b=mok']) {
    const { r, t } = await get(p, [claim]);
    assert.equal(r.status, 200, p); assert.match(t, /5000만원/, p); assert.match(t, /1,310만원/, p);
    assert.ok(!t.includes('<b>사례') && !/undefined|NaN|\[object/.test(t), p);
  }
});

test('말이 하나도 없는 주와 예전 자료에서도 열린다', async () => {
  for (const c of [undefined, []]) for (const p of ['/', '/b/mok', '/say', '/say?b=zzz']) assert.equal((await get(p, c)).r.status, 200, p);
});

test('같은 주라도 말 토막 없이 저장됐으면 한 번 다시 읽고, 지난 측정은 지킨다', async () => {
  const prev = { week: '2026-12-13', named: { q1: ['a'] } };
  let saved = JSON.stringify({ week: '2026-12-20', prev, questions: [{ slug: 'q1', brands: [] }] });
  const raw = { question: { slug: 'q1', text: '?' }, models: [{ model_id: 'x/claude-haiku' }], entities: [{ id: '1', slug: 'mok', name: '목동버거' }], cells_4w: { cells: [{ model_id: 'x/claude-haiku', entity_id: '1', trials: 4, mentions: 1 }] },
    responses: [{ model_id: 'x/claude-haiku', response_text: '앞머리 비밀. 목동버거는 월평균 매출 5000만원입니다. 꼬리 비밀.', entities: [{ id: '1' }], citations: [] }] };
  const e = { GENRANK_API_KEY: 'k', KV: { get: async () => saved, put: async (_: string, v: string) => { saved = v; } } };
  const deps = { sleep: async () => {}, fetch: async (u: string) => Response.json(u.includes('/runs') ? { runs: [{ week_start: '2026-12-20', scope: 'national', status: 'completed' }] } : u.includes('/results') ? raw : { questions: [{ slug: 'q1', status: 'active', region_id: null }] }) };
  assert.equal(await refresh(e, deps), 'updated');
  const g = JSON.parse(saved);
  assert.deepEqual(g.prev, prev); assert.equal(g.questions[0].claims[0].by, 'Claude'); assert.ok(!saved.includes('비밀'));
  assert.equal(await refresh(e, deps), 'same');
});
