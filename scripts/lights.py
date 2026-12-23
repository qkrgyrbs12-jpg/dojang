#!/usr/bin/env python3
"""불 꺼진 가게: 행정안전부 인허가 기록에서 브랜드마다 영업 중인 곳과 문 닫은 곳을 골라 공시와 견준다.

python3 -I scripts/lights.py 일반음식점.csv 휴게음식점.csv tmp/gen-say.json tmp/ftc.json
원본: https://www.data.go.kr/data/15045016/fileData.do , https://www.data.go.kr/data/15006730/fileData.do (이용허락범위 제한 없음)
개업일은 쓰지 않는다. 남의 가게를 물려받으면 앞 가게의 허가일이 남아 브랜드가 생기기 전 날짜가 나온다.
"""
import collections, csv, datetime, json, os, re, sys
from concurrent.futures import ProcessPoolExecutor
P = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SINCE, KM, TODAY = '2024-01', 1000, datetime.date.today().isoformat()
norm = lambda s: re.sub(r'[^0-9a-z가-힣]', '', s.lower())
ALIAS = {'비비큐(BBQ)': ['비비큐', 'bbq'], '비에이치씨(BHC)': ['비에이치씨', 'bhc'], '메가엠지씨커피(MEGA MGC COFFEE)': ['메가엠지씨', '메가커피', '메가mgc', 'megamgc'],
  '컴포즈커피(COMPOSE COFFEE)': ['컴포즈커피', 'composecoffee'], 'KFC(케이에프씨)': ['kfc', '케이에프씨'], '고봉민김밥인': ['고봉민김밥'], '본죽&비빔밥': ['본죽비빔밥', '본죽앤비빔밥'],
  '이디야커피': ['이디야'], '투썸플레이스': ['투썸'], '던킨/던킨도너츠': ['던킨'], '원할머니': ['원할머니보쌈', '원할머니족발'], '불닭발땡초동대문엽기떡볶이': ['불닭발땡초동대문엽기떡볶이', '동대문엽기떡볶이', '엽기떡볶이'],
  '파파존스피자': ['파파존스'], '피나치공(피자나라치킨공주)': ['피자나라치킨공주'], '떡볶이 참 잘하는 집, 떡참': ['떡참', '떡볶이참잘하는집'], '한솥': ['한솥도시락', '한솥']}

def pattern(brands):
    al = {norm(a): b for b in brands for a in ALIAS.get(b, [re.sub(r'\(.*?\)', '', b)]) if norm(a)}
    # 글자 사이의 띄어쓰기와 부호는 넘긴다. 앞 글자에 붙은 것은 다른 가게다(시카고피자 ≠ 고피자)
    one = lambda a: r'[\W_]*'.join(map(re.escape, a))
    return al, re.compile(r'(?<![0-9a-z가-힣])(?:주식회사\s*|주\))?(' + '|'.join(one(a) for a in sorted(al, key=len, reverse=True)) + ')')

def find(name, al, rx):
    """상호 → (브랜드, 점 이름). 점 이름은 「○○점」으로 끝날 때만 쓴다. 사람 이름 같은 다른 글자는 싣지 않는다"""
    s = name.lower().strip(); m = rx.search(s)
    if not m: return None
    rest = re.sub(r'\([a-z\s&]*\)', '', s[m.end():])
    pt = re.search(r'([0-9a-z가-힣]+(?:\s[0-9a-z가-힣]+)?점)\W*$', rest)
    p = re.sub(r'^(커피숍|커피|피자|치킨|떡볶이|도너츠|플레이스|인|버거)\s*(?=\S{2,})', '', pt[1].strip()) if pt else ''
    return al[norm(m[1])], p.upper() if 2 < len(p) <= 16 else ''

def town(a):
    t = a.split(); k = next((i for i, w in enumerate(t[1:], 1) if re.search(r'[동리가읍면로]$', re.sub(r'\d+$', '', w))), None)
    if k is None: return ' '.join(t[:2])
    return ' '.join(t[:k + 2] if t[k][-1] in '읍면' and k + 1 < len(t) and t[k + 1][-1] in '리' else t[:k + 1])

