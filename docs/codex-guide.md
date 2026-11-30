# Codex로 hookable 상세페이지 스킬 쓰기

설치부터 스킬 등록, 상세페이지 만들기까지 처음부터 순서대로 따라 하는 안내서입니다.
OpenAI 공식 Codex 문서(learn.chatgpt.com/codex, 2026년 11월 기준)를 바탕으로 했습니다. 화면이나 명령이 다르면 맨 아래 「공식 문서」에서 최신 내용을 확인하세요.

> **ChatGPT Plus 플랜이면 됩니다.** Plus에는 Codex(웹, CLI, IDE 확장)가 포함되어 있습니다. 상세페이지에 쓸 사진을 AI로 만드는 기능도 Plus 사용량 안에서 되므로 **API 키가 필요 없습니다.**

---

## 0. 한눈에 보기

```
① 준비물 설치 (Git · Node.js · Chrome)   ← 처음 한 번
② Codex 설치                              ← 처음 한 번
③ ChatGPT 계정으로 로그인                  ← 처음 한 번
④ hookable 스킬 받기                       ← 처음 한 번
⑤ 작업 폴더에서 codex 실행 → 상세페이지 요청  ← 매번
```

명령은 **Windows PowerShell** 기준으로 적었습니다. macOS나 Linux는 각 단계의 「macOS / Linux」를 보세요.

---

## 1. 준비물 설치 (처음 한 번)

| 프로그램 | 왜 필요한가 | 설치 | 확인 |
|---|---|---|---|
| **Git** | 스킬을 내려받을 때 | https://git-scm.com/download/win (설치 중 선택은 기본값 그대로) | `git --version` |
| **Node.js 22 이상** | 상세페이지 렌더 (`render.mjs`) | https://nodejs.org 에서 **LTS** 받기 | `node -v` (v22 이상) |
| **Chrome 또는 Edge** | 상세페이지를 PNG로 찍을 때 | Windows에는 Edge가 기본으로 있음 | — |
| Python 3 + Pillow (선택) | 다른 상세페이지를 분석할 때만 | https://python.org → 설치 후 `pip install pillow` | `python -c "import PIL"` |

설치한 뒤에는 **PowerShell 창을 새로 열어야** 명령이 잡힙니다.

PowerShell 여는 법: 시작 메뉴에서 `PowerShell`을 검색하고 **Windows PowerShell**을 클릭합니다.

---

## 2. Codex 설치 (처음 한 번)

### Windows

새 PowerShell 창에 붙여 넣고 Enter를 누릅니다 (공식 설치 명령).

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"
```

npm으로 설치해도 됩니다.

```powershell
npm install -g @openai/codex
```

### macOS / Linux

```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh
# 또는 macOS Homebrew
brew install --cask codex
```

### 확인

**새 창**을 열고 아래를 입력했을 때 버전 숫자가 나오면 성공입니다.

```powershell
codex --version
```

> `npm install -g codex`처럼 앞에 `@openai/`를 빼면 전혀 다른 프로그램이 설치됩니다. 꼭 `@openai/codex`로 입력하세요.

---

## 3. ChatGPT 계정으로 로그인 (처음 한 번)

```powershell
codex
```

처음 실행하면 로그인 방법을 고르는 화면이 나옵니다. **Sign in with ChatGPT**를 고르면 브라우저가 열립니다. Plus 계정으로 로그인하면 끝입니다.

| 상황 | 명령 |
|---|---|
| 로그인만 따로 하기 | `codex login` |
| 브라우저가 안 열리는 환경 (원격 PC 등) | `codex login --device-auth` (코드를 다른 기기 브라우저에 입력) |
| 로그인 상태 확인 | `codex login status` |
| 로그아웃 | `codex logout` |

로그인을 마쳤으면 `/exit`(또는 Ctrl+C 두 번)로 일단 나옵니다.

---

## 4. hookable 스킬 받기 (처음 한 번)

Codex는 `SKILL.md`가 들어 있는 폴더를 **스킬**로 인식합니다. 둘 중 하나를 고르세요.

### 방법 A: 내 모든 작업에서 쓰기 (추천)

```powershell
git clone https://github.com/aha8786/hookable-skill.git "$env:USERPROFILE\.agents\skills\hookable"
```

macOS / Linux:

```bash
git clone https://github.com/aha8786/hookable-skill.git ~/.agents/skills/hookable
```

### 방법 B: 이 작업 폴더에서만 쓰기

먼저 작업 폴더를 만들고 (5단계 참고) 그 안에서 실행합니다.

```powershell
git clone https://github.com/aha8786/hookable-skill.git .agents\skills\hookable
```

### 등록 확인

Codex를 실행하고 `/skills`를 입력합니다. 목록에 **hookable**이 보이면 성공입니다.

```powershell
codex
```
```
/skills
```

안 보일 때는 아래를 순서대로 확인합니다.
1. Codex를 완전히 끄고 다시 실행합니다. 스킬은 시작할 때 읽힙니다.
2. 폴더 이름이 정확히 `hookable`이고, 그 안에 `SKILL.md`가 바로 들어 있는지 확인합니다. `hookable\hookable-skill\SKILL.md`처럼 한 단계 더 들어가 있으면 안 됩니다.
3. 방법 A로 안 되면 방법 B(작업 폴더 안 `.agents\skills\hookable`)로 받아 봅니다.
4. 예전 버전 Codex는 `~/.codex/skills/`를 읽습니다. 2단계 설치 명령으로 Codex를 최신 버전으로 올리거나, 그 위치에도 받아 보세요.

---

## 5. 상세페이지 만들기 (매번)

### 5-1. 작업 폴더 준비

예시 구조:

```
C:\Users\<나>\Desktop\상세페이지작업\
  photos\도루묵\        ← 상품 사진 (jpg, png)
  ment.txt             ← 판매글·상품 설명 (있으면)
