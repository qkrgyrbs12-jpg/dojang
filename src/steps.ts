import { html, Raw } from './html.ts';
import { cite, day, enc, facts, findBrand, GR, listed, missing, n, questions, said, tally, weekly, type Data, type Page } from './pages.ts';
import { performed, won } from './sheet.ts';
import { baseOf } from './survey.ts';
import { AS_OF, BRANDS, LIGHTS, SHUT } from './lights.ts';
// @ts-expect-error 브라우저와 같이 쓰는 순수 JS
import { label, ym } from '../public/lights.js';
// @ts-expect-error 브라우저와 같이 쓰는 순수 JS
import { BELL, board, pace, readMan, readSet, strip } from '../public/bell.js';

const LOW = 2000;
const month = (avg: number) => avg / 120;

/** AI 가 창업하기 좋다고 부르고 평균매출을 공시한 곳과, 그중 한 달 2,000만원에 못 미치는 곳 */
export function slow(d: Data): { known: string[]; low: string[] } {
  const known = tally(d).filed.filter((s) => d.ftc[s]!.stores!.avgSales);
  return { known, low: known.filter((s) => month(d.ftc[s]!.stores!.avgSales!) < LOW) };
}

export function bell(d: Data, slug: string, q: URLSearchParams): Page {
  const hit = findBrand(d, slug), f = d.ftc[slug];
  if (!hit || !f) return missing(`/bell/${enc(slug)}`);
  const { b } = hit, typed = q.get('m')?.trim(), man = readMan(typed);
  const claim = man ? null : said(d).find((x) => x.c.slug === slug && x.c.k === 'sales')?.c;
  const avg = f.stores?.avgSales ?? null, base = baseOf(f.kind);
  const s = man ? { man, who: 'heard' } : claim ? { man: claim.v / (claim.per === 'y' ? 12 : 1), who: 'ai', by: claim.by, quote: claim.q.join('').trim() } : { man: 5000, who: 'ex' };
  return {
    title: `${b.name} 주문 종, 매출을 소리로 듣기 | 도장 찍기 전`, path: `/bell/${enc(slug)}`, og: slug, look: 'on-bell',
    desc: avg ? `${b.name} 가맹점의 공시 평균매출 월 ${n(Math.round(month(avg)))}만원은 손님 한 명이 ${n(base.price)}원 쓸 때 하루 ${n(Math.round(pace(month(avg), base).perDay))}명입니다. 들은 매출과 소리로 견줘 보세요.` : `${b.name} 상담에서 들은 매출이 하루 손님 몇 명인지 소리로 들어 보세요.`,
    body: new Raw(board({ slug, name: b.name, avg, yr: f.stores?.yr ?? null, week: d.gen.week, of: base.of, n: base.n }, { ...s, bad: !!typed && !man }, readSet((k: string) => q.get(k), base))),
  };
}

const pack = (kind: string) => { const b = baseOf(kind); return JSON.stringify([b.price, b.hours, b.days, b.of, b.n]); };

