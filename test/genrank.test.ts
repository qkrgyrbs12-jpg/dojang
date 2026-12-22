import test from 'node:test';
import assert from 'node:assert/strict';
import { questionFrom } from '../src/genrank.ts';
import { refresh } from '../src/refresh.ts';

const cell = (entity_id: string, model_id: string, mentions: number) =>
  ({ entity_id, model_id, trials: 4, mentions, mean_rank: 1 });
const result = {
  question: { slug: 'q1', text: '창업하기 좋은 곳?' },
  models: [{ model_id: 'a' }, { model_id: 'b' }, { model_id: 'c' }],
  entities: [{ id: '1', slug: 'gana', name: '가나치킨' }, { id: '2', slug: 'dara', name: '다라커피' }],
  responses: [
    { model_id: 'a', status: 'ok', entities: [{ id: '2' }], response_text: '비밀본문', citations: [{ domain: 'x.kr' }, { domain: 'x.kr' }, { domain: 'y.kr' }] },
    { model_id: 'b', status: 'ok', entities: [{ id: '2' }], response_text: '비밀본문', citations: [{ domain: 'x.kr' }] },
  ],
  cells_4w: { cells: [cell('1', 'a', 2), cell('1', 'b', 0), cell('2', 'a', 4), cell('2', 'b', 3)] },
};

test('브랜드별 언급과 서비스 수를 더하고 많은 순으로', () => {
  const q = questionFrom(result);
  assert.deepEqual(q.brands, [
    { slug: 'dara', name: '다라커피', named: 7, trials: 12, services: 2, weekAnswers: 2, weekSources: ['x.kr', 'y.kr'] },
    { slug: 'gana', name: '가나치킨', named: 2, trials: 12, services: 1, weekAnswers: 0, weekSources: [] },
  ]);
  assert.equal(q.services, 3);
});

test('한 답변이 같은 도메인을 여러 번 대도 한 번', () => {
  assert.deepEqual(questionFrom(result).sources, [{ domain: 'x.kr', answers: 2 }, { domain: 'y.kr', answers: 1 }]);
});

test('모양이 다르면 던진다', () => {
  assert.throws(() => questionFrom({}));
});

function world(over: (path: string) => Response | undefined = () => undefined, stored?: object) {
  const kv = new Map<string, string>(stored ? [['gen', JSON.stringify(stored)]] : []);
  const calls: string[] = [];
  const env = {
    GENRANK_API_KEY: 'grk_x',
    KV: { get: async (k: string) => kv.get(k) ?? null, put: async (k: string, v: string) => { kv.set(k, v); } },
  };
  const deps = {
    sleep: async () => {},
    fetch: async (u: string, init?: RequestInit) => {
      const url = new URL(u);
      const path = url.pathname.replace('/api/v2', '');
      calls.push(path);
      assert.equal(url.searchParams.get('language'), 'ko');
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer grk_x');
      const o = over(path);
      if (o) return o;
      if (path === '/runs') return Response.json({ runs: [
        { week_start: '2026-12-27', scope: 'national', status: 'running' },
        { week_start: '2026-12-20', scope: 'national', status: 'completed' },
      ] });
      if (path.endsWith('/questions')) return Response.json({ questions: [
        { slug: 'q1', status: 'active', region_id: null }, { slug: 'old', status: 'retired', region_id: null },
      ] });
      return Response.json(result);
    },
  };
  return { kv, calls, env, deps };
}

test('같은 주면 한 번만 부른다', async () => {
  const w = world(undefined, { week: '2026-12-20', questions: [] });
  assert.equal(await refresh(w.env, w.deps), 'same');
  assert.deepEqual(w.calls, ['/runs']);
});

test('끝난 새 주만 읽고, 답변 본문은 저장하지 않는다', async () => {
  const w = world(undefined, { week: '2026-12-13', questions: [] });
  assert.equal(await refresh(w.env, w.deps), 'updated');
  const saved = w.kv.get('gen')!;
  assert.equal(JSON.parse(saved).week, '2026-12-20');
  assert.deepEqual(JSON.parse(saved).questions.map((q: { slug: string }) => q.slug), ['q1']);
  assert.ok(!saved.includes('비밀본문'));
  assert.ok(w.calls.length <= 90 && !w.calls.some((c) => c.includes('old')));
});

test('새 주를 저장할 때 앞 주에 부른 브랜드를 남긴다', async () => {
  const w = world(undefined, { week: '2026-12-13', questions: [{ slug: 'q1', brands: [{ slug: 'a', weekAnswers: 1 }, { slug: 'b', weekAnswers: 0 }] }] });
  await refresh(w.env, w.deps);
  assert.deepEqual(JSON.parse(w.kv.get('gen')!).prev, { week: '2026-12-13', named: { q1: ['a'] } });
});

test('도중에 막히면 지난 주를 그대로 둔다', async () => {
  const old = { week: '2026-12-13', questions: [] };
  const w = world((p) => (p.endsWith('/results') ? new Response('{}', { status: 429 }) : undefined), old);
  await assert.rejects(refresh(w.env, w.deps), /429/);
  assert.equal(w.kv.get('gen'), JSON.stringify(old));
});

test('질문이 하나도 없으면 빈 것으로 덮지 않는다', async () => {
  const w = world((p) => (p.endsWith('/questions') ? Response.json({ questions: [] }) : undefined), { week: '2026-12-13', questions: [] });
  await assert.rejects(refresh(w.env, w.deps));
});
