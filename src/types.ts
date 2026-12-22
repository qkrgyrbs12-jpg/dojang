export interface GenBrand {
  slug: string;
  name: string;
  /** 최근 4주 답변 가운데 이 브랜드를 부른 수 */
  named: number;
  /** 최근 4주 답변 수(모든 AI 서비스 합) */
  trials: number;
  /** 이 브랜드를 한 번이라도 부른 AI 서비스 수 */
  services: number;
  /** 이번 주에 이 브랜드를 부른 답변 수와, 그 답변들이 출처로 댄 도메인 */
  weekAnswers: number;
  weekSources: string[];
}

/** AI 답변이 브랜드를 대며 한 말 가운데 공시와 맞댈 수 있는 숫자 하나. public/say.js 의 claimsIn 이 만든다 */
export interface Claim {
  slug: string;
  k: 'sales' | 'cost' | 'stores';
  /** 만원 또는 곳 */
  v: number;
  per?: 'm' | 'y';
  one?: boolean;
  yr?: string;
  /** 시기가 다른 자료라고 스스로 밝힌 말 */
  old?: boolean;
  /** 숫자 앞, 숫자, 숫자 뒤. 답변 전체는 저장하지 않는다 */
  q: [string, string, string];
  /** 말한 AI 서비스 */
  by: string;
}

export interface GenQuestion {
  slug: string;
  text: string;
  services: number;
  brands: GenBrand[];
  /** 예전에 저장한 자료에는 없다 */
  claims?: Claim[];
  /** 이번 주 답변이 댄 출처 도메인과 그 답변 수 */
  sources: { domain: string; answers: number }[];
}

export interface GenData {
  week: string;
  questions: GenQuestion[];
  /** 바로 앞에 저장했던 측정. 질문마다 그 주 답변이 부른 브랜드 slug */
  prev?: { week: string; named: Record<string, string[]> };
}

export interface FtcBrand {
  /** 공시한 해. 가맹점 수와 매출은 그 앞 해의 실적이다(performed 참고) */
  yr: string;
  brand: string;
  corp: string;
  kind: string;
  stores: number;
  opened: number;
  ended: number;
  cancelled: number;
  transferred: number;
  /** 공시된 연평균매출. 단위는 원본 그대로이며 0 과 빈칸은 null */
  avgSales: number | null;
}

export interface FtcCost {
  yr: string;
  brand: string;
  corp: string;
  kind: string;
  total: number | null;
  /** 천원. 가맹금, 교육비, 보증금, 기타 */
  fee: number;
  edu: number;
  deposit: number;
  etc: number;
}

/** 대조표로 이은 공시 한 묶음. KV 의 ftc 는 { [GenRank slug]: Filing } */
export interface Filing {
  brand: string;
  corp: string;
  kind: string;
  /** GenRank 에 적힌 본사 사이트 주소. 없으면 null */
  host: string | null;
  stores: FtcBrand | null;
  cost: FtcCost | null;
}

export interface Question {
  id: string;
  /** AI 답변과 관계없는 질문이면 빈 글자 */
  gen: string;
  ftc: string;
  ask: string;
}
