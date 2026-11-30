---
name: hookable
description: 후커블(Hookable)처럼 상품명과 사진으로 이커머스 상세페이지(한국 쇼핑몰용)를 기획·카피·디자인해 HTML과 PNG로 만든다. 템플릿 두 가지 중 선택 — 기본형(Hookable 섹션형) / 하나농수산형(다크 히어로·블록형, 기본형 블록 일부 이식) 외 등록된 틀. 레퍼런스 상세페이지를 픽셀 측정해 새 틀로 등록하거나 진단 리포트를 낸다. "상세페이지 만들어줘", "/hookable", "하나형으로", 기존 상세페이지 섹션 수정("3번 섹션 더 감성적으로"), "이 상세페이지 분석해줘", "틀로 등록해줘", "상세페이지 진단" 요청에 사용.
---

# Hookable 로컬 스킬: AI 상세페이지 제작

studio.hookable.ai 의 생성 흐름을 코딩 에이전트(Claude Code, Codex, ChatGPT) 안에서 재현한다.
Hookable 서버에서 LLM이 하던 일(이미지 분석, 기획, 카피, 팔레트, 컴플라이언스 검사, 섹션 단위 재생성)은 **에이전트가 직접** 한다.
렌더링은 로컬 Chrome이 맡는다. 부족한 이미지 컷만 OpenAI 이미지 API로 만든다.

- 스크립트 폴더: **이 SKILL.md가 있는 폴더의 `scripts/`** (아래에서 `$S`). 설치 위치에 따라 다르다: Claude Code는 `.claude/skills/hookable/scripts`, Codex는 `.agents/skills/hookable/scripts` 또는 `~/.agents/skills/hookable/scripts`다.
- Claude Code가 아닌 곳(Codex, ChatGPT)에서 실행 중이면 맨 아래 「다른 에이전트에서 실행할 때」를 먼저 읽는다.
- 섹션 스키마: [reference/sections.md](reference/sections.md). page.json을 쓰기 전에 반드시 읽는다.
- 기획·카피·규정: [reference/planning.md](reference/planning.md). 2~5단계 전에 읽는다.
- 하나농수산형 템플릿: [reference/templates/hana.md](reference/templates/hana.md). 하나형을 고르면 sections.md 대신 이 파일을 읽는다.
- 템플릿 카탈로그: [reference/templates/_index.md](reference/templates/_index.md). 1단계 선택지는 이 표에서 만든다. 등록된 틀마다 `reference/templates/<id>.md`가 sections.md 역할을 한다.
- 레퍼런스 분석 (틀 등록 / 진단 / 블록 추가): [reference/analyze.md](reference/analyze.md). 아래 「레퍼런스 분석」 요청이면 이 파일만 따른다.

## 템플릿

기본 두 가지는 아래와 같다. 레퍼런스를 분석해 등록한 틀은 카탈로그(`reference/templates/_index.md`)에 추가된다.

| | **기본형** (`hookable`) | **하나농수산형** (`hana`) |
|---|---|---|
| 폭 | 860px, 1배 | 860px, 1배 (원본 610 설계를 1.41배로 확대) |
| 구성 | 섹션 10~15개 (긴 구성 20~25개). hero, hook, point, features, howto, faq… | 블록 6~9개: hook → opener → point ×2~3 → (howto·review·faq·detail) → package → closing |
| 디자인 | 팔레트를 사진에서 뽑음, theme.style "clean" | 차콜·크림·웜그레이 3색, Paperlogy 한 종류, 사진 비중 약 69% |
| 잘 맞는 경우 | 대부분의 카테고리, 설명할 게 많은 상품 | 수산물·신선식품, 증거 사진이 많고 글은 짧게 갈 때 |
| page.json | `sections` (reference/sections.md) | `"template": "hana"` + `sections` (reference/templates/hana.md) |

모든 템플릿이 작업 흐름(1~7단계), 고정 규칙, 폴더 구조, 수정 요청 방식, 렌더 명령을 공유한다. 렌더러는 page.json의 `template` 값을 보고 틀을 고른다. `hookable`은 렌더러에 내장돼 있고, 그 밖의 템플릿은 `scripts/templates/<id>.mjs`에서 불러온다.

## 레퍼런스 분석 (detail_page_hana의 분석 기능)