/** 첫 화면 맨 위: 들은 말을 채우고 벨을 누른다 */
export function fill(d: Data): Raw {
  const list = listed(d).filter((b) => d.ftc[b.slug]!.stores), first = list.find((b) => d.ftc[b.slug]!.stores!.avgSales) ?? list[0];
  if (!first) return html``;
  const { known, low } = slow(d), a = d.ftc[first.slug]!.stores!.avgSales;
  return html`<section class="open"><form class="fill" action="/bell" method="get" data-week="${d.gen.week}">
<h1>월 얼마 나온다는 말, 소리로 들어 보세요.</h1>
<p class="line"><select name="b" aria-label="브랜드">${list.map((b) => html`<option value="${b.slug}" data-avg="${d.ftc[b.slug]!.stores!.avgSales ?? ''}" data-yr="${d.ftc[b.slug]!.stores!.yr}" data-set="${pack(d.ftc[b.slug]!.kind)}" ${b === first ? 'selected' : ''}>${b.name}</option>`)}</select> 본사가<br>월 <input name="m" aria-label="들은 월매출, 만원" placeholder="얼마" inputmode="numeric" autocomplete="off" size="5">만원<br>나온다고 했다.</p>
<p class="fill-msg" role="status"></p>
<button class="bell" aria-label="벨을 눌러 주문 소리 듣기">${new Raw(BELL)}</button></form>
<div class="filed-side"><p class="hint">벨을 누르면 손님이 드는 간격으로 들립니다.</p>
<p class="filed-avg" data-filed>${a ? html`공시된 가맹점 평균은<b>월 ${n(Math.round(month(a)))}만원</b>` : html`이 브랜드는 공시에<b>평균매출이 없음</b>`}</p>
${known.length ? html`<p class="found">AI가 창업하기 좋다고 부른 ${n(known.length)}곳 중 <strong>${n(low.length)}곳</strong>은 가맹점 평균매출이 월 ${n(LOW)}만원에 못 미칩니다. <a href="/pace">${n(low.length)}곳 이름과 계산</a></p><p class="src">${cite(d)}</p>` : ''}</div></section>`;
}

export function pacePage(d: Data): Page {
  const { known, low } = slow(d), { all } = tally(d);
  return {
    title: `AI가 좋다는데 월 2,000만원에 못 미치는 ${low.length}곳 | 도장 찍기 전`, path: '/pace',
    desc: `AI가 창업하기 좋다고 부르고 평균매출을 공시한 ${known.length}곳 가운데 ${low.length}곳은 가맹점 평균매출이 한 달 ${n(LOW)}만원보다 적습니다. 이름과 계산을 모두 적었습니다.`,
    body: html`<section class="list"><h1>AI는 좋다는데, ${n(known.length)}곳 중 ${n(low.length)}곳은 월 ${n(LOW)}만원에 못 미칩니다</h1>
<p class="lead">가맹점 평균매출을 하루 손님 수로 바꿨습니다. 이름을 누르면 그 간격을 소리로 들을 수 있습니다. 매출이 적다고 나쁜 브랜드라는 뜻은 아닙니다. 작은 매장이거나 배달 위주일 수 있으니 이유를 물어보세요.</p>
<ul class="rows two paces">${low.map((s) => { const t = d.ftc[s]!.stores!, m = month(t.avgSales!), b = baseOf(d.ftc[s]!.kind), p = pace(m, b); return html`<li><a href="/bell/${enc(s)}">${findBrand(d, s)!.b.name}</a><p>월 ${n(Math.round(m))}만원이면 하루 ${n(Math.round(p.perDay))}명(한 명 ${n(b.price)}원). ${performed(t.yr)} 연평균 ${won(t.avgSales!)}, 가맹점 ${n(t.stores)}곳</p></li>`; })}</ul>
<h2>이렇게 셌습니다</h2>
<ol class="steps"><li>AI 서비스가 최근 4주 동안 창업하기 좋다고 부른 브랜드 ${n(all.length)}개를 모았습니다. 출처는 <a href="${GR}">GenRank.com</a>, ${day(d.gen.week)} 측정까지입니다.</li>
<li><a href="https://www.data.go.kr/data/15110241/openapi.do">공정위 가맹점 현황</a>에서 평균매출을 공시한 ${n(known.length)}곳만 남겼습니다.</li>
<li>연평균매출을 12로 나눠 월 ${n(LOW)}만원보다 적은 곳을 골랐습니다. 손님 한 명이 쓰는 돈과 한 달 영업일은 <a href="/how#survey">농식품부 조사</a>의 업종 평균을 썼습니다.</li></ol>
<p class="src">공시된 값 그대로입니다. 이상해 보이는 숫자도 고치지 않았으니 본사에 물어보세요. 순서는 AI가 부른 횟수일 뿐 품질이나 매출 순위가 아닙니다.</p></section>`,
  };
}

