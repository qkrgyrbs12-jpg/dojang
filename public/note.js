import { slips, start as startSay } from './say.js';
import { start as startBell } from './bell.js';
import { start as startApp } from './app.js';
import { start as startLights } from './lights.js';

/** 「3,000」「3000만」「1억 2천」을 만원으로. 읽을 수 없으면 null */
export function parseManwon(s) {
  const t = String(s).replace(/[,\s]/g, '').replace(/원$/, '');
  if (!t) return null;
  const m = /^(?:(\d+(?:\.\d+)?)억)?(?:(\d+(?:\.\d+)?)(천)?만?)?$/.exec(t);
  if (!m || (m[1] === undefined && m[2] === undefined)) return null;
  const v = Number(m[1] ?? 0) * 10000 + Number(m[2] ?? 0) * (m[3] ? 1000 : 1);
  return Number.isFinite(v) && v > 0 && v < 1e8 ? Math.round(v) : null;
}

export function manwon(v) {
  const e = Math.floor(v / 10000), r = Math.round(v % 10000);
  return [e && `${e.toLocaleString('ko-KR')}억`, r && `${r.toLocaleString('ko-KR')}만`].filter(Boolean).join(' ') + '원';
}

/** 들은 숫자와 공시(천원)를 견준 한 줄 */
export function compare(kind, typed, filed) {
  if (!String(typed).trim()) return '';
  const v = parseManwon(typed);
  if (v === null) return '숫자를 읽지 못했습니다. 3000 이나 1억 2000 처럼 적어 주세요.';
  if (!filed) return `${manwon(v)}이라고 들었습니다. 이 질문지에 견줄 공시가 없으니 근거 자료를 달라고 하세요.`;
  const base = kind === 'm' ? filed / 12 / 10 : filed / 10;
  const gap = Math.round(v - base);
  const what = kind === 'm' ? '공시 월평균' : '공시 합계';
  if (Math.abs(gap) < Math.max(1, base * 0.05)) return `${what}과 거의 같습니다.`;
  const more = gap > 0;
  const next = kind === 'm'
    ? (more ? '「평균보다 높은 근거는 무엇이고, 그 매장은 어디인가요?」' : '「평균보다 낮게 보는 이유는 무엇인가요?」')
    : (more ? '「공시에 없는 항목은 무엇인가요?」' : '「빠진 항목은 무엇이고, 나중에 따로 내나요?」');
  return `${what}보다 ${manwon(Math.abs(gap))} ${more ? '많습니다' : '적습니다'}. 다시 물을 말: ${next}`;
}

/** 쪽을 여는 데 걸린 시간에 맞춘 안내 */
export function waiting(ms) {
  if (ms < 1500) return '';
  if (ms < 10000) return '불러오는 중입니다. 조금 늦어지고 있습니다.';
  return '아직 열리지 않습니다. 인터넷 연결을 확인하고 다시 눌러 주세요. 적은 내용은 그대로 있습니다.';
}

/** 저장해 둔 질문지 한 장의 상태 한 줄 */
export function progress(v, now, came, left, slug) {
  const asked = Object.entries(v).filter(([k, x]) => k[0] !== '_' && x === true).length, total = Number(v._total) || 0;
  const head = !asked ? '아직 물은 것 없음' : asked >= total ? '다 물었음' : `${total}개 중 ${asked}개 물음`;
  if (!v._week || v._week >= now) return head;
  return `${head}. ${left.includes(slug) ? '이번 주 AI 답변에서는 빠졌습니다.' : came.includes(slug) ? '이번 주 AI 답변에 다시 나왔습니다.' : '적은 뒤에 새 측정이 나왔습니다.'}`;
}

if (typeof document !== 'undefined') start();

