import { html, Raw } from './html.ts';
import { STARTUP_QUESTION } from './refresh.ts';
import { buildSheet, performed, won } from './sheet.ts';
import { FONTS } from './fonts.ts';
import { LIGHTS } from './lights.ts';
import type { Claim, Filing, GenBrand, GenData, GenQuestion, Question } from './types.ts';
// @ts-expect-error 브라우저와 같이 쓰는 순수 JS
import { match, slip } from '../public/say.js';
// @ts-expect-error 브라우저와 같이 쓰는 순수 JS
import { strip } from '../public/bell.js';

export interface Data { gen: GenData; ftc: Record<string, Filing> }
export interface Page { status?: number; title: string; desc: string; path: string; og?: string; look?: string; noindex?: boolean; body: Raw }

export const GR = 'https://www.genrank.com/ko-kr';
export const n = (v: number) => v.toLocaleString('ko-KR');
export const enc = encodeURIComponent;
export const day = (w: string) => { const [y, m, d] = w.split('-'); return `${y}년 ${Number(m)}월 ${Number(d)}일`; };
const gone = (f: Filing) => (f.stores ? f.stores.ended + f.stores.cancelled : 0);

/** 창업 질문에 나왔으면 그것을, 아니면 가장 많이 불린 질문을 쓴다. */
export function findBrand(d: Data, slug: string): { b: GenBrand; q: GenQuestion } | null {
  const hits = d.gen.questions.flatMap((q) => q.brands.filter((b) => b.slug === slug).map((b) => ({ b, q })));
  return hits.find((h) => h.q.slug === STARTUP_QUESTION) ?? hits.sort((x, y) => y.b.named - x.b.named)[0] ?? null;
}

const startup = (d: Data) => d.gen.questions.find((q) => q.slug === STARTUP_QUESTION) ?? d.gen.questions[0]!;
const allBrands = (d: Data) => [...new Set(d.gen.questions.flatMap((q) => q.brands.map((b) => b.slug)))];

/** AI 가 같은 브랜드를 두 이름으로 부르기도 한다(BBQ, 제너시스BBQ). 같은 공시는 먼저 나온 것 하나만 남긴다. */
export function uniq(d: Data, slugs: string[]): string[] {
  const seen = new Set<string>();
  return slugs.filter((s) => !seen.has(filingKey(d, s)) && !!seen.add(filingKey(d, s)));
}
const filingKey = (d: Data, slug: string) => { const f = d.ftc[slug]; return f ? `${f.brand}|${f.corp}` : slug; };

/** 업종 이름 → 공시가 이어진 브랜드 */
export function kinds(d: Data): [string, string[]][] {
  const m = new Map<string, string[]>();
  for (const s of uniq(d, allBrands(d))) { const k = d.ftc[s]?.kind; if (k) m.set(k, [...(m.get(k) ?? []), s]); }
  return [...m].filter(([, v]) => v.length > 1).sort((a, b) => b[1].length - a[1].length);
}

/** AI 가 창업하기 좋다고 부른 브랜드를 공시와 맞댄 셈. 화면의 77곳, 23곳은 전부 여기서 나온다. */
export function tally(d: Data): { all: string[]; filed: string[]; more: string[] } {
  const all = uniq(d, startup(d).brands.map((b) => b.slug));
  const filed = all.filter((s) => d.ftc[s]?.stores);
  return { all, filed, more: filed.filter((s) => gone(d.ftc[s]!) > d.ftc[s]!.stores!.opened) };
}

/** 지난 측정과 이번 측정에서 그 주 답변이 부른 브랜드의 차이 */
export function moved(d: Data, q: GenQuestion): { before: number; now: number; came: GenBrand[]; left: GenBrand[] } | null {
  const was = d.gen.prev?.named[q.slug];
  if (!was) return null;
  const by = new Map(q.brands.map((b) => [b.slug, b]));
  const pick = (slugs: string[]) => uniq(d, slugs).flatMap((s) => by.get(s) ?? []);
  const before = pick(was), now = pick(q.brands.filter((b) => b.weekAnswers > 0).map((b) => b.slug));
  const less = (a: GenBrand[], b: GenBrand[]) => { const has = new Set(b.map((x) => filingKey(d, x.slug))); return a.filter((x) => !has.has(filingKey(d, x.slug))); };
  return { before: before.length, now: now.length, came: less(now, before), left: less(before, now) };
}

/** 공시가 있는 브랜드를 한 칸씩. 끝난 곳이 더 많은 브랜드만 칠한다. */
function marks(filed: string[], more: string[]): Raw {
  const on = new Set(more), cols = 11, order = [...more, ...filed.filter((s) => !on.has(s))];
  return html`<svg class="marks" viewBox="0 0 ${cols * 20} ${Math.ceil(order.length / cols) * 20}" role="img" aria-label="${n(filed.length)}칸 가운데 ${n(more.length)}칸이 칠해져 있음">${order.map((s, i) => html`<circle cx="${(i % cols) * 20 + 10}" cy="${Math.floor(i / cols) * 20 + 10}" r="7" ${on.has(s) ? html`class="on"` : ''}/>`)}</svg>`;
}

/** 말과 맞댈 때 쓰는 공시 값. 금액은 천원, 없으면 null */
export const facts = (f: Filing | undefined) => ({
  yr: f?.stores?.yr ?? null, stores: f?.stores?.stores ?? null, opened: f?.stores?.opened ?? null, gone: f?.stores ? gone(f) : null,
  avg: f?.stores?.avgSales ?? null, cost: f?.cost?.total ?? null, costYr: f?.cost?.yr ?? null,
});

export interface Said { c: Claim; q: GenQuestion; name: string; mark: '같음' | '다름' | '없음'; far: number; filed: string; ask: string }