/** 상담 중: 위는 상대가 읽는 쪽, 아래는 내가 적는 쪽. 질문지와 같은 칸에 저장한다 */
export function ask(d: Data, slug: string): Page {
  const hit = findBrand(d, slug), f = d.ftc[slug];
  if (!hit || !f) return missing(`/ask/${enc(slug)}`);
  const { b } = hit, list = questions(d, slug, null);
  return {
    title: `${b.name} 상담 중 | 도장 찍기 전`, path: `/ask/${enc(slug)}`, noindex: true, look: 'on-ask', desc: `${b.name} 상담 자리에서 질문을 하나씩 보여 주고 답을 적습니다.`,
    body: html`<section class="table one" data-ask="${slug}" data-name="${b.name}" data-week="${d.gen.week}" data-f="${JSON.stringify(facts(f))}">
<div class="theirs" aria-hidden="true"><p>${list[0]?.ask}</p></div>
<div class="ours"><header><h1>${b.name} 상담 중</h1><p class="at" role="status">${list.length}개 중 1번째</p><a href="/b/${enc(slug)}">닫기</a></header>
<ol class="qs">${list.map((x, i) => html`<li data-id="${x.id}" ${i ? 'hidden' : ''}><h2>${x.ask}</h2>${x.id.startsWith('said') ? html`<p class="fact"><b>AI 답변</b> ${x.gen}</p>` : ''}<p class="fact"><b>공시</b> ${x.ftc}</p></li>`)}</ol>
<div class="write"><label for="ans">들은 답</label><textarea id="ans" rows="2" maxlength="500" placeholder="들은 그대로 짧게"></textarea><ul class="slips" aria-live="polite"></ul>
<p class="acts"><button type="button" data-do="prev">이전</button><button type="button" data-do="dodge">답을 피함</button><button type="button" data-do="next">다음 질문</button></p>
<p class="side"><button type="button" data-do="flip" aria-pressed="true">상대에게 보여 주기</button><a href="/say?b=${enc(slug)}">말로 적기</a></p><p class="src">${cite(d, b)}</p></div>
<div class="end" hidden><h2></h2><ul></ul><p class="acts"><button type="button" data-do="again">처음부터 다시 보기</button></p>${new Raw(strip(slug, 'ask', slug in LIGHTS))}</div></div></section>`,
  };
}

/** 가게 앞 30분: 화면 아무 데나 누르면 한 획. 배달은 눈에 안 보이므로 조사에 나온 배달 몫을 뺀다 */
export function countPage(d: Data, slug: string): Page {
  const hit = findBrand(d, slug), f = d.ftc[slug];
  if (!hit || !f) return missing(`/count/${enc(slug)}`);
  const { b } = hit, base = baseOf(f.kind), avg = f.stores?.avgSales ?? null, all = base.visit + base.take + base.deliv, share = (base.visit + base.take) / all;
  const info = { slug, name: b.name, week: d.gen.week, filed: avg ? month(avg) : null, price: base.price, hours: base.hours, days: base.days, share };
  return {
    title: `${b.name} 가게 앞에서 30분 세기 | 도장 찍기 전`, path: `/count/${enc(slug)}`, noindex: true, look: 'on-count', desc: `${b.name} 매장 앞에서 손님을 세어 들은 매출과 공시 평균에 견줍니다.`,
    body: html`<section class="tally" data-count="${JSON.stringify(info)}"><header><h1>${b.name} 가게 앞</h1><a href="/b/${enc(slug)}">닫기</a></header>
<div class="before"><p class="big">사서 나오는 사람<br>한 명에 한 번씩,<br>30분만 세어 보세요.</p><p>화면 아무 데나 누르면 한 획이 그어집니다. 여럿이 같이 사면 사람 수만큼 누르세요. 휴대폰이 꺼졌다 켜져도 시간은 이어집니다.</p><p class="acts"><button type="button" data-do="start">세기 시작</button></p><noscript><p>세려면 자바스크립트를 켜 주세요.</p></noscript></div>
<div class="run" hidden><button type="button" class="pad" data-do="tap" aria-label="한 명 세기"><b class="sum">0명</b><span class="jung" aria-hidden="true"></span></button><p class="left" role="timer"></p><div class="rule"><i></i></div><p class="acts"><button type="button" data-do="undo">하나 지우기</button><button type="button" data-do="stop">그만 세기</button></p></div>
<div class="result" hidden></div>
<p class="note">${cite(d, b)}</p><p class="note">견주는 값: ${base.of} ${n(base.n)}곳 평균(<a href="/how#survey">농식품부 조사</a>)으로 손님 한 명 ${n(base.price)}원, 하루 ${base.hours}시간, 한 달 ${base.days}일. 손님 ${n(Math.round((1 - share) * 100))}%는 배달이라 가게 앞에서 보이지 않아 뺐습니다.</p>${new Raw(strip(slug, 'count', slug in LIGHTS))}</section>`,
  };
}

