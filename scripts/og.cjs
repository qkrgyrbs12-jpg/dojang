/** 공유 그림(1200x630)을 브랜드마다 한 장씩 만든다. 매주 바뀌는 숫자는 넣지 않는다.
 *  브랜드를 인증한 것처럼 보이지 않게 도장 자리는 비워 둔다.
 *  실행: node scripts/og.cjs <gen.json> <ftc.json>   (playwright 필요. 다른 곳에 있으면 PLAYWRIGHT=<경로>) */
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const root = path.join(__dirname, '..', 'public');
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const esc = (s) => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);

(async () => {
  const ftc = read(process.argv[3]);
  const names = new Map(read(process.argv[2]).questions.flatMap((q) => q.brands.map((b) => [b.slug, b.name])));
  const font = fs.readFileSync(path.join(__dirname, 'fonts/gothic.woff2')).toString('base64');
  const page = await (await chromium.launch()).newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<style>@font-face{font-family:G;src:url(data:font/woff2;base64,${font});font-weight:100 900}
    body{margin:0;background:#F3F5F2;color:#17201B;font-family:G;height:630px;padding:56px;box-sizing:border-box;word-break:keep-all}
    main{background:#FBFCFA;border:2px solid #17201B;border-top-width:8px;height:100%;box-sizing:border-box;padding:52px 60px;position:relative}
    h1{font-size:82px;line-height:1.16;letter-spacing:-.025em;font-weight:800;margin:0;max-width:960px}p{font-size:31px;margin:0;position:absolute;left:60px;bottom:52px;color:#4C5851}
    svg{position:absolute;right:52px;bottom:40px;width:178px;color:#C8321F}</style>
    <main><h1></h1><p>도장 찍기 전. AI 답변과 공정위 공시로 뽑은 질문지</p>
    <svg viewBox="0 0 96 96"><circle cx="48" cy="48" r="44" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="5 4"/></svg></main>`);
  await page.evaluate(() => document.fonts.ready);
  const shot = async (file, title) => {
    await page.$eval('h1', (e, t) => { e.innerHTML = t; }, title);
    await page.screenshot({ path: path.join(root, 'og', file + '.png') });
  };
  await shot('default', '내일 가맹 상담이면,<br>이 질문지 들고 가세요.');
  await shot('gap', 'AI는 좋다는데,<br>끝난 가맹점이 더 많은 곳');
  await shot('say', '본사가 한 말,<br>그 자리에서 맞대 보세요.');
  for (const slug of Object.keys(ftc)) if (names.has(slug)) await shot(slug, `${esc(names.get(slug))}<br>상담에서 물을 것`);
  await page.context().browser().close();
})();
