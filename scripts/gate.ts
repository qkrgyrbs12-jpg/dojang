/**
 * 이름 맞추기 시험. 창업 질문 상위 30개를 공정위 공시와 견줘 후보 표를 찍는다.
 * 실행: node --env-file=<키 파일> scripts/gate.ts [연도]   필요한 값: GENRANK_API_KEY, DATA_GO_KR_KEY
 */
import { readFileSync } from 'node:fs';
import { fetchAll, parseStores } from '../src/ftc.ts';
import { get, questionFrom } from '../src/genrank.ts';
import { applyMap, candidates, type BrandMap } from '../src/match.ts';
import { STARTUP_QUESTION } from '../src/refresh.ts';

const { GENRANK_API_KEY: gen, DATA_GO_KR_KEY: ftc } = process.env;
if (!gen || !ftc) throw new Error('GENRANK_API_KEY 와 DATA_GO_KR_KEY 가 필요함');
const yr = process.argv[2] ?? String(new Date().getFullYear() - 2);

const q = questionFrom(await get(`/questions/${STARTUP_QUESTION}/results`, gen, fetch));
const rows = parseStores(await fetchAll('FftcBrandFrcsStatsService', 'getBrandFrcsStats', ftc, yr));
const map = JSON.parse(readFileSync(new URL('../data/match.json', import.meta.url), 'utf8')) as BrandMap;
const top = q.brands.slice(0, 30);

console.log(`${yr}년 공시 ${rows.length}건, 창업 질문 브랜드 ${q.brands.length}개, 답변 분모 ${top[0]?.trials}`);
let sure = 0;
for (const b of top) {
  const done = applyMap(b.slug, map, rows);
  if (done) sure++;
  const list = candidates({ name: b.name, aliases: [] }, rows).slice(0, 4)
    .map(({ row, how }) => `${how === 'same' ? '=' : '~'} ${row.brand} / ${row.corp} / 매장 ${row.stores} / 매출 ${row.avgSales}`);
  console.log(`${done ? '확정' : '    '} ${b.slug}  ${b.name}  ${b.named}/${b.trials}\n       ${list.join('\n       ') || '후보 없음'}`);
}
console.log(`확정 ${sure}/${top.length} (21 이상이면 진행)`);
