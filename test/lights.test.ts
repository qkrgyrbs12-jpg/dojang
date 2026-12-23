import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { AS_OF, LIGHTS, SHUT } from '../src/lights.ts';
import { lightsPage } from '../src/steps.ts';
// @ts-expect-error 순수 JS
import { key, nth, question, toggle } from '../public/lights.js';

const files = readdirSync('public/lights').filter((f) => /^\d+\.json$/.test(f)).map((f) => ({ id: f.slice(0, -5), ...JSON.parse(readFileSync(`public/lights/${f}`, 'utf8')) }));

test('실은 자료: 셈이 맞고, 기간 안이며, 번지나 전화번호나 사람 이름이 없다', () => {
  assert.equal(files.reduce((t, f) => t + f.gone.length, 0), SHUT);
  for (const f of files) {
    const l = Object.values(LIGHTS).find((x) => x.id === f.id)!; assert.equal(f.gone.length, l.gone);
    assert.ok(l.found >= 0.5 * l.filed - 2 && l.found <= 1.2 * l.filed + 3, f.id);
    for (const [x, y, m, point, town] of f.gone) {
      assert.ok(Number.isInteger(x) && Number.isInteger(y)); assert.ok(m >= '2024-01' && m <= AS_OF.slice(0, 7), m);
      assert.ok(point === '' || /점$/.test(point), point); assert.doesNotMatch(town, /\d{3,}|\d-\d/, town);
    }
  }
});

test('질문은 기록에 있는 것만 말하고, 다섯 개까지 넣고 다시 누르면 뺀다', () => {
  const g = (p: string) => [1, 1, '2026-12', p, '경상남도 창원시 내서읍 중리'];
  assert.equal(question(g('마산내서중리점')), '마산내서중리점은 2026년 12월에 문을 닫았던데, 왜 닫았나요?');
  assert.match(question(g('')), /^중리 매장은/); assert.equal(nth('2024-01'), 0); assert.equal(nth('2026-12'), 35);
  let a: any[] = []; for (const p of ['가점', '나점', '다점', '라점', '마점']) a = toggle(a, g(p));
  assert.equal(a.length, 5); assert.equal(toggle(a, g('바점')), null); assert.equal(toggle(a, g('가점')).length, 4); assert.equal(key(g('가점')), '_shop-2026-12-가점');
});

test('화면: 자바스크립트 없이도 목록이 있고, 실을 수 없는 브랜드는 이유를 말한다', () => {
  const b = (slug: string) => ({ slug, name: slug, named: 1, trials: 1, services: 1, weekAnswers: 1, weekSources: [] });
  const f = { brand: 'x', corp: 'x', kind: '커피', host: null, stores: null, cost: null };
  const d: any = { gen: { week: '2026-12-21', questions: [{ slug: 'q', text: '', services: 1, brands: [b('이디야'), b('bhc')], sources: [] }] }, ftc: { 이디야: f, bhc: f } };
  const s = lightsPage(d, '이디야', JSON.stringify({ live: [1, 1], gone: [[0, 0, '2025-03', '<b>점', '서울특별시 중구 정동']] })).body.s;
  assert.match(s, /&lt;b&gt;점/); assert.doesNotMatch(s, /<b>점/); assert.match(s, /자리가 안 적힌 1곳/);
  assert.match(lightsPage(d, 'bhc', '').body.s, /보여 드리지 않습니다/); assert.equal(lightsPage(d, '없음', '').status, 404);
});
