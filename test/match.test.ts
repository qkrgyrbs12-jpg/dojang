import test from 'node:test';
import assert from 'node:assert/strict';
import { norm, candidates, applyMap } from '../src/match.ts';
import type { FtcBrand } from '../src/types.ts';

const f = (brand: string, corp = '(주)가나'): FtcBrand =>
  ({ yr: '2024', brand, corp, kind: '치킨', stores: 1, opened: 0, ended: 0, cancelled: 0, transferred: 0, avgSales: null });
const names = (g: { name: string; aliases?: string[] }, rows: FtcBrand[]) =>
  candidates({ name: g.name, aliases: g.aliases ?? [] }, rows).map((c) => [c.row.brand, c.how]);

test('띄어쓰기, 기호, 대소문자, 괄호를 다듬는다', () => {
  assert.equal(norm('가나 치킨'), norm('가나치킨(GANA)'));
  assert.equal(norm('B-Q'), norm('bq'));
});

test('괄호 안 이름과 다른 이름으로도 찾는다', () => {
  assert.deepEqual(names({ name: 'GANA' }, [f('가나치킨(Gana)')]), [['가나치킨(Gana)', 'same']]);
  assert.deepEqual(names({ name: '지엔', aliases: ['가나치킨'] }, [f('가나치킨')]), [['가나치킨', 'same']]);
});

test('법인이 다른 같은 이름은 둘 다 보인다', () => {
  assert.equal(names({ name: '가나치킨' }, [f('가나치킨'), f('가나치킨', '다라')]).length, 2);
});

test('부분 일치는 뒤로, 두 글자 이하는 부분 일치에서 뺀다', () => {
  assert.deepEqual(names({ name: '가나치킨' }, [f('가나치킨 카페'), f('가나치킨')]), [['가나치킨', 'same'], ['가나치킨 카페', 'part']]);
  assert.deepEqual(names({ name: '가나' }, [f('가나치킨')]), []);
  assert.deepEqual(names({ name: '가나치킨' }, [f('치킨')]), []);
});

test('기호만 있는 이름끼리 같다고 하지 않는다', () => {
  assert.deepEqual(names({ name: '!!!' }, [f('???')]), []);
});

test('대조표에 있는 것만 잇는다', () => {
  const rows = [f('가나치킨'), f('가나치킨', '다라')];
  assert.equal(applyMap('g', { g: { brand: '가나치킨', corp: '다라' } }, rows)?.corp, '다라');
  assert.equal(applyMap('g', { g: null }, rows), null);
  assert.equal(applyMap('g', {}, rows), null);
  assert.equal(applyMap('constructor', {}, rows), null);
});
