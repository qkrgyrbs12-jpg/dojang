export interface GenBrand {
  slug: string;
  name: string;
  /** 최근 4주 답변 가운데 이 브랜드를 부른 수 */
  named: number;
  /** 최근 4주 답변 수(모든 AI 서비스 합) */
  trials: number;
  /** 이 브랜드를 한 번이라도 부른 AI 서비스 수 */
  services: number;
  /** 본사 사이트를 출처로 댄 답변 수. GenRank 가 연결하지 못했으면 null */
  ownCited: number | null;
}

export interface GenQuestion {
  slug: string;
  text: string;
  services: number;
  brands: GenBrand[];
  /** 이번 주 답변이 댄 출처 도메인과 그 답변 수 */
  sources: { domain: string; answers: number }[];
}

export interface GenData {
  week: string;
  questions: GenQuestion[];
}

export interface FtcBrand {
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
  total: number | null;
}

export interface Question {
  id: string;
  gen: string;
  ftc: string;
  ask: string;
}
