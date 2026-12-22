// 말 속 숫자를 골라 공정위 공시와 맞댄다. AI 답변(서버)과 상담 자리에서 들은 말(브라우저)에 같은 규칙을 쓴다.
// 뜻을 짐작하지 않는다. 무엇의 숫자인지 말에 없으면 버린다.

const DIGIT = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 }, UNIT = { 십: 10, 백: 100, 천: 1000 };
const hangul = (w) => { let sum = 0, d = 0; for (const c of w) { if (UNIT[c]) { sum += (d || 1) * UNIT[c]; d = 0; } else d = DIGIT[c]; } return sum + d; };

/** 받아쓰기가 「삼천」「일억 이천만」처럼 적은 수를 숫자로 */
export const digits = (s) => String(s)
  .replace(/((?<![가-힣])(?<!\d\s?)|(?<=[억만]\s?))([일이삼사오육칠팔구십백천]+)(?=\s?[만억])/g, (_, a, w) => a + hangul(w).toLocaleString('ko-KR'))
  .replace(/((?<![가-힣])(?<!\d\s?)|(?<=[억만]\s?))([일이삼사오육칠팔구]?)천(?=[은을이도씩\s,.]|정도|$)/g, (_, a, d) => `${a}${DIGIT[d] ?? 1}천`);

const N = '(\\d[\\d,]*(?:\\.\\d+)?)';
const MONEY = new RegExp(`(?:${N}\\s*억(?:\\s*${N}\\s*(천\\s*만?|만))?|${N}\\s*(천\\s*만?|백\\s*만|만))(?!\\s*(?:여\\s*)?(?:곳|개|명|평|점|호|분|세|보))\\s*원?`);
const COUNT = new RegExp(`${N}\\s*(천)?\\s*(?:여\\s*)?(?:곳|개|호점|군데)`);
const num = (s) => Number(String(s ?? 0).replace(/,/g, ''));
const times = (u) => (!u ? 0 : u[0] === '천' ? 1000 : u[0] === '백' ? 100 : 1);

function find(kind, s) {
  if (kind === 'stores' || kind === 'opened' || kind === 'gone') { const m = COUNT.exec(s); return m && { at: m.index, len: m[0].length, v: num(m[1]) * (m[2] ? 1000 : 1) }; }
  const m = MONEY.exec(s); if (!m) return null;
  return { at: m.index, len: m[0].trimEnd().length, v: Math.round(m[1] ? num(m[1]) * 10000 + num(m[2]) * times(m[3]) : num(m[4]) * times(m[5])) };
}

const WORDS = [
  ['skip', /본사\s*매출|업종|수익성|수익률/],
  ['profit', /순수익|순이익|수익|마진|가져가|남(?=아|습|는|겨|긴|고\s)/],
  ['sales', /매출|팔아|팔고|팝니다|팔려|찍어|찍습/],
  ['made', /나오|나와|나옵/], // 「월 5천은 나와요」. 달이나 해를 말했을 때만 매출로 본다
  ['cost', /창업\s?비용?|개설\s?비용?|투자\s?[금비]|부담금|들어요|들어갑|듭니다|드세요|차릴|차리/],
  ['gone', /폐점|폐업|문\s?닫|망한|망하|망해/],
  ['opened', /오픈|출점|새로\s?[연열생]|신규/],
  ['stores', /가맹점(?!당|별)(?:\s?수)?|매장(?!당|별)(?:\s?수)?|점포(?!당|별)|전국/],
];
const WORD = new RegExp(WORDS.map(([, r]) => `(${r.source})`).join('|'), 'g');

