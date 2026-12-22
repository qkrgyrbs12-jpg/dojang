/** 대조표에 본사 사이트 주소(GenRank 의 entity.site.host)를 채운다. 하루 한도가 있어 많이 불린 순으로 N개만.
 *  실행: node --env-file=<키 파일> scripts/hosts.ts <gen.json> [N] */
import { readFileSync, writeFileSync } from 'node:fs';
import { get } from '../src/genrank.ts';
import type { BrandMap } from '../src/match.ts';
import { STARTUP_QUESTION } from '../src/refresh.ts';
import type { GenData } from '../src/types.ts';

const file = new URL('../data/match.json', import.meta.url);
const gen = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as GenData;
const limit = Number(process.argv[3] ?? 60);
const order = [...gen.questions].sort((a, b) => Number(b.slug === STARTUP_QUESTION) - Number(a.slug === STARTUP_QUESTION)).flatMap((q) => q.brands.map((b) => b.slug));
const map = JSON.parse(readFileSync(file, 'utf8')) as BrandMap;
let done = 0;
for (const slug of new Set(order)) {
  const m = map[slug];
  if (!m || m.host !== undefined || done >= limit) continue;
  const r = await get<{ entity: { site?: { host?: string } | null; website?: string | null } }>(`/entities/${encodeURIComponent(slug)}/overview`, process.env.GENRANK_API_KEY!, fetch).catch((e: Error) => e);
  if (r instanceof Error) { console.log(slug, r.message); if (/429|401/.test(r.message)) break; continue; }
  m.host = r.entity.site?.host ?? null;
  done++;
  writeFileSync(file, JSON.stringify(map, null, 1) + '\n');
  await new Promise((s) => setTimeout(s, 6500));
}
console.log('채움', done);