/** 상담철: 이 기기에 적어 둔 것만 모아 최근 것부터 */
export function my(d: Data): Page {
  return {
    title: '상담철 | 도장 찍기 전', path: '/my', noindex: true, look: 'on-my', desc: '이 휴대폰에 적어 둔 상담 기록.',
    body: html`<section class="files" ${weekly(d)}><h1>상담철</h1><p class="none">아직 적은 것이 없습니다. <a href="/">첫 화면</a>에서 들은 매출을 적거나 질문지를 만들면 여기에 모입니다.</p><ol></ol><p class="note">기록은 이 휴대폰에만 있습니다. 브라우저 자료를 지우면 함께 지워집니다.</p></section>`,
  };
}

/** 첫 화면의 밤 지도 */
export const dark = (d: Data): Raw => html`<section class="night all" data-all><div class="map"><canvas role="img" aria-label="문 닫은 곳 ${n(SHUT)}곳을 찍은 지도"></canvas></div><div class="words"><h2>본사는 잘되는 매장만 보여 줍니다. 문 닫은 ${n(SHUT)}곳은 여기 있습니다.</h2><p>AI가 부른 브랜드 ${n(BRANDS)}개에서 2024년 1월부터 ${day(AS_OF)}까지 폐업한 매장입니다. 이름을 대고 왜 닫았는지 물어보세요.</p><p class="src">${cite(d)}</p><p class="to"><a href="/lights">브랜드 골라 불 꺼 보기</a></p></div></section>`;

