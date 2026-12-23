import { esc, pace, readMan, strip } from './bell.js';

const HALF = 1800, n = (v) => Math.round(v).toLocaleString('ko-KR');
const STROKES = ['M12 14H88', 'M50 14V88', 'M50 50H82', 'M26 44V88', 'M6 88H94'];

/** 正 다섯 획이 한 글자 */
export const jung = (k) => Array.from({ length: Math.ceil(k / 5) }, (_, i) => `<svg viewBox="0 0 100 100">${STROKES.slice(0, Math.min(5, k - i * 5)).map((d) => `<path d="${d}"/>`).join('')}</svg>`).join('');

/** 월매출(만원)이면 sec 초 동안 가게 앞에서 보여야 할 손님. lo, hi 는 우연히 오르내리는 폭(푸아송 95%) */
export function expect(man, d, sec) {
  const x = (pace(man, d).perDay * d.share * sec) / (d.hours * 3600);
  if (x > 500) return { x, lo: Math.round(x - 2 * Math.sqrt(x)), hi: Math.round(x + 2 * Math.sqrt(x)) };
  let p = Math.exp(-x), sum = p, k = 0, lo = sum >= 0.025 ? 0 : null;
  while (sum < 0.975) { p *= x / ++k; sum += p; if (lo === null && sum >= 0.025) lo = k; }
  return { x, lo: lo ?? k, hi: k };
}

/** 세던 기록. 30분이 지났으면 끝난 것으로 본다. 1분이 안 되면 버린다 */
export function finish(c, now) {
  const sec = Math.min(HALF, Math.round(((c.end ?? now) - c.t0) / 1000));
  return sec < 60 ? null : { at: c.t0, sec, n: c.taps.filter((t) => t <= sec).length };
}

const span = (s) => `${Math.floor(s / 60)}분${s % 60 ? ` ${s % 60}초` : ''}`;
const date = (t) => { const d = new Date(t), h = d.getHours(); return `${d.getMonth() + 1}월 ${d.getDate()}일(${'일월화수목금토'[d.getDay()]}) ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시 ${String(d.getMinutes()).padStart(2, '0')}분`; };

/** 두 매출의 폭이 겹치지 않으려면 모두 몇 시간을 세야 하는지. 10시간을 넘으면 null */
export function hoursToTell(a, b, d) {
  for (let t = HALF; t <= HALF * 20; t += HALF) { const [x, y] = [expect(a, d, t), expect(b, d, t)].sort((p, q) => p.x - q.x); if (x.hi < y.lo) return t / 3600; }
  return null;
}

/** 이 가게에서 센 것을 모두 합쳐 두 매출과 나란히 놓는다. 맞다 틀리다는 말하지 않는다 */
export function result(all, d, heard) {
  const sec = all.reduce((t, r) => t + r.sec, 0), got = all.reduce((t, r) => t + r.n, 0);
  const row = (label, man) => { const e = expect(man, d, sec); return `<li><span>${label}</span><b>${n(e.x)}명</b><small>월 ${n(man)}만원. 우연히 ${n(e.lo)}~${n(e.hi)}명까지 오르내립니다</small></li>`; };
  const h = heard && d.filed ? hoursToTell(heard, d.filed, d) : 0, enough = h && h * 3600 <= sec;
  const tell = !heard || !d.filed || enough ? '' : h ? `<p class="tell">두 폭이 아직 겹칩니다. 모두 ${h}시간쯤 세면 갈립니다.</p>` : '<p class="tell">두 매출이 비슷해 세어서는 가르기 어렵습니다.</p>';
  return `<h2>${all.length > 1 ? `${all.length}번, 모두 ` : ''}${span(sec)} 동안 센 사람</h2><p class="got">${n(got)}명</p><p class="jung" aria-hidden="true">${jung(got)}</p><ul>${heard ? row('들은 말대로면', heard) : ''}${d.filed ? row('공시 평균대로면', d.filed) : ''}</ul>${tell}${heard ? '' : `<p>본사에서 들은 월매출을 <a href="/bell/${encodeURIComponent(d.slug)}">주문 종</a>에 적으면 그 숫자와도 견줍니다.</p>`}<p>점심과 저녁에 몰리니 다른 요일과 시간에도 세어 보세요. 센 것은 모두 합칩니다.</p><ul class="old">${[...all].reverse().map((o) => `<li>${date(o.at)}, ${span(o.sec)}에 ${n(o.n)}명</li>`).join('')}</ul>`;
}