```

- 사진은 상품 정면, 디테일, 사용 장면 등 **많을수록 좋습니다** (10장 안팎).
- 판매글은 블로그 글, 카톡 공지, 메모 등 형식이 자유입니다. 가격·택배 내용이 섞여 있어도 스킬이 알아서 뺍니다.

### 5-2. Codex 실행

```powershell
cd "$env:USERPROFILE\Desktop\상세페이지작업"
codex
```

### 5-3. 권한 설정 (처음 한 번 확인)

Codex 안에서 `/permissions`를 입력합니다. **Ask for approval**(필요할 때 물어봄)을 권장합니다.

상세페이지를 PNG로 찍을 때 Codex가 Chrome/Edge를 실행하고 `node` 명령을 돌립니다. 승인을 물어보면 **허용**하세요.
처음에 Windows 샌드박스 설정을 안내하면 화면 안내대로 진행합니다.

### 5-4. 요청하기

`$hookable`로 스킬을 직접 부르는 것이 가장 확실합니다. `$`를 입력하면 스킬 목록이 뜹니다.

```
$hookable 상세페이지 만들어줘.
상품명: 동해 당일경매 생물 알도루묵
사진: photos/도루묵 폴더
판매글: ment.txt
템플릿은 하나형으로.
```

`$hookable` 없이 "상세페이지 만들어줘"라고만 해도 Codex가 설명을 보고 스킬을 고르는 경우가 많습니다.

사진을 직접 첨부하고 싶으면 실행할 때 `-i`로 넘길 수 있습니다. 쉼표로 여러 장을 넘깁니다. 다만 폴더 경로를 알려 주는 쪽이 더 편합니다.

```powershell
codex -i photos\a.jpg,photos\b.jpg "$hookable 이 사진들로 상세페이지 만들어줘. 상품명은 ○○"
```

### 5-5. 진행 중에 일어나는 일

1. **템플릿 질문**: "기본형 / 하나농수산형" 중 번호로 고릅니다. 미리 말했으면 묻지 않습니다.
2. **분석 요약**: 사진 용도, 셀링포인트 3개, 타깃, 색을 보여 줍니다. 괜찮으면 "진행해"라고 답합니다.
3. **부족한 사진**: "튀김 사진이 없습니다. 1컷 만들까요?"라고 물어봅니다.
   - "만들어줘"라고 하면 **Codex 내장 이미지 생성**(gpt-image-2)으로 만듭니다. **API 키가 필요 없고 Plus 사용량에서 차감됩니다.** 이미지 생성은 글 작업보다 사용량을 많이 쓰고 느립니다.
   - 상품이 나오는 컷은 실제 상품 사진을 참고로 넣어 모양이 바뀌지 않게 합니다.
   - "자리표시로 둬"라고 하면 회색 빗금 자리로 남기고, 나중에 사진을 넣어 다시 렌더할 수 있습니다.
4. **렌더**: Chrome 실행을 승인하면 PNG를 만들고, 섹션별로 열어 보며 넘친 글자 등을 고칩니다.
5. **완료 보고**: 결과물 위치와 바꾼 표현을 알려 줍니다.

중간 확인 없이 끝까지 가려면 처음 요청에 **"알아서 끝까지 만들어줘"**를 붙이세요.

### 5-6. 결과물

```
상세페이지작업\
  output\<상품명>\
    page.png          완성 이미지 한 장  ← 쇼핑몰에 올릴 것
    page_partNN.png   길 때 나눈 조각
    page.html         브라우저로 여는 미리보기 (사진 포함)
    sections\         섹션별 PNG
  projects\<이름>\    작업 파일 (수정할 때 씀)