function start() {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = {
    ok: true,
    get(k) { try { return JSON.parse(localStorage.getItem(k) ?? '{}') ?? {}; } catch { this.ok = false; return {}; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify({ ...v, _at: Date.now() })); this.ok = true; } catch { this.ok = false; } },
    del(k) { try { localStorage.removeItem(k); } catch { this.ok = false; } },
  };

  startSay(store); startApp(store, { progress, slips }); startLights(store);
  // 종에 적은 매출은 그 브랜드 질문지의 「본사가 말한 월매출」이 된다
  startBell((b, v) => { const k = 'dojang:' + b.slug, old = store.get(k); store.set(k, { ...old, m: v.toLocaleString('ko-KR'), _name: b.name, _week: old._week ?? b.week }); });

  // 느리거나 끊겼을 때: 다음 쪽이 열릴 때까지 시간을 재서 알린다
  const slow = $('#slow'); let timer;
  const quiet = () => { clearInterval(timer); slow.hidden = true; slow.textContent = ''; $$('[aria-busy]').forEach((b) => b.removeAttribute('aria-busy')); };
  const tell = (t) => { if (slow.textContent !== t) slow.textContent = t; slow.hidden = !t; };
  const leave = () => { quiet(); const t0 = Date.now(); timer = setInterval(() => { const ms = Date.now() - t0; tell(waiting(ms)); if (ms >= 10000) { clearInterval(timer); $$('[aria-busy]').forEach((b) => b.removeAttribute('aria-busy')); } }, 250); };
  const offline = (e) => { if (navigator.onLine || navigator.serviceWorker?.controller) return false; e.preventDefault(); tell('인터넷이 끊겨 있습니다. 연결한 뒤 다시 눌러 주세요. 적은 내용은 그대로 있습니다.'); return true; };
  addEventListener('pageshow', () => { quiet(); if (!navigator.onLine) tell('인터넷이 끊겨 저장해 둔 화면을 보여 드립니다. 적는 것은 그대로 저장됩니다.'); }); addEventListener('online', quiet);
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="/"]');
    if (a && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey && !offline(e)) leave();
  });
  document.addEventListener('submit', (e) => { if (!e.defaultPrevented && !offline(e)) { leave(); e.submitter?.setAttribute('aria-busy', 'true'); } });

  // 첫 화면: 이 기기에 적어 둔 질문지
  const mine = $('.mine');
  if (mine) {
    const split = (s) => (s ? s.split('|') : []), came = split(mine.dataset.came), left = split(mine.dataset.left);
    let keys = []; try { keys = Object.keys(localStorage).filter((k) => k.startsWith('dojang:')); } catch { /* 저장을 막아 둔 브라우저 */ }
    for (const k of keys) {
      const slug = k.slice(7), v = store.get(k);
      if (!v._told?.length && !Object.entries(v).some(([f, x]) => f[0] !== '_' && x)) continue;
      const li = document.createElement('li'), a = document.createElement('a'), s = document.createElement('small');
      a.href = '/b/' + encodeURIComponent(slug); a.textContent = v._name || slug; s.textContent = progress(v, mine.dataset.week, came, left, slug);
      li.append(a, s); $('ul', mine).append(li); mine.hidden = false;
    }
  }

  // 첫 화면: 찾기와 3개 제한
  const find = $('.find');
  if (find) {
    find.hidden = false;
    const items = $$('.brands li'), q = $('#find'), kind = $('#kind'), msg = $('#msg');
    const show = () => {
      const w = q.value.replace(/\s/g, '').toLowerCase();
      let left = 0;
      for (const li of items) {
        const hit = (!w || $('span', li).textContent.replace(/\s/g, '').toLowerCase().includes(w)) && (!kind.value || li.dataset.kind === kind.value);
        li.hidden = !hit && !$('input', li).checked;
        left += !li.hidden;
      }
      $('.none').hidden = left > 0;
    };
    q.addEventListener('input', show); kind.addEventListener('change', show); show();
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
    const count = () => $$('.brands :checked').length;
    $('.brands').addEventListener('change', (e) => {
      if (count() > 3) { e.target.checked = false; msg.textContent = '한 번에 3개까지 고를 수 있습니다.'; } else msg.textContent = count() ? `${count()}개 골랐습니다.` : '';
    });
    $('.pick form').addEventListener('submit', (e) => {
      const b = $('#budget');
      if (!count()) { e.preventDefault(); msg.textContent = '브랜드를 하나 이상 골라 주세요.'; $('.brands input').focus(); return; }
      if (b.value.trim()) {
        const v = parseManwon(b.value);
        if (v === null) { e.preventDefault(); msg.textContent = '쓸 수 있는 돈을 읽지 못했습니다. 5000 처럼 적어 주세요.'; b.focus(); } else b.value = String(v);
      }
    });
  }

  // 질문지: 적은 것은 이 기기에만 둔다
  const papers = $$('[data-sheet]');
  const say = (t) => { const o = $('.tools [role=status]'); if (o) o.textContent = t; };
  for (const p of papers) {
    const key = 'dojang:' + p.dataset.sheet, hear = $('.hear', p);
    const fields = $$('[data-k]', p), checks = fields.filter((f) => f.type === 'checkbox');
    const outs = $$('[data-out]', p).map((o) => [o, o.textContent]);
    const draw = () => {
      for (const [o, was] of outs) {
        const k = o.dataset.out, t = compare(k, $(`input[data-k=${k}]`, p).value, Number(k === 'm' ? hear.dataset.avg : hear.dataset.cost) || 0);
        const next = t || was; if (o.textContent !== next) o.textContent = next;
        o.classList.toggle('on', !!t);
      }
      const left = checks.filter((c) => !c.checked).length;
      p.classList.toggle('done', !left);
      const note = $('[data-left]', p);
      note.dataset.was ??= note.innerHTML;
      if (left && left < checks.length) note.textContent = `아직 ${left}개를 묻지 않았습니다.`;
      else if (!left) note.textContent = '물을 것을 다 물었습니다. 답은 정보공개서 원문과 한 번 더 맞춰 보세요.';
      else note.innerHTML = note.dataset.was;
    };
    const told = $('[data-told]', p);
    const fill = () => { const v = store.get(key); told.innerHTML = (Array.isArray(v._told) ? v._told : []).flatMap((t) => slips(t, JSON.parse(told.dataset.told))).join(''); for (const f of fields) { if (f.type === 'checkbox') f.checked = v[f.dataset.k] === true; else f.value = typeof v[f.dataset.k] === 'string' ? v[f.dataset.k] : ''; } draw(); };
    fill();
    p.addEventListener('input', () => {
      store.set(key, { ...store.get(key), ...Object.fromEntries(fields.map((f) => [f.dataset.k, f.type === 'checkbox' ? f.checked : f.value])), _name: p.dataset.name, _week: p.dataset.week, _total: checks.length });
      if (!store.ok) say('이 브라우저에는 저장할 수 없습니다. 닫기 전에 인쇄해 두세요.');
      draw();
    });
    p.addEventListener('clear-note', () => { store.del(key); fill(); });
  }

  const tools = $('.tools');
  if (tools) {
    tools.hidden = false;
    tools.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.do === 'print') print();
      if (b.dataset.do === 'share') {
        try { await navigator.clipboard.writeText(location.origin + b.dataset.url); say('주소를 복사했습니다. 적은 내용과 예산은 들어 있지 않습니다.'); }
        catch { say('복사하지 못했습니다. 주소창의 주소를 복사해 주세요.'); }
      }
      if (b.dataset.do === 'clear') {
        if (b.dataset.sure) { papers.forEach((p) => p.dispatchEvent(new Event('clear-note'))); delete b.dataset.sure; b.textContent = '적은 것 지우기'; say('지웠습니다.'); }
        else { b.dataset.sure = '1'; b.textContent = '정말 지우기'; setTimeout(() => { if (b.dataset.sure) { delete b.dataset.sure; b.textContent = '적은 것 지우기'; } }, 4000); }
      }
    });
  }
}
