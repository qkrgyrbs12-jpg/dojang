import { parseManwon } from './note.js';

/** 하루를 1분으로 줄여 들려준다 */
const DAY = 60, ROW = 46;
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (v) => Math.round(v).toLocaleString('ko-KR');

/** 처음 값: 농식품부 「2025 외식업체 경영실태 조사」 전체 평균. 업종별 값은 src/survey.ts */
const ALL = { price: 14309, hours: 10.6, days: 27.7 };

/** 한 달 매출(만원)을 하루 손님으로. price 는 손님 한 명이 쓰는 돈(원), times 는 문 연 뒤 몇 초에 울리는지 */
export function pace(man, { price, hours, days } = ALL) {
  const perDay = (man * 10000) / price / days, open = hours * 3600, every = open / perDay;
  // ponytail: 하루 2,000명이 넘으면 그림으로 나눠 보이지 않으므로 시간표를 그리지 않는다
  const dense = perDay > 2000;
  return { perDay, every, dense, times: dense ? [] : Array.from({ length: Math.round(perDay) }, (_, i) => (i + 0.5) * every).filter((t) => t < open) };
}

/** 주소나 칸에서 온 매출. 읽을 수 없거나 한 달 10억을 넘으면 null */
export const readMan = (s) => { const v = parseManwon(s ?? ''); return v && v <= 100000 ? v : null; };

/** 가정 세 가지. 벗어난 값은 조사 평균으로 되돌린다 */
export function readSet(get, base = ALL) {
  const pick = (k, lo, hi) => { const v = Number(String(get(k) ?? '').replace(/[,\s원]/g, '')); return v >= lo && v <= hi ? Math.round(v * 10) / 10 : base[k]; };
  return { price: pick('price', 1000, 1000000), hours: pick('hours', 1, 24), days: pick('days', 1, 31) };
}

const hour = (i) => { const h = (11 + i) % 24, t = h % 12 || 12; return (h === 11 && !i ? '오전 ' : h === 12 ? '낮 ' : h === 0 ? '밤 ' : h === 1 ? '새벽 ' : '') + t + '시'; };
const count = (p) => (p.perDay < 0.5 ? '1명이 안 됨' : `${n(p.perDay)}명`);
const every = (p) => { const s = Math.round(p.every), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return p.perDay < 0.5 ? '' : `${[h && `${h}시간`, m && `${m}분`, !h && s % 60 && `${s % 60}초`].filter(Boolean).join(' ')}마다 한\u00a0명`; };
const marks = (p, y, h) => p.times.map((t) => `M${(t % 3600).toFixed(1)} ${Math.floor(t / 3600) * ROW + y}v${h}`).join('');
const NOW = (k) => `<clipPath id="c-${k}"><rect width="3600" height="0"/><rect width="0" height="${ROW}"/></clipPath>`;

/** 한 브랜드의 네 화면을 잇는 띠 */
export const strip = (slug, here, dark) => `<nav class="strip" aria-label="이 브랜드의 화면">${[['b', '질문지'], ['ask', '상담 중'], ['bell', '주문 종'], ['count', '가게 앞'], ...(dark ? [['lights', '문 닫은 곳']] : [])].map(([k, t]) => (k === here ? `<span aria-current="page">${t}</span>` : `<a href="/${k}/${encodeURIComponent(slug)}">${t}</a>`)).join('')}</nav>`;

export const BELL = '<img class="cap" src="/bell-cap.webp" width="172" height="116" alt=""><img class="body" src="/bell.webp" width="720" height="761" alt="">';

/**
 * 종 화면 한 장. 서버가 처음 그릴 때와 첫 화면에서 벨을 눌렀을 때 같은 것을 쓴다.
 * b: { slug, name, avg(천원, 연평균 또는 null), yr, week, of, n(조사 업종과 곳 수) }  s: { man, who: heard|ai|ex, by, quote, bad }  set: readSet 의 결과
 */
