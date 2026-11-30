# 템플릿 카탈로그

1단계 템플릿 선택에서 이 표를 읽어 선택지를 만든다. 레퍼런스를 분석해 새 틀을 등록하면 ([../analyze.md](../analyze.md) A 작업) 여기에 한 줄을 더한다.
`id`는 page.json의 `"template"` 값이다. `hookable` 말고는 모두 `scripts/templates/<id>.mjs`로 렌더한다.

| id | 표시명 | 성격 | 시퀀스 | 맞는 카테고리 | 작성법 | 근거 |
|---|---|---|---|---|---|---|
| `hookable` | 기본형 | 사진에서 뽑은 팔레트, clean 스타일, 섹션 10~25개 | hero → hook → features → point ×N → detail → howto → review → faq → notice → spec → cta | 대부분의 카테고리, 설명할 게 많은 상품 | [../sections.md](../sections.md) | studio.hookable.ai 동작 재현 |
| `hana` | 하나농수산형 | 다크 히어로 → 라이트 정보. 차콜·크림 3색, Paperlogy, 사진 비중이 큼. 860 출력 (610 설계 × 1.41) | hook → opener → point ×2~3 → (howto·review·faq·detail) → package → closing | 수산물, 신선식품, 가공식품 | [hana.md](hana.md) | REF-01~04 실측 ([hana-analysis.md](hana-analysis.md)) |

## 선택 질문 만들기

- AskUserQuestion(Claude Code)은 선택지가 최대 4개다. 번호 목록으로 물을 때는 제한이 없지만 너무 길면 같은 방식으로 추린다. 템플릿이 4개를 넘으면, 상품 카테고리에 맞는 3개를 맞는 카테고리 열로 골라 보여 준다. 나머지는 질문 문구에 이름만 적는다 (사용자는 Other로 고를 수 있다).
- 카테고리에 가장 맞는 것을 (Recommended)로 맨 앞에 둔다.