/** 이번 주 AI 가 브랜드의 숫자를 댄 말을 공시와 맞댄 것. 많이 벌어진 순. 공시에 견줄 값이 없는 말은 뺀다. */
export function said(d: Data): Said[] {
  const seen = new Set<string>();
  return d.gen.questions.flatMap((q) => (q.claims ?? []).flatMap((c) => {
    const f = d.ftc[c.slug], b = q.brands.find((x) => x.slug === c.slug);
    if (!f || !b) return [];
    const m = match(c, facts(f)), id = `${filingKey(d, c.slug)}|${c.k}|${c.v}|${c.by}`;
    if (m.mark === '없음' || seen.has(id)) return [];
    seen.add(id);
    return [{ c, q, name: b.name, mark: m.mark, filed: m.filed, ask: m.ask, far: m.times ? Math.abs(Math.log(m.times)) : 9 }];
  })).sort((a, b) => Number(b.mark === '다름') - Number(a.mark === '다름') || b.far - a.far);
}

/** 받침에 맞춘 조사. 한글이 아니면 받침이 없는 것으로 본다 */
const josa = (w: string, a: string, b: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };

const KIND = { sales: '매출', cost: '창업 비용', stores: '가맹점 수' };
const slipOf = (d: Data, x: Said, tag = 'li') => new Raw(slip(x.c, facts(d.ftc[x.c.slug]), html`${josa(x.c.by, '이', '가')} 말한 <a href="/b/${enc(x.c.slug)}">${x.name}</a> ${KIND[x.c.k]}`.s, tag));

/** 자료 옆에 붙이는 출처: 그 자료가 나온 GenRank 쪽과 측정 날짜. 브랜드를 주면 브랜드 쪽, 아니면 질문 쪽 */
export const cite = (d: Data, b?: GenBrand): Raw => { const q = startup(d); return b
  ? html`AI 답변 ${b.trials}개 중 ${b.named}개가 부른 브랜드입니다. <a href="${GR}/e/${enc(b.slug)}">GenRank.com에서 ${b.name} 보기</a>, ${day(d.gen.week)} 측정`
  : html`AI 답변: <a href="${GR}/q/${q.slug}">GenRank.com 「${q.text}」</a>, ${day(d.gen.week)} 측정`; };
const ai = (b: GenBrand) => html`<a href="${GR}/e/${enc(b.slug)}">AI 답변 ${n(b.trials)}개 중 ${n(b.named)}개</a>`;

/** GenRank 와 공시를 맞대야만 나오는 한 문장 */
function fact(d: Data, slugs: string[], who: string): Raw {
  const f = uniq(d, slugs).map((s) => d.ftc[s]).filter((x): x is Filing => !!x);
  const st = f.filter((x) => x.stores);
  if (st.length > 1) {
    const more = st.filter((x) => gone(x) > x.stores!.opened).length;
    return html`${who} 가운데 공시가 있는 ${n(st.length)}곳을 보면, 최근 공시에서 <strong>끝난 가맹점이 새로 연 곳보다 많은 브랜드가 ${n(more)}곳</strong>입니다.`;
  }
  const c = f.filter((x) => x.cost?.total);
  const over = c.filter((x) => x.cost!.total! > 100000).length;
  return html`${who} 가운데 창업 비용을 공시한 ${n(c.length)}곳을 보면, <strong>합계가 1억원을 넘는 브랜드가 ${n(over)}곳</strong>입니다.`;
}

const seal = html`<svg class="seal" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="42" fill="none" stroke="currentColor" stroke-width="5"/><circle cx="48" cy="48" r="35" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="48" y="56" text-anchor="middle">확인함</text></svg>`;

/** 질문지와 상담 중 화면이 같이 쓰는 질문 */
export function questions(d: Data, slug: string, budget: number | null, sample = false): Question[] {
  const { b } = findBrand(d, slug)!, f = d.ftc[slug] ?? null, all = buildSheet(b, f?.stores ?? null, f?.cost ?? null, budget, f?.host ?? null);
  const odd = sample ? undefined : said(d).find((x) => x.mark === '다름' && filingKey(d, x.c.slug) === filingKey(d, slug));
  if (odd) all.unshift({ id: odd.c.k === 'cost' ? 'said-cost' : 'said', gen: `${josa(odd.c.by, '은', '는')} 「${odd.c.q.join('').trim()}」라고 했습니다.`, ftc: `${odd.filed}.`, ask: odd.ask });
  return all;
}

/** 적은 뒤에 이번 주 답변이 달라졌는지 알리는 데 쓴다 */
export const weekly = (d: Data): Raw => { const m = moved(d, startup(d)), j = (l?: GenBrand[]) => (l ?? []).map((b) => b.slug).join('|'); return html`data-week="${d.gen.week}" data-came="${j(m?.came)}" data-left="${j(m?.left)}"`; };

