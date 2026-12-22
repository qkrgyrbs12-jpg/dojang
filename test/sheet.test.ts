import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSheet, won } from '../src/sheet.ts';
import type { FtcBrand, FtcCost, GenBrand } from '../src/types.ts';

const g: GenBrand = { slug: 'gana', name: '가나치킨', named: 19, trials: 24, services: 5, ownCited: 3 };
const f: FtcBrand = { yr: '2024', brand: '가나치킨', corp: '가나', kind: '치킨', stores: 100, opened: 5, ended: 4, cancelled: 6, transferred: 7, avgSales: 360000 };
const c: FtcCost = { yr: '2024', brand: '가나치킨', corp: '가나', total: 120000 };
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
  assert.match(q.ftc, /공시하지 않음/);
  assert.doesNotMatch(q.ftc, /\d원/);
});

test('예산을 넘을 때만 예산 질문', () => {
  assert.ok(ids(g, f, c, 10000).includes('budget'));
  assert.ok(!ids(g, f, c, 12000).includes('budget'));
  assert.ok(!ids(g, f, c, null).includes('budget'));
  assert.ok(!ids(g, f, { ...c, total: null }, 1).includes('budget'));
});

test('출처를 연결하지 못했으면 0개라 하지 않는다', () => {
  const s = (own: number | null) => buildSheet({ ...g, ownCited: own }, f, c, null).find((x) => x.id === 'source')!.gen;
  assert.match(s(null), /확인 못 함/);
  assert.match(s(0), /본사 사이트를 출처로 댄 답변은 없/);
  assert.match(s(3), /3개/);
});

test('공시가 없어도 질문이 셋 이상', () => {
  const q = buildSheet(g, null, null, 5000);
  assert.ok(q.length >= 3);
  for (const x of q) assert.match(x.ftc, /공시에서 찾지 못함/);
});

test('모든 질문에 짝이 있고 금지어가 없다', () => {
  for (const q of [...buildSheet(g, f, c, 1), ...buildSheet(g, null, null, null)]) {
    assert.ok(q.gen && q.ftc && q.ask.endsWith('?'), q.id);
    assert.doesNotMatch(q.gen + q.ftc + q.ask, /위험|안전|추천합니다|AI 기반|한눈에|인사이트|스마트한|NaN|undefined|null/);
  }
});
