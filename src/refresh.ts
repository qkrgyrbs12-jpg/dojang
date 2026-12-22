import { get, questionFrom, type Fetch } from './genrank.ts';
import type { GenData, GenQuestion } from './types.ts';

export const CATEGORY = 'services-restaurant-brands';
export const STARTUP_QUESTION = 'restaurant-brands-best-general-7';
const GAP_MS = 6500; // 기본 키는 분당 10회
const MAX_QUESTIONS = 80;

export interface Env {
  GENRANK_API_KEY: string;
  KV: { get(k: string): Promise<string | null>; put(k: string, v: string): Promise<void> };
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** 다음 주와 견줄 때 쓸 만큼만 남긴다. */
export const namedIn = (g: GenData): NonNullable<GenData['prev']> => ({
  week: g.week,
  named: Object.fromEntries(g.questions.map((q) => [q.slug, q.brands.filter((b) => b.weekAnswers > 0).map((b) => b.slug)])),
});

/** 새 주가 끝났을 때만 읽고, 전부 읽은 뒤에 한 번만 저장한다. 도중에 막히면 지난 주가 그대로 남는다. */
export async function refresh(env: Env, deps: { fetch: Fetch; sleep: (ms: number) => Promise<void> } = { fetch: (u, i) => fetch(u, i), sleep: wait }): Promise<'same' | 'updated'> {
  const call = <T>(path: string, params?: Record<string, string>) => get<T>(path, env.GENRANK_API_KEY, deps.fetch, params);

  const { runs } = await call<{ runs: { week_start: string; scope: string; status: string }[] }>('/runs');
  const week = runs.filter((r) => r.scope === 'national' && r.status === 'completed').map((r) => r.week_start).sort().at(-1);
  if (!week) throw new Error('GenRank 에 끝난 측정이 없음');

  const stored = await env.KV.get('gen');
  const old = stored ? (JSON.parse(stored) as GenData) : null;
  // 말 토막(claims) 없이 저장된 같은 주는 한 번 다시 읽는다. 그때 지난 측정은 그대로 둔다.
  const full = !!old && old.questions.every((q) => q.claims);
  if (old && old.week >= week && full) return 'same';

  await deps.sleep(GAP_MS);
  const list = await call<{ questions: { slug: string; status: string; region_id: string | null }[] }>(`/categories/${CATEGORY}/questions`);
  const slugs = list.questions.filter((q) => q.status === 'active' && !q.region_id).map((q) => q.slug).slice(0, MAX_QUESTIONS);
  if (!slugs.length) throw new Error('GenRank 질문 목록이 비었음');

  const questions: GenQuestion[] = [];
  for (const slug of slugs) {
    await deps.sleep(GAP_MS);
    questions.push(questionFrom(await call(`/questions/${encodeURIComponent(slug)}/results`, { week })));
  }
  await env.KV.put('gen', JSON.stringify({ week, questions, ...(old && old.week < week ? { prev: namedIn(old) } : old?.prev ? { prev: old.prev } : {}) } satisfies GenData));
  return 'updated';
}
