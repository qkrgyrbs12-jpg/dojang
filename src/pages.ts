import { html, Raw } from './html.ts';
import { STARTUP_QUESTION } from './refresh.ts';
import { buildSheet, performed, won } from './sheet.ts';
import type { Filing, GenBrand, GenData, GenQuestion } from './types.ts';

export interface Data { gen: GenData; ftc: Record<string, Filing> }
export interface Page { status?: number; title: string; desc: string; path: string; og?: string; noindex?: boolean; body: Raw }

const GR = 'https://www.genrank.com/ko-kr';
const n = (v: number) => v.toLocaleString('ko-KR');
const enc = encodeURIComponent;
const day = (w: string) => { const [y, m, d] = w.split('-'); return `${y}년 ${Number(m)}월 ${Number(d)}일`; };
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
  return slugs.filter((s) => { const f = d.ftc[s]; const k = f ? `${f.brand}|${f.corp}` : s; return !seen.has(k) && !!seen.add(k); });
}

/** 업종 이름 → 공시가 이어진 브랜드 */
export function kinds(d: Data): [string, string[]][] {
  const m = new Map<string, string[]>();
  for (const s of uniq(d, allBrands(d))) { const k = d.ftc[s]?.kind; if (k) m.set(k, [...(m.get(k) ?? []), s]); }
  return [...m].filter(([, v]) => v.length > 1).sort((a, b) => b[1].length - a[1].length);
}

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

function paper(d: Data, slug: string, budget: number | null, sample = false): Raw {
  const hit = findBrand(d, slug)!;
  const { b, q } = hit;
  const f = d.ftc[slug] ?? null;
  const all = buildSheet(b, f?.stores ?? null, f?.cost ?? null, budget, f?.host ?? null);
  const list = sample ? (f?.stores ? all.slice(0, 2) : ['source', 'etc', 'deposit', 'fee'].flatMap((id) => all.filter((x) => x.id === id)).slice(0, 2)) : all;
  const avg = f?.stores?.avgSales ?? null;
  return html`<article class="paper" ${sample ? '' : html`data-sheet="${slug}"`}>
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
      <div><dt>공시</dt><dd>${x.ftc} <a href="https://www.data.go.kr/data/${['source', 'budget', 'etc', 'deposit', 'fee'].includes(x.id) ? '15110265' : '15110241'}/openapi.do">공정위 자료</a></dd></div>
    </dl>
    ${sample ? '' : html`<textarea rows="1" data-k="${x.id}-a" aria-label="들은 답: ${x.ask}" placeholder="들은 답"></textarea>`}
  </li>`)}
</ol>
${sample ? html`<p class="more"><a href="/b/${enc(slug)}">이 브랜드 질문 ${n(all.length)}개 모두 보기</a></p>` : html`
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

export function home(d: Data): Page {
  const q = startup(d);
  const list = q.brands.filter((b) => d.ftc[b.slug]);
  const ks = kinds(d);
  const mine = [...new Set(list.map((b) => d.ftc[b.slug]!.kind))].sort((a, b) => a.localeCompare(b, 'ko'));
  return {
    title: '도장 찍기 전 | 가맹 상담 질문지', path: '/',
    desc: '내일 가맹 상담이면 이 질문지를 들고 가세요. AI가 창업하기 좋다고 부른 브랜드를 공정위 공시와 맞대어 물을 말을 뽑습니다.',
    body: html`<div class="desk">
<section class="pick">
  <h1>내일 가맹 상담이면,<br>이 질문지 들고 가세요.</h1>
  <p class="lead">AI가 창업하기 좋다고 부른 브랜드를 공정위 공시와 맞대어, 본사에 물을 말을 뽑아 드립니다.</p>
  <form action="/sheet" method="get">
    <fieldset>
      <legend>상담할 브랜드 <span>3개까지</span></legend>
      <div class="find" hidden><input type="search" id="find" placeholder="브랜드 이름" aria-label="브랜드 이름으로 찾기"><select id="kind" aria-label="업종"><option value="">모든 업종</option>${mine.map((k) => html`<option>${k}</option>`)}</select></div>
      <ul class="brands">${list.map((b) => html`<li data-kind="${d.ftc[b.slug]!.kind}"><label><input type="checkbox" name="b" value="${b.slug}"><span>${b.name}</span><small>AI 답변 ${b.trials}개 중 ${b.named}개</small></label></li>`)}</ul>
      <p class="none" hidden>찾는 브랜드가 AI 답변에 없었습니다. <a href="/c/">업종별 목록</a>도 보세요.</p>
    </fieldset>
    <p class="budget"><label for="budget">쓸 수 있는 돈</label><span class="won"><input id="budget" name="budget" inputmode="numeric" autocomplete="off"> 만원</span><small>안 적어도 됩니다. 적으면 넘는 금액을 물어봅니다.</small></p>
    <p class="go"><button type="submit">질문지 만들기</button><span role="status" id="msg"></span></p>
  </form>
</section>
<div class="show">${paper(d, list[0]!.slug, null, true)}</div>
</div>
<section class="found">
  <h2>${fact(d, q.brands.map((b) => b.slug), `AI가 창업하기 좋다고 부른 브랜드 ${n(uniq(d, q.brands.map((b) => b.slug)).length)}개`)}</h2>
  <p>AI가 많이 부른 것과 매장이 잘되는 것은 다른 이야기입니다. 이 순서는 품질이나 매출 순위가 아닙니다.</p>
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
    body: html`<div class="sheet-top"><h1>${b.name} 상담에서 물을 것</h1>${tools([slug])}</div>${paper(d, slug, null)}
${same.length ? html`<nav class="same" aria-label="같은 업종"><h2>같은 ${f!.kind} 브랜드</h2><ul>${same.map((s) => html`<li><a href="/b/${enc(s)}">${findBrand(d, s)!.b.name}</a></li>`)}</ul></nav>` : ''}`,
  };
}

