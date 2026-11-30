// 하나농수산형 템플릿 (detail_page_hana 의 hana-nongsusan 프리셋을 page.json 으로 렌더)
//   원본: https://github.com/aha8786/detail_page_hana  presets/hana-nongsusan
//   원본은 블록마다 HTML 을 손으로 고쳐 y 좌표를 계산했다. 여기서는 PRESET.md 의 실측 수치를
//   상수로 두고, 줄 수·사진 비율에 따라 y 좌표와 블록 높이를 자동으로 계산한다.
//
// 설계 단위는 원본 실측 그대로 610px(BASE)이다. 출력은 기본형과 같은 860px(WIDTH)로,
// 블록 안쪽을 CSS zoom(860/610 ≈ 1.41)으로 키워 비율을 그대로 유지한 채 크게 만든다.
// 절대배치 블록(hook·opener·point·package·image)은 높이가 계산되고,
// 기본형에서 옮겨 온 흐름 블록(howto·review·faq·detail·closing)은 내용만큼 늘어난다.

export const BASE = 610;
export const WIDTH = 860;
export const K = WIDTH / BASE;
export const DEFAULT_SCALE = 1;
export const MAX_BLOCK_H = 3000;   // 610 단위 기준 (출력 약 4230px)

const PAD = 48;               // 좌우 여백 (콘텐츠 폭 514)
const CONTENT_W = BASE - PAD * 2;

// ---------------------------------------------------------------- helpers
const lines = (v) => {
  if (v == null || v === '') return [];
  return (Array.isArray(v) ? v : String(v).split('\n')).map((s) => String(s));
};

// ==형광펜== 구간을 mark, 나머지를 span 으로
function segs(line, esc) {
  const out = [];
  const re = /==(.+?)==/g;
  let last = 0, m;
  while ((m = re.exec(line))) {
    if (m.index > last) out.push(`<span>${esc(line.slice(last, m.index))}</span>`);
    out.push(`<mark>${esc(m[1])}</mark>`);
    last = re.lastIndex;
  }
  if (last < line.length) out.push(`<span>${esc(line.slice(last))}</span>`);
  return out.join('').replace(/<span> /g, '<span>&nbsp;').replace(/ <\/span>/g, '&nbsp;</span>');
}

// 강조 마크업 제거 (제목류는 강조 없이 크기로만 말한다)
const plain = (s) => String(s).replace(/\*\*(.+?)\*\*/g, '$1').replace(/==(.+?)==/g, '$1');

const px = (n) => `${Math.round(n * 10) / 10}px`;

// 선 아이콘 (72×50, stroke) — hook 배지용
const ICONS = {
  pin: '<path d="M36 6c-7.2 0-13 5.6-13 12.6 0 9.4 13 22.4 13 22.4s13-13 13-22.4C49 11.6 43.2 6 36 6z"/><circle cx="36" cy="18.4" r="4.6"/><path d="M18 44h36"/>',
  pot: '<path d="M28 10c2.6-2.6 2.6-5.4 0-8M36 10c2.6-2.6 2.6-5.4 0-8M44 10c2.6-2.6 2.6-5.4 0-8"/><path d="M18 19h36v11a13 13 0 0 1-13 13h-10a13 13 0 0 1-13-13V19z"/><path d="M54 22h5a4 4 0 0 1 0 8h-5M18 22h-5a4 4 0 0 0 0 8h5"/>',
  bag: '<path d="M24 13h24l3 30H21l3-30z"/><path d="M24 13l2-6h20l2 6"/><path d="M31 24h10"/>',
  fish: '<path d="M14 25c7-9 17-13 27-13 9 0 16 5 20 13-4 8-11 13-20 13-10 0-20-4-27-13z"/><path d="M14 25L5 16v18z"/><circle cx="49" cy="22" r="2.2"/>',
  wave: '<path d="M6 19c5-5 10-5 15 0s10 5 15 0 10-5 15 0 10 5 15 0"/><path d="M6 32c5-5 10-5 15 0s10 5 15 0 10-5 15 0 10 5 15 0"/>',
  calendar: '<rect x="18" y="9" width="36" height="34" rx="4"/><path d="M18 19h36M27 5v8M45 5v8"/><path d="M29 30l5 5 9-9"/>',
  check: '<circle cx="36" cy="25" r="18"/><path d="M27 25l6 6 12-12"/>',
  egg: '<path d="M36 6c-8 0-15 13-15 23a15 15 0 0 0 30 0C51 19 44 6 36 6z"/><path d="M30 30a6 6 0 0 0 6 6"/>',
  fire: '<path d="M36 45c-9 0-15-6-15-14 0-9 8-13 8-22 6 4 9 9 9 14 3-2 4-5 4-8 5 4 9 10 9 16 0 8-6 14-15 14z"/>',
  snow: '<path d="M36 5v40M19 15l34 20M53 15L19 35"/>',
  leaf: '<path d="M16 43C16 22 30 8 56 8c0 26-14 36-34 36"/><path d="M16 43L40 20"/>',
  ship: '<path d="M10 32h52l-7 11H17z"/><path d="M20 32V20h24l8 12"/><path d="M30 20v-9h8v9"/>',
  cutlery: '<path d="M24 6v14a5 5 0 0 0 10 0V6M29 6v38M46 6c-5 4-6 12-6 18h6v20"/>',
  hand: '<path d="M22 44V24a4 4 0 0 1 8 0v-12a4 4 0 0 1 8 0v12-14a4 4 0 0 1 8 0v18-8a4 4 0 0 1 8 0v12c0 9-6 16-15 16h-2c-8 0-15-6-15-14z"/>',
};
export const ICON_NAMES = Object.keys(ICONS);