/** 한 줄에서 「무엇이 얼마」를 찾는다. v 는 만원 또는 곳. 숫자 없이 「폐점이 없다」고 한 말은 v 가 0 이다. */
export function heard(line) {
  const text = digits(line), out = [];
  let from = 0;
  for (const s of text.split(/(?<=[.!?。])\s+/)) {
    const base = text.indexOf(s, from); from = base + s.length;
    const w = [...s.matchAll(WORD)].map((m) => ({ k: WORDS[m.slice(1).findIndex(Boolean)][0], at: m.index, end: m.index + m[0].length }))
      .filter((x, i, a) => !(x.k === 'stores' && ['opened', 'gone'].includes(a[i - 1]?.k) && x.at - a[i - 1].end < 6)); // 「새로 연 매장이」는 한 낱말로
    let used = 0;
    w.forEach((x, i) => {
      if (x.k === 'skip') { used = x.end; return; }
      const stop = Math.min(w[i + 1]?.at ?? s.length, x.end + 32), after = s.slice(x.end, stop);
      let hit = find(x.k, after), start = x.end;
      if (hit && /보다/.test(after.slice(0, hit.at))) hit = null; // 다른 곳과 견준 차이
      if (!hit) { const b = Math.max(used, x.at - 18); hit = find(x.k, s.slice(b, x.at)); start = b; }
      const near = s.slice(Math.max(used, Math.min(x.at, hit ? start + hit.at : x.at) - 14), hit ? Math.max(start + hit.at, x.end) : x.end);
      if (!hit) {
        if (x.k === 'gone' && /[율률]/.test(s[x.end] ?? '') && /\d/.test(after)) { out.push({ k: 'gone', v: null, at: base + x.at, len: x.end - x.at + 1 }); used = x.end; }
        else if (x.k === 'gone' && /없|제로|한 곳도|안 /.test(after)) { out.push({ k: 'gone', v: 0, at: base + x.at, len: x.end - x.at }); used = x.end; }
        return;
      }
      const c = { k: x.k, v: hit.v, at: base + start + hit.at, len: hit.len };
      if (['sales', 'made', 'profit'].includes(x.k)) {
        c.per = /연\s?평균|연간|연\s?매출|(?<![가-힣])연\s|1년|한\s?해|년에/.test(near) ? 'y' : /(?<!\d)월|한\s?달|달에|매달|다달이/.test(near) ? 'm' : null;
        c.each = /(?:가맹점|매장|점포)당/.test(near);
      }
      if (c.k === 'made') { if (!c.per) return; c.k = 'sales'; }
      if (/사례|한 매장|어느 매장|어떤 매장|잘되는/.test(s)) c.one = true;
      out.push(c); used = Math.max(start + hit.at + hit.len, x.end);
    });
  }
  return out.map((c) => ({ ...c, text }));
}

