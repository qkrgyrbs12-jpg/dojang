import type { FtcBrand, FtcCost, GenBrand, Question } from './types.ts';

const n = (v: number) => v.toLocaleString('ko-KR');

/** 공시 금액(천원)을 「3억 6,000만원」으로. 단위는 실제 응답으로 한 번 더 맞춰 본다. */
export function won(thousand: number): string {
  const man = Math.round(thousand / 10);
  const eok = Math.floor(man / 10000);
  const rest = man % 10000;
  return [eok && `${n(eok)}억`, rest && `${n(rest)}만`].filter(Boolean).join(' ') + '원';
}

/** 정보공개서는 해마다 앞 해의 실적을 적는다. 2025년 공시의 가맹점 수와 매출은 2024년 것이다. */
export const performed = (yr: string) => `${yr}년 공시(${Number(yr) - 1}년 실적)`;

const isHost = (domain: string, host: string) => domain === host || domain.endsWith('.' + host);

/** 이번 주에 이 브랜드를 부른 답변이 무엇을 근거로 댔는지 */
function sourceLine(b: GenBrand, host: string | null): string {
  if (!b.weekAnswers) return '이번 주에는 이 브랜드를 부른 답변이 없고, 지난 3주 답변에만 나왔습니다.';
  const head = `이번 주 이 브랜드를 부른 답변 ${n(b.weekAnswers)}개`;
  if (!b.weekSources.length) return `${head}는 출처를 밝히지 않았습니다.`;
  const all = `${head}가 댄 출처 ${n(b.weekSources.length)}곳`;
  const own = host ? b.weekSources.filter((d) => isHost(d, host)) : [];
  if (own.length) return `${all} 가운데 ${n(own.length)}곳이 본사 사이트(${own.join(', ')})입니다.`;
  if (host) return `${all} 가운데 본사 사이트는 없습니다.`;
  return `${all}: ${b.weekSources.slice(0, 3).join(', ')}${b.weekSources.length > 3 ? ' 등' : ''}.`;
}

/** budget 은 만원. 질문은 전부 정해진 규칙으로만 만든다. */
export function buildSheet(b: GenBrand, f: FtcBrand | null, c: FtcCost | null, budget: number | null, host: string | null = null): Question[] {
  const named = `최근 4주 AI 답변 ${n(b.trials)}개 가운데 ${n(b.named)}개가 이 브랜드를 불렀습니다.`;
  const services = `AI 서비스 ${n(b.services)}곳이 이 브랜드를 한 번 이상 불렀습니다.`;
  const none = '공시에서 찾지 못함.';
  // 창업 비용은 찾았는데 가맹점 현황 자료만 없는 때. 본사가 공시하지 않았다는 뜻으로 읽히면 안 된다.
  const notYet = '이 질문지에는 아직 이 자료가 없음.';
  const cost = c?.total ? `${c.yr}년 공시 창업 비용 합계 ${won(c.total)}.` : none;
  const sales = !f ? (c ? notYet : none) : f.avgSales ? `${performed(f.yr)} 평균매출 연 ${won(f.avgSales)}.` : `${f.yr}년 공시에 평균매출 금액이 없음.`;
  const out: Question[] = [];

  if (!f && c) {
    out.push({ id: 'stores', gen: named, ftc: notYet, ask: '지금 영업 중인 매장은 몇 곳이고, 최근 1년에 끝난 매장은 몇 곳인가요?' });
  } else if (!f) {
    out.push({ id: 'filed', gen: named, ftc: none, ask: '정보공개서는 어떤 이름으로 등록돼 있고, 언제 받아 볼 수 있나요?' });
  } else if (!f.stores && !f.opened && !f.ended && !f.cancelled) {
    out.push({ id: 'first', gen: named, ftc: `${performed(f.yr)} 가맹점 0곳.`, ask: '제가 첫 가맹점인가요? 아니라면 지금 영업 중인 가맹점은 어디인가요?' });
  } else {
    const gone = f.ended + f.cancelled;
    const moved = `${performed(f.yr)} 가맹점 ${n(f.stores)}곳, 새로 연 곳 ${n(f.opened)}곳, 끝난 곳 ${n(gone)}곳(종료 ${n(f.ended)}, 해지 ${n(f.cancelled)}).`;
    out.push(gone > f.opened
      ? { id: 'closed', gen: named, ftc: moved, ask: '끝난 매장은 어떤 이유로 끝났고, 그 점주와 통화할 수 있나요?' }
      : !f.opened
      ? { id: 'still', gen: named, ftc: moved, ask: '한 해 동안 새로 연 가맹점이 없는 이유는 무엇인가요?' }
      : { id: 'opened', gen: named, ftc: moved, ask: '최근 새로 연 매장 가운데 제 예정지와 조건이 비슷한 곳은 어디인가요?' });
  }

  out.push({
    id: 'sales', gen: services, ftc: sales,
    ask: f && !f.stores ? '가맹점이 없다면, 직영점의 매출 자료를 볼 수 있나요?' : f && !f.avgSales ? '공시에 평균매출 금액이 없는 이유와, 지금 보여 줄 수 있는 매출 자료는 무엇인가요?' : '제 예정지와 비슷한 상권의 매장은 실제로 얼마를 팔고 있나요?',
  });

  if (c?.total && budget !== null && c.total > budget * 10) {
    out.push({ id: 'budget', gen: '', ftc: `${cost} 적어 주신 예산은 ${won(budget * 10)}.`, ask: '예산을 넘는 금액 가운데 줄이거나 나눠 낼 수 있는 항목은 무엇인가요?' });
  }

  if (f && f.transferred > 0) {
    out.push({ id: 'transfer', gen: named, ftc: `${performed(f.yr)} 주인이 바뀐 매장 ${n(f.transferred)}곳.`, ask: '주인이 바뀐 매장은 왜 넘겼고, 넘길 때 본사에 낸 돈은 얼마인가요?' });
  }

  if (c?.total && c.etc > c.total / 2) {
    out.push({ id: 'etc', gen: '', ftc: `${c.yr}년 공시 합계 ${won(c.total)} 가운데 「기타」가 ${won(c.etc)}.`, ask: '「기타」 금액에는 무엇이 들어 있고, 제가 고른 업체에 맡길 수 있는 것은 무엇인가요?' });
  }
  if (c && c.deposit > 0) {
    out.push({ id: 'deposit', gen: '', ftc: `${c.yr}년 공시 보증금 ${won(c.deposit)}.`, ask: '보증금은 계약이 끝나면 언제, 무엇을 빼고 돌려주나요?' });
  }
  if (c && c.fee > 0) {
    out.push({ id: 'fee', gen: '', ftc: `${c.yr}년 공시 가맹금 ${won(c.fee)}${c.edu > 0 ? `, 교육비 ${won(c.edu)}` : ''}.`, ask: '문을 열기 전에 그만두면 가맹금과 교육비는 얼마나 돌려받나요?' });
  }

  out.push({ id: 'source', gen: sourceLine(b, host), ftc: cost, ask: '모집 글에 적힌 금액에 들어 있지 않은 비용은 무엇인가요?' });
  return out;
}
