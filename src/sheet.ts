import type { FtcBrand, FtcCost, GenBrand, Question } from './types.ts';

const n = (v: number) => v.toLocaleString('ko-KR');

/** 공시 금액(천원)을 「3억 6,000만원」으로. 단위는 실제 응답으로 한 번 더 맞춰 본다. */
export function won(thousand: number): string {
  const man = Math.round(thousand / 10);
  const eok = Math.floor(man / 10000);
  const rest = man % 10000;
  return [eok && `${n(eok)}억`, rest && `${n(rest)}만`].filter(Boolean).join(' ') + '원';
}

/** budget 은 만원. 질문은 전부 정해진 규칙으로만 만든다. */
export function buildSheet(b: GenBrand, f: FtcBrand | null, c: FtcCost | null, budget: number | null): Question[] {
  const named = `최근 4주 AI 답변 ${n(b.trials)}개 가운데 ${n(b.named)}개가 이 브랜드를 불렀습니다.`;
  const services = `AI 서비스 ${n(b.services)}곳이 이 브랜드를 한 번 이상 불렀습니다.`;
  const own =
    b.ownCited === null ? '답변이 본사 사이트를 출처로 댔는지는 확인 못 함.'
    : b.ownCited === 0 ? '본사 사이트를 출처로 댄 답변은 없었습니다.'
    : `최근 4주 AI 답변 ${n(b.ownCited)}개가 본사 사이트를 출처로 댔습니다.`;
  const none = '공시에서 찾지 못함.';
  const cost = c?.total ? `${c.yr}년 공시 창업 비용 합계 ${won(c.total)}.` : none;
  const sales = !f ? none : f.avgSales ? `${f.yr}년 공시 평균매출 연 ${won(f.avgSales)}.` : `${f.yr}년 평균매출을 공시하지 않음.`;
  const out: Question[] = [];

  if (!f) {
    out.push({ id: 'filed', gen: named, ftc: none, ask: '정보공개서는 어떤 이름으로 등록돼 있고, 언제 받아 볼 수 있나요?' });
  } else {
    const gone = f.ended + f.cancelled;
    const moved = `${f.yr}년에 새로 연 곳 ${n(f.opened)}곳, 끝난 곳 ${n(gone)}곳(종료 ${n(f.ended)}, 해지 ${n(f.cancelled)}).`;
    out.push(gone > f.opened
      ? { id: 'closed', gen: named, ftc: moved, ask: '끝난 매장은 어떤 이유로 끝났고, 그 점주와 통화할 수 있나요?' }
      : { id: 'opened', gen: named, ftc: moved, ask: '최근 새로 연 매장 가운데 제 예정지와 조건이 비슷한 곳은 어디인가요?' });
  }

  out.push({
    id: 'sales', gen: services, ftc: sales,
    ask: f && !f.avgSales ? '평균매출을 공시하지 않은 이유와, 지금 보여 줄 수 있는 매출 자료는 무엇인가요?' : '제 예정지와 비슷한 상권의 매장은 실제로 얼마를 팔고 있나요?',
  });

  if (c?.total && budget !== null && c.total > budget * 10) {
    out.push({ id: 'budget', gen: services, ftc: `${cost} 적어 주신 예산은 ${won(budget * 10)}.`, ask: '예산을 넘는 금액 가운데 줄이거나 나눠 낼 수 있는 항목은 무엇인가요?' });
  }

  if (f && f.transferred > 0) {
    out.push({ id: 'transfer', gen: named, ftc: `${f.yr}년에 주인이 바뀐 매장 ${n(f.transferred)}곳.`, ask: '주인이 바뀐 매장은 왜 넘겼고, 넘길 때 본사에 낸 돈은 얼마인가요?' });
  }

  out.push({ id: 'source', gen: own, ftc: cost, ask: '모집 글에 적힌 금액에 들어 있지 않은 비용은 무엇인가요?' });
  return out;
}