export function start(store, { progress, slips }) {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], enc = encodeURIComponent;
  const app = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const awake = () => { let lock = null; const get = () => { if (!document.hidden) navigator.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {}); }; get(); document.addEventListener('visibilitychange', get); return () => { document.removeEventListener('visibilitychange', get); lock?.release().catch(() => {}); }; };

  // 끊겨도 열리게: 쓰는 파일과 이 브랜드의 네 화면을 저장해 둔다
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then((r) => {
    const m = /^\/(b|bell|ask|count|lights)\/([^/]+)$/.exec(location.pathname);
    r.active.postMessage({ keep: [...performance.getEntriesByType('resource').map((e) => e.name).filter((u) => !u.endsWith('/sw.js')), '/bell.mp3', '/bell.webp', '/bell-cap.webp', '/my', ...(m ? ['b', 'bell', 'ask', 'count'].map((k) => `/${k}/${m[2]}`) : []), ...(m && (m[1] === 'lights' || $(`.strip a[href="/lights/${m[2]}"]`)) ? [`/lights/${m[2]}`, '/lights/land.json'] : [])] });
  }).catch(() => {});

  // 홈 화면에 두기. 이미 앱으로 열었으면 보이지 않는다
  const inst = $('.install');
  if (inst && !app) {
    if (navigator.standalone === false) { inst.textContent = '앱으로 쓰기: 사파리의 공유 단추를 누르고 「홈 화면에 추가」를 고르세요. 인터넷이 끊겨도 열립니다.'; inst.hidden = false; }
    addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault(); inst.innerHTML = '<button type="button">홈 화면에 앱으로 두기</button>'; inst.hidden = false;
      inst.firstChild.addEventListener('click', () => { e.prompt(); inst.hidden = true; });
    });
  }

  const files = $('.files'); if (files) shelf();
  const table = $('[data-ask]'); if (table) asking();
  const tally = $('[data-count]'); if (tally) counting();

  function shelf() {
    let keys = []; try { keys = Object.keys(localStorage).filter((k) => k.startsWith('dojang:')); } catch { /* 저장을 막아 둔 브라우저 */ }
    const all = keys.map((k) => ({ slug: k.slice(7), v: store.get(k) })).filter(({ v }) => Object.entries(v).some(([f, x]) => (f === '_told' || f === '_counts' || f === '_asks' ? x?.length : f[0] !== '_' && x))).sort((a, b) => (b.v._at ?? 0) - (a.v._at ?? 0));
    if (!all.length) { if (app && !document.referrer) location.replace('/'); return; }
    const split = (s) => (s ? s.split('|') : []), { week, came, left } = files.dataset;
    $('.none', files).remove();
    $('ol', files).innerHTML = all.map(({ slug, v }) => { const c = v._counts?.length ? v._counts.reduce((t, r) => ({ sec: t.sec + r.sec, n: t.n + r.n })) : null, m = readMan(v.m);
      return `<li><h2><a href="/ask/${enc(slug)}">${esc(v._name || slug)}</a></h2><p>${esc(progress(v, week, split(came), split(left), slug))}</p>${m ? `<p class="pen">월 ${n(m)}만원이라고 들음</p>` : ''}${c ? `<p class="pen">가게 앞 ${span(c.sec)}에 ${n(c.n)}명</p>` : ''}${v._asks?.length ? `<p class="pen">문 닫은 곳 ${v._asks.length}곳 물어보기</p>` : ''}${strip(slug, '', !!v._asks?.length)}</li>`; }).join('');
  }

  function asking() {
    const key = 'dojang:' + table.dataset.ask, f = JSON.parse(table.dataset.f), total = $$('.qs li').length, ans = $('#ans'), theirs = $('.theirs p');
    // 문 닫은 곳에서 고른 매장 질문을 맨 앞에 놓는다
    $('.qs').insertAdjacentHTML('afterbegin', (store.get(key)._asks ?? []).map((a) => `<li data-id="${esc(a.k)}"><h2>${esc(a.q)}</h2><p class="fact"><b>정부 기록</b> ${esc(a.f)}</p></li>`).join(''));
    const items = $$('.qs li'), list = $('.slips', table), end = $('.end'), write = $('.write');
    let i = Math.max(0, items.findIndex((l) => store.get(key)[l.dataset.id] !== true));
    const id = () => items[i].dataset.id;
    const save = (o) => { store.set(key, { ...store.get(key), ...o, _name: table.dataset.name, _week: table.dataset.week, _total: total }); if (!store.ok) $('.at').textContent = '저장할 수 없는 브라우저입니다. 따로 적어 두세요.'; };
    const echo = () => { list.innerHTML = slips(ans.value, f).join(''); $('[data-do=dodge]').disabled = !!ans.value.trim(); ans.classList.toggle('pen', ans.value.length < 40); };
    const show = () => {
      const over = i >= items.length; write.hidden = over; end.hidden = !over; table.classList.toggle('over', over);
      items.forEach((l, k) => (l.hidden = k !== i));
      if (over) return close();
      $('.at').textContent = `${items.length}개 중 ${i + 1}번째`; theirs.textContent = $('h2', items[i]).textContent; ans.value = store.get(key)[id() + '-a'] ?? ''; $('[data-do=prev]').disabled = !i; echo();
    };
    const close = () => {
      const v = store.get(key), miss = items.map((l, k) => [l, k]).filter(([l]) => !v[l.dataset.id + '-a']?.trim());
      $('.at').textContent = '';
      $('h2', end).textContent = miss.length ? `답을 못 들은 질문 ${miss.length}개` : '모든 질문에 답을 들었습니다.';
      $('ul', end).innerHTML = miss.map(([l, k]) => `<li><button type="button" data-go="${k}">${esc($('h2', l).textContent)}<small>${v[l.dataset.id] === true ? '물었지만 답을 피함' : '아직 안 물음'}</small></button></li>`).join('');
    };
    awake(); show();
    ans.addEventListener('input', () => { save({ [id() + '-a']: ans.value }); echo(); });
    // 적던 칸이 초점을 잃으면 위아래 크기가 바뀌어 누르던 단추가 손끝에서 달아난다. 누르는 동안은 초점을 그대로 둔다
    table.addEventListener('pointerdown', (e) => e.target.closest('button') && e.preventDefault()); table.addEventListener('mousedown', (e) => e.target.closest('button') && e.preventDefault());
    table.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const go = b.dataset.do;
      if (b.dataset.go) i = +b.dataset.go; else if (go === 'again') i = 0; else if (go === 'prev') i--;
      else if (go === 'dodge') { save({ [id()]: true }); i++; } else if (go === 'next') { if (ans.value.trim()) save({ [id()]: true }); i++; }
      else if (go === 'flip') { b.setAttribute('aria-pressed', String(!table.classList.toggle('alone'))); return; } else return;
      ans.blur(); show();
    });
  }

  function counting() {
    const d = JSON.parse(tally.dataset.count), key = 'dojang:' + d.slug, part = { before: $('.before'), run: $('.run'), result: $('.result') };
    const only = (k) => { for (const x in part) part[x].hidden = x !== k; tally.classList.toggle('counting', k === 'run'); };
    const put = (o) => { const v = { ...store.get(key), _name: d.name, _week: store.get(key)._week ?? d.week, ...o }; for (const k in o) if (o[k] === undefined) delete v[k]; store.set(key, v); };
    let c = store.get(key)._count ?? null, timer, sleep;
    const draw = () => { $('.sum').textContent = `${c.taps.length}명`; $('.pad .jung').innerHTML = jung(c.taps.length); };
    const done = () => {
      clearInterval(timer); sleep?.(); const r = finish(c, Date.now()), old = store.get(key)._counts ?? []; c = null;
      put({ _count: undefined, ...(r ? { _counts: [...old, r].slice(-10) } : {}) });
      if (!r) { only('before'); $('.before .big').textContent = '1분이 안 돼 남기지 않았습니다.'; return; }
      last();
    };
    const last = () => {
      const all = store.get(key)._counts ?? []; if (!all.length) return only('before');
      part.result.innerHTML = `${result(all, d, readMan(store.get(key).m))}<p class="acts"><button type="button" data-do="start">한 번 더 세기</button></p>`;
      only('result');
    };
    const tick = () => { const s = (Date.now() - c.t0) / 1000; if (s >= HALF) { navigator.vibrate?.([200, 100, 200]); return done(); } $('.left').textContent = `${span(Math.ceil(HALF - s))} 남음`; $('.rule i').style.width = `${(s / HALF) * 100}%`; };
    const run = () => { only('run'); draw(); tick(); if (!c) return; timer = setInterval(tick, 500); sleep = awake(); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden && c) tick(); });
    tally.addEventListener('click', (e) => {
      const go = e.target.closest('button')?.dataset.do;
      if (go === 'start') { c = { t0: Date.now(), taps: [] }; put({ _count: c }); run(); }
      if (!c) return;
      if (go === 'tap') { c.taps.push(Math.round((Date.now() - c.t0) / 1000)); navigator.vibrate?.(15); draw(); put({ _count: c }); }
      if (go === 'undo') { c.taps.pop(); draw(); put({ _count: c }); }
      if (go === 'stop') done();
    });
    c ? run() : last();
  }
}
