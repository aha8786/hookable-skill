# hookable-skill

상품명과 사진만 주면 **한국 쇼핑몰용 상세페이지(860px)** 를 기획 → 카피 → 디자인 → PNG 까지 만들어 주는 **Claude Code 스킬**입니다.

- AI 상세페이지 서비스의 생성 흐름(사진 분석 → 섹션 기획 → 카피 → 규정 검사 → 렌더)을 Claude Code 안에서 재현합니다. 분석·기획·카피는 Claude 가 직접 하고, 렌더는 내 PC 의 Chrome/Edge 가 합니다.
- **템플릿을 고를 수 있습니다.** 기본형(섹션형)과 하나농수산형(다크 히어로 블록형)이 들어 있고, 다른 상세페이지를 분석해 **새 틀로 등록**할 수 있습니다.
- 식품·화장품·건강기능식품 **광고 규정 검사**를 거칩니다. 근거 없는 수치나 효능은 쓰지 않습니다.
- 외부 npm 패키지가 필요 없습니다.

> Hookable(studio.hookable.ai)과는 관계없는 비공식 개인 프로젝트입니다.

---

## 1. 준비물

| 필요한 것 | 용도 | 확인 방법 |
|---|---|---|
| [Claude Code](https://claude.com/claude-code) | 스킬 실행 | `claude --version` |
| **Node.js 22 이상** | 렌더 (`render.mjs`) | `node -v` |
| **Chrome 또는 Edge** | 헤드리스 렌더 | 기본 설치 경로면 자동으로 찾음. 다른 곳이면 `CHROME_PATH` 환경변수 |
| Python 3 + Pillow (선택) | 레퍼런스 분석 (`measure.py`) | `python -c "import PIL"` → 없으면 `pip install pillow` |
| OpenAI API 키 (선택) | 부족한 사진 컷 생성 (`gen_image.mjs`) | 없어도 됨. 자리표시로 남김 |

Windows · macOS · Linux 모두 됩니다.

---

## 2. 설치

### 방법 A — 모든 프로젝트에서 쓰기 (개인 스킬)

```bash
# macOS / Linux
git clone https://github.com/aha8786/hookable-skill.git ~/.claude/skills/hookable

# Windows (PowerShell)
git clone https://github.com/aha8786/hookable-skill.git "$env:USERPROFILE\.claude\skills\hookable"
```

### 방법 B — 특정 작업 폴더에서만 쓰기 (프로젝트 스킬)

작업할 폴더(예: `상세페이지작업/`) 안에서:

```bash
git clone https://github.com/aha8786/hookable-skill.git .claude/skills/hookable
```

> 폴더 이름은 반드시 `hookable` 이어야 합니다 (`SKILL.md` 의 name 과 같아야 인식됨).

### 업데이트

```bash
cd ~/.claude/skills/hookable   # 또는 .claude/skills/hookable
git pull
```

### (선택) 사진 생성용 API 키

작업 폴더 맨 위에 `.env` 파일을 만들고 넣습니다. 이 파일은 절대 git 에 올리지 마세요.

```
OPENAI_API_KEY=sk-...
# OPENAI_IMAGE_MODEL=gpt-image-2
```

---

## 3. 사용법

작업 폴더에서 `claude` 를 실행한 뒤 말로 요청합니다.

### 상세페이지 만들기

```
/hookable
```
또는
```
상세페이지 만들어줘. 상품명은 "동해 생물 알도루묵", 사진은 photos/도루묵 폴더, 판매글은 ment.txt
```

진행 순서:

1. **입력** — 상품명·사진은 필수. 카테고리·특징·리뷰·레퍼런스는 있으면 좋고, 없으면 사진에서 추론합니다. **템플릿을 고르라는 질문**이 한 번 나옵니다 ("하나형으로" 처럼 미리 말하면 생략).
2. **분석** — 모든 사진을 보고 용도를 분류하고, 근거 있는 사실(facts)만 뽑습니다.
3. **기획** — 섹션 순서와 사진 배정.
4. **사진 생성** (선택) — 부족한 컷이 있으면 목록과 개수를 보여 주고 동의를 받은 뒤 생성합니다 (유료 API).
5. **카피 + 규정 검사** — 걸리는 표현은 고치고 마지막에 알려 줍니다.
6. **렌더** — 섹션별 PNG 를 직접 열어 보고 글 넘침·잘림을 고칩니다.
7. **전달**

"알아서 만들어줘" 라고 하면 중간 확인 없이 끝까지 갑니다.

### 결과물

```
output/<상품명>/
  page.png          완성 이미지 한 장
  page_partNN.png   업로드용 분할본 (길 때만)
  page.html         사진이 들어간 단독 HTML (이 파일 하나로 열림)
  sections/         섹션(블록)별 PNG

projects/<slug>/    작업 파일 (brief.json · analysis.json · page.json · input/ 사진 사본)
```

### 수정하기

섹션 번호는 `sections/` 파일 번호와 같습니다.

```
3번 섹션 더 감성적으로 바꿔줘
후기 섹션 빼줘
5번 블록 아래 사진을 p04 로 바꿔줘
하나형으로 바꿔서 다시 만들어줘
```

### 상세페이지에 넣지 않는 것 (기본 규칙)

가격·할인·특가, 옵션·구성 선택, 택배·배송·포장·교환반품 안내는 **넣지 않습니다.** 쇼핑몰 상품 등록 화면에서 따로 관리하는 정보이기 때문입니다. 바꾸려면 `SKILL.md` 의 「고정 규칙」을 고치세요.

---

## 4. 템플릿

| id | 이름 | 특징 | 잘 맞는 상품 |
|---|---|---|---|
| `hookable` | 기본형 | 사진에서 뽑은 팔레트 · 깔끔한 섹션 10~25개 (hero, hook, features, point, howto, review, faq, spec, cta …) | 대부분 |
| `hana` | 하나농수산형 | 다크 히어로 → 크림 정보 구간 · 차콜/크림 3색 · Paperlogy 폰트 · 사진 비중 큼. hook → opener → point → howto → review → package → closing | 수산물 · 신선식품 |

목록은 `reference/templates/_index.md` 에 있고, 레퍼런스를 분석해 등록하면 늘어납니다.

---

## 5. 레퍼런스 상세페이지 분석

다른 상세페이지 이미지를 주고 요청합니다.

| 요청 예 | 결과 |
|---|---|
| "이 상세페이지 분석해서 **틀로 등록**해줘" | 새 템플릿 (`scripts/templates/<id>.mjs` + 작성법 문서). 이후 템플릿 선택지에 나옴 |
| "이 페이지 **진단**해줘" | `output/<이름> 진단/REPORT.md` — 치명/중요/사소 문제 + 잘 된 점 |
| "이 블록처럼 만들어서 **끼워줘**" | 지금 템플릿에 블록 하나 추가 |

치수는 눈대중이 아니라 픽셀 측정으로 뽑습니다. 레퍼런스의 카피·사진·로고는 가져오지 않고 배치·비율·수치만 가져옵니다.

`measure.py` 를 직접 써도 됩니다:

```bash
python scripts/measure.py page.png --segment --sheet sheet.jpg      # 블록 경계 후보를 그린 축소 시트
python scripts/measure.py page.png --split refs/ --cuts 1410,2260   # 고른 위치로 자르기 → refs/ref-NN.png
python scripts/measure.py refs/ref-01.png --target-width 860        # 글자 높이·위치·여백·폰트 판별
python scripts/measure.py refs/ref-01.png --colors                  # 색 분포
```

---

## 6. 렌더러 직접 쓰기

Claude 없이 `page.json` 만 고쳐서 다시 뽑을 때:

```bash
node scripts/render.mjs projects/<slug>              # PNG + HTML, output/ 로 복사
node scripts/render.mjs projects/<slug> --scale 2    # 2배 해상도
node scripts/render.mjs projects/<slug> --html-only  # HTML 만
```

렌더러는 `글줄 넘침:` · `규격 경고:` · `이미지 자리표시:` 를 출력합니다.
`page.json` 스키마는 `reference/sections.md`(기본형), `reference/templates/hana.md`(하나형) 에 있습니다.

---

## 7. 폴더 구조

```
SKILL.md                      스킬 본체 (Claude 가 읽는 작업 지침)
reference/
  sections.md                 기본형 page.json 스키마
  planning.md                 기획 흐름 · 카피 규칙 · 광고 규정 체크리스트
  analyze.md                  레퍼런스 분석 (틀 등록 / 진단 / 블록 추가)
  templates/
    _index.md                 템플릿 카탈로그
    hana.md                   하나농수산형 작성법 · 식품 광고 규정
    hana-analysis.md          하나농수산형 레퍼런스 측정 기록
scripts/
  render.mjs                  page.json → HTML → PNG (Chrome DevTools Protocol, 의존성 없음)
  templates/hana.mjs          하나농수산형 템플릿
  gen_image.mjs               OpenAI 이미지 생성 (부족한 컷)
  measure.py                  레퍼런스 픽셀 측정 · 블록 자르기
```

---

## 8. 문제 해결

| 증상 | 해결 |
|---|---|
| `Chrome/Edge 를 찾지 못했습니다` | `CHROME_PATH` 환경변수에 chrome.exe(또는 msedge.exe) 경로 지정 |
| `WebSocket is not defined` / `zlib.crc32` 오류 | Node.js 22 이상으로 업데이트 |
| `OPENAI_API_KEY 가 없습니다` | 작업 폴더 `.env` 에 키 추가. 없으면 그 컷은 자리표시로 남고 나머지는 계속 진행 |
| `pillow 가 필요하다` | `pip install pillow` |
| 글꼴이 다르게 보임 | 인터넷 연결 확인 (Pretendard · Paperlogy 를 CDN 에서 받음. 설치돼 있으면 로컬 우선) |
| 스킬이 안 잡힘 | 폴더가 `.claude/skills/hookable/SKILL.md` 위치인지 확인 후 Claude Code 재시작 |

---

## 출처 · 라이선스

- 하나농수산형 템플릿과 레퍼런스 분석 방법은 detail_page_hana (MIT, 비공개 저장소) 를 옮겨 와 확장한 것입니다.
- MIT License — `LICENSE` 참고.
