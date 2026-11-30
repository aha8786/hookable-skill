# AGENTS.md — hookable 상세페이지 스킬

Codex, Cursor, Windsurf 등 `AGENTS.md`를 읽는 에이전트를 위한 안내다.
스킬 폴더(`.agents/skills/`, `.claude/skills/`)를 지원하는 에이전트는 `SKILL.md`를 바로 읽으므로 이 파일이 필요 없다.

## 언제 쓰나

사용자 요청에 아래 말이 들어 있으면 이 폴더의 **`SKILL.md`를 읽고 그대로 따른다.**

```
상세페이지 · 상세 이미지 · 제품 상세 · 스마트스토어 상세 · detail page
상세페이지 분석 · 틀로 등록 · 상세페이지 진단 · /hookable
```

## 꼭 지킬 것

- `SKILL.md`의 「다른 에이전트에서 실행할 때」 표를 먼저 읽는다. 스크립트 경로(`$S`), 질문 방식, 렌더 대체 경로가 적혀 있다.
- **고정 규칙**: 가격·옵션·택배/배송 정보는 상세페이지에 넣지 않는다.
- 근거(facts) 밖의 수치나 효능은 쓰지 않는다. 광고 규정 체크리스트(`reference/planning.md`)로 검사한다.
- 렌더한 PNG를 직접 열어 보고 확인한다. 확인하지 못했으면 그 사실을 보고에 적는다.

Codex 설치부터 사용까지는 [docs/codex-guide.md](docs/codex-guide.md)를 본다.

## 프로젝트에 연결하기

이 저장소를 프로젝트 안 `.hookable/`처럼 일반 폴더로 받았다면, 프로젝트 루트 `AGENTS.md`에 한 줄을 추가한다.

```markdown
상세페이지 작업은 `.hookable/AGENTS.md` 와 `.hookable/SKILL.md` 를 따른다. 스크립트 폴더($S)는 `.hookable/scripts` 다.
```
