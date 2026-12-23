import { html, Raw } from './html.ts';
import { day, enc, findBrand, GR, listed, missing, n, said, tally, type Data, type Page } from './pages.ts';
import { performed, won } from './sheet.ts';
// @ts-expect-error 브라우저와 같이 쓰는 순수 JS
import { BELL, board, pace, readMan, readSet } from '../public/bell.js';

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
  const avg = f.stores?.avgSales ?? null;
  const s = man ? { man, who: 'heard' } : claim ? { man: claim.v / (claim.per === 'y' ? 12 : 1), who: 'ai', by: claim.by, quote: claim.q.join('').trim() } : { man: 5000, who: 'ex' };
  return {
    title: `${b.name} 주문 종, 매출을 소리로 듣기 | 도장 찍기 전`, path: `/bell/${enc(slug)}`, og: slug, look: 'on-bell',
    desc: avg ? `${b.name} 가맹점의 공시 평균매출 월 ${n(Math.round(month(avg)))}만원은 주문 한 번 1만원일 때 하루 ${n(pace(month(avg)).perDay)}번입니다. 들은 매출과 소리로 견줘 보세요.` : `${b.name} 상담에서 들은 매출이 하루 주문 몇 번인지 소리로 들어 보세요.`,
    body: new Raw(board({ slug, name: b.name, avg, yr: f.stores?.yr ?? null, week: d.gen.week }, { ...s, bad: !!typed && !man }, readSet((k: string) => q.get(k)))),
  };
}

/** 첫 화면 맨 위: 들은 말을 채우고 벨을 누른다 */
export function fill(d: Data): Raw {
  const list = listed(d).filter((b) => d.ftc[b.slug]!.stores), first = list.find((b) => d.ftc[b.slug]!.stores!.avgSales) ?? list[0];
  if (!first) return html``;
  const { known, low } = slow(d), a = d.ftc[first.slug]!.stores!.avgSales;
  return html`<section class="open"><form class="fill" action="/bell" method="get" data-week="${d.gen.week}">
<h1>월 얼마 나온다는 말, 소리로 들어 보세요.</h1>
<p class="line"><select name="b" aria-label="브랜드">${list.map((b) => html`<option value="${b.slug}" data-avg="${d.ftc[b.slug]!.stores!.avgSales ?? ''}" data-yr="${d.ftc[b.slug]!.stores!.yr}" ${b === first ? 'selected' : ''}>${b.name}</option>`)}</select> 본사가<br>월 <input name="m" aria-label="들은 월매출, 만원" placeholder="5,000" inputmode="numeric" autocomplete="off" size="5">만원<br>나온다고 했다.</p>
<p class="fill-msg" role="status"></p>
<button class="bell" aria-label="벨을 눌러 주문 소리 듣기">${new Raw(BELL)}</button></form>
<div class="filed-side"><p class="hint">벨을 누르면 주문이 울리는 간격으로 들립니다.</p>
<p class="filed-avg" data-filed>${a ? html`공시된 가맹점 평균은<b>월 ${n(Math.round(month(a)))}만원</b>` : html`이 브랜드는 공시에<b>평균매출이 없음</b>`}</p>
${known.length ? html`<p class="found">AI가 창업하기 좋다고 부른 ${n(known.length)}곳 중 <strong>${n(low.length)}곳</strong>은 가맹점 평균매출이 월 ${n(LOW)}만원에 못 미칩니다. <a href="/pace">${n(low.length)}곳 이름과 계산</a></p>` : ''}</div></section>`;
}

export function pacePage(d: Data): Page {
  const { known, low } = slow(d), { all } = tally(d);
  return {
    title: `AI가 좋다는데 월 2,000만원에 못 미치는 ${low.length}곳 | 도장 찍기 전`, path: '/pace',
    desc: `AI가 창업하기 좋다고 부르고 평균매출을 공시한 ${known.length}곳 가운데 ${low.length}곳은 가맹점 평균매출이 한 달 ${n(LOW)}만원보다 적습니다. 이름과 계산을 모두 적었습니다.`,
    body: html`<section class="list"><h1>AI는 좋다는데, ${n(known.length)}곳 중 ${n(low.length)}곳은 월 ${n(LOW)}만원에 못 미칩니다</h1>
<p class="lead">가맹점 평균매출을 하루 주문으로 바꿨습니다. 이름을 누르면 그 간격을 소리로 들을 수 있습니다. 매출이 적다고 나쁜 브랜드라는 뜻은 아닙니다. 작은 매장이거나 배달 위주일 수 있으니 이유를 물어보세요.</p>
<ul class="rows two paces">${low.map((s) => { const t = d.ftc[s]!.stores!, m = month(t.avgSales!), p = pace(m); return html`<li><a href="/bell/${enc(s)}">${findBrand(d, s)!.b.name}</a><p>월 ${n(Math.round(m))}만원이면 하루 ${n(Math.round(p.perDay))}번. ${performed(t.yr)} 연평균 ${won(t.avgSales!)}, 가맹점 ${n(t.stores)}곳</p></li>`; })}</ul>
<h2>이렇게 셌습니다</h2>
<ol class="steps"><li>AI 서비스가 최근 4주 동안 창업하기 좋다고 부른 브랜드 ${n(all.length)}개를 모았습니다. 출처는 <a href="${GR}">GenRank.com</a>, ${day(d.gen.week)} 측정까지입니다.</li>
<li><a href="https://www.data.go.kr/data/15110241/openapi.do">공정위 가맹점 현황</a>에서 평균매출을 공시한 ${n(known.length)}곳만 남겼습니다.</li>
<li>연평균매출을 12로 나눠 월 ${n(LOW)}만원보다 적은 곳을 골랐습니다. 주문 한 번 1만원, 한 달 30일로 쳐서 하루 주문을 셌습니다.</li></ol>
<p class="src">공시된 값 그대로입니다. 이상해 보이는 숫자도 고치지 않았으니 본사에 물어보세요. 순서는 AI가 부른 횟수일 뿐 품질이나 매출 순위가 아닙니다.</p></section>`,
  };
}