다른 상세페이지 이미지를 주면서 "분석해줘", "이 틀로 등록해줘", "진단해줘", "이 블록처럼 만들어줘"라고 하면 상품 페이지 제작(1~7단계) 대신 [reference/analyze.md](reference/analyze.md)를 따른다.

| 작업 | 결과물 |
|---|---|
| A. 틀 등록 | 새 템플릿 모듈 + 작성법 문서 + 카탈로그 한 줄 |
| B. 진단 리포트 | `output/<이름> 진단/REPORT.md` |
| C. 블록 추가 | 기존 템플릿에 블록 type 추가 |

블록 경계 찾기, 자르기, 픽셀 측정은 `python $S/measure.py`로 한다 (`--segment --sheet`, `--split --cuts`, `--target-width 860`, `--colors`).

## 고정 규칙 (사용자 지정, 항상 적용)

상세페이지에 아래 내용은 **넣지 않는다.** 사용자가 입력에 적어 줬어도 빼고, 따로 묻지도 않는다.
1. **가격**: 판매가, 정상가, 할인가, 할인율, 특가, 1+1·N+1 같은 가격 행사, "가성비"·"저렴" 같은 가격 비교 문구. 가격 배너와 CTA 버튼 문구에도 넣지 않는다.
2. **옵션**: 옵션·구성 선택 안내 (`options` 섹션, 조합 카드, 옵션 표, 상품정보의 옵션·구성 행).
3. **택배·배송**: 배송 안내, 출고일, 택배사, 배송비, 포장·아이스박스, 교환·반품 정책.

이 내용은 쇼핑몰 상품 등록 화면에서 따로 관리한다. 입력에 이런 정보만 많고 셀링포인트가 적으면, 사진과 상품 특징에서 셀링포인트를 찾는다.

## 폴더 구조

**사용자에게 전달하는 최종 결과물은 `output/<상품명>/`** 에 모인다. 렌더할 때마다 render.mjs가 자동으로 복사한다.

```
output/<상품명>/
  page.png          완성 이미지 한 장
  page_partNN.png   업로드용 분할본 (높을 때만)
  page.html         사진이 내장된 단독 HTML (이 파일 하나만 있으면 열림)
  sections/         섹션별 PNG
```

작업 파일은 `projects/<slug>/`에 둔다.

```
projects/<slug>/
  input/            사용자 사진 (product_*.jpg, model_*.jpg, ref_*.jpg, reviews.txt …)
  input/gen/        OpenAI로 생성한 컷
  brief.json        1단계 입력값
  analysis.json     2단계 분석 결과 (Hookable의 draftAnalysis)
  page.json         기획 + 카피 + 디자인 (렌더 원본)
  page.html         렌더 결과 HTML
  out/page.png      완성 이미지 한 장 (높으면 업로드용 분할본 page_partNN.png도 함께)
  out/sections/     섹션별 PNG
```

`<slug>`는 상품명을 영문·숫자 kebab-case로 바꾼 것이다. 사용자가 준 파일은 `input/`으로 **복사**한다. 원본은 옮기지 않는다.

## 1단계. 입력 받기 (Hookable 생성 폼과 동일)

| 필드 | 필수 | 제한 |
|---|---|---|
| 상품명 | ✅ | 200자 |
| 상품 이미지 | ✅ | 최대 10장. 색상·옵션이 여러 개면 모두 보이게 |
| 카테고리 | ✅ | 비우면 2단계에서 추론 |
| 제품 주요 특징 | ✅ | 4,000자. 비우면 사진에서 추론 (= "AI로 내용 채우기") |
| 옵션(종류) | | 받아도 페이지에는 넣지 않음 (고정 규칙) |
| 등장 모델 설명 / 모델 사진 | | 80자. 비우면 모델 없이 구성 |
| 상세페이지 길이 | | 짧은 구성 10~15섹션(기본) / 긴 구성 20~25섹션 |
| 기획안 | | 3,000자. 섹션 순서, 강조점, 디자인 방향 |
| 리뷰 파일 | | 엑셀·txt·스크린샷. 자사·타사 리뷰 |
| 레퍼런스 이미지 | | 최대 10장. 색감·분위기는 페이지 전체에, 레이아웃은 어울리는 섹션에 반영 |

