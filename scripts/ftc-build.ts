/** 공정위 공시를 받아 대조표로 이은 브랜드만 tmp/ftc.json 에 담는다. 가장 최근 연도의 값을 쓴다.
 *  실행: node --env-file=<키 파일> scripts/ftc-build.ts   올리기: README 참고 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fetchAll, parseCosts, parseStores } from '../src/ftc.ts';
import type { BrandMap } from '../src/match.ts';
import type { Filing } from '../src/types.ts';

const key = process.env.DATA_GO_KR_KEY!;
const y = new Date().getFullYear();
const years = [y, y - 1, y - 2].map(String);
const load = async <T>(service: string, op: string, parse: (x: unknown) => T[]) =>
  (await Promise.all(years.map(async (yr) => parse(await fetchAll(service, op, key, yr))))).flat();

const [stores, costs] = await Promise.all([
  load('FftcBrandFrcsStatsService', 'getBrandFrcsStats', parseStores).catch((e: Error) => { console.warn('가맹점 현황 없음:', e.message); return []; }),
  load('FftcBrandFntnStatsService', 'getBrandFntnStats', parseCosts),
]);
const map = JSON.parse(readFileSync(new URL('../data/match.json', import.meta.url), 'utf8')) as BrandMap;
const out: Record<string, Filing> = {};
for (const [slug, m] of Object.entries(map)) {
  if (!m) continue;
  const mine = <T extends { brand: string; corp: string }>(rows: T[]) => rows.find((r) => r.brand === m.brand && r.corp === m.corp) ?? null;
  const s = mine(stores), c = mine(costs);
  if (!s && !c) { console.warn('공시에서 사라짐:', slug); continue; }
  out[slug] = { brand: m.brand, corp: m.corp, kind: (c ?? s)!.kind, host: m.host ?? null, stores: s, cost: c };
}
mkdirSync('tmp', { recursive: true });
writeFileSync('tmp/ftc.json', JSON.stringify(out));
const v = Object.values(out);
console.log('이은 브랜드', v.length, '| 매장 수 있음', v.filter((f) => f.stores).length, '| 평균매출 있음', v.filter((f) => f.stores?.avgSales).length, '| 창업 비용 있음', v.filter((f) => f.cost?.total).length);