export function lightsIndex(d: Data): Page {
  const list = Object.entries(LIGHTS).filter(([s]) => findBrand(d, s) && d.ftc[s]).filter(([, l], i, a) => a.findIndex(([, x]) => x.id === l.id) === i).map(([s, l]) => ({ s, l, name: findBrand(d, s)!.b.name })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return {
    title: '브랜드마다 문 닫은 매장 | 도장 찍기 전', path: '/lights', desc: `AI가 부른 브랜드 ${list.length}개에서 2024년부터 문 닫은 매장을 정부 인허가 기록으로 찾아 지도에 찍었습니다.`,
    body: html`<section class="list"><h1>문 닫은 매장을 보고 싶은 브랜드</h1><p class="lead">2024년 1월부터 ${day(AS_OF)}까지 폐업한 곳입니다. 가나다순이고, 많이 닫았다고 나쁜 브랜드라는 뜻은 아닙니다. 매장이 많으면 닫는 곳도 많습니다.</p>
<p class="src">${cite(d)}</p>
<ul class="rows two">${list.map(({ s, l, name }) => html`<li><a href="/lights/${enc(s)}">${name}</a><p>문 닫은 곳 ${n(l.gone)}, 영업 중 ${n(l.live)}</p></li>`)}</ul>
<p class="src">공시와 숫자가 크게 다른 브랜드는 싣지 않았습니다. <a href="/how#lights">찾은 방법</a></p></section>`,
  };
}

/** 불 꺼진 가게: 모두 켜 두고, 닫은 달에 하나씩 끈다 */
export function lightsPage(d: Data, slug: string, raw: string): Page {
  const hit = findBrand(d, slug), l = LIGHTS[slug], path = `/lights/${enc(slug)}`;
  if (!hit || !d.ftc[slug]) return missing(path);
  const { b } = hit;
  if (!l || !raw) return { title: `${b.name} 문 닫은 곳 | 도장 찍기 전`, path, noindex: true, desc: '기록과 공시가 맞지 않는 브랜드입니다.', body: html`<section class="plain"><h1>${b.name}의 문 닫은 곳은 보여 드리지 않습니다.</h1><p>정부 인허가 기록에서 찾은 수가 공정위 공시와 크게 달라 믿기 어렵습니다. 본사에 최근 3년 폐점 매장 목록을 달라고 하세요. <a href="/lights">볼 수 있는 브랜드</a></p></section>` };
  type Gone = [number, number, string, string, string];
  const gone = (JSON.parse(raw) as { gone: Gone[] }).gone, areas = [...new Set(gone.map((g) => g[4].split(' ')[0]!))].sort((x, y) => x.localeCompare(y, 'ko')), off = gone.filter((g) => !g[0]).length;
  const row = (g: Gone) => html`<li><p><b>${label(g)}</b><small>${g[4]}, ${ym(g[2])}</small></p><button type="button" aria-label="${label(g)} 질문에 넣기">묻기</button></li>`;
  return {
    title: `${b.name} 문 닫은 매장 ${n(l.gone)}곳 | 도장 찍기 전`, path, look: 'on-lights',
    desc: `${b.name}에서 2024년 1월부터 ${day(AS_OF)}까지 문 닫은 매장 ${n(l.gone)}곳을 지도에서 보고, 이름을 대고 물을 질문을 만듭니다.`,
    body: html`<section class="night" data-lights="${JSON.stringify({ slug, name: b.name, week: d.gen.week, asOf: AS_OF.slice(0, 7) })}">
<header><h1>${b.name}, 문 닫은 ${n(l.gone)}곳</h1><p>불빛 하나가 매장 하나입니다. 스위치를 누르면 2024년 1월부터 문 닫은 곳이 닫은 달에 꺼집니다.</p></header>
<div class="map"><canvas role="img" aria-label="${b.name} 매장 지도. 같은 내용이 아래 목록에 있습니다."></canvas><p class="clock"><b>2024년 1월</b><span>꺼진 곳 0</span></p>
<button type="button" class="switch" aria-pressed="true" disabled><span></span><i>불 끄기</i></button><div class="card" role="status" hidden></div></div>
<div class="shut"><h2>이름을 대고 물어보세요</h2><p class="src">${cite(d, b)}</p><p class="area"><label>지역 <select><option value="">전국</option>${areas.map((a) => html`<option>${a}</option>`)}</select></label></p>
<p class="asked" hidden><b></b> <a href="/ask/${enc(slug)}">상담 중 화면에서 보기</a></p><p class="full" role="status" hidden>질문은 다섯 개까지 넣을 수 있습니다. 하나를 빼고 넣으세요.</p>
<ol>${gone.slice(0, 12).map(row)}</ol>${gone.length > 12 ? html`<details><summary>나머지 ${n(gone.length - 12)}곳</summary><ol>${gone.slice(12).map(row)}</ol></details>` : ''}
<p class="note">${l.yr}년에 끝난 가맹점은 공시로 ${n(l.filed)}곳, 이 기록에서는 ${n(l.found)}곳입니다. 간판만 바꾼 곳은 폐업으로 남지 않고, 직영점이 섞일 수 있어 두 수가 다릅니다.${off ? ` 자리가 안 적힌 ${n(off)}곳은 목록에만 있습니다.` : ''} 지금 영업 중인 ${n(l.live)}곳은 나중에 연 곳도 처음부터 켜 둡니다. 폐업이 곧 실패는 아닙니다. 이사나 점주 사정일 수도 있으니 이유를 물어보세요. 출처: 행정안전부 인허가 기록, ${day(AS_OF)}까지. <a href="/how#lights">찾은 방법</a></p>${new Raw(strip(slug, 'lights', true))}</div>
<script type="application/json" id="lights">${new Raw(raw.replace(/</g, '\\u003c'))}</script></section>`,
  };
}