// ---------------------------------------------------------------- css
function css(theme = {}) {
  const dark = theme.dark || '#292929';
  const light = theme.light || '#F5F0E6';
  const muted = theme.muted || '#8C867C';
  // 다크 색을 rgba 로 쓰는 페이드용
  const hex = dark.replace('#', '');
  const [r, g, b] = hex.length === 6 ? [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) : [41, 41, 41];
  const da = (a) => `rgba(${r},${g},${b},${a})`;
  return `
@font-face{font-family:'Paperlogy-9Black';src:local('Paperlogy-9Black'),local('Paperlogy 9 Black'),url('https://cdn.jsdelivr.net/gh/projectnoonnu/2408-3@1.0/Paperlogy-9Black.woff2') format('woff2')}
@font-face{font-family:'Paperlogy-7Bold';src:local('Paperlogy-7Bold'),local('Paperlogy 7 Bold'),url('https://cdn.jsdelivr.net/gh/projectnoonnu/2408-3@1.0/Paperlogy-7Bold.woff2') format('woff2')}
@font-face{font-family:'Paperlogy-6SemiBold';src:local('Paperlogy-6SemiBold'),local('Paperlogy 6 SemiBold'),url('https://cdn.jsdelivr.net/gh/projectnoonnu/2408-3@1.0/Paperlogy-6SemiBold.woff2') format('woff2')}
@font-face{font-family:'Paperlogy-5Medium';src:local('Paperlogy-5Medium'),local('Paperlogy 5 Medium'),url('https://cdn.jsdelivr.net/gh/projectnoonnu/2408-3@1.0/Paperlogy-5Medium.woff2') format('woff2')}
:root{--charcoal:${dark};--cream:${light};--warmgray:${muted};--overlay:rgba(0,0,0,.55);--pad:${PAD}px}
*{margin:0;padding:0;box-sizing:border-box}
html,body{background:#d9dbe0}
body{-webkit-font-smoothing:antialiased;font-family:'Paperlogy-6SemiBold','Pretendard','Malgun Gothic',sans-serif}
.page{width:${WIDTH}px;margin:0 auto}
.sec{position:relative;width:${WIDTH}px;overflow:hidden}
.in{position:relative;width:${BASE}px;zoom:${K}}
.t{position:absolute;white-space:nowrap;line-height:1}
.c{left:0;width:${BASE}px;text-align:center}
.l{left:var(--pad)}
.h1{font-family:'Paperlogy-9Black',sans-serif}
.bd{font-family:'Paperlogy-7Bold',sans-serif}
.sb{font-family:'Paperlogy-6SemiBold',sans-serif}
.md{font-family:'Paperlogy-5Medium',sans-serif}
img.ph,.ph.ph-box{position:absolute;left:0;width:${BASE}px;object-fit:cover;display:block}
.ph-box{display:flex!important;align-items:center;justify-content:center;background:repeating-linear-gradient(45deg,#e4e1da 0 16px,#d9d5cc 16px 32px);color:#7b766c;font:600 20px/1 'Pretendard','Malgun Gothic',sans-serif}
.ph-box span{background:rgba(255,255,255,.85);padding:8px 16px;border-radius:999px}

/* hook */
.b-hook{height:1000px;background:var(--charcoal)}
.b-hook .fade{position:absolute;left:0;width:${BASE}px;height:200px;background:linear-gradient(180deg,${da(1)} 0%,${da(.88)} 28%,${da(.55)} 55%,${da(.22)} 78%,${da(0)} 100%)}
.b-hook .vig{position:absolute;left:0;width:${BASE}px;pointer-events:none;background:radial-gradient(120% 78% at 50% 62%,${da(0)} 42%,${da(.38)} 100%)}
.b-hook .sub{font-size:19px;color:var(--cream);letter-spacing:-.01em}
.b-hook .hd{font-size:84px;color:var(--cream);letter-spacing:-.03em;text-shadow:0 4px 14px rgba(0,0,0,.45)}
.b-hook .bg{position:absolute;top:460px;width:137px;height:137px;border-radius:50%;
  background:linear-gradient(180deg,#FFFDF7 0%,var(--cream) 42%,color-mix(in srgb,var(--cream) 82%,#7a6a4c) 100%);
  border:1px solid rgba(255,255,255,.55);
  box-shadow:0 14px 26px rgba(0,0,0,.50),0 4px 8px rgba(0,0,0,.34),inset 0 3px 4px rgba(255,255,255,.98),inset 0 -5px 9px rgba(120,104,76,.30),inset 0 0 0 1px rgba(255,255,255,.35)}
.b-hook .ic{position:absolute;top:33px;left:32.5px;width:72px;height:50px}
.b-hook .lb{position:absolute;top:95.8px;left:0;width:137px;text-align:center;font-size:17px;line-height:1;color:var(--charcoal);letter-spacing:-.02em;white-space:nowrap}

/* opener */
.b-opener{height:603px;background:var(--charcoal)}
.b-opener .ph{top:0;height:603px;filter:blur(1.2px);transform:scale(1.06)}
.b-opener .ov{position:absolute;inset:0;background:var(--overlay)}
.b-opener .eb{top:151px;font-size:32px;font-style:italic;letter-spacing:.03em;color:color-mix(in srgb,var(--cream) 60%,transparent)}
.b-opener .ln{font-size:72px;color:var(--cream);letter-spacing:-.025em}
.b-opener .bar{position:absolute;left:0;top:281px;width:${BASE}px;height:91px;text-align:center}
.b-opener .bar span{display:inline-block;height:91px;padding:6px 17px 0;background:var(--cream);font-family:'Paperlogy-9Black',sans-serif;font-size:72px;line-height:1;color:var(--charcoal);letter-spacing:-.025em;white-space:nowrap}

/* point */
.b-point{background:var(--cream)}
.b-point .pill{position:absolute;left:${PAD}px;top:48px;min-width:106px;height:36px;padding:0 16px;border-radius:18px;background:var(--charcoal);color:var(--cream);font-family:'Paperlogy-7Bold',sans-serif;font-size:19px;line-height:36px;text-align:center;letter-spacing:.01em;white-space:nowrap}
.b-point .hd{font-size:55px;color:var(--charcoal);letter-spacing:-.02em}
.bl{position:absolute;left:${PAD}px;height:30px;white-space:nowrap}
.bl span,.bl mark{display:inline-block;height:30px;line-height:30px;vertical-align:top;font-family:'Paperlogy-6SemiBold',sans-serif;font-size:26px;letter-spacing:-.01em}
.bl span{color:var(--charcoal)}
.bl mark{background:var(--charcoal);color:var(--cream);padding:0 5px}
.b-point .ph2.contain{object-fit:contain;background:var(--cream)}

/* package (마무리 안내) */
.b-package{background:var(--cream)}
.b-package .eb{font-size:38px;color:var(--warmgray);letter-spacing:-.02em}
.b-package .ti{font-size:56px;color:var(--charcoal);letter-spacing:-.02em}
.b-package .inset{position:absolute;left:137px;width:336px;height:220px;object-fit:cover;border-radius:6px;border:1px solid color-mix(in srgb,var(--charcoal) 10%,transparent);box-shadow:0 8px 20px rgba(60,50,35,.18)}
.b-package .bt{left:0;width:${BASE}px;text-align:center;height:25px;line-height:25px;font-size:23px;letter-spacing:-.01em}
.b-package .pr{color:var(--charcoal)}
.b-package .nt{color:var(--warmgray)}

/* image */
.b-image{background:var(--charcoal)}
.b-image img{display:block;width:${BASE}px}

/* ---- 기본형에서 옮겨 온 흐름 블록 (610 단위, zoom 으로 확대) ---- */
.fl .in{padding:90px 0 96px;word-break:keep-all}
.ln{display:block;white-space:nowrap}
.fl .pill{position:static;display:inline-block;margin:0 0 20px var(--pad);min-width:106px;height:36px;padding:0 16px;border-radius:18px;background:var(--charcoal);color:var(--cream);font-family:'Paperlogy-7Bold',sans-serif;font-size:19px;line-height:36px;text-align:center;letter-spacing:.01em}
.fl .fh{padding:0 var(--pad);font-family:'Paperlogy-9Black',sans-serif;font-size:55px;line-height:64px;letter-spacing:-.02em;color:var(--charcoal)}
.fl .fs{padding:0 var(--pad);margin-top:18px;font-family:'Paperlogy-6SemiBold',sans-serif;font-size:24px;line-height:34px;color:var(--warmgray)}
.fl.ctr .in{text-align:center}.fl.ctr .pill{margin-left:0}
.fl mark{background:var(--charcoal);color:var(--cream);padding:0 5px}
.fl.dk{background:var(--charcoal)}
.fl.dk .fh{color:var(--cream)}.fl.dk .pill{background:var(--cream);color:var(--charcoal)}
.fl.dk mark{background:var(--cream);color:var(--charcoal)}
.fl.lt{background:var(--cream)}
.fl .full{display:block;width:${BASE}px;object-fit:cover}
.fl .ph-box{position:relative;width:${BASE}px}
/* howto */
.hw{margin-top:48px;display:flex;flex-direction:column;gap:56px}
.hw .st-t{padding:0 var(--pad);display:flex;align-items:baseline;gap:14px;font-family:'Paperlogy-9Black',sans-serif;font-size:36px;line-height:46px;color:var(--charcoal);letter-spacing:-.02em}
.hw .st-n{font-family:'Paperlogy-7Bold',sans-serif;font-size:19px;color:var(--warmgray);letter-spacing:.04em;flex:none}
.hw .st-b{padding:0 var(--pad);margin-top:12px;font-family:'Paperlogy-6SemiBold',sans-serif;font-size:24px;line-height:34px;color:var(--charcoal)}
.hw .full,.hw .ph-box{margin-top:24px}
.hw .row2{display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:0 var(--pad)}
.hw .row2 .st-t,.hw .row2 .st-b{padding:0}
.hw .row2>div{background:color-mix(in srgb,var(--charcoal) 6%,var(--cream));padding:26px 24px}
.hw .row2 .st-t{font-size:30px;line-height:38px;flex-direction:column;gap:6px}
.hw .row2 .st-b{font-size:21px;line-height:30px}
/* review */
.rvs{margin-top:44px;padding:0 var(--pad);display:flex;flex-direction:column;gap:18px}
.rv{background:var(--cream);color:var(--charcoal);padding:28px 30px;text-align:left}
.rv .stars{font-size:20px;letter-spacing:3px;color:var(--charcoal)}
.rv p{margin-top:12px;font-family:'Paperlogy-6SemiBold',sans-serif;font-size:24px;line-height:35px}
.rv .au{margin-top:12px;font-family:'Paperlogy-5Medium',sans-serif;font-size:18px;color:var(--warmgray)}
.fl.dk .disc{color:color-mix(in srgb,var(--cream) 55%,transparent)}
.disc{margin-top:26px;padding:0 var(--pad);font-family:'Paperlogy-5Medium',sans-serif;font-size:18px;line-height:27px;color:var(--warmgray)}
/* faq */
.fq{margin:44px var(--pad) 0;border-top:3px solid var(--charcoal)}
.fq .qa{padding:28px 0;border-bottom:1px solid color-mix(in srgb,var(--charcoal) 16%,transparent);text-align:left}
.fq .q{display:flex;gap:14px;font-family:'Paperlogy-7Bold',sans-serif;font-size:27px;line-height:38px;color:var(--charcoal)}
.fq .a{display:flex;gap:14px;margin-top:12px;font-family:'Paperlogy-6SemiBold',sans-serif;font-size:23px;line-height:34px;color:color-mix(in srgb,var(--charcoal) 78%,var(--cream))}
.fq b{flex:none;width:30px;font-family:'Paperlogy-9Black',sans-serif}
.fq .a b{color:var(--warmgray)}
/* detail */
.gl{margin-top:44px;display:grid;grid-template-columns:1fr 1fr;gap:4px}
.gl.n1{grid-template-columns:1fr}
.gl figure{margin:0}
.gl img,.gl .ph-box{display:block;width:100%;aspect-ratio:1/1;object-fit:cover}
.gl.n1 img{aspect-ratio:auto}
.gl figcaption{padding:12px 6px 0;font-family:'Paperlogy-6SemiBold',sans-serif;font-size:19px;line-height:26px;color:var(--warmgray);text-align:center}
/* closing */
.b-closing .ttl{padding:0 var(--pad);font-family:'Paperlogy-9Black',sans-serif;font-size:63px;line-height:84px;letter-spacing:-.025em;color:var(--cream)}
.b-closing .eb2{font-family:'Paperlogy-7Bold',sans-serif;font-size:22px;letter-spacing:.06em;color:color-mix(in srgb,var(--cream) 60%,transparent);margin-bottom:22px}
.b-closing .sb2{margin-top:26px;font-family:'Paperlogy-6SemiBold',sans-serif;font-size:24px;line-height:34px;color:color-mix(in srgb,var(--cream) 80%,transparent)}
.b-closing .full{margin:-90px 0 80px}
`;
}