def lot(a):
    m = re.search(r'^(.*?[동리가읍면로])\s*(산?\s*)0*(\d+)(?:-0*(\d+))?', a)
    return (re.sub(r'\s', '', m[1]), m[2].strip(), m[3], (m[4] or '').lstrip('0')) if m else None

def read(job):
    path, brands = job; al, rx = pattern(brands); out, land, last = [], collections.Counter(), ''
    with open(path, encoding='cp949', errors='replace', newline='') as f:
        r = csv.reader(f); i = {k: n for n, k in enumerate(next(r))}
        c = [i[k] for k in ('사업장명', '폐업일자', '영업상태명', '좌표정보(X)', '좌표정보(Y)', '지번주소', '도로명주소', '데이터갱신시점')]
        for x in r:
            nm, end, st, X, Y, ja, ra, up = (x[k].strip() for k in c)
            try: xy = (float(X), float(Y))
            except ValueError: xy = None
            if xy: land[(int(xy[0] // 4000), int(xy[1] // 4000))] += 1
            if last < up[:10] <= TODAY: last = up[:10]
            h = find(nm, al, rx)
            if h and (st == '영업/정상' or (st == '폐업' and len(end) == 10)):
                out.append((h[0], h[1], '' if st == '영업/정상' else end, xy and [int(v // KM) for v in xy], town(ja or ra), lot(ja), xy))
    return out, land, last

def same(a, b):
    """같은 자리인가: 지번이 같거나 100미터 안. 바로 옆으로 옮긴 곳을 닫았다고 말하지 않으려고 넉넉히 잡는다"""
    return (a[5] and a[5] == b[5]) or (a[6] and b[6] and abs(a[6][0] - b[6][0]) < 100 and abs(a[6][1] - b[6][1]) < 100)

def settle(rows):
    """폐업 뒤 같은 자리에서 같은 이름으로 이어 가거나 같은 점 이름이 다른 곳에 살아 있으면 문 닫은 것으로 세지 않는다"""
    live = [r for r in rows if not r[2]]; names = {r[1] for r in live if r[1]}
    gone, seen = [], []
    for r in sorted((r for r in rows if r[2]), key=lambda r: r[2], reverse=True):
        if r[1] in names or any(same(r, o) for o in live) or any(same(r, o) for o in seen): continue
        seen.append(r); gone.append(r)
    return live, gone

def main(gen_csv, rest_csv, gen, ftc):
    gen, ftc = json.load(open(gen)), json.load(open(ftc)); by = collections.defaultdict(set)
    for q in gen['questions']:
        for b in q['brands']:
            s = (ftc.get(b['slug']) or {}).get('stores')
            if s and s['stores']: by[s['brand']].add(b['slug'])
    with ProcessPoolExecutor(2) as ex: res = list(ex.map(read, [(p, list(by)) for p in (gen_csv, rest_csv)]))
    rows = collections.defaultdict(list)
    for r in res[0][0] + res[1][0]: rows[r[0]].append(r)
    land = res[0][1] + res[1][1]; last = max(res[0][2], res[1][2]); D = f'{P}/public/lights'; os.makedirs(D, exist_ok=True)
    for f in os.listdir(D): os.remove(f'{D}/{f}')
    index, log, every = {}, [], []
    for k, slugs in by.items():
        s = ftc[next(iter(slugs))]['stores']; y = str(int(s['yr']) - 1)  # 공시 해의 앞 해 실적이다
        # 폐업일에 앞날이 적힌 잘못된 줄은 뺀다
        live, gone = settle([r for r in rows[k] if r[2] <= last]); had = len(live) + sum(r[2] > y + '-12-31' for r in gone)
        g = sum(r[2][:4] == y for r in gone); said = s['ended'] + s['cancelled']; now = [r for r in gone if r[2] >= SINCE]
        # 뒤에 새로 연 곳은 날짜를 믿을 수 없어 빼지 못한다. 그만큼(새로 연 곳 × 지난 해 수) 위쪽을 넓힌다
        ok = .8 * s['stores'] <= had <= 1.2 * s['stores'] + (int(last[:4]) - int(y)) * s['opened'] and s['stores'] >= 30 and .5 * said - 2 <= g <= 1.2 * said + 3
        log.append((ok, s['stores'], k, had, said, g, len(now), y))
        if not ok: continue
        id_ = f'{len(set(v["id"] for v in index.values())):02d}'
        json.dump({'live': [v for r in live if r[3] for v in r[3]], 'gone': [[*(r[3] or [0, 0]), r[2][:7], r[1], r[4]] for r in now]}, open(f'{D}/{id_}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
        every += [v for r in now if r[3] for v in r[3]]
        for sl in sorted(slugs): index[sl] = {'id': id_, 'live': len(live), 'gone': len(now), 'found': g, 'filed': said, 'yr': y}
    json.dump([v for (a, b), c in sorted(land.items()) if c >= 3 for v in (a, b)], open(f'{D}/land.json', 'w'), separators=(',', ':'))
    json.dump(every, open(f'{D}/all.json', 'w'), separators=(',', ':'))
    ids = {v['id']: v['gone'] for v in index.values()}
    open(f'{P}/src/lights.ts', 'w').write('// scripts/lights.py 가 만든다. 손으로 고치지 않는다\nexport interface Light { id: string; live: number; gone: number; found: number; filed: number; yr: string }\n'
      f"export const AS_OF = '{last}';\nexport const BRANDS = {len(ids)};\nexport const SHUT = {sum(ids.values())};\nexport const LIGHTS: Record<string, Light> = {json.dumps(index, ensure_ascii=False)};\n")
    for t in sorted(log, key=lambda t: (-t[0], -t[1])): print('O' if t[0] else 'x', t[2][:16], f'매장 {t[1]}/{t[3]} 폐점 {t[4]}/{t[5]} 2024~ {t[6]} ({t[7]})')
    print('문 닫은 곳', sum(ids.values()), '실은 브랜드', len(set(v['id'] for v in index.values())), '/', len(log), '기준일', last, '땅 칸', sum(c >= 3 for c in land.values()))

def check():
    al, rx = pattern(['고피자(GOPIZZA)', '이디야커피', '비비큐(BBQ)', '본죽', '본죽&비빔밥', '두끼'])
    assert find('시카고피자', al, rx) is None and find('집밥두끼', al, rx) is None
    assert find('이디야커피숍서신바구멀점', al, rx) == ('이디야커피', '서신바구멀점')
    assert find('수원센트럴점 이디야커피', al, rx) == ('이디야커피', '')
    assert find('(주)비비큐 석사점', al, rx) == ('비비큐(BBQ)', '석사점') and find('BBQ(홍길동)', al, rx) == ('비비큐(BBQ)', '')
    assert find('본죽&비빔밥cafe 시청점', al, rx)[0] == '본죽&비빔밥' and find('본죽 시청점', al, rx)[0] == '본죽'
    assert town('경상남도 창원시 마산회원구 내서읍 중리 10') == '경상남도 창원시 마산회원구 내서읍 중리' and town('서울특별시 서초구 방배동 910-9 1층') == '서울특별시 서초구 방배동'
    assert town('세종특별자치시 나성동 684-1 상가') == '세종특별자치시 나성동'
    r = lambda nm, end, l: ('b', nm, end, None, '', l, None)
    live, gone = settle([r('가점', '', 1), r('나점', '2024-02-01', 1), r('다점', '2024-03-01', 2), r('라점', '2025-03-01', 3), r('가점', '2025-01-01', 4)])
    assert [g[1] for g in gone] == ['라점', '다점'], gone
    print('자체 시험 통과')

if __name__ == '__main__': check(); main(*sys.argv[1:]) if len(sys.argv) > 1 else None
