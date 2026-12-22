# 도장 찍기 전

가맹 상담에 들고 갈 질문지를 만드는 웹앱. 제작 중입니다.

- 시험: `npm install && npm test`
- 이름 맞추기 시험: `node --env-file=<키 파일> scripts/gate.ts 2024`
- 쓰는 GenRank.com API: `/runs`, `/categories/{key}/questions`, `/questions/{slug}/results`
- 쓰는 공공데이터: 공정거래위원회 브랜드별 가맹점 현황(15110241), 브랜드별 창업 금액 현황(15110265)
- 만든 도구: Claude Code 로 설계와 코드를 함께 씀

출처: GenRank.com, 공정거래위원회
