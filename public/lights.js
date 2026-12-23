import { esc } from './bell.js';

const RUN = 24000, KEEP = 5, n = (v) => v.toLocaleString('ko-KR');
/** 지도에 담는 곳(킬로미터, 중부원점 좌표). 울릉도는 밖이라 목록에만 나온다 */
const ALL = [115, -45, 435, 565];
export const ym = (s) => { const [y, m] = s.split('-'); return `${y}년 ${+m}월`; };
/** 2024-01 부터 몇 번째 달인가 */
export const nth = (s) => (+s.slice(0, 4) - 2024) * 12 + +s.slice(5, 7) - 1;
export const label = ([, , , point, town]) => point || `${town.split(' ').slice(-1)[0]} 매장`;
/** 기록에 적힌 것만 말한다. 얼마나 버텼는지는 알 수 없다 */
export const question = (g) => `${label(g)}은 ${ym(g[2])}에 문을 닫았던데, 왜 닫았나요?`;
export const key = (g) => `_shop-${g[2]}-${g[3] || g[4]}`;
/** 상담 질문에 넣거나 뺀다. 다섯 개까지 */
export function toggle(asks, g) {
  const k = key(g), rest = asks.filter((a) => a.k !== k);
  return rest.length < asks.length ? rest : asks.length >= KEEP ? null : [...asks, { k, q: question(g), f: `${g[4]}, ${ym(g[2])} 폐업` }];
}
// 같은 칸(1킬로미터)에 겹친 점을 흩는다. 정확한 자리는 처음부터 싣지 않았다
const jit = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

