# page.json 스키마

```json
{
  "meta": { "productName": "상품명" },
  "theme": {
    "primary": "#2f6b4f", "secondary": "#5c9a7b", "accent": "#f2c14e",
    "bg": "#ffffff", "soft": "#f1f6f2", "dark": "#14251c", "text": "#16181d", "muted": "#5b6170",
    "onPrimary": "#ffffff", "radius": 18,
    "fontHeading": "sans|serif|display|round", "fontBody": "sans",
    "style": "clean"
  },
  "customCss": "(선택) .t-hero .hero-title{font-size:72px}",
  "sections": [ { "type": "hero", "...": "..." } ]
}
```

- `theme.style: "clean"`(기본으로 쓴다): 사진을 가장자리까지 크게 깔고, 제목·본문을 키우고, 뱃지·말풍선 장식을 줄인 깔끔하고 시원한 레이아웃이다. 이때 `fontHeading`은 `sans`, hook은 기본 dark 배경, 나머지는 base/soft를 번갈아 쓰고 primary는 한 번만 쓴다.
- 폭은 860px로 고정이다. 이미지 경로는 프로젝트 폴더 기준 상대경로(`input/…`)로 쓴다.
- `image` 값은 `"input/a.jpg"` 문자열 또는 `{ "src", "ratio": "4/5", "fit": "cover|contain", "position": "50% 30%", "caption", "hint" }` 객체다.
- 사진이 없으면 `"imageHint": "착용 모습"`만 넣는다. 렌더 결과에 자리표시 박스가 생긴다.
- 모든 섹션 공통: `id`, `bg` (`base` | `soft` | `primary` | `secondary` | `dark` | `#hex` | `linear-gradient(...)`, hex나 gradient가 어두우면 `"dark": true`도 넣음), `align` (`center` 기본 | `left`).
- 텍스트 마크업: `**강조**`, `==형광펜==`, `\n` 줄바꿈.

## 섹션 타입

| type | 용도 | 필드 | 기본 bg |
|---|---|---|---|
| `hero` | 첫 화면, 후킹 | `badges[]`, `eyebrow`, `title`, `subtitle`, `image`(4/5) | soft |
| `hook` | 공감, 고민 제기 | `eyebrow`, `title`, `subtitle`, `items[]`(말풍선), `image`, `closing` | dark |
| `intro` | 브랜드·솔루션 소개 | `eyebrow`, `title`, `subtitle`, `body`, `image`(1/1) | base |
| `point` | 셀링포인트 1개 | `number`("POINT 01"), `eyebrow`, `title`, `body`, `image`, `imagePosition`(`bottom`·`top`), `caption` | base |
| `features` | 특징 요약 그리드 | `title`, `items[{icon(이모지)\|image, title, body}]`, `columns` | base |
| `detail` | 디테일·클로즈업 | `title`, `body`, `images[]`(1~4장, 각각 caption 가능) | base |
| `comparison` | 타사·일반 제품 비교 | `title`, `columns[2]`, `rows[{label, a, b}]` | base |
| `options` | (고정 규칙상 사용 안 함) 옵션·색상 | `title`, `items[{image, name, desc}]`, `columns` | base |
| `howto` | 사용법 | `title`, `steps[{image?, title, body}]` | base |
| `review` | 후기 | `title`, `rating`, `ratingNote`, `items[{text, author, stars, title}]`, `disclaimer` | soft |
| `stats` | 숫자 강조 | `title`, `items[{value, label}]`, `caption` | primary |
| `spec` | 상품 정보 고시 | `title`, `image?`, `rows[{label, value}]` | base |
| `faq` | 자주 묻는 질문 | `title`, `items[{q, a}]` | soft |
| `notice` | 사용·보관 주의사항 (배송·교환 안내는 넣지 않음) | `title`, `items[]` | base |
| `banner` | 전환용 큰 문구 | `eyebrow`, `title`, `subtitle` | primary |
| `image` | 풀블리드 사진 | `image`, `caption` | (여백 없음) |
| `cta` | 마무리 구매 유도 | `image?`, `eyebrow`, `title`, `subtitle`, `button` | dark |

## 레이아웃 팁

- 한 섹션의 높이는 600~1600px 정도가 적당하다. 섹션 하나에 메시지는 하나만 담는다.
- `point` 섹션을 연속으로 쓸 때는 `bg`를 base와 soft로 번갈아 주고, `imagePosition`도 top과 bottom을 섞는다.
- 레퍼런스의 특정 레이아웃을 따라 해야 하면 `customCss`로 해당 섹션만 조정한다 (`[data-id="s05"] …`).
- 템플릿에 없는 표현이 꼭 필요하면 `customCss`로 해결한다. 그래도 안 되면 scripts/render.mjs의 `T` 객체에 템플릿을 추가한다.