사용자가 이미 준 정보는 다시 묻지 않는다. 상품명과 사진이 있으면 나머지는 추론하고 바로 진행한다.
필수값이 없을 때만 한 번에 모아서 묻는다. 입력은 `brief.json`에 저장한다.

**템플릿 선택**: 사용자가 템플릿을 말하지 않았으면 (예: "하나형으로", "기본형으로") 여기서 **선택지 질문으로 한 번 묻는다** (Claude Code는 AskUserQuestion을 쓴다. 질문 도구가 없으면 번호 목록으로 묻는다). 선택지는 `reference/templates/_index.md` 카탈로그에서 만든다. 각 선택지에 표시명과 성격 한 줄을 넣고, 맞는 카테고리 열을 보고 가장 맞는 것을 (Recommended)로 맨 앞에 둔다. 필수값을 물어야 할 때는 같은 질문에 함께 넣는다. 사용자가 "알아서"라고 했으면 묻지 않고 추천 쪽으로 간다. 고른 값은 `brief.json`의 `"template"`에 남긴다. 수정 요청에서 "하나형으로 바꿔줘"라고 하면 같은 facts와 사진으로 page.json을 다른 템플릿으로 다시 쓴다.

## 2단계. 분석 (Hookable의 data-draft-analysis)

모든 사진을 이미지로 직접 열어 본다. 아래 형태로 `analysis.json`을 작성한다.

```json
{
  "category": "뷰티 > 스킨케어",
  "productIdentity": { "material": "", "colorFinish": "", "structure": "", "usage": "", "scale": "" },
  "imageClassifications": [
    { "file": "input/product_1.jpg", "label": "정면 패키지", "usage": "hero|detail|option|usage|texture|scale|original_only",
      "person": false, "usable": true, "optionTags": ["화이트"], "nonProductElements": null, "description": "" }
  ],
  "optionAnalysis": { "options": [ { "name": "", "image": "", "difference": "" } ] },
  "facts": [ { "id": "f1", "text": "병풀 추출물 72%", "source": "user|image|review", "verified": true } ],
  "reviewInsights": { "loved": [], "complaints": [], "quotes": [] },
  "target": { "persona": "", "painPoints": [], "buyingTriggers": [] },
  "palette": { "primary": "", "secondary": "", "accent": "", "soft": "", "dark": "", "rationale": "" },
  "referenceNotes": [ { "file": "input/ref_1.jpg", "mood": "", "layoutIdeas": [] } ],
  "missingImages": [ { "purpose": "사용 모습", "section": "howto", "prompt": "" } ]
}
```

- `facts`에는 사용자 입력, 사진 속 글자, 리뷰처럼 **근거 있는 사실만** 넣는다. 카피는 이 facts 밖의 수치나 효능을 만들어 내면 안 된다.
- 팔레트는 상품 사진의 주색과 레퍼런스 색감에서 뽑는다. 레퍼런스가 있으면 그쪽을 우선한다. 근거는 `rationale`에 한 줄로 적는다.
- `missingImages`: 기획에 필요한데 사진이 없는 컷이다 (예: 착용컷, 사용 장면, 텍스처 클로즈업).

**검토 단계 (Hookable의 data-draft-review → "reviewing")**: 분석 요약을 사용자에게 짧게 보여 준다. 카테고리, 핵심 셀링포인트 3개, 타깃, 팔레트, 사진 용도, 생성이 필요한 컷과 예상 비용을 포함한다.
사용자가 "알아서", "바로 만들어"라고 했으면 확인 없이 계속 진행한다.

## 3단계. 섹션 기획 (plannedSections)

reference/planning.md의 카테고리별 흐름을 바탕으로 섹션 순서를 정한다. 하나형이면 reference/templates/hana.md의 블록 시퀀스를 따르고, point마다 소구 축 하나와 사진 두 장(상품 자체 / 맥락)을 배정한다. 사용자가 준 기획안이 있으면 그것이 최우선이다.
각 섹션마다 `type`, 목적, 사용할 사진, 핵심 메시지를 정한다. 이미지는 한 장을 두 번 이상 쓰지 않는 것을 원칙으로 한다. 히어로에는 가장 좋은 컷을 쓴다.

## 4단계. 부족한 이미지 생성

`missingImages`가 있을 때만 실행한다.
**생성하기 전에** 생성할 컷 목록과 개수를 사용자에게 보여 주고 동의를 받는다. 비용이나 사용량이 들기 때문이다. 사용자가 미리 허락했으면 생략한다.

