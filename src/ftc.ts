import type { FtcBrand, FtcCost } from './types.ts';

type Row = Record<string, string | null | undefined>;

const text = (v: unknown) => String(v ?? '').trim();
const num = (v: unknown) => {
  const n = Number(text(v).replaceAll(',', ''));
  return Number.isFinite(n) ? n : 0;
};

function rows(items: unknown): Row[] {
  if (!Array.isArray(items)) throw new Error('공정위 응답에 목록이 없음');
  return items as Row[];
}

export const parseStores = (items: unknown): FtcBrand[] =>
  rows(items).map((r) => ({
    yr: text(r.yr),
    brand: text(r.brandNm),
    corp: text(r.corpNm),
    kind: text(r.indutyMlsfcNm),
    stores: num(r.frcsCnt),
    opened: num(r.newFrcsRgsCnt),
    ended: num(r.ctrtEndCnt),
    cancelled: num(r.ctrtCncltnCnt),
    transferred: num(r.nmChgCnt),
    avgSales: num(r.avrgSlsAmt) || null,
  }));

export const parseCosts = (items: unknown): FtcCost[] =>
  rows(items).map((r) => ({ yr: text(r.yr), brand: text(r.brandNm), corp: text(r.corpNm), kind: text(r.indutyMlsfcNm), total: num(r.smtnAmt) || null, fee: num(r.jngBzmnJngAmt), edu: num(r.jngBzmnEduAmt), deposit: num(r.jngBzmnAssrncAmt), etc: num(r.jngBzmnEtcAmt) }));

/** 한 해 전체를 읽는다. 오류 문구에는 주소를 넣지 않는다(주소에 키가 들어 있다). */
export async function fetchAll(
  service: string, op: string, key: string, yr: string,
  fetchFn: (u: string) => Promise<Response> = fetch, size = 1000,
): Promise<Row[]> {
  const out: Row[] = [];
  for (let page = 1, total = Infinity; out.length < total; page++) {
    // 포털은 이미 인코딩된 키도 준다. 풀어서 넣으면 두 번 인코딩되지 않는다.
    const q = new URLSearchParams({ serviceKey: decodeURIComponent(key), pageNo: String(page), numOfRows: String(size), resultType: 'json', yr });
    const where = `${service} ${yr}년 ${page}쪽`;
    const res = await fetchFn(`https://apis.data.go.kr/1130000/${service}/${op}?${q}`).catch(() => null);
    if (!res) throw new Error(`${where}: 연결 실패`);
    if (!res.ok) throw new Error(`${where}: HTTP ${res.status}`);
    const body = (await res.json().catch(() => null)) as { totalCount?: unknown; items?: unknown } | null;
    const got = rows(body?.items);
    total = num(body?.totalCount);
    if (!got.length && out.length < total) throw new Error(`${where}: ${total}건 가운데 ${out.length}건만 옴`);
    out.push(...got);
  }
  return out;
}
