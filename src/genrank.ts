import type { GenQuestion } from './types.ts';

const BASE = 'https://www.genrank.com/api/v2';

export type Fetch = (u: string, init?: RequestInit) => Promise<Response>;

interface Result {
  question: { slug: string; text: string };
  models: { model_id: string }[];
  entities: { id: string; slug: string; name: string }[];
  responses: { entities: { id: string }[]; citations: { domain: string }[] }[];
  cells_4w: { cells: { model_id: string; entity_id: string; trials: number; mentions: number }[] };
}

export async function get<T>(path: string, key: string, fetchFn: Fetch, params: Record<string, string> = {}): Promise<T> {
  const res = await fetchFn(`${BASE}${path}?${new URLSearchParams({ language: 'ko', ...params })}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`GenRank ${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** 답변 본문은 버리고 센 값만 남긴다. */
export function questionFrom(raw: unknown): GenQuestion {
  const r = raw as Result;
  if (!r?.question || !Array.isArray(r.cells_4w?.cells)) throw new Error('GenRank 질문 응답 모양이 다름');

  const cells = r.cells_4w.cells;
  const perModel = new Map<string, number>();
  for (const c of cells) perModel.set(c.model_id, Math.max(perModel.get(c.model_id) ?? 0, c.trials));
  // ponytail: 어떤 브랜드도 부르지 않은 서비스는 셀이 없어 시행 수를 모른다. 다른 서비스와 같다고 보고, 공개 화면의 분모(24)와 맞춰 본다.
  const usual = Math.max(0, ...perModel.values());
  const trials = r.models.reduce((sum, m) => sum + (perModel.get(m.model_id) ?? usual), 0);

  const brands = r.entities.map((e) => {
    const mine = cells.filter((c) => c.entity_id === e.id);
    const now = r.responses.filter((a) => a.entities.some((x) => x.id === e.id));
    return {
      slug: e.slug,
      name: e.name,
      named: mine.reduce((s, c) => s + c.mentions, 0),
      trials,
      services: mine.filter((c) => c.mentions > 0).length,
      weekAnswers: now.length,
      weekSources: [...new Set(now.flatMap((a) => a.citations.map((c) => c.domain)))],
    };
  }).filter((b) => b.named > 0).sort((a, b) => b.named - a.named);

  const seen = new Map<string, number>();
  for (const a of r.responses) for (const d of new Set(a.citations.map((c) => c.domain))) seen.set(d, (seen.get(d) ?? 0) + 1);

  return {
    slug: r.question.slug,
    text: r.question.text,
    services: r.models.length,
    brands,
    sources: [...seen].map(([domain, answers]) => ({ domain, answers })).sort((a, b) => b.answers - a.answers),
  };
}
