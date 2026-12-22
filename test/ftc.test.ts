import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStores, parseCosts, fetchAll } from '../src/ftc.ts';

const row = {
  yr: '2024', brandNm: ' 가나치킨 ', corpNm: '(주)가나', indutyMlsfcNm: '치킨',
  frcsCnt: '1,234', newFrcsRgsCnt: '10', ctrtEndCnt: '3', ctrtCncltnCnt: '4', nmChgCnt: '5', avrgSlsAmt: '250,000',
};

test('쉼표가 든 숫자를 읽는다', () => {
  assert.deepEqual(parseStores([row])[0], {
    yr: '2024', brand: '가나치킨', corp: '(주)가나', kind: '치킨',
    stores: 1234, opened: 10, ended: 3, cancelled: 4, transferred: 5, avgSales: 250000,
  });
});

test('평균매출 0 과 빈칸은 미공시', () => {
  for (const v of ['0', '', null, undefined]) assert.equal(parseStores([{ ...row, avrgSlsAmt: v }])[0]!.avgSales, null);
});

test('목록이 아니면 던진다', () => {
  assert.throws(() => parseStores({ error: 'x' }));
  assert.throws(() => parseCosts(null));
});

test('창업 비용 합계를 읽고 0 은 미공시', () => {
  assert.equal(parseCosts([{ yr: '2024', brandNm: '가', corpNm: '나', smtnAmt: '98,000' }])[0]!.total, 98000);
  assert.equal(parseCosts([{ yr: '2024', brandNm: '가', corpNm: '나', smtnAmt: '0' }])[0]!.total, null);
});

test('totalCount 까지 여러 쪽을 읽는다', async () => {
  const pages: string[] = [];
  const f = async (u: string) => {
    const p = new URL(u).searchParams.get('pageNo')!;
    pages.push(p);
    return new Response(JSON.stringify({ resultCode: '00', totalCount: 3, items: p === '1' ? [{ n: '1' }, { n: '2' }] : [{ n: '3' }] }));
  };
  assert.equal((await fetchAll('S', 'op', 'KEY', '2024', f, 2)).length, 3);
  assert.deepEqual(pages, ['1', '2']);
});

test('덜 받으면 던지고, 오류 문구에 키가 없다', async () => {
  const short = async () => new Response(JSON.stringify({ resultCode: '00', totalCount: 9, items: [] }));
  await assert.rejects(fetchAll('S', 'op', 'SECRETKEY', '2024', short, 2));
  const bad = async () => new Response('SECRETKEY not registered', { status: 403 });
  await assert.rejects(fetchAll('S', 'op', 'SECRETKEY', '2024', bad), (e: Error) => /403/.test(e.message) && !e.message.includes('SECRETKEY'));
  const down = async (u: string): Promise<Response> => { throw new Error('fetch failed ' + u); };
  await assert.rejects(fetchAll('S', 'op', 'SECRETKEY', '2024', down), (e: Error) => !e.message.includes('SECRETKEY') && !e.cause);
});
