import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSheet, won } from '../src/sheet.ts';
import type { FtcBrand, FtcCost, GenBrand } from '../src/types.ts';

const g: GenBrand = { slug: 'gana', name: '가나치킨', named: 19, trials: 24, services: 5, weekAnswers: 4, weekSources: ['blog.naver.com', 'franchise.gana.kr', 'notgana.kr'] };
const f: FtcBrand = { yr: '2024', brand: '가나치킨', corp: '가나', kind: '치킨', stores: 100, opened: 5, ended: 4, cancelled: 6, transferred: 7, avgSales: 360000 };
const c: FtcCost = { yr: '2024', brand: '가나치킨', corp: '가나', kind: '치킨', total: 120000, fee: 10000, edu: 2000, deposit: 5000, etc: 103000 };
const ids = (...a: Parameters<typeof buildSheet>) => buildSheet(...a).map((q) => q.id);

test('천원 단위를 사람이 읽는 돈으로', () => {
  assert.equal(won(360000), '3억 6,000만원');
  assert.equal(won(120000), '1억 2,000만원');
  assert.equal(won(98000), '9,800만원');
  assert.equal(won(100000), '1억원');
  assert.equal(won(99999.9), '1억원');
});

test('끝난 곳이 새로 연 곳보다 많으면 맨 앞에서 묻는다', () => {
  const q = buildSheet(g, f, c, null)[0]!;
  assert.equal(q.id, 'closed');
  assert.match(q.gen, /24개 가운데 19개/);
  assert.match(q.ftc, /새로 연 곳 5곳, 끝난 곳 10곳/);
});

test('그렇지 않으면 closed 대신 opened', () => {
  const r = ids(g, { ...f, opened: 50 }, c, null);
  assert.ok(!r.includes('closed') && r.includes('opened'));
});

test('명의변경이 없으면 묻지 않는다', () => {
  assert.ok(ids(g, f, c, null).includes('transfer'));
  assert.ok(!ids(g, { ...f, transferred: 0 }, c, null).includes('transfer'));
});

test('평균매출이 없으면 0원이라 하지 않는다', () => {
  const q = buildSheet(g, { ...f, avgSales: null }, c, null).find((x) => x.id === 'sales')!;
  assert.match(q.ftc, /평균매출 금액이 없음/);
  assert.doesNotMatch(q.ftc, /\d원/);
});

test('예산을 넘을 때만 예산 질문', () => {
  assert.ok(ids(g, f, c, 10000).includes('budget'));
  assert.ok(!ids(g, f, c, 12000).includes('budget'));
  assert.ok(!ids(g, f, c, null).includes('budget'));
  assert.ok(!ids(g, f, { ...c, total: null }, 1).includes('budget'));
});

test('본사 주소는 하위 주소까지만 같은 곳으로 본다', () => {
  const s = (host: string | null, b = g) => buildSheet(b, f, c, null, host).find((x) => x.id === 'source')!.gen;
  assert.match(s('gana.kr'), /4개가 댄 출처 3곳 가운데 1곳이 본사 사이트\(franchise\.gana\.kr\)/);
  assert.match(s('other.kr'), /본사 사이트는 없/);
  assert.match(s(null), /blog\.naver\.com/);
  assert.match(s('gana.kr', { ...g, weekSources: [] }), /출처를 밝히지 않/);
  assert.match(s('gana.kr', { ...g, weekAnswers: 0, weekSources: [] }), /이번 주에는/);
});

test('매장 수만 공시에서 못 찾았으면 등록 이름을 묻지 않는다', () => {
  const r = ids(g, null, c, null);
  assert.ok(r.includes('stores') && !r.includes('filed'));
});

test('공시가 없어도 질문이 셋 이상', () => {
  const q = buildSheet(g, null, null, 5000);
  assert.ok(q.length >= 3);
  for (const x of q) assert.match(x.ftc, /공시에서 찾지 못함/);
});

test('금액 항목 말고는 모든 질문에 AI 답변과 공시가 짝으로 있고 금지어가 없다', () => {
  for (const q of [...buildSheet(g, f, c, 1), ...buildSheet(g, null, null, null)]) {
    assert.ok((q.gen || ['etc', 'deposit', 'fee', 'budget'].includes(q.id)) && q.ftc && q.ask.endsWith('?'), q.id);
    assert.doesNotMatch(q.gen + q.ftc + q.ask, /위험|안전|추천합니다|AI 기반|한눈에|인사이트|스마트한|NaN|undefined|null/);
  }
});

test('창업 금액 항목마다 묻고, 없는 항목은 묻지 않는다', () => {
  const r = buildSheet(g, null, c, null);
  assert.match(r.find((x) => x.id === 'deposit')!.ftc, /보증금 500만원/);
  assert.match(r.find((x) => x.id === 'etc')!.ftc, /1억 300만원/);
  assert.match(r.find((x) => x.id === 'fee')!.ftc, /가맹금 1,000만원, 교육비 200만원/);
  const z = ids(g, null, { ...c, fee: 0, edu: 0, deposit: 0, etc: 0 }, null);
  assert.ok(!z.includes('deposit') && !z.includes('etc') && !z.includes('fee'));
});

test('자료를 못 받은 것을 공시가 없다고 쓰지 않는다', () => {
  for (const x of buildSheet(g, null, c, null)) assert.doesNotMatch(x.ftc, /찾지 못함|공시하지 않음/);
});

test('공시한 해와 실적이 난 해를 나눠 적는다', () => {
  const r = buildSheet(g, f, c, null);
  assert.match(r[0]!.ftc, /2024년 공시\(2023년 실적\) 가맹점 100곳/);
  assert.match(r.find((x) => x.id === 'sales')!.ftc, /2024년 공시\(2023년 실적\) 평균매출/);
});

test('가맹점이 없거나 새로 연 곳이 없으면 맞는 질문으로 바꾼다', () => {
  const zero = buildSheet(g, { ...f, stores: 0, opened: 0, ended: 0, cancelled: 0, transferred: 0, avgSales: null }, c, null);
  assert.equal(zero[0]!.id, 'first');
  assert.match(zero.find((x) => x.id === 'sales')!.ask, /직영점/);
  assert.equal(ids(g, { ...f, opened: 0, ended: 0, cancelled: 0 }, c, null)[0], 'still');
});