function paper(d: Data, slug: string, budget: number | null, sample = false): Raw {
  const hit = findBrand(d, slug)!;
  const { b, q } = hit;
  const f = d.ftc[slug] ?? null;
  const all = questions(d, slug, budget, sample);
  const list = sample ? (f?.stores ? all.slice(0, 2) : ['source', 'etc', 'deposit', 'fee'].flatMap((id) => all.filter((x) => x.id === id)).slice(0, 2)) : all;
  const avg = f?.stores?.avgSales ?? null;
  return html`<article class="paper" ${sample ? '' : html`data-sheet="${slug}" data-name="${b.name}" data-week="${d.gen.week}"`}>
<header class="paper-head">
  <h2>${b.name} 상담 질문지${sample ? html`<small>견본</small>` : ''}</h2>
  <dl>
    <div><dt>공시 이름</dt><dd>${f ? `${f.brand}, ${f.corp}` : '공시에서 찾지 못함'}</dd></div>
    <div><dt>AI에게 물은 말</dt><dd><a href="${GR}/q/${q.slug}">${q.text}</a>${q.slug === STARTUP_QUESTION ? '' : ' (창업이 아니라 손님이 묻는 말입니다)'}</dd></div>
    <div><dt>측정 주</dt><dd>${day(d.gen.week)}</dd></div>
  </dl>
</header>
<ol class="asks">${list.map((x) => html`
  <li>
    <div class="ask">${sample ? html`<span class="box" aria-hidden="true"></span><p>${x.ask}</p>` : html`<input type="checkbox" id="${slug}-${x.id}" data-k="${x.id}"><label for="${slug}-${x.id}">${x.ask}</label>`}</div>
    <dl class="pair">
      ${x.gen ? html`<div><dt>AI 답변</dt><dd>${x.gen} <a href="${GR}/e/${enc(slug)}">GenRank에서 보기</a></dd></div>` : ''}
      <div><dt>공시</dt><dd>${x.ftc} <a href="https://www.data.go.kr/data/${['said-cost', 'source', 'budget', 'etc', 'deposit', 'fee'].includes(x.id) ? '15110265' : '15110241'}/openapi.do">공정위 자료</a></dd></div>
    </dl>
    ${sample ? '' : html`<textarea rows="1" data-k="${x.id}-a" aria-label="들은 답: ${x.ask}" placeholder="들은 답"></textarea>`}
  </li>`)}
</ol>
${sample ? html`<p class="more"><a href="/b/${enc(slug)}">이 브랜드 질문 ${n(all.length)}개 모두 보기</a></p>` : html`
<section class="told"><h3>상담에서 들은 말</h3><p><a href="/say?b=${enc(slug)}">말 맞대기</a>를 열면 휴대폰이 듣거나 적은 말을 공시와 맞대어 여기에 모읍니다.</p><ul class="slips" data-told="${JSON.stringify(facts(f ?? undefined))}"></ul></section>
<section class="hear" data-avg="${avg ?? ''}" data-cost="${f?.cost?.total ?? ''}">
  <h3>들은 숫자 받아 적기</h3>
  <div class="hear-row"><label for="${slug}-m">본사가 말한 월매출</label><span class="won"><input id="${slug}-m" data-k="m" inputmode="numeric" autocomplete="off"> 만원</span>
    <p class="said" data-out="m" aria-live="polite">${avg ? `공시 평균은 한 달 ${won(avg / 12)}입니다(${performed(f!.stores!.yr)} 연평균을 12로 나눔).` : f?.stores ? '공시에 평균매출 금액이 없습니다.' : '견줄 평균매출이 이 질문지에 없습니다.'}</p></div>
  <div class="hear-row"><label for="${slug}-c">본사가 말한 창업 비용</label><span class="won"><input id="${slug}-c" data-k="c" inputmode="numeric" autocomplete="off"> 만원</span>
    <p class="said" data-out="c" aria-live="polite">${f?.cost?.total ? `공시 합계는 ${won(f.cost.total)}입니다(${f.cost.yr}년).` : '견줄 창업 비용이 이 질문지에 없습니다.'}</p></div>
</section>
<footer class="sign"><p data-left>질문을 모두 확인하면 여기에 표시됩니다.<br>계약하라는 뜻이 아니라, 물을 것을 다 물었다는 표시입니다.</p><div class="stamp" aria-hidden="true">${seal}</div></footer>`}
</article>`;
}

/** 창업 질문에 나왔고 공시가 이어진 브랜드 */
export const listed = (d: Data) => startup(d).brands.filter((b) => d.ftc[b.slug]);

export function home(d: Data, open: Raw, dark: Raw): Page {
  const q = startup(d);
  const list = listed(d);
  const ks = kinds(d);
  const { all, filed, more } = tally(d);
  const mv = moved(d, q);
  const talk = said(d), top = talk[0]?.mark === '다름' ? talk[0] : null;
  const mine = [...new Set(list.map((b) => d.ftc[b.slug]!.kind))].sort((a, b) => a.localeCompare(b, 'ko'));
  return {
    title: '도장 찍기 전 | 가맹 상담 질문지', path: '/',
    desc: '본사가 말한 월매출을 주문이 울리는 소리로 듣고 공정위 공시와 견줍니다. AI가 창업하기 좋다고 부른 브랜드를 공정위 공시와 맞대어 물을 말을 뽑습니다.',
    body: html`${open}${dark}<div class="desk">
<section class="pick">
  <h2 class="big">상담에 들고 갈<br>질문지도 만들어 드립니다.</h2>
  <p class="lead">AI가 창업하기 좋다고 부른 브랜드를 공정위 공시와 맞대어, 본사에 물을 말을 뽑아 드립니다.</p>
  ${top ? html`<section class="first"><h2>이번 주 AI가 숫자까지 댄 말 ${n(talk.length)}번 중 ${n(talk.filter((x) => x.mark === '다름').length)}번은 공시와 달랐습니다.</h2><ul class="slips">${slipOf(d, top)}</ul><p class="src">AI 답변: <a href="${GR}/q/${top.q.slug}">GenRank.com 「${top.q.text}」</a>, ${day(d.gen.week)} 측정</p></section>` : ''}
  <p class="to"><a href="/say${top ? `?b=${enc(top.c.slug)}` : ''}">본사가 한 말도 맞대 보기</a></p>
  <section class="mine" hidden ${weekly(d)}><h2>적어 둔 질문지</h2><ul></ul></section>
  <form action="/sheet" method="get">
    <fieldset>
      <legend>상담할 브랜드 <span>3개까지</span></legend>
      <div class="find" hidden><input type="search" id="find" placeholder="브랜드 이름" aria-label="브랜드 이름으로 찾기"><select id="kind" aria-label="업종"><option value="">모든 업종</option>${mine.map((k) => html`<option>${k}</option>`)}</select></div>
      <ul class="brands">${list.map((b) => html`<li data-kind="${d.ftc[b.slug]!.kind}"><label><input type="checkbox" name="b" value="${b.slug}"><span>${b.name}</span><small>AI 답변 ${b.trials}개 중 ${b.named}개</small></label></li>`)}</ul>
      <p class="none" hidden>찾는 브랜드가 AI 답변에 없었습니다. <a href="/c/">업종별 목록</a>도 보세요.</p>
      <p class="src">${cite(d)}</p>
    </fieldset>
    <p class="budget"><label for="budget">쓸 수 있는 돈</label><span class="won"><input id="budget" name="budget" inputmode="numeric" autocomplete="off"> 만원</span><small>안 적어도 됩니다. 적으면 넘는 금액을 물어봅니다.</small></p>
    <p class="go"><button type="submit">질문지 만들기</button><span role="status" id="msg"></span></p>
  </form>
</section>
${filed.length ? html`<section class="claim">
  <h2>AI가 창업하기 좋다고 부른 ${n(filed.length)}곳 중 <strong>${n(more.length)}곳</strong>은 끝난 가맹점이 새로 연 곳보다 많았습니다.</h2>
  ${marks(filed, more)}
  <p>AI가 부른 ${n(all.length)}개를 공정위 공시와 맞댄 결과입니다. 한 칸이 브랜드 하나입니다.</p>
  <p class="src">${cite(d)}</p>
  <p class="to"><a href="/gap">${n(more.length)}곳 이름과 계산 보기</a></p>
</section>` : ''}
</div>
${mv && mv.before ? html`<section class="news"><h2>지난번에 부른 ${n(mv.before)}곳 중 ${n(mv.left.length)}곳을 이번 주 AI는 부르지 않았습니다.</h2><p>대신 ${n(mv.came.length)}곳이 새로 나왔습니다. 추천은 매주 바뀌니 상담 전에 한 번 더 보세요.</p><p class="src">${cite(d)}</p><p class="to"><a href="/week">이번 주 달라진 브랜드 보기</a></p></section>` : ''}
<section class="sample"><div><h2>브랜드를 고르면 이런 질문지가 나옵니다.</h2><p>질문마다 근거가 된 AI 답변과 공시를 같이 적습니다. 상담 자리에서 들은 답을 적고, 종이로 인쇄해 가져갈 수 있습니다.</p></div>${paper(d, list[0]!.slug, null, true)}</section>
<section class="by"><h2>업종별로 보기</h2>
  <ul class="kinds">${ks.map(([k, v]) => html`<li><a href="/c/${enc(k)}">${k} <span>${v.length}</span></a></li>`)}</ul>
</section>`,
  };
}

