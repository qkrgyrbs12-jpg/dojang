# 도장 찍기 전

내일 가맹 상담을 앞둔 사람이 들고 갈 질문지를 만듭니다.

AI가 「창업하기 좋은 외식 프랜차이즈」라고 부른 브랜드를 [GenRank.com](https://www.genrank.com) API로 읽고, 공정거래위원회 공시와 맞대어 본사에 물을 말을 정해진 규칙으로 뽑습니다. 상담 자리에서 들은 월매출과 창업 비용을 적으면 공시와 얼마나 다른지, 이어서 무엇을 물을지 바로 보여 줍니다.

- 점수를 매기거나 계약해도 되는지 판정하지 않습니다.
- 적은 내용은 쓰는 사람의 기기(localStorage)에만 남습니다.
- 질문은 AI가 지어내지 않습니다. 규칙은 `src/sheet.ts` 한 파일에 있습니다.

출처: GenRank.com, 공정거래위원회(공공데이터포털)

## 쓰는 데이터

| 어디 | 경로 | 무엇에 |
|---|---|---|
| GenRank API v2 | `GET /runs` | 새 주의 측정이 끝났는지 |
| | `GET /categories/services-restaurant-brands/questions` | 외식 질문 목록 |
| | `GET /questions/{slug}/results` | 부른 브랜드, 답변 수, 답변이 댄 출처 |
| | `GET /entities/{slug}/overview` | 본사 사이트 주소(출처에 본사가 있는지) |
| 공공데이터포털 15110265 | `FftcBrandFntnStatsService/getBrandFntnStats` | 창업 비용과 항목 |
| 공공데이터포털 15110241 | `FftcBrandFrcsStatsService/getBrandFrcsStats` | 가맹점 수, 새로 연 곳, 끝난 곳, 평균매출 |

GenRank 응답은 하루 두 번 `/runs`만 확인하고, 새 주가 끝났을 때만 다시 읽어 KV에 저장합니다. 도중에 막히면 지난 주 값이 그대로 남습니다.

## 이름 맞추기

AI가 부른 이름과 공시 이름은 자주 다릅니다(메가커피와 메가엠지씨커피). 후보는 `src/match.ts`가 뽑고, 사람이 확인한 결과를 `data/match.json`에 둡니다. 확실하지 않으면 `null`로 두고 잇지 않습니다.

## 실행

Node 22.18 이상.

```sh
npm install
npm test
# 키는 저장소 밖에 둡니다: GENRANK_API_KEY, DATA_GO_KR_KEY
node --env-file=<키 파일> scripts/ftc-build.ts            # tmp/ftc.json
npx wrangler@4 kv key put ftc --path tmp/ftc.json --binding KV --remote
npx wrangler@4 secret put GENRANK_API_KEY
npx wrangler@4 deploy
```

첫 배포 뒤 GenRank 값은 예약 실행이 채웁니다.

## 만든 방법

기획, 코드, 시험을 Claude Code(Claude Opus)와 함께 만들었습니다. 화면에 나오는 숫자와 질문에는 생성형 AI를 쓰지 않습니다.

글꼴은 SUIT(SIL OFL 1.1)를 줄여 이름을 바꾼 것입니다. 허락 조건은 `public/font-license.txt`에 있습니다.