function rows(d: Data, slugs: string[]): Raw {
  return html`<ul class="rows">${slugs.map((s) => {
    const b = findBrand(d, s)!.b; const f = d.ftc[s];
    return html`<li><a href="/b/${enc(s)}">${b.name}</a><p>${f?.stores ? `새로 연 곳 ${n(f.stores.opened)}, 끝난 곳 ${n(gone(f))} (${Number(f.stores.yr) - 1}년 실적)` : ''}</p><p>${f?.cost?.total ? `창업 비용 ${won(f.cost.total)} (${f.cost.yr}년 공시)` : f ? '창업 비용을 공시하지 않음' : '공시에서 찾지 못함'}</p></li>`;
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

export function kindIndex(d: Data): Page {
  return {
    title: '업종별 브랜드 | 도장 찍기 전', path: '/c/', desc: 'AI 답변에 나온 외식 브랜드를 업종별로 모았습니다.',
    body: html`<section class="list"><h1>업종별로 찾기</h1><ul class="kinds">${kinds(d).map(([k, v]) => html`<li><a href="/c/${enc(k)}">${k} <span>${v.length}</span></a></li>`)}</ul>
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
<h2>하지 않는 것</h2><p>브랜드에 점수를 매기거나, 계약해도 되는지 판정하거나, 수익을 내다보지 않습니다. 공시는 지난 기록이고 본사가 낸 자료입니다. 계약 전에는 정보공개서 원문을 받아 읽고, 필요하면 가맹거래사와 상의하세요.</p>
<h2>만든 사람</h2><p>박효균이 개인으로 만들었습니다. 가맹 모집 홈페이지를 만드는 회사에서 일합니다. 거래하는 브랜드라고 다르게 보여 주지 않으며, 돈을 받고 넣은 브랜드는 없습니다.</p></section>`,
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

export function render(p: Page, origin: string): string {
  const url = origin + p.path;
  const img = `${origin}/og/${p.og ? enc(p.og) : 'default'}.png`;
  return '<!doctype html>\n' + html`<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${p.title}</title><meta name="description" content="${p.desc}">${p.noindex ? html`<meta name="robots" content="noindex">` : html`<link rel="canonical" href="${url}">`}
<meta property="og:type" content="website"><meta property="og:site_name" content="도장 찍기 전"><meta property="og:title" content="${p.title}"><meta property="og:description" content="${p.desc}"><meta property="og:url" content="${url}"><meta property="og:image" content="${img}"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F3F5F2"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="preload" href="/gothic.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/style.css"></head>
<body><a class="skip" href="#main">본문으로</a><header class="bar"><a class="mark" href="/">도장 찍기 전</a><nav aria-label="주요"><a href="/c/">업종별</a><a href="/how">숫자의 출처</a></nav></header>
<main id="main">${p.body}</main>
<footer class="foot"><p>출처: <a href="https://www.genrank.com">GenRank.com</a>, 공정거래위원회(공공데이터포털)</p><p>AI가 부른 순서는 품질이나 매출 순위가 아닙니다.</p></footer>
<script type="module" src="/note.js"></script></body></html>`.s;
}
