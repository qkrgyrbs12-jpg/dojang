# 도장 찍기 전

내일 가맹 상담을 앞둔 사람이 들고 갈 질문지를 만듭니다.

AI가 「창업하기 좋은 외식 프랜차이즈」라고 부른 브랜드를 [GenRank.com](https://www.genrank.com) API로 읽고, 공정거래위원회 공시와 맞대어 본사에 물을 말을 정해진 규칙으로 뽑습니다. 상담 자리에서 들은 월매출과 창업 비용을 적으면 공시와 얼마나 다른지, 이어서 무엇을 물을지 바로 보여 줍니다.

| 첫 화면 | 질문지 | 23곳과 계산 | 이번 주 달라진 것 |
|---|---|---|---|
| ![첫 화면](docs/home.png) | ![질문지](docs/sheet.png) | ![끝난 가맹점이 더 많은 곳](docs/gap.png) | ![이번 주](docs/week.png) |

폭 390px 휴대폰에서 찍은 실제 화면입니다.

- `/gap`: AI가 창업하기 좋다고 부른 브랜드 가운데 끝난 가맹점이 새로 연 곳보다 많은 곳의 이름, 브랜드별 숫자, 세는 방법. 셈은 `src/pages.ts`의 `tally` 하나에서 나옵니다.
- `/week`: 지난 측정과 견줘 AI가 새로 부른 브랜드와 빠진 브랜드. 매주 바뀝니다.
- 첫 화면의 「적어 둔 질문지」: 전에 적은 질문지로 돌아가고, 그 뒤에 새 측정이 나왔는지 알려 줍니다.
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

## 비거나 늦거나 막힐 때

| 상황 | 화면 |
|---|---|
| 다음 쪽이 1.5초 넘게 안 열림 | 「불러오는 중입니다. 조금 늦어지고 있습니다.」 10초가 넘으면 다시 누르라고 안내 (`public/note.js`의 `waiting`) |
| 인터넷이 끊김 | 누르는 순간 알리고, 적은 내용이 남아 있다고 안내 |
| 저장된 자료를 못 읽거나 모양이 어긋남 | 503과 다시 시도 안내 (`resting`) |
| GenRank 새 주를 12일 넘게 못 받음 | 며칠 자료인지 맨 위에 표시 (`isStale`) |
| 찾는 브랜드가 없음, 고르지 않음, 금액을 못 읽음 | 칸 바로 옆에 이유와 고칠 방법 |

## 화면

가맹계약서 서식에서 가져왔습니다. 굵은 윗선, 칸을 채운 제목줄, 인주색 하나, 마지막에 찍히는 도장. 글자는 16px, 누르는 곳은 높이 44px 이상이고 320px 폭부터 맞췄습니다. 키보드만으로 끝까지 쓸 수 있고 A4로 인쇄됩니다.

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