const plain = (s) => s.replace(/\(\[[^\]]*\]\([^)]*\)\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[[\d,\s]+\]/g, '').replace(/\*\*|`/g, '').replace(/^\s*(?:[-*]|\d+\.)\s+/, '').replace(/^\s*\|/, '').replace(/\s*\|\s*/g, ' | ').replace(/\s+/g, ' ').replace(/[\s|]+$/, '').trim();

/** 줄에 나온 브랜드. 긴 이름부터 찾고, 두 글자 이름은 다른 낱말 속에 든 것을 세지 않는다. */
function spots(line, brands) {
  const names = brands.flatMap((b) => b.names.map((n) => [n, b.slug])).filter(([n]) => n.length > 1).sort((a, b) => b[0].length - a[0].length);
  const low = line.toLowerCase(), taken = [];
  for (const [n, slug] of names) for (let i = low.indexOf(n.toLowerCase()); i >= 0; i = low.indexOf(n.toLowerCase(), i + 1)) {
    const end = i + n.length;
    if (n.length < 3 && (/[가-힣]/.test(low[i - 1] ?? '') || !/^(?:$|[^가-힣]|[은는이가을를도의와과로]|커피)/.test(low.slice(end)))) continue;
    if (!taken.some((t) => i < t.end && end > t.at)) taken.push({ slug, at: i, end });
  }
  return taken.sort((a, b) => a.at - b.at);
}

/** AI 답변 하나에서 어느 브랜드의 숫자인지 분명한 말만. 이름이 빠진 문장은 버린다. */
const OLD = /시기가 다르|시기가 다른|시점이 다르|시점이 다른|무렵|오래된 자료|예전 자료/;

export function claimsIn(answer, brands) {
  const out = []; let section = null;
  for (const raw of String(answer).split('\n')) {
    const line = plain(digits(raw)); if (!line) continue;
    const at = spots(line.replace(/^#+\s*/, ''), brands);
    if (/^\s*#/.test(raw) || /^\s*\*\*[^*]+\*\*\s*:?\s*$/.test(raw)) { const s = new Set(at.map((x) => x.slug)); section = s.size === 1 ? [...s][0] : null; continue; }
    for (const c of heard(line)) {
      if (!['sales', 'cost', 'stores'].includes(c.k)) continue;
      if (c.k === 'sales' && !c.per) { if (c.each && c.v >= 10000) c.per = 'y'; else continue; }
      const mine = at.filter((x) => x.at < c.at).at(-1);
      const slug = mine?.slug ?? (at.length ? null : section);
      if (!slug || c.v <= 0 || (c.k === 'sales' && c.v > 1e6)) continue;
      const s0 = Math.max(0, ...[...line.slice(0, c.at).matchAll(/[.!?]\s|\s\|\s/g)].map((m) => m.index + m[0].length));
      const rest = line.slice(c.at + c.len), e = /[.!?](?:\s|$)|\s\|/.exec(rest), s1 = c.at + c.len + (e ? e.index : rest.length);
      // 해를 문장 밖에서 말했으면 같은 줄의 것을 쓴다. 「시기가 다른 자료」는 견주지 않는다
      const yr = (/(20\d\d)년/.exec(line.slice(s0, s1)) ?? /(20\d\d)년/.exec(line))?.[1] ?? null, old = OLD.test(line);
      if (out.some((o) => o.slug === slug && o.k === c.k && o.v === c.v)) continue;
      const tag = /^[^:|]{1,14}:\s*/.exec(line.slice(s0, mine?.at ?? s0)); // 「소형 수제버거: 목동버거는」의 앞머리
      const a = Math.max(s0 + (tag?.[0].length ?? 0), c.at - 46), z = Math.min(s1, c.at + c.len + 26);
      out.push({ slug, k: c.k, v: c.v, ...(c.per ? { per: c.per } : {}), ...(c.one ? { one: true } : {}), ...(yr ? { yr } : {}), ...(old ? { old: true } : {}), q: [(a > s0 + (tag?.[0].length ?? 0) ? '…' : '') + line.slice(a, c.at), line.slice(c.at, c.at + c.len), line.slice(c.at + c.len, z) + (z < s1 ? '…' : '')] });
    }
  }
  return out;
}

export function man(v) {
  const e = Math.floor(v / 10000), r = Math.round(v % 10000);
  return ([e && `${e.toLocaleString('ko-KR')}억`, r && `${r.toLocaleString('ko-KR')}만`].filter(Boolean).join(' ') || '0') + '원';
}
const cnt = (v) => `${v.toLocaleString('ko-KR')}곳`;
export const LABEL = { sales: '매출', cost: '창업 비용', stores: '가맹점 수', opened: '새로 연 곳', gone: '끝난 곳', profit: '남는 돈' };

/**
 * 말 한 마디와 공시. f 는 { yr, stores, opened, gone, avg, costYr, cost } 이고 금액은 천원, 없으면 null.
 * mark: 같음 | 다름 | 없음
 */
export function match(c, f) {
  const none = (filed, ask) => ({ mark: '없음', filed, ask, times: null });
  const when = f.yr ? `${Number(f.yr) - 1}년 실적` : '';
  if (c.k === 'profit') return none('매장에 남는 돈은 적혀 있지 않습니다.', '임차료, 인건비, 재료비를 얼마로 잡고 뺀 금액인가요?');
  if (c.v === null) return f.gone === null || f.gone === undefined ? none('가맹점 현황을 찾지 못했습니다.', '폐점률은 어느 해에 몇 곳을 세어 계산했나요?') : none(`끝난 곳 ${cnt(f.gone)}, 가맹점 ${cnt(f.stores)} (${when})`, '폐점률은 어느 해에 몇 곳을 세어 계산했나요?');
  let base, filed, unit = man, more, less;
  if (c.k === 'sales') {
    if (!f.avg) return none('평균매출 금액이 없습니다.', '그 매출을 확인할 자료를 볼 수 있나요?');
    const per = c.per ?? (c.v >= 20000 ? 'y' : 'm');
    base = per === 'm' ? f.avg / 120 : f.avg / 10;
    filed = `${per === 'm' ? '한 달' : '한 해'} ${man(base)} (${Number(f.yr) - 1}년 가맹점 평균)`;
    more = c.one ? '그 매장은 어디이고, 나머지 매장은 얼마를 팔고 있나요?' : '평균보다 높은 근거는 무엇이고, 그 매장은 어디인가요?';
    less = '평균보다 낮게 보는 이유는 무엇인가요?';
  } else if (c.k === 'cost') {
    if (!f.cost) return none('창업 비용 합계가 없습니다.', '항목별 금액이 적힌 견적서를 받을 수 있나요?');
    base = f.cost / 10; filed = `${man(base)} (${f.costYr}년 공시 합계)`;
    more = '공시에 없는 항목은 무엇인가요?'; less = '빠진 항목은 무엇이고, 나중에 따로 내나요?';
  } else {
    if (f[c.k] === null || f[c.k] === undefined) return none('가맹점 현황을 찾지 못했습니다.', '정보공개서의 가맹점 현황을 보여 줄 수 있나요?');
    base = f[c.k]; unit = cnt; filed = `${cnt(base)} (${when})`;
    [more, less] = {
      stores: ['공시 뒤에 늘어난 매장은 어디이고, 그사이 끝난 매장은 몇 곳인가요?', '공시보다 적은 이유는 무엇이고, 언제 센 숫자인가요?'],
      opened: ['공시보다 많이 연 매장의 이름을 알 수 있나요?', '새로 연 매장이 줄어든 이유는 무엇인가요?'],
      gone: ['끝난 매장이 공시보다 늘어난 이유는 무엇인가요?', `공시에는 끝난 곳이 ${cnt(base)}인데, 그 매장들은 왜 끝났나요?`],
    }[c.k];
  }
  const gap = c.v - base, off = Math.abs(gap);
  if (off <= Math.max(base * .05, unit === cnt && c.v ? 2 : 0)) return { mark: '같음', filed, ask: '', times: 1, near: off > base * .005, gap: off > base * .005 ? '공시와 비슷합니다.' : '공시와 같습니다.' };
  // 공시와 같은 해의 숫자라고 볼 수 없으면 다르다고 하지 않는다. 비용은 공시한 해, 나머지는 그 앞 해가 기준이다
  const year = Number(c.k === 'cost' ? f.costYr : f.yr - 1);
  if (c.old || (c.yr && Number(c.yr) !== year)) return { mark: '없음', filed, ask: '그 숫자는 어느 해, 어떤 자료의 것인가요?', times: null, gap: c.yr ? `말한 숫자는 ${c.yr}년 것이라 공시와 해가 다를 수 있습니다.` : '말한 숫자와 공시의 해가 다를 수 있습니다.' };
  return { mark: '다름', filed, ask: gap > 0 ? more : less, times: base > 0 && c.v > 0 ? c.v / base : null, gap: `공시보다 ${unit(Math.abs(gap))} ${gap > 0 ? '많습니다' : '적습니다'}.` };
}

/** 쪽지의 도장 글자 */
export const stampText = (m) => (m.mark === '다름' && m.times >= 1.95 ? `${m.times >= 10 ? Math.round(m.times) : m.times.toFixed(1)}배` : { 같음: m.near ? '비슷' : '같음', 다름: '다름', 없음: '물어볼 것' }[m.mark]);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** 쪽지 한 장. 서버와 브라우저가 같은 것을 쓴다. head 는 이미 만든 HTML */
export function slip(c, f, head, tag = 'li') {
  const m = match(c, f);
  return `<${tag} class="slip" data-mark="${m.mark}"><p class="who">${head}</p><blockquote>${esc(c.q[0])}<mark>${esc(c.q[1])}</mark>${esc(c.q[2])}</blockquote><p class="filed"><b>공시</b> ${esc(m.filed)}</p>${m.gap ? `<p class="gap">${esc(m.gap)}</p>` : ''}${m.ask ? `<p class="next">「${esc(m.ask)}」</p>` : ''}<span class="mark2">${esc(stampText(m))}</span></${tag}>`;
}

/** 들은 말 한 토막을 쪽지로. 숫자가 든 말이 없으면 빈 배열 */
export const slips = (line, f) => heard(line).map((c) => ({ ...c, yr: /(20\d\d)년/.exec(c.text)?.[1], q: [c.text.slice(0, c.at), c.text.slice(c.at, c.at + c.len), c.text.slice(c.at + c.len)] }))
  .map((c) => slip(c, f, `${LABEL[c.k]}${c.k === 'sales' && !c.per ? (c.v >= 20000 ? ', 한 해로 봄' : ', 한 달로 봄') : ''}`));

/** 상담 자리: 휴대폰이 듣거나 손으로 적은 말을 그 자리에서 맞댄다 */
export function start(store) {
  const root = document.querySelector('[data-say]'); if (!root) return;
  const $ = (s) => root.querySelector(s), key = 'dojang:' + root.dataset.say, f = JSON.parse(root.dataset.f);
  const box = $('textarea'), list = $('.slips'), live = $('.live'), mic = $('[data-do=mic]'), state = $('.state');
  const told = () => { const t = store.get(key)._told; return Array.isArray(t) ? t.filter((x) => typeof x === 'string') : []; };
  const draw = () => { const t = told(); list.innerHTML = [...t].reverse().flatMap((x) => slips(x, f)).join(''); $('.after').hidden = !t.length; };
  const add = (line) => {
    const got = slips(line, f);
    if (!got.length) { state.textContent = '매출, 창업 비용, 가맹점 수, 폐점처럼 공시와 맞댈 숫자가 없는 말입니다.'; return false; }
    store.set(key, { ...store.get(key), _told: [...told(), line.trim().slice(0, 300)].slice(-40), _name: root.dataset.name, _week: root.dataset.week });
    state.textContent = store.ok ? '' : '이 브라우저에는 저장할 수 없습니다. 닫기 전에 옮겨 적어 두세요.';
    draw();
    if (!store.ok) list.insertAdjacentHTML('afterbegin', got.join(''));
    if (got.some((h) => h.includes('data-mark="다름"'))) navigator.vibrate?.(80);
    return true;
  };
  $('form.type').addEventListener('submit', (e) => { e.preventDefault(); if (!box.value.trim()) { state.textContent = '들은 말을 적어 주세요.'; box.focus(); } else if (add(box.value)) box.value = ''; });
  $('select').addEventListener('change', (e) => e.target.form.requestSubmit());
  $('[data-do=wipe]').addEventListener('click', () => { const { _told, ...rest } = store.get(key); store.set(key, rest); draw(); state.textContent = '지웠습니다.'; });
  draw();

  const Rec = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  if (!Rec) { $('.nomic').hidden = false; return; }
  mic.hidden = false; $('.mic-note').hidden = false;
  let on = false, rec = null, lock = null;
  const stop = (why = '') => { on = false; rec?.stop(); lock?.release?.().catch(() => {}); lock = null; mic.textContent = '듣기 시작'; mic.setAttribute('aria-pressed', 'false'); root.classList.remove('hearing'); live.textContent = ''; state.textContent = why; };
  const listen = () => {
    rec = new Rec(); rec.lang = 'ko-KR'; rec.continuous = true; rec.interimResults = true;
    rec.onresult = (e) => { let now = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) { add(t); state.textContent = ''; } else now += t; } live.textContent = now; };
    rec.onerror = (e) => { if (e.error === 'no-speech' || e.error === 'aborted') return; stop({ 'not-allowed': '마이크를 쓸 수 없습니다. 브라우저 설정에서 허용하거나 아래에 적어 주세요.', 'service-not-allowed': '이 휴대폰에서는 받아쓰기가 꺼져 있습니다. 아래에 적어 주세요.', network: '인터넷이 끊겨 듣기를 멈췄습니다. 아래에 적어 주세요.' }[e.error] ?? '듣기를 멈췄습니다. 다시 누르거나 아래에 적어 주세요.'); };
    rec.onend = () => { if (on) setTimeout(() => { if (on) listen(); }, 250); }; // 조용하면 브라우저가 끊는다
    try { rec.start(); } catch { stop('듣기를 시작하지 못했습니다. 아래에 적어 주세요.'); }
  };
  mic.addEventListener('click', () => {
    if (on) return stop();
    on = true; mic.textContent = '듣기 멈춤'; mic.setAttribute('aria-pressed', 'true'); root.classList.add('hearing'); state.textContent = '';
    navigator.wakeLock?.request('screen').then((l) => { if (on) lock = l; else l.release(); }).catch(() => {});
    listen();
  });
  addEventListener('pagehide', () => on && stop());
}