export function board(b, s, set) {
  const said = pace(s.man, set), filedMan = b.avg ? b.avg / 120 : null, filed = filedMan ? pace(filedMan, set) : null, name = esc(b.name);
  const who = s.who === 'heard' ? '들은 말대로면 하루' : s.who === 'ai' ? '이번 주 AI 말대로면 하루' : `예로 월 ${n(s.man)}만원이면 하루`;
  const far = filed ? s.man / filedMan : null, x = far && (far >= 1 ? far : 1 / far);
  const times = x ? (x < 1.05 ? '두 간격이 거의 같습니다.' : far > 1 ? `공시 평균보다 <strong>${x.toFixed(1)}배</strong> 자주 울려야 합니다.` : `공시 평균이 <strong>${x.toFixed(1)}배</strong> 더 자주 울립니다.`) : '이 브랜드는 공시에 평균매출 금액이 없어 견줄 소리가 없습니다. 본사에 가맹점 평균매출 자료를 달라고 하세요.';
  const ask = filed && far > 1.05 ? '되물을 말: 「평균보다 높은 근거는 무엇이고, 그 매장은 어디인가요?」' : '되물을 말: 「비슷한 상권 매장은 실제로 얼마를 팔고 있나요?」';
  const rows = Math.ceil(set.hours), H = rows * ROW, num = (k, label, v, unit, w) => `<label>${label}<span><input name="${k}" value="${v}" inputmode="decimal" autocomplete="off" size="${w}">${unit}</span></label>`;
  return `<section class="ring" data-bell="${esc(JSON.stringify({ slug: b.slug, name: b.name, week: b.week, said: s.man, filed: filedMan, avg: b.avg, yr: b.yr, of: b.of, n: b.n, ...set }))}">
<div class="strike"><h1>${name} 주문 종</h1>
<p class="n said"><span>${who}</span><b>${count(said)}</b><small>${s.who === 'ex' ? '' : `월 ${n(s.man)}만원, `}${every(said)}</small></p>
${filed ? `<p class="n filed"><span>공시 평균은 하루</span><b>${count(filed)}</b><small>월 ${n(filedMan)}만원, ${every(filed)}</small></p>` : ''}
<button type="button" class="bell" data-do="ring" aria-pressed="false" aria-label="벨을 눌러 주문 소리 듣기">${BELL}</button>
<p class="live" role="status">벨을 누르면 하루를 1분으로 줄여 들려 드립니다.</p></div>
<div class="day">${said.dense || filed?.dense ? '<p class="note">손님이 하루 2,000명을 넘어 시간표로 그리지 못합니다. 손님 한 명이 쓰는 돈을 확인해 주세요.</p>' : `<ol aria-hidden="true">${Array.from({ length: rows }, (_, i) => `<li>${hour(i)}</li>`).join('')}</ol>
<svg height="${H}" viewBox="0 0 3600 ${H}" preserveAspectRatio="none" role="img" aria-label="한 줄이 한 시간. ${esc(who)} ${count(said)}${filed ? `, 공시 평균은 하루 ${count(filed)}` : ''}"><defs>${NOW('said')}${NOW('filed')}<path vector-effect="non-scaling-stroke" id="m-said" d="${marks(said, 2, 20)}"/><path vector-effect="non-scaling-stroke" id="m-filed" d="${filed ? marks(filed, 26, 13) : ''}"/></defs>
<g class="dim"><use href="#m-said" class="s"/><use href="#m-filed" class="f"/></g><g data-lit="said"><use href="#m-said" class="s"/></g><g data-lit="filed"><use href="#m-filed" class="f"/></g><path class="now" d=""/></svg>`}</div>
<div class="after-ring"><p class="far">${times}</p><p class="ask-back">${ask}</p>
${s.quote ? `<p class="note">AI가 한 말: 「${esc(s.quote)}」 (${esc(s.by)}, GenRank.com)</p>` : ''}${s.bad ? '<p class="note">적은 매출을 읽지 못했습니다. 5000 이나 1억 2000 처럼 적어 주세요. 한 달 10억까지 됩니다.</p>' : ''}
<form action="/bell/${encodeURIComponent(b.slug)}" method="get" class="set"><p>처음 값은 <a href="/how#survey">농식품부 조사</a>에서 ${esc(b.of ?? '외식업체')} ${n(b.n ?? 3138)}곳의 평균입니다. 우리 가게에 맞게 고치면 다시 셉니다.</p>
${num('m', '들은 월매출', s.who === 'heard' ? n(s.man) : '', '만원', 7)}${num('price', '손님 한 명', n(set.price), '원', 7)}${num('hours', '하루 영업', set.hours, '시간', 2)}${num('days', '한 달 영업', set.days, '일', 2)}<button type="submit">다시 세기</button></form>
<p class="note">${filed ? `공시는 ${esc(b.yr)}년 공시(${Number(b.yr) - 1}년 실적)의 연평균매출을 12로 나눈 값입니다. ` : ''}종 한 번이 손님 한 명입니다. 매출이지 남는 돈이 아닙니다. 손님은 고르게 나눠 그렸고 실제로는 점심과 저녁에 몰립니다. 다르다고 거짓말이라는 뜻은 아닙니다.</p>
<p class="note">AI 답변에 나온 브랜드에서 골랐습니다. <a href="https://www.genrank.com/ko-kr/e/${encodeURIComponent(b.slug)}">GenRank.com에서 ${name} 보기</a>, ${b.week.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1년 $2월 $3일')} 측정</p>
${strip(b.slug, 'bell')}</div></section>`;
}

