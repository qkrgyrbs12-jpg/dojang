import * as P from './pages.ts';
import * as S from './steps.ts';
import { LIGHTS } from './lights.ts';
import { refresh, type Env as RefreshEnv } from './refresh.ts';

interface Env extends RefreshEnv { PREVIEW?: string; ASSETS: { fetch(r: Request): Promise<Response> } }

const HEAD = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'self'; font-src 'self'; script-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

async function load(env: Env): Promise<P.Data | null> {
  try {
    const [gen, ftc] = await Promise.all([env.KV.get('gen'), env.KV.get('ftc')]);
    return gen && ftc ? { gen: JSON.parse(gen), ftc: JSON.parse(ftc) } : null;
  } catch { return null; }
}

/** 「5,000」도 받는다. 읽을 수 없으면 없는 것으로 본다. */
export function readBudget(s: string | null): number | null {
  const v = Number((s ?? '').replace(/[,\s만원]/g, ''));
  return Number.isInteger(v) && v > 0 && v <= 1_000_000 ? v : null;
}

/** 매주 재는데 12일이 넘도록 새 주가 없으면 화면에 알린다. */
export const isStale = (week: string, now: number) => now - Date.parse(week) > 12 * 864e5;

export async function handle(req: Request, env: Env, now = Date.now()): Promise<Response> {
  const url = new URL(req.url);
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('GET 만 받습니다', { status: 405, headers: { allow: 'GET, HEAD' } });
  let parts: string[];
  try { parts = url.pathname.split('/').slice(1).map(decodeURIComponent); } catch { parts = ['?']; }
  const [a = '', b = ''] = parts;

  if (a === 'robots.txt') return new Response(`User-agent: *\nAllow: /\nSitemap: ${url.origin}/sitemap.xml\n`);
  if (a === 'og') return env.ASSETS.fetch(new Request(`${url.origin}/og/default.png`));

  const d = await load(env);
  const out = (p: P.Page) => new Response(P.render(p, url.origin, d && isStale(d.gen.week, now) ? d.gen.week : null), {
    status: p.status ?? 200,
    headers: { ...HEAD, ...(env.PREVIEW ? { 'x-robots-tag': 'noindex' } : {}), 'cache-control': a === 'sheet' ? 'private, no-store' : (p.status ?? 200) === 200 ? 'public, max-age=300' : 'no-store', ...(p.status === 503 ? { 'retry-after': '300' } : {}) },
  });
  if (!d) return out(P.resting(url.pathname));
  // 문 닫은 곳은 브랜드마다 파일 하나다. 받지 못하면 그 화면만 쉰다
  const lit = a === 'lights' && b && Object.hasOwn(LIGHTS, b) ? await env.ASSETS.fetch(new Request(`${url.origin}/lights/${LIGHTS[b]!.id}.json`)).then((r) => (r.ok ? r.text() : '')).catch(() => '') : '';
  try { return route(d); } catch (e) { console.error('화면을 만들지 못함', url.pathname, e); return out(P.resting(url.pathname)); }

  function route(d: P.Data): Response {

  if (a === 'sitemap.xml') {
    const paths = ['/', '/say', '/gap', '/pace', '/week', '/c/', '/how', '/lights', ...Object.keys(LIGHTS).filter((s) => d.ftc[s]).map((s) => `/lights/${encodeURIComponent(s)}`), ...P.kinds(d).map(([k]) => `/c/${encodeURIComponent(k)}`), ...d.gen.questions.map((q) => `/q/${q.slug}`),
      ...new Set(d.gen.questions.flatMap((q) => q.brands.map((x) => x.slug)).filter((s) => d.ftc[s]).map((s) => `/b/${encodeURIComponent(s)}`)),
      ...P.listed(d).filter((x) => d.ftc[x.slug]!.stores?.avgSales).map((x) => `/bell/${encodeURIComponent(x.slug)}`)];
    return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${url.origin}${p}</loc><lastmod>${d.gen.week}</lastmod></url>`).join('')}</urlset>`, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
  }
  if (parts.length > 2) return out(P.missing(url.pathname));
  if (a === '' && parts.length === 1) return out(P.home(d, S.fill(d), S.dark(d)));
  if (a === 'sheet' && !b) return out(P.sheet(d, url.searchParams.getAll('b'), readBudget(url.searchParams.get('budget'))));
  if (a === 'b' && b) return out(P.brand(d, b));
  if (a === 'bell' && b) return out(S.bell(d, b, url.searchParams));
  if (a === 'bell') { const s = url.searchParams.get('b'), m = url.searchParams.get('m'); return new Response(null, { status: 303, headers: { location: s ? `/bell/${encodeURIComponent(s)}${m ? `?m=${encodeURIComponent(m)}` : ''}` : '/' } }); }
  if (a === 'ask' && b) return out(S.ask(d, b));
  if (a === 'count' && b) return out(S.countPage(d, b));
  if (a === 'lights' && !b) return out(S.lightsIndex(d));
  if (a === 'lights') return out(Object.hasOwn(LIGHTS, b) && !lit ? P.resting(url.pathname) : S.lightsPage(d, b, lit));
  if (a === 'my' && parts.length === 1) return out(S.my(d));
  if (a === 'pace' && parts.length === 1) return out(S.pacePage(d));
  if (a === 'c') return out(b ? P.kind(d, b) : P.kindIndex(d));
  if (a === 'q' && b) return out(P.question(d, b));
  if (a === 'say' && parts.length === 1) return out(P.say(d, url.searchParams.get('b')));
  if (a === 'how' && !b) return out(P.how(d));
  if (a === 'gap' && parts.length === 1) return out(P.gap(d));
  if (a === 'week' && parts.length === 1) return out(P.week(d));
  return out(P.missing(url.pathname));
  }
}

export default {
  fetch: handle,
  async scheduled(_: unknown, env: Env) { console.log('갱신', await refresh(env)); },
};