export function start(store) {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const night = $('.night'); if (!night) return;
  const cv = $('canvas', night), g2 = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let land = [], live = [], gone = [], box = ALL, base, W, H, k, ox, oy, t = 0, end = 1, on = -1, state = 'lit', raf, picked = '';
  const X = (x) => ox + (x - box[0]) * k, Y = (y) => oy + (box[3] - y) * k;
  const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  const place = (i) => [X(gone[i][0] + jit(i, 1)), Y(gone[i][1] + jit(i, 2))];
  const shown = (g) => g[0] !== 0 && (!picked || g[4].startsWith(picked));

  function fit() {
    const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; if (!W) return;
    cv.width = W * d; cv.height = H * d; g2.setTransform(d, 0, 0, d, 0, 0);
    k = Math.min(W / (box[2] - box[0]), H / (box[3] - box[1])); ox = (W - (box[2] - box[0]) * k) / 2; oy = (H - (box[3] - box[1]) * k) / 2;
    base = [0, 1].map((dim) => {
      const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = cv.width; c.height = cv.height; x.scale(d, d);
      x.fillStyle = '#24306B'; for (let i = 0; i < land.length; i += 2) dot(x, X(land[i] * 4 + 2), Y(land[i + 1] * 4 + 2), Math.min(2.4, Math.max(1, k * 1.15)));
      const s = Math.max(1.15, Math.min(3, k * 1.1));
      if (!dim) { x.fillStyle = 'rgba(255,190,92,.16)'; for (let i = 0; i < live.length; i += 2) dot(x, X(live[i] + jit(i, 3)), Y(live[i + 1] + jit(i, 4)), s * 3); }
      x.fillStyle = dim ? 'rgba(255,214,150,.2)' : '#FFD696'; for (let i = 0; i < live.length; i += 2) dot(x, X(live[i] + jit(i, 3)), Y(live[i + 1] + jit(i, 4)), s);
      return c;
    });
    draw();
  }
  function draw() {
    if (!base) return;
    const done = state === 'dark', s = Math.max(1.3, Math.min(3.4, k * 1.25));
    g2.clearRect(0, 0, W, H); g2.drawImage(base[done ? 1 : 0], 0, 0, W, H);
    gone.forEach((g, i) => {
      if (!shown(g)) return; const [x, y] = place(i), left = nth(g[2]) + jit(i, 5) - t;
      if (done) { g2.fillStyle = 'rgba(255,92,64,.2)'; dot(g2, x, y, s * 3); g2.fillStyle = '#FF7458'; dot(g2, x, y, s); }
      else if (left > 0) { if (left < 0.45 && Math.sin(left * 70) < 0) return; g2.fillStyle = 'rgba(255,190,92,.16)'; dot(g2, x, y, s * 3); g2.fillStyle = '#FFD696'; dot(g2, x, y, s); }
      else if (left > -1.6) { g2.fillStyle = `rgba(255,92,64,${1 + left / 1.6})`; dot(g2, x, y, s * (1.6 + left / 3)); }
    });
    if (done && on >= 0 && shown(gone[on])) { const [x, y] = place(on); g2.strokeStyle = '#FDFDFB'; g2.lineWidth = 2; g2.beginPath(); g2.arc(x, y, 9, 0, 7); g2.stroke(); }
  }

  if (night.dataset.all !== undefined) {
    // 첫 화면: 가까이 왔을 때만 받아 꺼진 자리만 보여 준다
    new IntersectionObserver((e, o) => { if (!e[0].isIntersecting) return; o.disconnect();
      Promise.all(['land', 'all'].map((f) => fetch(`/lights/${f}.json`).then((r) => r.json()))).then(([a, b]) => { land = a; for (let i = 0; i < b.length; i += 2) gone.push([b[i], b[i + 1], '2024-01', '', '']); state = 'dark'; fit(); addEventListener('resize', fit); }).catch(() => {});
    }, { rootMargin: '300px' }).observe(night);
    return;
  }

  const d = JSON.parse(night.dataset.lights), sk = 'dojang:' + d.slug, sw = $('.switch', night), clock = $('.clock b', night), count = $('.clock span', night), card = $('.card', night), lead = $('header p', night), intro = lead.textContent, area = $('.area select', night), rows = $$('.shut li', night);
  ({ live, gone } = JSON.parse($('#lights').textContent)); end = nth(d.asOf) + 1;
  const asks = () => store.get(sk)._asks ?? [];
  const put = () => gone.filter((g) => !picked || g[4].startsWith(picked));
  const say = (month, off) => { clock.textContent = month; count.textContent = `꺼진 곳 ${n(off)}`; };
  const mark = () => { const has = new Set(asks().map((a) => a.k)); rows.forEach((l, i) => { const b = $('button', l), in_ = has.has(key(gone[i])); b.setAttribute('aria-pressed', String(in_)); b.textContent = in_ ? '넣음' : '묻기'; }); const c = has.size, m = $('.asked', night); m.hidden = !c; $('b', m).textContent = `질문 ${c}개를 넣었습니다.`; };
  const show = (i) => {
    on = i; const g = gone[i]; if (!g) { card.hidden = true; return draw(); }
    const has = asks().some((a) => a.k === key(g));
    card.innerHTML = `<h2>${esc(label(g))}</h2><p>${esc(g[4])}, ${ym(g[2])} 폐업</p><blockquote>「${esc(question(g))}」</blockquote><p class="acts"><button type="button" data-do="put">${has ? '질문에서 빼기' : '상담 질문에 넣기'}</button><button type="button" data-do="shut">닫기</button></p>`;
    card.hidden = false; draw();
  };
  const finish = () => { cancelAnimationFrame(raf); t = end; state = 'dark'; say(`${ym(d.asOf)}까지`, put().length); sw.setAttribute('aria-pressed', 'false'); $('i', sw).textContent = '다시 켜기'; if (put().length) lead.textContent = '붉은 점이 문 닫은 곳입니다. 누르면 어느 매장인지, 무엇을 물을지 나옵니다.'; draw(); };
  const light = () => { cancelAnimationFrame(raf); t = 0; on = -1; card.hidden = true; state = 'lit'; say('2024년 1월', 0); sw.setAttribute('aria-pressed', 'true'); $('i', sw).textContent = '불 끄기'; lead.textContent = intro; draw(); };
  const run = () => {
    if (calm) return finish();
    state = 'run'; sw.setAttribute('aria-pressed', 'false'); $('i', sw).textContent = '바로 끝까지'; const t0 = performance.now(), list = put().map((g) => nth(g[2]));
    const step = (now) => { t = Math.max(0, (now - t0) / RUN) * end; if (t >= end + .5) return finish(); const m = Math.min(end - 1, Math.floor(t)); say(`${2024 + Math.floor(m / 12)}년 ${(m % 12) + 1}월`, list.filter((x) => x <= m).length); draw(); raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  };
  const flip = (i) => {
    const next = toggle(asks(), gone[i]); if (!next) { $('.full', night).hidden = false; return; } $('.full', night).hidden = true;
    const old = store.get(sk); store.set(sk, { ...old, _asks: next, _name: d.name, _week: old._week ?? d.week }); mark(); if (!store.ok) { $('.full', night).textContent = '저장할 수 없는 브라우저입니다. 따로 적어 두세요.'; $('.full', night).hidden = false; }
  };
  sw.addEventListener('click', () => (state === 'lit' ? run() : state === 'run' ? finish() : light()));
  cv.addEventListener('click', (e) => {
    if (state !== 'dark') return; const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = -1, far = 26;
    gone.forEach((g, i) => { if (!shown(g)) return; const [a, b] = place(i), q = Math.hypot(a - x, b - y); if (q < far) { far = q; best = i; } }); show(best);
  });
  card.addEventListener('click', (e) => { const go = e.target.dataset.do; if (go === 'shut') show(-1); if (go === 'put') { flip(on); show(on); } });
  $('.shut', night).addEventListener('click', (e) => { const b = e.target.closest('li button'); if (b) flip(rows.indexOf(b.closest('li'))); });
  area.addEventListener('change', () => {
    picked = area.value; const p = put().filter((g) => g[0] !== 0), pad = 12;
    if (picked && p.length) { const xs = p.map((g) => g[0]), ys = p.map((g) => g[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, h = Math.max(20, (Math.max(...xs) - Math.min(...xs)) / 2 + pad, (Math.max(...ys) - Math.min(...ys)) / 2 + pad); box = [cx - h, cy - h, cx + h, cy + h]; } else box = ALL;
    rows.forEach((l, i) => (l.hidden = !!picked && !gone[i][4].startsWith(picked))); const more = $('.shut details', night); if (more) { more.open = !!picked; $('summary', more).hidden = !!picked; }
    show(-1); fit(); state === 'lit' ? light() : finish();
  });
  sw.disabled = false; mark(); light(); fit(); addEventListener('resize', fit);
  fetch('/lights/land.json').then((r) => r.json()).then((a) => { land = a; fit(); }).catch(() => {});
}