**생성 수단은 실행 환경에 따라 고른다.** 위에서부터 쓸 수 있는 것을 쓴다.

| 환경 | 1순위 | 2순위 |
|---|---|---|
| Codex | **내장 이미지 생성**: 프롬프트에 `$imagegen`을 넣어 부른다. 참조 사진은 첨부로 넣는다 (gpt-image-2, ChatGPT 로그인 사용량에서 차감, API 키 불필요) | `gen_image.mjs` + API 키 |
| ChatGPT | **대화 안 이미지 생성**이 이 스킬 실행 중에 쓸 수 있으면 그것 | 자리표시로 두고, 사용자에게 "이 컷을 대화에서 만들어 올려 주세요"라고 요청 |
| Claude Code | `gen_image.mjs` + API 키 (`.env`의 `OPENAI_API_KEY`) | 자리표시 |

- 내장 생성을 쓸 때도 아래 프롬프트 규칙은 같다. 상품이 나오는 컷은 **실제 상품 사진을 참조 이미지로 함께 넣는다.** 결과 파일은 `projects/<slug>/input/gen/<name>.png`로 저장한 뒤 page.json에서 쓴다.
- 어떤 수단도 안 되면 그 컷은 `imageHint` 자리표시로 남기고 계속 진행한다. 보고에 남은 컷을 적는다.

`gen_image.mjs`로 만들 때:

```bash
node $S/gen_image.mjs --prompt "<영문 프롬프트>" --out projects/<slug>/input/gen/<name>.png \
  --ref projects/<slug>/input/product_1.jpg --size 1024x1536 --quality high
```

- 상품이 나오는 컷은 **반드시 `--ref`로 실제 상품 사진**을 넘긴다 (edits 모드). 그래야 상품 외형이 바뀌지 않는다. 배경이나 분위기 컷만 ref 없이 생성한다.
- 프롬프트에는 상품 외형을 `productIdentity`로 구체적으로 묘사한다. 끝에 "keep the product's shape, color, label exactly as in the reference; no added text or logos; Korean e-commerce detail page photo, soft natural light"를 붙인다.
- 모델이 나오는 컷은 brief의 모델 설명을 따른다. 모델 사진이 있으면 그것도 `--ref`로 넘긴다.
- 사이즈: 세로 컷 1024x1536, 가로 1536x1024, 정사각 1024x1024.
- 키가 없다는 오류가 나면 루트 `.env`에 `OPENAI_API_KEY=` 를 넣으라고 안내한다. 해당 컷은 자리표시(`imageHint`)로 둔 채 계속 진행한다.
- 생성한 이미지는 직접 열어 확인한다. 상품 외형이 틀어졌으면 한 번만 다시 생성한다.

## 5단계. 카피 + page.json 작성

reference/sections.md의 스키마대로 `page.json`을 작성한다 (하나형이면 reference/templates/hana.md의 스키마와 카피 슬롯·줄맞춤 규칙). 카피 규칙은 reference/planning.md를 따른다.
- `theme`에는 2단계 팔레트를 쓴다. 폰트는 카테고리 무드에 맞춘다 (sans 기본, 프리미엄은 serif, 키즈·푸드는 round, 임팩트는 display).
- 강조는 `**굵게**`(primary 색), `==형광펜==`, 줄바꿈 `\n`을 쓴다. 제목은 두 줄 이내, 한 줄 14자 안팎이 기준이다.
- 사진이 없는 자리는 `imageHint`로 자리표시를 남긴다. 렌더러가 회색 빗금 박스로 표시한다.

**컴플라이언스 검사 (Hookable의 /api/compliance-check)**: 작성한 뒤 reference/planning.md의 규정 체크리스트로 모든 카피를 훑는다. 식품이면 템플릿과 관계없이 reference/templates/hana.md의 「광고 규정: 식품 모듈」도 함께 적용한다. 걸린 표현은 고친다. 고친 내역은 마지막 보고에 적는다.

## 6단계. 렌더

```bash
node $S/render.mjs projects/<slug>            # 1x: page.html + out/page.png + out/sections/*.png
node $S/render.mjs projects/<slug> --scale 2  # 고해상도 (업로드용)
```

