import type { FtcBrand } from './types.ts';

export type BrandMap = Record<string, { brand: string; corp: string; host?: string | null } | null>;

const squash = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const PAREN = /\(([^)]*)\)/g;

/** 괄호와 그 안의 글자, 띄어쓰기, 기호를 뺀 이름 */
export const norm = (s: string) => squash(s.normalize('NFKC').replace(PAREN, ' '));

/** 괄호 밖 이름과 괄호 안 이름 모두 */
const keys = (s: string) =>
  [norm(s), ...[...s.normalize('NFKC').matchAll(PAREN)].map((m) => squash(m[1] ?? ''))].filter(Boolean);

/** 사람이 고를 후보. 같은 이름이 앞, 부분 일치가 뒤. */
export function candidates(gen: { name: string; aliases: string[] }, ftc: FtcBrand[]) {
  const want = [gen.name, ...gen.aliases].flatMap(keys);
  const out: { row: FtcBrand; how: 'same' | 'part' }[] = [];
  for (const row of ftc) {
    const have = keys(row.brand);
    if (have.some((h) => want.includes(h))) out.push({ row, how: 'same' });
    else if (have.some((h) => want.some((w) => Math.min(h.length, w.length) > 2 && (h.includes(w) || w.includes(h))))) out.push({ row, how: 'part' });
  }
  return out.sort((a, b) => Number(a.how === 'part') - Number(b.how === 'part'));
}

/** 사람이 확정한 대조표에 있는 것만 잇는다. */
export function applyMap(slug: string, map: BrandMap, ftc: FtcBrand[]): FtcBrand | null {
  const m = Object.hasOwn(map, slug) ? map[slug] : null;
  return (m && ftc.find((r) => r.brand === m.brand && r.corp === m.corp)) || null;
}