// ---------------------------------------------------------------- blocks
// 각 블록 함수는 { h, html } 를 돌려준다. h = 블록 높이(px)
function build(ctx) {
  const { esc, photo, natRatio, warn } = ctx;

  // 사진: <img> 또는 자리표시 박스. pos = object-position
  const pic = (v, { cls = 'ph', top, h, hint, extra = '' }) => {
    const r = photo(v, hint);
    const style = `top:${px(top)};height:${px(h)};${r.position ? `object-position:${r.position};` : ''}${extra}`;
    if (!r.url) return `<div class="${cls} ph-box" style="${style}"><span>${esc(r.label)}</span></div>`;
    return `<img class="${cls}" src="${esc(r.url)}" style="${style}" alt="">`;
  };

  // 흐름 블록용 글: ==형광펜==, \n 줄바꿈
  const rt = (v) => esc(v ?? '').replace(/==(.+?)==/g, '<mark>$1</mark>').replace(/\*\*(.+?)\*\*/g, '$1').replace(/\n/g, '<br>');
  // 흐름 블록 글줄: 줄을 직접 끊는다(하나형 규칙). 한 줄씩 nowrap, 허용 폭(610 단위)을 넘으면 렌더러가 경고
  const rl = (v, maxw) => lines(v).map((t) => `<span class="ln" data-maxw="${maxw}">${rt(t)}</span>`).join('');
  // 흐름 블록 머리: pill(선택) + 대제목 + 부제
  const head = (s) => `${s.number || s.label ? `<div class="pill">${esc(s.number || s.label)}</div>` : ''}${s.title ? `<div class="fh">${rl(lines(s.title).map(plain).join(String.fromCharCode(10)), CONTENT_W)}</div>` : ''}${s.subtitle ? `<p class="fs">${rl(s.subtitle, CONTENT_W)}</p>` : ''}`;
  // 흐름 블록용 풀블리드 사진. ratio 생략 시 원본 비율
  const flowPic = (v, hint, ratio) => {
    const r = photo(v, hint);
    const ar = ratio || (natRatio(v) ? `${natRatio(v)}` : '610/400');
    const st = `aspect-ratio:${ar};${r.position ? `object-position:${r.position};` : ''}`;
    return r.url ? `<img class="full" src="${esc(r.url)}" style="${st}" alt="">` : `<div class="full ph-box" style="aspect-ratio:${ar}"><span>${esc(r.label)}</span></div>`;
  };

  return {
    hook(s) {
      const sub = lines(s.sub ?? s.subtitle);
      const ti = lines(s.title).map(plain);
      if (ti.length !== 2) warn(`${s._n} hook: 대제목은 2줄이어야 합니다 (지금 ${ti.length}줄)`);
      if (sub.length > 2) warn(`${s._n} hook: 서브카피는 2줄 이하`);
      const badges = (s.badges || []).slice(0, 3);
      if ((s.badges || []).length > 3) warn(`${s._n} hook: 배지는 최대 3개 — 4번째부터 버렸습니다`);
      const lens = new Set(badges.map((b) => (typeof b === 'string' ? b : b.label).length));
      if (lens.size > 1) warn(`${s._n} hook: 배지 라벨 글자 수를 맞추세요 (${badges.map((b) => (typeof b === 'string' ? b : b.label)).join(' / ')})`);
      const n = badges.length, total = n * 137 + Math.max(0, n - 1) * 22, x0 = (BASE - total) / 2;
      const subTops = sub.length === 1 ? [166.2] : [154.7, 177.7];
      const tiTops = ti.length === 1 ? [282.1] : [233.1, 331.1];
      return {
        h: 1000,
        html: `
  ${pic(s.image, { top: 485, h: 515, hint: s.imageHint || '대표 사진' })}
  <div class="fade" style="top:485px"></div><div class="vig" style="top:485px;height:515px"></div>
  ${sub.map((t, i) => `<span class="t c sub bd" data-maxw="${BASE - 40}" style="top:${subTops[i]}px">${esc(plain(t))}</span>`).join('')}
  ${ti.slice(0, 2).map((t, i) => `<span class="t c hd h1" data-maxw="${BASE - 40}" style="top:${tiTops[i]}px">${esc(t)}</span>`).join('')}
  ${badges.map((b, i) => {
    const o = typeof b === 'string' ? { label: b } : b;
    const icon = ICONS[o.icon] || ICONS.check;
    return `<div class="bg" style="left:${px(x0 + i * 159)}"><svg class="ic" viewBox="0 0 72 50" fill="none" stroke="var(--charcoal)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${icon}</svg><span class="lb bd" data-maxw="130">${esc(o.label)}</span></div>`;
  }).join('')}`,
      };
    },

    opener(s) {
      const ln = lines(s.lines ?? s.title).map(plain);
      if (ln.length !== 3) warn(`${s._n} opener: 한글 3줄이어야 합니다 (전제 / 긴장(강조 바) / 예고)`);
      const [l1 = '', l2 = '', l3 = ''] = ln;
      return {
        h: 603,
        html: `
  ${pic(s.image, { top: 0, h: 603, hint: s.imageHint || '배경 사진' })}
  <div class="ov"></div>
  ${s.eyebrow ? `<span class="t c bd eb">${esc(String(s.eyebrow).toUpperCase())}</span>` : ''}
  <span class="t c ln h1" data-maxw="${BASE - 40}" style="top:197px">${esc(l1)}</span>
  <div class="bar"><span data-maxw="${BASE - 20}">${esc(l2)}</span></div>
  <span class="t c ln h1" data-maxw="${BASE - 40}" style="top:378px">${esc(l3)}</span>`,
      };
    },

    point(s) {
      const ti = lines(s.title).map(plain);
      const body = lines(s.body);
      if (ti.length !== 2) warn(`${s._n} point: 대제목은 반드시 2줄 (지금 ${ti.length}줄)`);
      if (body.length < 2 || body.length > 4) warn(`${s._n} point: 본문은 2~4줄 (지금 ${body.length}줄)`);
      // 사진 1: 610×418 크롭
      const yBody = 661 + 23.5;
      const yEnd = yBody + body.length * 30;
      let h, ph2 = '';
      const has2 = s.image2 || s.image2Hint;
      if (has2) {
        const top = yEnd + 23.5;
        const o2 = typeof s.image2 === 'object' && s.image2 ? s.image2 : {};
        // crop:false → 원본 비율 그대로 (무크롭). 기본은 610×412 크롭
        let h2 = 412, extra = '', cls = 'ph ph2';
        if (o2.crop === false || o2.fit === 'contain') {
          const r = natRatio(s.image2);
          h2 = r ? Math.round(BASE / r) : 458;
          cls += ' contain';
        } else if (o2.height) h2 = o2.height;
        ph2 = pic(s.image2, { cls, top, h: h2, hint: s.image2Hint || '맥락 사진', extra });
        h = top + h2;
      } else {
        h = yEnd + PAD;
      }
      return {
        h,
        html: `
  <div class="pill">${esc(s.number || `POINT ${s._point}`)}</div>
  ${ti.slice(0, 2).map((t, i) => `<span class="t l hd h1" data-maxw="${CONTENT_W}" style="top:${i ? 164.2 : 100.2}px">${esc(t)}</span>`).join('')}
  ${pic(s.image, { top: 243, h: 418, hint: s.imageHint || '상품 사진' })}
  ${body.map((t, i) => `<div class="bl" data-maxw="${CONTENT_W}" style="top:${px(yBody + i * 30)}">${segs(t, esc)}</div>`).join('')}
  ${ph2}`,
      };
    },

    // 원본의 '포장 안내' 블록. 고정 규칙상 포장·배송은 쓰지 않으므로 보관·손질·활용 안내 + 면책으로 쓴다
    package(s) {
      const G = 35.7, LH = 25;
      const pr = lines(s.body ?? s.promise);
      const nt = lines(s.note ?? s.notice);
      if (nt.length && nt.length !== pr.length) { /* 허용. 줄 수 다를 수 있음 */ }
      const hasImg = s.image || s.imageHint;
      let y = hasImg ? 438 : 188;
      const parts = [];
      if (hasImg) parts.push(`<img-slot>`);
      y += G;
      pr.forEach((t, i) => parts.push(`<span class="t bt sb pr" data-maxw="${BASE - 40}" style="top:${px(y + i * LH)}">${esc(plain(t))}</span>`));
      y += pr.length * LH;
      if (nt.length) {
        y += G;
        nt.forEach((t, i) => parts.push(`<span class="t bt md nt" data-maxw="${BASE - 40}" style="top:${px(y + i * LH)}">${esc(plain(t))}</span>`));
        y += nt.length * LH;
      }
      const h = Math.round((y + G) * 10) / 10;
      const imgHtml = hasImg ? pic(s.image, { cls: 'inset', top: 219, h: 220, hint: s.imageHint || '사진' }) : '';
      return {
        h,
        html: `
  ${s.eyebrow ? `<span class="t c bd eb" data-maxw="${BASE - 40}" style="top:80.3px">${esc(plain(s.eyebrow))}</span>` : ''}
  <span class="t c h1 ti" data-maxw="${BASE - 40}" style="top:${s.eyebrow ? 137.1 : 100}px">${esc(plain(s.title || ''))}</span>
  ${parts.join('\n  ').replace('<img-slot>', imgHtml)}`,
      };
    },

    // ---- 기본형에서 옮겨 온 블록 (하나형 색·폰트·여백으로 다시 그림) ----
    // 조리·사용 단계. 사진 있는 단계는 풀블리드, 사진 없는 단계는 2열 카드로 모은다
    howto(s) {
      const steps = s.steps || [];
      const withImg = steps.filter((st) => st.image || st.imageHint);
      const noImg = steps.filter((st) => !(st.image || st.imageHint));
      let n = 0;
      const step = (st) => `<span class="st-n">STEP ${++n}</span><span>${esc(plain(st.title || ''))}</span>`;
      const full = withImg.map((st) => `<div><div class="st-t">${step(st)}</div>${st.body ? `<div class="st-b">${rl(st.body, CONTENT_W)}</div>` : ''}${flowPic(st.image, st.imageHint, st.ratio || '610/380')}</div>`).join('');
      const cards = noImg.length ? `<div class="row2">${noImg.map((st) => `<div><div class="st-t">${step(st)}</div>${st.body ? `<div class="st-b">${rl(st.body, 201)}</div>` : ''}</div>`).join('')}</div>` : '';
      return { flow: true, cls: 'fl lt', html: `${head(s)}<div class="hw">${full}${cards}</div>` };
    },

    // 실제 후기만. 지어내지 않는다. 기본은 다크 배경 (명도 리듬)
    review(s) {
      const items = (s.items || []).map((r) => `<div class="rv"><div class="stars">${'★'.repeat(r.stars || 5)}${'☆'.repeat(5 - (r.stars || 5))}</div><p>${rl(r.text, CONTENT_W - 60)}</p>${r.author ? `<div class="au">${esc(r.author)}</div>` : ''}</div>`).join('');
      return { flow: true, cls: `fl ${s.bg === 'light' ? 'lt' : 'dk'}`, html: `${head(s)}<div class="rvs">${items}</div>${s.disclaimer ? `<p class="disc">${rl(s.disclaimer, CONTENT_W)}</p>` : ''}` };
    },

    faq(s) {
      const items = (s.items || []).map((f) => `<div class="qa"><div class="q"><b>Q</b><span>${rt(f.q)}</span></div><div class="a"><b>A</b><span>${rt(f.a)}</span></div></div>`).join('');
      return { flow: true, cls: 'fl lt', html: `${head(s)}<div class="fq">${items}</div>` };
    },

    // 디테일 사진 1~4장 그리드
    detail(s) {
      const ims = s.images || [];
      const figs = ims.map((im) => {
        const o = typeof im === 'object' && im ? im : { src: im };
        const r = photo(im, o.hint);
        const tag = r.url ? `<img src="${esc(r.url)}" style="${r.position ? `object-position:${r.position}` : ''}" alt="">` : `<div class="ph-box"><span>${esc(r.label)}</span></div>`;
        return `<figure>${tag}${o.caption ? `<figcaption>${esc(o.caption)}</figcaption>` : ''}</figure>`;
      }).join('');
      return { flow: true, cls: 'fl lt', html: `${head(s)}${s.body ? `<p class="fs">${rl(s.body, CONTENT_W)}</p>` : ''}<div class="gl n${ims.length === 1 ? 1 : 2}">${figs}</div>` };
    },

    // 마무리 다크 블록 (기본형 cta 에서 버튼을 뺀 것)
    closing(s) {
      return { flow: true, cls: 'fl dk ctr', html: `${s.image || s.imageHint ? flowPic(s.image, s.imageHint, s.ratio) : ''}${s.eyebrow ? `<div class="eb2">${esc(plain(s.eyebrow))}</div>` : ''}<div class="ttl">${rl(lines(s.title).map(plain).join(String.fromCharCode(10)), CONTENT_W)}</div>${s.subtitle ? `<p class="sb2">${rl(s.subtitle, CONTENT_W)}</p>` : ''}` };
    },

    image(s) {
      const r = natRatio(s.image);
      const h = s.height || (r ? Math.round(BASE / r) : 610);
      return { h, html: pic(s.image, { top: 0, h, hint: s.imageHint || '사진' }) };
    },
  };
}

// ---------------------------------------------------------------- page
export function buildHtml(page, ctx) {
  const B = build(ctx);
  let pointNo = 0;
  const secs = (page.sections || []).map((s0, i) => {
    const s = { ...s0, _n: `${String(i + 1).padStart(2, '0')}` };
    if (s.type === 'point') s._point = ++pointNo;
    const fn = B[s.type];
    if (!fn) throw new Error(`하나농수산형에 없는 블록 type "${s.type}" (섹션 ${i + 1}). 사용 가능: ${Object.keys(B).join(', ')}`);
    const r = fn(s);
    const id = s.id || `s${s._n}`;
    const attrs = `data-id="${ctx.esc(id)}" data-type="${s.type}"`;
    if (r.flow) {
      // 내용만큼 늘어나는 블록. 렌더러가 높이를 정수로 맞춘다
      return `<section class="sec b-${s.type} ${r.cls}" ${attrs}><div class="in">${r.html}</div>\n</section>`;
    }
    const h = Math.round(r.h);
    if (h > MAX_BLOCK_H) ctx.warn(`${s._n} ${s.type}: 블록 높이 ${h}px > ${MAX_BLOCK_H}px`);
    // 바깥 높이는 정수여야 블록을 이어 붙일 때 이음매가 안 생긴다
    return `<section class="sec b-${s.type}" ${attrs} style="height:${Math.round(h * K)}px"><div class="in" style="height:${h}px">${r.html}</div>\n</section>`;
  }).join('\n');
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=${BASE}">
<title>${ctx.esc(page.meta?.productName || '상세페이지')}</title>
<style>${css(page.theme)}${page.customCss || ''}</style>
</head><body><main class="page tpl tpl-hana">
${secs}
</main></body></html>`;
}
