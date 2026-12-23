import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cite, day, GR, kindIndex, type Data } from '../src/pages.ts';
import { ask, bell, countPage, dark, fill, lightsIndex } from '../src/steps.ts';

const b = { slug: 'a', name: '가 브랜드', named: 2, trials: 24, services: 6, weekAnswers: 1, weekSources: [] };
const d = { gen: { week: '2026-12-20', questions: [{ slug: 'q1', text: '창업하기 좋은 곳', services: 6, brands: [b] }] }, ftc: { a: { kind: '커피', name: '가', corp: '나', stores: { yr: '2025', avgSales: 120000, stores: 10, opened: 1, ended: 1, cancelled: 0 } } } } as unknown as Data;

test('GenRank 자료가 나오는 화면마다 그 쪽으로 가는 링크와 측정 날짜가 있다', () => {
  const pages = { cite: cite(d, b as never), fill: fill(d), dark: dark(d), bell: bell(d, 'a', new URLSearchParams()).body, ask: ask(d, 'a').body, count: countPage(d, 'a').body, lights: lightsIndex(d).body, kinds: kindIndex(d).body };
  for (const [k, v] of Object.entries(pages)) { assert.ok(v.s.includes('href="https://www.genrank.com'), k); assert.ok(v.s.includes(day('2026-12-20')), k); }
  const l = lightsIndex(d).body.s; assert.ok(l.indexOf(`${GR}/`) < l.indexOf('<ul class="rows'), '출처가 긴 목록 앞에 있다');
  assert.match(readFileSync('src/steps.ts', 'utf8').split('export function lightsPage')[1]!, /\$\{cite\(d, b\)\}/);
});