export function sheet(d: Data, slugs: string[], budget: number | null): Page {
  const ok = [...new Set(slugs)].filter((s) => findBrand(d, s)).slice(0, 3);
  if (!ok.length) return {
    status: 400, noindex: true, title: '브랜드를 골라 주세요 | 도장 찍기 전', desc: '상담할 브랜드를 고르면 질문지를 만듭니다.', path: '/sheet',
    body: html`<section class="plain"><h1>브랜드를 하나 이상 골라 주세요.</h1><p><a href="/">첫 화면에서 고르기</a></p></section>`,
  };
  const names = ok.map((s) => findBrand(d, s)!.b.name).join(', ');
  return {
    title: `${names} 상담 질문지 | 도장 찍기 전`, path: '/sheet', noindex: true, desc: `${names} 가맹 상담에서 물을 말.`,
    og: ok.length === 1 ? ok[0] : undefined,
    body: html`<div class="sheet-top"><h1>${ok.length > 1 ? `상담 질문지 ${ok.length}장` : '상담 질문지'}</h1>${tools(ok)}</div>${ok.map((s) => paper(d, s, budget))}`,
  };
}

/** 공유 주소에는 예산을 넣지 않는다. */
const tools = (slugs: string[]) => html`<p class="tools" hidden><button type="button" data-do="print">인쇄</button><button type="button" data-do="share" data-url="/sheet?${new Raw(slugs.map((s) => 'b=' + enc(s)).join('&amp;'))}">주소 복사</button><button type="button" data-do="clear">적은 것 지우기</button><span role="status"></span></p>
<p class="keep">적은 내용은 이 기기에만 남고 어디로도 보내지 않습니다.</p>`;

export function brand(d: Data, slug: string): Page {
  const hit = findBrand(d, slug);
  if (!hit) return missing(`/b/${enc(slug)}`);
  const { b } = hit; const f = d.ftc[slug];
  const cost = f?.cost?.total ? ` ${f.cost.yr}년 공시 창업 비용은 ${won(f.cost.total)}입니다.` : '';
  const same = f ? (kinds(d).find(([k]) => k === f.kind)?.[1] ?? []).filter((s) => d.ftc[s]!.brand !== f.brand).slice(0, 8) : [];
  return {
    title: `${b.name} 가맹 상담에서 물을 것 | 도장 찍기 전`, path: `/b/${enc(slug)}`, og: slug,
    desc: `${b.name} 상담 전에 볼 질문지. 최근 4주 AI 답변 ${b.trials}개 가운데 ${b.named}개가 불렀습니다.${cost}`,
    body: html`<div class="sheet-top"><h1>${b.name} 상담에서 물을 것</h1>${f ? new Raw(strip(slug, 'b', slug in LIGHTS)) : ''}${tools([slug])}</div>${paper(d, slug, null)}
${same.length ? html`<nav class="same" aria-label="같은 업종"><h2>같은 ${f!.kind} 브랜드</h2><ul>${same.map((s) => html`<li><a href="/b/${enc(s)}">${findBrand(d, s)!.b.name}</a></li>`)}</ul></nav>` : ''}`,
  };
}

function rows(d: Data, slugs: string[]): Raw {
  return html`<ul class="rows">${slugs.map((s) => {
    const b = findBrand(d, s)!.b; const f = d.ftc[s];
    return html`<li><a href="/b/${enc(s)}">${b.name}</a><p class="ai">${ai(b)}</p><p>${f?.stores ? `새로 연 곳 ${n(f.stores.opened)}, 끝난 곳 ${n(gone(f))} (${Number(f.stores.yr) - 1}년 실적)` : ''}</p><p>${f?.cost?.total ? `창업 비용 ${won(f.cost.total)} (${f.cost.yr}년 공시)` : f ? '창업 비용을 공시하지 않음' : '공시에서 찾지 못함'}</p></li>`;
  })}</ul>`;
}

