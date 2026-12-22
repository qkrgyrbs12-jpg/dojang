// @ts-expect-error 브라우저와 같이 쓰는 순수 JS
import { claimsIn } from '../public/say.js';
import type { Claim, GenQuestion } from './types.ts';

const BASE = 'https://www.genrank.com/api/v2';

export type Fetch = (u: string, init?: RequestInit) => Promise<Response>;

interface Result {
  question: { slug: string; text: string };
  models: { model_id: string }[];
  entities: { id: string; slug: string; name: string }[];
  responses: { model_id: string; response_text?: string; entities: { id: string }[]; citations: { domain: string }[] }[];
  cells_4w: { cells: { model_id: string; entity_id: string; trials: number; mentions: number }[] };
}

export async function get<T>(path: string, key: string, fetchFn: Fetch, params: Record<string, string> = {}): Promise<T> {
  const res = await fetchFn(`${BASE}${path}?${new URLSearchParams({ language: 'ko', ...params })}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`GenRank ${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** AI 가 줄여 부르거나 다른 표기로 부르는 이름 */
const ALIAS: Record<string, string[]> = { 한솥도시락: ['한솥'], 메가커피: ['메가MGC커피', '메가엠지씨커피'] };

const BY: [RegExp, string][] = [[/naver-ai-mode/, '네이버 AI탭'], [/naver-ai-overview/, '네이버 AI 브리핑'], [/google-ai-overview/, '구글 AI 개요'], [/claude/, 'Claude'], [/gemini/, 'Gemini'], [/gpt/, 'ChatGPT']];
const by = (id: string) => BY.find(([r]) => r.test(id))?.[1] ?? id.split('/').at(-1)!;

/** 답변 본문은 버리고, 센 값과 「브랜드의 숫자를 댄 한 토막」만 남긴다. */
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
    claims: r.responses.flatMap((a) => (claimsIn(a.response_text ?? '', r.entities.map((e) => ({ slug: e.slug, names: [e.name, ...(ALIAS[e.slug] ?? [])] }))) as Omit<Claim, 'by'>[]).map((c) => ({ ...c, by: by(a.model_id) }))),
    sources: [...seen].map(([domain, answers]) => ({ domain, answers })).sort((a, b) => b.answers - a.answers),
  };
}