/** 진짜 탁상 벨 녹음(freesound 221515, CC0). 누르면 바로 나게 미리 받아 풀어 둔다 */
let raw = null, ding = null;
const ready = () => (raw ??= fetch('/bell.mp3').then((r) => r.arrayBuffer()).then((b) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b)).then((b) => (ding = b)).catch(() => (raw = null)));

let stop = () => {};

export function wire(root) {
  const $ = (s) => root.querySelector(s), d = JSON.parse(root.dataset.bell), btn = $('[data-do=ring]'), live = $('.live'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lit = { said: $('[data-lit=said]'), filed: $('[data-lit=filed]') }, now = $('.now');
  const show = (k, sec) => {
    if (!lit[k] || calm) return;
    const row = Math.floor(sec / 3600), [a, b] = $(`#c-${k}`).children;
    a.setAttribute('height', row * ROW); b.setAttribute('y', row * ROW); b.setAttribute('width', sec % 3600);
    now.setAttribute('d', `M${sec % 3600} ${row * ROW - 1}v${ROW - 3}`);
  };
  const press = () => { if (calm) return;
    $('.cap').animate([{ transform: 'none' }, { transform: 'translateY(19%)', offset: 0.3 }, { transform: 'none' }], { duration: 150, easing: 'ease-out' });
    $('.body').animate([{ filter: 'brightness(1.28)' }, { filter: 'none' }], { duration: 260 }); };

  function play() {
    stop();
    let ctx = null, out = null;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; ctx = new AudioContext(); ctx.resume(); out = ctx.createDynamicsCompressor(); out.connect(ctx.destination); } catch { ctx = null; }
    const c = ctx, sound = ready();
    const ring = (b) => { if (!b || c.state === 'closed') return; const o = c.createBufferSource(); o.buffer = b; o.connect(out); o.start(); };
    const hit = () => { if (c) ding ? ring(ding) : sound.then(ring); press(); };
    const fast = (d.hours * 3600) / DAY, runs = [['said', d.said], ['filed', d.filed]].filter(([, m]) => m).map(([k, m]) => ({ k, times: pace(m, d).times }));
    let i = 0, at = 0, last = -1, t0 = performance.now(), frame = 0, done = false;
    for (const k of ['said', 'filed']) if (lit[k] && !calm) { lit[k].setAttribute('clip-path', `url(#c-${k})`); show(k, 0); }
    btn.setAttribute('aria-pressed', 'true'); btn.setAttribute('aria-label', '멈추기'); root.classList.add('playing');
    const label = () => { const r = runs[i]; root.dataset.on = r.k; live.textContent = r.k === 'said' ? '먼저, 말한 매출대로면' : '이번에는, 공시 평균대로면'; };
    stop = (end) => {
      if (done) return; done = true; cancelAnimationFrame(frame); ctx?.close();
      for (const k in lit) lit[k]?.removeAttribute('clip-path'); now?.setAttribute('d', '');
      btn.setAttribute('aria-pressed', 'false'); btn.setAttribute('aria-label', '벨을 눌러 주문 소리 듣기'); root.classList.remove('playing'); delete root.dataset.on;
      live.textContent = !ctx || !ding ? '이 브라우저에서는 소리를 낼 수 없습니다. 시간표의 간격을 보세요.' : end ? '들으신 만큼이 두 매출의 차이입니다. 다시 들으려면 벨을 누르세요.' : '멈췄습니다. 다시 들으려면 벨을 누르세요.';
      if (ctx && end && runs.length < 2) live.textContent = '다시 들으려면 벨을 누르세요.';
    };
    label();
    const tick = () => {
      const el = Math.max(0, (performance.now() - t0) / 1000), r = runs[i], sec = el * fast;
      while (at < r.times.length && r.times[at] <= Math.min(sec, 15 * fast)) {
        // 1초에 8번이 넘으면 소리가 뭉개져 건너뛴다. 막대는 모두 찍힌다
        if (el - last >= 0.12) { hit(); last = el; }
        at++;
      }
      show(r.k, Math.min(sec, 15 * fast));
      if (el >= 16) { if (++i >= runs.length) return stop(true); at = 0; last = -1; t0 = performance.now(); label(); }
      frame = requestAnimationFrame(tick);
    };
    // 벨을 누른 손끝에서 바로 한 번 울린다
    hit();
    t0 = performance.now() + 700; frame = requestAnimationFrame(tick);
  }
  btn.addEventListener('click', () => (root.classList.contains('playing') ? stop() : play()));
  return play;
}