export function kind(d: Data, k: string): Page {
  const v = kinds(d).find(([x]) => x === k)?.[1];
  if (!v) return missing(`/c/${enc(k)}`);
  return {
    title: `${k} 가맹 상담 전에 볼 숫자 | 도장 찍기 전`, path: `/c/${enc(k)}`,
    desc: `AI 답변에 나온 ${k} 브랜드 ${v.length}개의 새로 연 곳, 끝난 곳, 창업 비용 공시.`,
    body: html`<section class="list"><h1>${k} 브랜드 ${v.length}개</h1><p class="lead">${fact(d, v, `AI 답변에 나온 ${k} 브랜드 ${n(v.length)}개`)}</p>${rows(d, v)}<p class="src">AI 답변: <a href="${GR}/categories/services-restaurant-brands">GenRank.com 외식 프랜차이즈</a>, ${day(d.gen.week)} 측정. 순서는 품질이나 매출 순위가 아닙니다.</p></section>`,
  };
}

/** 상담 자리에서 여는 쪽. 들은 말은 브라우저 안에서만 맞댄다. */
export function say(d: Data, slug: string | null): Page {
  const list = uniq(d, allBrands(d)).filter((s) => d.ftc[s]).map((s) => ({ s, name: findBrand(d, s)!.b.name })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const now = slug && d.ftc[slug] && findBrand(d, slug) ? slug : startup(d).brands.find((b) => d.ftc[b.slug])?.slug;
  if (!now) return missing('/say');
  const name = findBrand(d, now)!.b.name, talk = said(d), off = talk.filter((x) => x.mark === '다름'), ok = talk.filter((x) => x.mark !== '다름');
  if (!list.some((x) => x.s === now)) list.unshift({ s: now, name });
  return {
    title: '본사가 한 말, 그 자리에서 공시와 맞대기 | 도장 찍기 전', path: '/say', og: 'say',
    desc: '가맹 상담 자리에서 휴대폰이 듣거나 적은 말 속 매출, 창업 비용, 가맹점 수를 공정위 공시와 바로 맞대고 되물을 말을 띄웁니다.',
    body: html`<section class="talk" data-say="${now}" data-name="${name}" data-week="${d.gen.week}" data-f="${JSON.stringify(facts(d.ftc[now]))}">
<h1>본사가 한 말,<br>그 자리에서 맞대 보세요.</h1>
<form action="/say" method="get" class="who-form"><label for="who">상담 중인 브랜드</label><select id="who" name="b">${list.map((x) => html`<option value="${x.s}" ${x.s === now ? 'selected' : ''}>${x.name}</option>`)}</select><noscript><button type="submit">바꾸기</button></noscript></form>
<button type="button" class="mic" data-do="mic" aria-pressed="false" hidden>듣기 시작</button>
<p class="live" aria-hidden="true"></p>
<p class="mic-note" hidden>상대에게 먼저 알리고 켜세요. 소리는 브라우저의 받아쓰기(크롬은 구글, 사파리는 애플)로 가고, 이 사이트로는 오지 않습니다.</p>
<p class="nomic" hidden>이 브라우저에는 받아쓰기가 없습니다. 들은 말을 아래에 적어 주세요.</p>
<form class="type"><label for="told">들은 말 적기</label><div><textarea id="told" rows="2" maxlength="300" placeholder="월 5천은 나오고 폐점은 거의 없어요"></textarea><button type="submit">맞대기</button></div></form>
<p class="state" role="status"></p>
<ul class="slips" aria-live="polite"></ul>
<p class="after" hidden><a href="/b/${enc(now)}">${name} 질문지에서 이어 보기</a><button type="button" data-do="wipe">들은 말 지우기</button></p>
</section>
<section class="list week-said"><h2>이번 주 AI가 한 말도 맞대 봤습니다</h2>
${talk.length ? html`<p class="lead">AI가 브랜드 이름과 숫자를 같이 댄 말 ${n(talk.length)}번 가운데 <strong>${n(off.length)}번이 공시와 달랐습니다.</strong></p>
<ul class="slips">${off.map((x) => slipOf(d, x))}</ul>
${ok.length ? html`<details><summary>공시와 같거나 비슷한 말 ${n(ok.length)}번</summary><ul class="slips">${ok.map((x) => slipOf(d, x))}</ul></details>` : ''}` : html`<p>이번 주에는 브랜드 이름과 숫자를 같이 댄 말이 없었습니다.</p>`}
<p class="src">AI 답변: ${d.gen.questions.filter((q) => talk.some((x) => x.q === q)).map((q, i) => html`${i ? ', ' : ''}<a href="${GR}/q/${q.slug}">${q.text}</a>`)}, ${day(d.gen.week)} 측정, GenRank.com. 차이가 5% 안이면 비슷하다고 봅니다. 공시와 어긋나는데 어느 해 숫자인지 다르거나 분명하지 않은 말은 뺐습니다. 한 달 매출은 공시의 연평균을 12로 나눈 값입니다. 공시에는 앞 해 실적이 들어 있어 그 뒤에 달라졌을 수 있습니다. 다르다고 거짓말이라는 뜻은 아니니 근거를 물어보세요.</p></section>`,
  };
}

export function gap(d: Data): Page {
  const { all, filed, more } = tally(d);
  const q = startup(d);
  const out = all.filter((s) => !filed.includes(s));
  const name = (s: string) => q.brands.find((b) => b.slug === s)!;
  return {
    title: `AI가 좋다는데 끝난 가맹점이 더 많은 ${more.length}곳 | 도장 찍기 전`, path: '/gap', og: 'gap',
    desc: `AI가 창업하기 좋다고 부른 브랜드 가운데 공시가 있는 ${filed.length}곳을 맞대니 ${more.length}곳은 끝난 가맹점이 새로 연 곳보다 많았습니다. 브랜드별 숫자와 계산을 그대로 적었습니다.`,
    body: html`<section class="list gap"><h1>AI는 좋다는데, 끝난 가맹점이 더 많은 ${n(more.length)}곳</h1>
<p class="lead">브랜드가 나쁘다는 뜻이 아닙니다. 상담에서 이유를 꼭 물어볼 곳입니다. 이름을 누르면 물을 말이 나옵니다.</p>
<p class="key"><span class="k-open">새로 연 곳</span><span class="k-gone">끝난 곳</span></p>
<ol class="gaps">${more.map((s) => {
  const b = name(s), t = d.ftc[s]!.stores!, g = gone(d.ftc[s]!), w = Math.round((t.opened / (t.opened + g)) * 1000);
  return html`<li><h2><a href="/b/${enc(s)}">${b.name}</a></h2><p class="ai">${ai(b)}</p>
<div class="bar2"><b>${n(t.opened)}</b><svg viewBox="0 0 1000 10" preserveAspectRatio="none" aria-hidden="true"><rect class="o" width="${w}" height="10"/><rect class="g" x="${w}" width="${1000 - w}" height="10"/></svg><b>${n(g)}</b></div>
<p>끝난 곳 ${n(g)}(종료 ${n(t.ended)}, 해지 ${n(t.cancelled)})에서 새로 연 곳 ${n(t.opened)}을 빼면 ${n(g - t.opened)}곳. ${performed(t.yr)}, 가맹점 ${n(t.stores)}곳.</p></li>`;
})}</ol>
<h2>${n(more.length)}곳은 이렇게 셌습니다</h2>
<ol class="steps"><li>AI 서비스에 「<a href="${GR}/q/${q.slug}">${q.text}</a>」라고 물은 최근 4주 답변에서 브랜드 ${n(all.length)}개를 모았습니다. 두 이름으로 부른 브랜드는 한 번만 셉니다.</li>
<li>그중 <a href="https://www.data.go.kr/data/15110241/openapi.do">공정위 가맹점 현황</a>에서 찾은 ${n(filed.length)}곳만 남겼습니다.${out.length ? ` 찾지 못했거나 같은 브랜드인지 확실하지 않아 뺀 ${n(out.length)}개: ${out.map((s) => name(s).name).join(', ')}.` : ''}</li>
<li>계약 종료와 계약 해지를 더한 수가 새로 연 수보다 많은 곳을 골랐습니다. 주인만 바뀐 매장은 넣지 않았습니다.</li></ol>
<p class="src">AI 답변은 ${day(d.gen.week)} 측정까지입니다. 순서는 AI가 부른 횟수일 뿐 품질이나 매출 순위가 아닙니다. 매장이 끝난 이유는 공시에 없으니 본사에 물어보세요.</p></section>`,
  };
}

function names(d: Data, list: GenBrand[]): Raw {
  if (!list.length) return html`<p class="nil">없습니다.</p>`;
  return html`<ul class="rows two">${list.map((b) => {
    const f = d.ftc[b.slug];
    return html`<li><a href="${f ? `/b/${enc(b.slug)}` : `${GR}/e/${enc(b.slug)}`}">${b.name}</a><p>${f?.stores ? `새로 연 곳 ${n(f.stores.opened)}, 끝난 곳 ${n(gone(f))} (${Number(f.stores.yr) - 1}년 실적)` : '공시에서 찾지 못함'}</p></li>`;
  })}</ul>`;
}

export function week(d: Data): Page {
  const q = startup(d), m = moved(d, q), prev = d.gen.prev;
  const rest = d.gen.questions.filter((x) => x !== q).map((x) => ({ x, m: moved(d, x) })).filter((r) => r.m && (r.m.came.length || r.m.left.length));
  const say = (l: GenBrand[]) => l.length ? l.slice(0, 6).map((b) => b.name).join(', ') + (l.length > 6 ? ` 외 ${l.length - 6}곳` : '') : '없음';
  return {
    title: '이번 주 AI 추천에서 달라진 브랜드 | 도장 찍기 전', path: '/week',
    desc: `${day(d.gen.week)} 측정에서 AI가 새로 부른 외식 브랜드와 더는 부르지 않은 브랜드.`,
    body: m && prev ? html`<section class="list"><h1>이번 주, AI가 부른 브랜드가 바뀌었습니다</h1>
<p class="lead">「<a href="${GR}/q/${q.slug}">${q.text}</a>」에 AI 서비스 ${n(q.services)}곳이 한 번씩 답했습니다. ${day(prev.week)} 측정에는 ${n(m.before)}곳, ${day(d.gen.week)} 측정에는 ${n(m.now)}곳이 나왔습니다.</p>
<div class="cols"><div><h2>새로 나온 ${n(m.came.length)}곳</h2>${names(d, m.came)}</div><div><h2>이번엔 빠진 ${n(m.left.length)}곳</h2>${names(d, m.left)}</div></div>
${rest.length ? html`<h2>손님이 묻는 말에서는</h2><ul class="rows">${rest.map(({ x, m }) => html`<li><a href="/q/${x.slug}">${x.text}</a><p>새로: ${say(m!.came)}</p><p>빠짐: ${say(m!.left)}</p></li>`)}</ul>` : ''}
<p class="src">출처: <a href="https://www.genrank.com">GenRank.com</a>. 서비스마다 한 번 물은 답이라 매주 많이 흔들립니다. 빠졌다고 나쁜 브랜드가 된 것은 아닙니다. 다음 주 측정이 끝나면 이 쪽이 바뀝니다.</p></section>`
      : html`<section class="plain"><h1>아직 견줄 지난 측정이 없습니다.</h1><p>다음 주 측정이 끝나면 달라진 브랜드를 여기에 적습니다. <a href="/">질문지 만들기</a></p></section>`,
  };
}

export function kindIndex(d: Data): Page {
  return {
    title: '업종별 브랜드 | 도장 찍기 전', path: '/c/', desc: 'AI 답변에 나온 외식 브랜드를 업종별로 모았습니다.',
    body: html`<section class="list"><h1>업종별로 찾기</h1><ul class="kinds">${kinds(d).map(([k, v]) => html`<li><a href="/c/${enc(k)}">${k} <span>${v.length}</span></a></li>`)}</ul>
<p class="src">아래 질문 ${n(d.gen.questions.length)}개에 AI가 답하며 부른 브랜드입니다. <a href="https://www.genrank.com">GenRank.com</a>, ${day(d.gen.week)} 측정</p>
<h2>AI에게 물은 말</h2><ul class="kinds">${d.gen.questions.map((q) => html`<li><a href="/q/${q.slug}">${q.text}</a></li>`)}</ul></section>`,
  };
}

export function question(d: Data, slug: string): Page {
  const q = d.gen.questions.find((x) => x.slug === slug);
  if (!q) return missing(`/q/${enc(slug)}`);
  return {
    title: `「${q.text}」 AI 답변과 공시 | 도장 찍기 전`, path: `/q/${enc(slug)}`,
    desc: `AI 서비스 ${q.services}곳이 답한 브랜드 ${uniq(d, q.brands.map((b) => b.slug)).length}개와 공정위 공시.`,
    body: html`<section class="list"><h1>${q.text}</h1><p class="lead">${fact(d, q.brands.map((b) => b.slug), `AI 서비스 ${q.services}곳이 답한 브랜드 ${n(uniq(d, q.brands.map((b) => b.slug)).length)}개`)}</p>
${q.sources.length ? html`<p>이번 주 답변이 많이 댄 출처: ${q.sources.slice(0, 5).map((s) => s.domain).join(', ')}</p>` : ''}
${rows(d, uniq(d, q.brands.map((b) => b.slug)).slice(0, 30))}<p class="src">AI 답변: <a href="${GR}/q/${q.slug}">GenRank.com에서 이 질문 보기</a>, ${day(d.gen.week)} 측정. 질문 하나는 답변이 최대 ${q.brands[0]?.trials ?? 24}개라 흐름만 참고하세요.</p></section>`,
  };
}

export function how(d: Data): Page {
  const f = Object.values(d.ftc);
  const yrs = [...new Set(f.flatMap((x) => [x.stores?.yr, x.cost?.yr]))].filter(Boolean).sort().join(', ');
  return {
    title: '이 숫자는 어디서 왔나 | 도장 찍기 전', path: '/how', desc: '데이터 출처, 기준 연도, 이름을 맞춘 방법과 한계.',
    body: html`<section class="read"><h1>이 숫자는 어디서 왔나</h1>
<h2>AI 답변</h2><p>출처: <a href="https://www.genrank.com">GenRank.com</a>. 매주 AI 서비스에 같은 질문을 하고 답에 나온 브랜드를 셉니다. 지금 보이는 값은 ${day(d.gen.week)}에 시작한 주의 측정입니다. 「답변 24개」는 서비스 6곳에 4주 동안 물은 수입니다.</p>
<h2>공시</h2><p>공정거래위원회가 공공데이터포털에 연 <a href="https://www.data.go.kr/data/15110241/openapi.do">브랜드별 가맹점 현황</a>과 <a href="https://www.data.go.kr/data/15110265/openapi.do">브랜드별 창업 금액 현황</a>입니다. 공시한 해는 ${yrs}년이고, 브랜드마다 가장 최근 값을 씁니다. 가맹점 수와 매출은 공시한 해의 앞 해 실적입니다. 2025년 공시에는 2024년에 새로 연 곳과 끝난 곳이 들어 있습니다. 끝난 곳은 계약 종료와 계약 해지를 더한 수입니다. 창업 금액은 가맹금, 교육비, 보증금, 기타를 더한 값이라 점포 임차료는 따로 물어봐야 합니다.</p>
<h2>이름을 맞춘 방법</h2><p>AI가 부른 이름과 공시에 등록된 이름은 자주 다릅니다. 「메가커피」의 공시 이름은 「메가엠지씨커피」입니다. AI가 한 브랜드를 두 이름으로 부르면 한 번만 셉니다. 후보를 자동으로 뽑고 한 건씩 읽어 ${n(f.length)}개를 이었습니다. 같은 브랜드인지 확실하지 않으면 잇지 않고 「공시에서 찾지 못함」이라고 적습니다.</p>
<h2>말을 맞대는 방법</h2><p>AI 답변과 상담에서 들은 말에서 매출, 창업 비용, 가맹점 수, 끝난 곳을 말한 숫자만 정해진 규칙으로 골라 공시와 견줍니다. 어느 브랜드의 무슨 숫자인지 말에 분명히 없으면 버립니다. AI 답변은 전체를 저장하지 않고 숫자가 든 한 토막만 남깁니다. 규칙은 이 사이트 코드의 public/say.js 한 파일에 있습니다.</p>
<h2 id="lights">문 닫은 곳을 찾은 방법</h2><p>행정안전부가 여는 전국 <a href="https://www.data.go.kr/data/15045016/fileData.do">일반음식점</a>과 <a href="https://www.data.go.kr/data/15006730/fileData.do">휴게음식점</a> 인허가 기록에서 상호로 브랜드를 찾았습니다. 폐업한 자리나 100미터 안에서 같은 브랜드가 이어지면 주인이 바뀌거나 옆으로 옮긴 것으로 보고 뺐습니다. 이렇게 센 폐점 수를 같은 해 공정위 공시와 견주어, 매장 수가 20% 넘게 다르거나 폐점 수가 공시의 절반이 안 되거나 20% 넘게 많은 브랜드는 싣지 않았습니다.</p><p>간판을 바꿔 계속 장사하는 곳은 기록에 폐업으로 남지 않아 빠집니다. 허가일은 앞 가게의 것이 남아 있는 때가 있어 몇 달 만에 닫았는지는 적지 않습니다. 자리는 1킬로미터 단위로 뭉뚱그렸고 점주 이름과 전화번호는 싣지 않습니다.</p>
<h2 id="survey">매출을 손님 수로 바꾸는 방법</h2><p>농림축산식품부와 한국농촌경제연구원이 외식업체 3,138곳을 찾아가 물은 <a href="https://www.mafra.go.kr/bbs/home/798/594990/download.do">「2025 외식업체 경영실태 조사」</a>의 업종별 평균을 씁니다. 손님 한 명이 쓰는 돈은 표 67, 하루 영업시간은 표 24, 한 달 영업일은 표 25, 방문과 포장과 배달 손님 수는 표 60, 62, 61입니다. 월매출을 한 명이 쓰는 돈과 영업일로 나누면 하루 손님 수가 됩니다. 조사에 없는 업종은 전체 평균을 씁니다.</p>
<p>이 방법이 얼마나 맞는지 같은 조사 안에서 거꾸로 계산해 봤습니다. 손님 수로 셈한 연매출은 조사된 연매출의 커피 0.99배, 제과 1.01배, 분식 1.04배, 한식 1.17배, 피자와 햄버거 1.21배, 치킨 1.30배였습니다. 치킨처럼 차이가 큰 업종은 실제 손님이 여기 나온 수보다 많을 수 있습니다. 브랜드마다 값이 다르니 아는 값이 있으면 고쳐 넣으세요.</p>
<h2>하지 않는 것</h2><p>브랜드에 점수를 매기거나, 계약해도 되는지 판정하거나, 수익을 내다보지 않습니다. 공시는 지난 기록이고 본사가 낸 자료입니다. 계약 전에는 정보공개서 원문을 받아 읽고, 필요하면 가맹거래사와 상의하세요.</p>
<h2>만든 사람</h2><p>박효균이 개인으로 만들었습니다. 가맹 모집 홈페이지를 만드는 회사에서 일합니다. 거래하는 브랜드라고 다르게 보여 주지 않으며, 돈을 받고 넣은 브랜드는 없습니다.</p>
<h2>벨 사진과 소리</h2><p><a href="https://www.flickr.com/photos/langecom/8700102245/">「IMG_3644 Bell, close up」</a>, Johan Lange, <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>. 배경을 지우고 색을 고쳤습니다. 벨 소리는 진짜 탁상 벨을 녹음한 <a href="https://freesound.org/people/AlaskaRobotics/sounds/221515">「service bell ring」</a>(AlaskaRobotics, CC0)입니다.</p></section>`,
  };
}

export const missing = (path: string): Page => ({
  status: 404, noindex: true, path, title: '찾는 쪽이 없습니다 | 도장 찍기 전', desc: '주소를 확인해 주세요.',
  body: html`<section class="plain"><h1>찾는 쪽이 없습니다.</h1><p>이번 주 AI 답변에 나오지 않은 브랜드일 수 있습니다. <a href="/">첫 화면에서 다시 고르기</a></p></section>`,
});

export const resting = (path: string): Page => ({
  status: 503, noindex: true, path, title: '잠시 뒤에 다시 | 도장 찍기 전', desc: '자료를 불러오지 못했습니다.',
  body: html`<section class="plain"><h1>자료를 불러오지 못했습니다.</h1><p>몇 분 뒤에 새로 고쳐 주세요. 이 기기에 적어 둔 내용은 그대로 있습니다.</p></section>`,
});

export function render(p: Page, origin: string, stale: string | null = null): string {
  const url = origin + p.path;
  const img = `${origin}/og/${p.og ? enc(p.og) : 'default'}.png`;
  return '<!doctype html>\n' + html`<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${p.title}</title><meta name="description" content="${p.desc}">${p.noindex ? html`<meta name="robots" content="noindex">` : html`<link rel="canonical" href="${url}">`}
<meta property="og:type" content="website"><meta property="og:site_name" content="도장 찍기 전"><meta property="og:title" content="${p.title}"><meta property="og:description" content="${p.desc}"><meta property="og:url" content="${url}"><meta property="og:image" content="${img}"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${p.look === 'on-lights' ? '#0C1236' : p.look ? '#24358F' : '#FDFDFB'}"><link rel="icon" href="/icon-192.png" type="image/png"><link rel="apple-touch-icon" href="/icon-apple.png"><link rel="manifest" href="/app.webmanifest"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="도장 찍기 전">
<link rel="stylesheet" href="/style.css"><link rel="preload" href="${FONTS[0]}" as="font" type="font/woff2" crossorigin></head>
<body${p.look ? html` class="${p.look}"` : ''}><a class="skip" href="#main">본문으로</a><header class="bar"><a class="mark" href="/">도장 찍기 전</a><nav aria-label="주요"><a href="/my">상담철</a></nav></header>
${stale ? html`<p class="stale" role="status">새 주 측정을 아직 받지 못해 ${day(stale)} 자료를 보여 드립니다.</p>` : ''}<p class="slow" id="slow" role="status" hidden></p>
<main id="main">${p.body}</main>
<footer class="foot"><p class="install" hidden></p><nav aria-label="더 보기"><a href="/lights">문 닫은 곳</a><a href="/say">말 맞대기</a><a href="/week">이번 주</a><a href="/how">숫자의 출처</a></nav><p>출처: <a href="https://www.genrank.com">GenRank.com</a>, 공정거래위원회, 행정안전부(공공데이터포털)</p><p>AI가 부른 순서는 품질이나 매출 순위가 아닙니다.</p></footer>
<script type="module" src="/note.js"></script></body></html>`.s;
}
