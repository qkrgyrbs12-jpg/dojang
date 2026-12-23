"""글꼴을 두 조각(먼저 쓰는 글자, 나머지)으로 나누고 앱 아이콘을 만든다. 파일 이름에 내용 해시를 넣어 옛 것과 섞이지 않게 한다.
실행: python3 scripts/assets.py <gen.json> <ftc.json>   (fonttools, brotli, pillow 필요)"""
import glob, hashlib, io, json, os, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from PIL import Image
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = R + '/public'
gen, ftc = (json.load(open(p)) for p in sys.argv[1:3])
names = ''.join(b['name'] for q in gen['questions'] for b in q['brands'])
data = ''.join(sorted(set(json.dumps([gen, ftc], ensure_ascii=False))))
ui = ''.join(re.sub(r'^\s*(//|/?\*).*$', '', open(f).read(), flags=re.M) for f in ['src/pages.ts', 'src/steps.ts', 'src/sheet.ts', 'src/survey.ts', 'public/lights.js', 'public/bell.js', 'public/app.js', 'public/note.js', 'public/say.js'] if os.path.exists(f))
ascii_ = ''.join(map(chr, range(0x20, 0x7f)))
def rng(u):
    u = sorted(u); out = []; a = b = u[0]
    for x in u[1:] + [None]:
        if x is not None and x == b + 1: b = x; continue
        out.append(f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}'); a = b = x
    return ','.join(out)
for f in glob.glob(P + '/f/*'): os.remove(f)
css = []; pre = []
for fam, src, first, weight in [('Dojang Gothic', 'gothic', ascii_ + ui + data, 'font-weight:100 900;'), ('Dojang Pen', 'pen', ascii_ + names + '들은 그대로 짧게 문 닫은 곳 물어보기 월 만원이라고 들음 가게 앞 시간 분 초에 명', '')]:
    have = set(TTFont(f'{R}/scripts/fonts/{src}.woff2').getBestCmap()); core = have & set(map(ord, first))
    for tag, u in (('a', core), ('b', have - core)):
        o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['*']; o.recalc_timestamp = False
        t = subset.load_font(f'{R}/scripts/fonts/{src}.woff2', o); s = subset.Subsetter(o); s.populate(unicodes=u); s.subset(t); b = io.BytesIO(); subset.save_font(t, b, o)
        n = f'{src}-{tag}.{hashlib.sha1(b.getvalue()).hexdigest()[:8]}.woff2'; open(f'{P}/f/{n}', 'wb').write(b.getvalue()); print(n, len(u), '자', len(b.getvalue()) // 1024, 'KB')
        css.append(f'@font-face{{font-family:"{fam}";src:url(/f/{n}) format("woff2");{weight}font-display:swap' + f';unicode-range:{rng(u)}' + '}')
        if tag == 'a': pre.append('/f/' + n)
# 조각마다 글자 범위를 적어야 나머지 조각을 괜히 부르지 않는다. 표를 따로 받으면 첫 글자가 늦어 style.css 맨 앞에 넣는다
st = open(P + '/style.css').read(); st = st[st.index('/* 흰 장은'):]
open(P + '/style.css', 'w').write('\n'.join(css) + '\n' + st)
open(R + '/src/fonts.ts', 'w').write('/** scripts/assets.py 가 만든다. 먼저 받을 글꼴 조각 */\nexport const FONTS = ' + json.dumps(pre) + ';\n')
body, cap = Image.open(P + '/bell.webp').convert('RGBA'), Image.open(P + '/bell-cap.webp').convert('RGBA')
full = Image.new('RGBA', body.size); full.paste(body, (0, 0), body); full.paste(cap, (272, 0), cap)
for n, size, part in (('icon-192', 192, .74), ('icon-512', 512, .74), ('icon-mask', 512, .56), ('icon-apple', 180, .74)):
    im = Image.new('RGB', (size, size), '#24358F'); w = int(size * part); h = int(w * 761 / 720); b = full.resize((w, h), Image.LANCZOS); im.paste(b, ((size - w) // 2, (size - h) // 2), b); im.save(f'{P}/{n}.png', optimize=True)