```

### 5-7. 고치기

섹션 번호는 `sections` 폴더의 파일 번호와 같습니다.

```
3번 섹션 제목 더 짧게
후기 섹션 빼줘
5번 블록 아래 사진을 photos/도루묵/7.jpg 로 바꿔줘
기본형으로 바꿔서 다시 만들어줘
```

다음 날 이어서 고칠 때도 같은 작업 폴더에서 `codex`를 실행하고 "○○ 상세페이지 3번 섹션 …"처럼 요청하면 됩니다.

---

## 6. 다른 상세페이지 분석하기

Python + Pillow가 설치돼 있어야 합니다 (1단계).

```
$hookable 이 상세페이지 진단해줘 → reference/경쟁사.png
$hookable 이 상세페이지 분석해서 틀로 등록해줘 → reference/좋은예시.png
```

| 요청 | 결과 |
|---|---|
| 진단 | `output\<이름> 진단\REPORT.md`: 치명/중요/사소 문제와 잘 된 점 |
| 틀로 등록 | 새 템플릿. 다음부터 템플릿 질문에 선택지로 나옴 |

---

## 7. 업데이트

| 무엇 | 명령 |
|---|---|
| Codex (Windows) | 2단계 설치 명령을 다시 실행: `powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 \| iex"` |
| Codex (npm으로 설치했으면) | `npm install -g @openai/codex@latest` |
| Codex (Homebrew) | `brew upgrade --cask codex` |
| hookable 스킬 | `git -C "$env:USERPROFILE\.agents\skills\hookable" pull` |

업데이트한 뒤에는 Codex를 다시 실행합니다.

---

## 8. 문제 해결

| 증상 | 해결 |
|---|---|
| `codex`를 찾을 수 없다고 나옴 | 새 PowerShell 창을 엽니다. npm으로 설치했다면 `npm config get prefix` 경로가 PATH에 있는지 확인합니다 |
| 스크립트 실행이 막혔다는 오류 (ExecutionPolicy) | 2단계 명령을 그대로 복사했는지 확인합니다 (`-ExecutionPolicy ByPass` 포함) |
| `/skills`에 hookable이 없음 | 4단계 「등록 확인」을 순서대로 봅니다 |
| `Chrome/Edge 를 찾지 못했습니다` | Chrome을 설치하거나, `$env:CHROME_PATH="C:\경로\chrome.exe"`를 지정한 뒤 다시 요청합니다 |
| `WebSocket is not defined` 또는 `zlib.crc32` 오류 | Node.js를 22 이상으로 업데이트합니다 (`node -v`로 확인) |
| 렌더 단계에서 계속 멈춤 | `/permissions`에서 명령 실행 승인이 막혀 있는지 확인합니다. 승인을 물으면 허용합니다 |
| 사진 생성이 안 됨 | Codex를 최신으로 업데이트합니다. 그래도 안 되면 "그 컷은 자리표시로 둬"라고 하고 나중에 직접 사진을 넣습니다 |
| 사용량 한도에 걸림 | 이미지 생성이 사용량을 많이 씁니다. 사진 생성 컷 수를 줄이거나 시간이 지난 뒤 다시 합니다 |
| 글꼴이 이상하게 나옴 | 인터넷 연결을 확인합니다 (Pretendard와 Paperlogy 글꼴을 인터넷에서 받아 옵니다) |

---

## 공식 문서

- Codex CLI 설치·사용: https://learn.chatgpt.com/docs/codex/cli
- 로그인 방법: https://learn.chatgpt.com/codex/auth
- 플랜별 포함 여부: https://learn.chatgpt.com/codex/pricing
- Windows 샌드박스: https://learn.chatgpt.com/codex/windows
- 권한 모드: https://learn.chatgpt.com/codex/permission-modes
- 이미지 첨부: https://learn.chatgpt.com/codex/image-inputs
- 이미지 생성: https://learn.chatgpt.com/codex/image-generation
- 스킬: https://learn.chatgpt.com/docs/build-skills