하나형도 기본 배율은 1배(860px)다. 렌더러가 `규격 경고:`(제목 줄 수, 본문 줄 수, 배지 글자 수, 블록 높이)와 `글줄 넘침:`(허용 폭을 넘은 줄)을 출력하면 page.json을 고쳐 다시 렌더한다.

렌더 후 `out/sections/*.png`를 이미지로 열어 **모두** 확인한다.
다음 문제가 보이면 page.json을 고치고 다시 렌더한다: 글자 넘침·어색한 줄바꿈, 이미지 잘림, 같은 배경이 연속되는 섹션, 대비 부족.
배경은 base / soft / primary / dark 를 리듬 있게 번갈아 쓴다 (하나형은 블록마다 배경이 정해져 있다).

## 7단계. 전달

짧게 보고한다:
- 산출물 경로: `output/<상품명>/` (page.png 한 장, 분할본, 단독 page.html, sections/)
- 섹션 구성 한 줄 요약
- 생성한 이미지와 자리표시로 남은 컷
- 컴플라이언스 때문에 바꾼 표현
- "섹션 번호 + 요청"으로 수정할 수 있다는 안내

## 수정 요청 (Hookable의 채팅 편집 / generate-section-content / draft-copy-refresh)

- "3번 섹션 더 감성적으로", "후기 섹션 빼줘", "색을 네이비로" 같은 요청은 page.json에서 **해당 부분만** 고친다. 섹션 번호는 out/sections 파일 번호와 같다. 그다음 다시 렌더한다.
- 섹션 추가는 기존 섹션들(`existingSections`)과 메시지가 겹치지 않게 쓴다. facts 안에서만 쓴다.
- 사실(facts)이 바뀌면 그 사실을 인용한 섹션 카피를 모두 찾아 함께 갱신한다 (copyFreshness).
- 사진 교체나 추가 요청은 2단계의 이미지 분류만 갱신한 뒤 해당 섹션에 반영한다.

## 다른 에이전트에서 실행할 때 (Codex · ChatGPT)

이 스킬은 Agent Skills 표준(`SKILL.md` + `scripts/` + `reference/`)을 따른다. 작업 흐름과 고정 규칙은 어디서나 같고, 아래만 다르다.

| 항목 | Claude Code | Codex (CLI·IDE) | ChatGPT (Skills) |
|---|---|---|---|
| 스킬 위치 (`$S`의 부모) | `.claude/skills/hookable` | `.agents/skills/hookable` 또는 `~/.agents/skills/hookable` (예전 버전은 `~/.codex/skills/hookable`) | 업로드한 스킬 폴더 |
| 사진 보기 | Read 도구 | 이미지 첨부·보기 기능 | 대화에 올린 이미지·파일 |
| 선택지 질문 | AskUserQuestion | 번호 목록으로 묻기 | 번호 목록으로 묻기 |
| 렌더 (Node + Chrome) | 내 PC에서 실행 | 내 PC에서 실행 (샌드박스가 Chrome 실행을 막으면 사용자에게 승인 요청) | 실행 환경에 Chrome이 없으면 아래 대체 경로 |
| 결과 위치 | 작업 폴더 `output/<상품명>/` | 같음 | 다운로드 파일로 전달 |
| 부족한 사진 생성 (4단계) | `gen_image.mjs` + API 키 | 내장 이미지 생성 (API 키 불필요) | 대화 안 이미지 생성, 안 되면 자리표시 |

**렌더를 못 할 때 (ChatGPT 등)**
1. `node $S/render.mjs projects/<slug> --html-only`를 실행한다. Node만 있으면 된다. 이것도 안 되면 page.json까지만 만든다.
2. `page.json`, `page.html`, `input/` 사진을 **zip 하나로 묶어** 다운로드로 준다.
3. 사용자에게 로컬 렌더 명령을 안내한다. 사용자 PC에 스킬을 설치하고, zip을 `projects/<slug>/`에 푼 뒤 `node <스킬폴더>/scripts/render.mjs projects/<slug>`를 실행하면 된다.
4. 렌더 PNG를 눈으로 확인하는 6단계를 못 했으면 **그 사실을 보고에 적는다.** 글줄 넘침은 렌더러 경고로만 확인되기 때문이다.

**Python**: 레퍼런스 분석(`measure.py`)은 Python 3 + Pillow만 있으면 어디서나 돈다. ChatGPT 실행 환경에서도 된다.

