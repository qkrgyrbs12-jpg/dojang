import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error 브라우저용 순수 JS
import { parseManwon, compare, waiting, progress } from '../public/note.js';

test('사람이 적는 금액을 만원으로', () => {
  for (const [s, v] of [['3,000', 3000], ['3000만', 3000], ['3000만원', 3000], ['1억 2천', 12000], ['1억2천만원', 12000], ['1억', 10000], ['1.5억', 15000], ['2천', 2000]] as const) assert.equal(parseManwon(s), v, s);
  for (const s of ['', ' ', '-5', 'abc', '0', '만', '1e9', '999999999999']) assert.equal(parseManwon(s), null, s);
});

test('들은 숫자와 공시를 견준다', () => {
  assert.equal(compare('m', '', 360000), '');
  assert.match(compare('m', '4000', 360000), /공시 월평균보다 1,000만원 많습니다/);
  assert.match(compare('c', '9000', 120000), /공시 합계보다 3,000만원 적습니다/);
  assert.match(compare('m', '3000', 360000), /거의 같습니다/);
  assert.match(compare('m', '3000', 0), /견줄 공시가 없으니/);
  assert.match(compare('m', 'abc', 360000), /읽지 못했습니다/);
});

test('늦어지면 두 단계로 알린다', () => {
  assert.equal(waiting(300), '');
  assert.match(waiting(3000), /늦어지고/);
  assert.match(waiting(10000), /다시 눌러/);
});

test('적어 둔 질문지는 물은 수와 그 뒤 달라진 것을 말한다', () => {
  const v = { opened: true, sales: false, m: '3000', _total: 7, _week: '2026-12-13' };
  assert.equal(progress({ ...v, _week: '2026-12-20' }, '2026-12-20', [], [], 'a'), '7개 중 1개 물음');
  assert.match(progress(v, '2026-12-20', [], ['a'], 'a'), /빠졌습니다/);
  assert.match(progress(v, '2026-12-20', [], [], 'a'), /새 측정/);
});