/** 첫 화면에서 벨을 누르면 쪽을 옮기지 않고 그 자리에서 울린다. 쪽을 옮기면 아이폰이 소리를 막는다 */
export function start(keep) {
  addEventListener('pagehide', () => stop()); document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  let here = document.querySelector('.ring');
  if (here || document.querySelector('.fill')) ready();
  if (here) {
    let d = JSON.parse(here.dataset.bell); const q = new URLSearchParams(location.search), v = readMan(q.get('m'));
    // 끊겨서 저장해 둔 화면이 열리면 주소에 적힌 들은 매출과 다를 수 있다
    if (v && v !== d.said) { here.outerHTML = board(d, { man: v, who: 'heard' }, readSet((k) => q.get(k), d)); here = document.querySelector('.ring'); }
    wire(here);
    here.querySelector('.set').addEventListener('submit', (e) => { const v = readMan(e.target.m.value); if (v) keep(d, v); });
  }
  const f = document.querySelector('.fill'); if (!f) return;
  const pick = f.elements.b, m = f.elements.m, msg = f.querySelector('.fill-msg'), out = document.querySelector('[data-filed]');
  const sync = () => { const o = pick.selectedOptions[0].dataset; out.innerHTML = o.avg ? `공시된 가맹점 평균은<b>월 ${n(o.avg / 120)}만원</b>` : '이 브랜드는 공시에<b>평균매출이 없음</b>'; };
  pick.addEventListener('change', sync); addEventListener('pageshow', sync);
  f.addEventListener('submit', (e) => {
    const typed = m.value.trim(), v = readMan(typed);
    if (typed && !v) { e.preventDefault(); msg.textContent = '금액을 읽지 못했습니다. 5000 이나 1억 2000 처럼 적어 주세요.'; m.focus(); return; }
    e.preventDefault();
    const o = pick.selectedOptions[0], b = { slug: pick.value, name: o.textContent, avg: Number(o.dataset.avg) || null, yr: o.dataset.yr, week: f.dataset.week }, [price, hours, days, of, cnt] = JSON.parse(o.dataset.set);
    Object.assign(b, { of, n: cnt });
    if (v) keep(b, v);
    history.pushState(null, '', `/bell/${encodeURIComponent(b.slug)}${v ? `?m=${v}` : ''}`); addEventListener('popstate', () => location.reload());
    document.title = `${b.name} 주문 종 | 도장 찍기 전`; document.body.className = 'on-bell';
    const main = document.querySelector('#main'); main.innerHTML = board(b, { man: v ?? 5000, who: v ? 'heard' : 'ex' }, { price, hours, days }); scrollTo(0, 0);
    const root = main.firstElementChild, h = root.querySelector('h1'); h.tabIndex = -1; h.focus({ preventScroll: true });
    root.querySelector('.set').addEventListener('submit', (x) => { const w = readMan(x.target.m.value); if (w) keep(b, w); });
    wire(root)();
  });
}
