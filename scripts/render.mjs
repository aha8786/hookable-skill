#!/usr/bin/env node
// 상세페이지 렌더러: <project>/page.json -> <project>/page.html -> <project>/out/*.png
//   최종 결과물은 <루트>/output/<상품명>/ 에도 복사한다 (사진을 내장한 단독 page.html 포함).
// 외부 의존성 없음. 헤드리스 Chrome/Edge 를 DevTools Protocol(WebSocket)로 직접 제어한다.
//
// 사용법:
//   node render.mjs <projectDir> [--scale 2] [--html-only] [--no-sections] [--no-export] [--output <dir>]

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

// 기본형(hookable)은 이 파일 안의 T 템플릿으로 그린다.
// 그 밖의 template 값은 scripts/templates/<template>.mjs 모듈이 그린다 (하나형, 레퍼런스 분석으로 등록한 틀 등).
// 모듈 규약: export WIDTH, DEFAULT_SCALE, buildHtml(page, ctx)  — ctx = { esc, photo, natRatio, warn }
//           <main class="page tpl tpl-<id>"> 안에 <section class="sec" data-id data-type> 를 쌓는다
let PAGE_WIDTH = 860;
let tplModule = null;
const TEMPLATE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'templates');

async function loadTemplate(name) {
  if (!name || name === 'hookable') return null;
  const file = path.join(TEMPLATE_DIR, `${name}.mjs`);
  if (!fs.existsSync(file)) {
    const have = fs.readdirSync(TEMPLATE_DIR).filter((f) => f.endsWith('.mjs')).map((f) => f.replace('.mjs', ''));
    throw new Error(`템플릿 "${name}" 이 없습니다. 사용 가능: hookable, ${have.join(', ')}`);
  }
  return import(pathToFileURL(file).href);
}
// Chrome 은 한 번에 캡처할 수 있는 높이에 한계(약 16384 device px)가 있어 그 아래로 나눈다.
const MAX_CAPTURE_DEVICE_PX = 14000;

// ---------------------------------------------------------------- args
function parseArgs(argv) {
  const opts = { scale: null, htmlOnly: false, sections: true, export: true, outputRoot: null, dir: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--scale') opts.scale = Number(argv[++i]) || null;
    else if (a === '--html-only') opts.htmlOnly = true;
    else if (a === '--no-sections') opts.sections = false;
    else if (a === '--no-export') opts.export = false;
    else if (a === '--output') opts.outputRoot = path.resolve(argv[++i]);
    else if (!opts.dir) opts.dir = a;
  }
  if (!opts.dir) {
    console.error('usage: node render.mjs <projectDir> [--scale 2] [--html-only] [--no-sections] [--no-export] [--output <dir>]');
    process.exit(2);
  }
  opts.dir = path.resolve(opts.dir);
  return opts;
}

// ---------------------------------------------------------------- text helpers
const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// 카피 안의 가벼운 마크업: **강조**, ==형광펜==, 줄바꿈
function rich(s) {
  if (s == null || s === '') return '';
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/==(.+?)==/g, '<mark>$1</mark>')
    .replace(/\n/g, '<br>');
}

const list = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);

// ---------------------------------------------------------------- images
let projectDir = '';
const missingImages = [];
// output 폴더용 HTML 은 사진을 data URI 로 넣어 파일 하나만으로 열리게 한다
let inlineImages = false;

const IMG_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
const dataUri = (file) => `data:${IMG_MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'};base64,${fs.readFileSync(file).toString('base64')}`;

// image 필드는 "경로" 문자열 또는 { src, ratio, fit, hint } 객체
function normImg(v) {
  if (!v) return null;
  if (typeof v === 'string') return { src: v };
  return v;
}

function img(v, { cls = '', ratio, hint } = {}) {
  const o = normImg(v);
  const r = o?.ratio || ratio;
  const style = [r ? `aspect-ratio:${r}` : '', o?.fit ? `object-fit:${o.fit}` : '', o?.position ? `object-position:${o.position}` : '']
    .filter(Boolean).join(';');
  const src = o?.src;
  const exists = src && (/^(https?:|data:)/.test(src) || fs.existsSync(path.resolve(projectDir, src)));
  if (!exists) {
    const label = o?.hint || hint || '이미지';
    if (src || o?.hint || hint) missingImages.push(src ? `${src} (없음)` : label);
    return `<div class="img ph ${cls}" style="${r ? `aspect-ratio:${r}` : ''}"><span>${esc(label)}</span></div>`;
  }
  const url = /^(https?:|data:)/.test(src) ? src : inlineImages ? dataUri(path.resolve(projectDir, src)) : src.replace(/\\/g, '/');
  return `<img class="img ${cls}" src="${esc(url)}" style="${style}" alt="${esc(o?.alt || '')}">`;
}

// 사진 원본 비율(가로/세로). JPEG 는 EXIF 회전을 반영한다. 모르면 null
function imageRatio(v) {
  const o = normImg(v);
  if (!o?.src || /^(https?:|data:)/.test(o.src)) return null;
  const f = path.resolve(projectDir, o.src);
  if (!fs.existsSync(f)) return null;
  const b = fs.readFileSync(f);
  if (b.readUInt32BE(0) === 0x89504e47) return b.readUInt32BE(16) / b.readUInt32BE(20);
  if (b[0] === 0xff && b[1] === 0xd8) {
    let off = 2, rot = false, w = 0, h = 0;
    while (off < b.length - 9) {
      if (b[off] !== 0xff) { off++; continue; }
      const m = b[off + 1], len = b.readUInt16BE(off + 2);
      if (m === 0xe1 && b.toString('latin1', off + 4, off + 8) === 'Exif') {
        const t = off + 10, le = b.toString('latin1', t, t + 2) === 'II';
        const u16 = (x) => (le ? b.readUInt16LE(x) : b.readUInt16BE(x));
        const u32 = (x) => (le ? b.readUInt32LE(x) : b.readUInt32BE(x));
        const ifd = t + u32(t + 4), n = u16(ifd);
        for (let i = 0; i < n; i++) {
          const e = ifd + 2 + i * 12;
          if (u16(e) === 0x0112) rot = [5, 6, 7, 8].includes(u16(e + 8));
        }
      } else if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) {
        h = b.readUInt16BE(off + 5); w = b.readUInt16BE(off + 7);
        break;
      }
      off += 2 + len;
    }
    if (!w || !h) return null;
    return rot ? h / w : w / h;
  }
  return null;
}

// 하나농수산형 템플릿에 넘기는 사진 해석기: { url, label, position }
function photoOf(v, hint) {
  const o = normImg(v) || {};
  const src = o.src;
  const exists = src && (/^(https?:|data:)/.test(src) || fs.existsSync(path.resolve(projectDir, src)));
  const label = o.hint || hint || '이미지';
  if (!exists) {
    missingImages.push(src ? `${src} (없음)` : label);
    return { url: null, label, position: o.position };
  }
  const url = /^(https?:|data:)/.test(src) ? src : inlineImages ? dataUri(path.resolve(projectDir, src)) : src.replace(/\\/g, '/');
  return { url, label, position: o.position };
}

const warnings = [];

// ---------------------------------------------------------------- theme
const FONT_STACKS = {
  sans: `'Pretendard', 'Malgun Gothic', sans-serif`,
  serif: `'Noto Serif KR', 'Batang', serif`,
  display: `'Black Han Sans', 'Pretendard', 'Malgun Gothic', sans-serif`,
  round: `'Jua', 'Pretendard', 'Malgun Gothic', sans-serif`,
};

// 굵기가 하나뿐인 폰트에 800을 주면 브라우저가 가짜 볼드를 만들어 획이 깨진다
const SINGLE_WEIGHT = new Set(['display', 'round']);

function themeCss(t = {}) {
  const v = {
    primary: t.primary || '#1f3a5f',
    secondary: t.secondary || '#4f7cac',
    accent: t.accent || '#ffd166',
    bg: t.bg || '#ffffff',
    soft: t.soft || '#f4f6f9',
    text: t.text || '#16181d',
    muted: t.muted || '#5b6170',
    dark: t.dark || '#111418',
    onPrimary: t.onPrimary || '#ffffff',
    radius: (t.radius ?? 18) + 'px',
  };
  return `:root{--primary:${v.primary};--secondary:${v.secondary};--accent:${v.accent};--bg:${v.bg};--soft:${v.soft};--text:${v.text};--muted:${v.muted};--dark:${v.dark};--on-primary:${v.onPrimary};--radius:${v.radius};--font-heading:${FONT_STACKS[t.fontHeading] || FONT_STACKS.sans};--font-body:${FONT_STACKS[t.fontBody] || FONT_STACKS.sans};--heading-weight:${SINGLE_WEIGHT.has(t.fontHeading) ? 400 : 800};}`;
}

// 섹션 배경 토큰 -> 클래스/스타일
function bgOf(sec, fallback) {
  const b = sec.bg || fallback || 'base';
  if (b.startsWith('#') || b.startsWith('rgb') || b.startsWith('linear-gradient')) {
    return { cls: sec.dark ? 'on-dark' : '', style: `background:${b};` };
  }
  return { cls: `bg-${b}` + (['primary', 'dark', 'secondary'].includes(b) ? ' on-dark' : ''), style: '' };
}

// ---------------------------------------------------------------- section templates
const head = (s) => `
  ${s.eyebrow ? `<div class="eyebrow">${rich(s.eyebrow)}</div>` : ''}
  ${s.title ? `<h2 class="title">${rich(s.title)}</h2>` : ''}
  ${s.subtitle ? `<p class="subtitle">${rich(s.subtitle)}</p>` : ''}`;

const T = {
  hero: (s) => `
    <div class="hero-text">
      ${s.badges ? `<div class="badges">${list(s.badges).map((b) => `<span class="badge">${rich(b)}</span>`).join('')}</div>` : ''}
      ${s.eyebrow ? `<div class="eyebrow">${rich(s.eyebrow)}</div>` : ''}
      <h1 class="title hero-title">${rich(s.title)}</h1>
      ${s.subtitle ? `<p class="subtitle">${rich(s.subtitle)}</p>` : ''}
    </div>
    ${s.image || s.imageHint ? `<div class="hero-img">${img(s.image, { ratio: '4/5', hint: s.imageHint })}</div>` : ''}`,

  hook: (s) => `
    ${head(s)}
    ${s.items ? `<ul class="bubbles">${list(s.items).map((t) => `<li>${rich(t)}</li>`).join('')}</ul>` : ''}
    ${s.image || s.imageHint ? `<div class="mt">${img(s.image, { ratio: '16/10', hint: s.imageHint })}</div>` : ''}
    ${s.closing ? `<p class="closing">${rich(s.closing)}</p>` : ''}`,

  intro: (s) => `
    ${head(s)}
    ${s.body ? `<p class="body">${rich(s.body)}</p>` : ''}
    ${s.image || s.imageHint ? `<div class="mt">${img(s.image, { ratio: '1/1', hint: s.imageHint })}</div>` : ''}`,

  point: (s) => {
    const media = s.image || s.imageHint ? `<div class="pt-img">${img(s.image, { ratio: '1/1', hint: s.imageHint })}</div>` : '';
    return `
    ${s.imagePosition === 'top' ? media : ''}
    <div class="pt-head">
      ${s.number ? `<div class="pt-num">${rich(s.number)}</div>` : ''}
      ${s.eyebrow ? `<div class="eyebrow">${rich(s.eyebrow)}</div>` : ''}
      <h2 class="title">${rich(s.title)}</h2>
      ${s.body ? `<p class="body">${rich(s.body)}</p>` : ''}
    </div>
    ${s.imagePosition !== 'top' ? media : ''}
    ${s.caption ? `<p class="caption">${rich(s.caption)}</p>` : ''}`;
  },

  features: (s) => `
    ${head(s)}
    <div class="grid cols-${s.columns || (list(s.items).length % 3 === 0 ? 3 : 2)}">
      ${list(s.items).map((it) => `
        <div class="card">
          ${it.image ? img(it.image, { ratio: '1/1' }) : it.icon ? `<div class="icon">${esc(it.icon)}</div>` : ''}
          <div class="card-title">${rich(it.title)}</div>
          ${it.body ? `<div class="card-body">${rich(it.body)}</div>` : ''}
        </div>`).join('')}
    </div>`,

  detail: (s) => {
    const imgs = list(s.images);
    return `
    ${head(s)}
    ${s.body ? `<p class="body">${rich(s.body)}</p>` : ''}
    <div class="gallery n${Math.min(imgs.length, 4)}">
      ${imgs.map((im) => `<figure>${img(im, { ratio: imgs.length === 1 ? '4/3' : '1/1' })}${normImg(im)?.caption ? `<figcaption>${rich(normImg(im).caption)}</figcaption>` : ''}</figure>`).join('')}
    </div>`;
  },

  comparison: (s) => {
    const [a, b] = s.columns || ['일반 제품', s.productName || '우리 제품'];
    return `
    ${head(s)}
    <table class="cmp">
      <thead><tr><th></th><th>${rich(a)}</th><th class="ours">${rich(b)}</th></tr></thead>
      <tbody>${list(s.rows).map((r) => `<tr><td class="lbl">${rich(r.label)}</td><td>${rich(r.a)}</td><td class="ours">${rich(r.b)}</td></tr>`).join('')}</tbody>
    </table>`;
  },

  options: (s) => `
    ${head(s)}
    <div class="grid cols-${s.columns || Math.min(Math.max(list(s.items).length, 1), 3)}">
      ${list(s.items).map((it) => `
        <div class="opt">
          ${img(it.image, { ratio: '1/1', hint: it.imageHint || it.name })}
          <div class="opt-name">${rich(it.name)}</div>
          ${it.desc ? `<div class="opt-desc">${rich(it.desc)}</div>` : ''}
        </div>`).join('')}
    </div>`,

  howto: (s) => `
    ${head(s)}
    <ol class="steps">
      ${list(s.steps).map((st, i) => `
        <li>
          ${st.image || st.imageHint ? img(st.image, { ratio: '4/3', hint: st.imageHint }) : ''}
          <div class="step-txt"><span class="step-no">STEP ${String(i + 1).padStart(2, '0')}</span>
          <div class="card-title">${rich(st.title)}</div>${st.body ? `<div class="card-body">${rich(st.body)}</div>` : ''}</div>
        </li>`).join('')}
    </ol>`,

  review: (s) => `
    ${head(s)}
    ${s.rating ? `<div class="rating"><span class="stars">★★★★★</span><b>${esc(s.rating)}</b>${s.ratingNote ? `<span>${rich(s.ratingNote)}</span>` : ''}</div>` : ''}
    <div class="reviews">
      ${list(s.items).map((r) => `
        <div class="rv">
          <div class="rv-stars">${'★'.repeat(r.stars || 5)}${'☆'.repeat(5 - (r.stars || 5))}</div>
          ${r.title ? `<div class="card-title">${rich(r.title)}</div>` : ''}
          <p>${rich(r.text)}</p>
          ${r.author ? `<div class="rv-author">${esc(r.author)}</div>` : ''}
        </div>`).join('')}
    </div>
    ${s.disclaimer ? `<p class="caption">${rich(s.disclaimer)}</p>` : ''}`,

  stats: (s) => `
    ${head(s)}
    <div class="stats">
      ${list(s.items).map((it) => `<div class="stat"><div class="stat-v">${rich(it.value)}</div><div class="stat-l">${rich(it.label)}</div></div>`).join('')}
    </div>
    ${s.caption ? `<p class="caption">${rich(s.caption)}</p>` : ''}`,

  spec: (s) => `
    ${head(s)}
    ${s.image ? `<div class="mb">${img(s.image, { ratio: '4/3' })}</div>` : ''}
    <table class="spec">${list(s.rows).map((r) => `<tr><th>${rich(r.label)}</th><td>${rich(r.value)}</td></tr>`).join('')}</table>`,

  faq: (s) => `
    ${head(s)}
    <div class="faq">${list(s.items).map((f) => `<div class="qa"><div class="q"><b>Q</b>${rich(f.q)}</div><div class="a"><b>A</b>${rich(f.a)}</div></div>`).join('')}</div>`,

  notice: (s) => `
    ${head(s)}
    <ul class="notice">${list(s.items).map((t) => `<li>${rich(t)}</li>`).join('')}</ul>`,

  banner: (s) => `
    ${s.eyebrow ? `<div class="eyebrow">${rich(s.eyebrow)}</div>` : ''}
    <h2 class="title banner-title">${rich(s.title)}</h2>
    ${s.subtitle ? `<p class="subtitle">${rich(s.subtitle)}</p>` : ''}`,

  image: (s) => `${img(s.image, { ratio: normImg(s.image)?.ratio, hint: s.imageHint })}${s.caption ? `<p class="caption pad">${rich(s.caption)}</p>` : ''}`,

  cta: (s) => `
    ${s.image || s.imageHint ? `<div class="mb">${img(s.image, { ratio: '1/1', hint: s.imageHint })}</div>` : ''}
    ${head(s)}
    ${s.button ? `<div class="btn">${rich(s.button)}</div>` : ''}`,
};

// 섹션 타입별 기본 배경
const DEFAULT_BG = { hero: 'soft', hook: 'dark', banner: 'primary', stats: 'primary', review: 'soft', faq: 'soft', notice: 'base', cta: 'dark' };

function renderSection(s, i) {
  const fn = T[s.type];
  if (!fn) throw new Error(`알 수 없는 섹션 type "${s.type}" (섹션 ${i + 1}). 사용 가능: ${Object.keys(T).join(', ')}`);
  const { cls, style } = bgOf(s, DEFAULT_BG[s.type]);
  const id = s.id || `s${String(i + 1).padStart(2, '0')}`;
  const flush = s.type === 'image' || s.type === 'hero' ? ' flush' : '';
  return `<section class="sec t-${s.type} ${cls}${flush} align-${s.align || 'center'}" data-id="${esc(id)}" data-type="${s.type}" style="${style}">${fn(s)}</section>`;
}

// ---------------------------------------------------------------- css
const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#d9dbe0}
body{font-family:var(--font-body);color:var(--text);-webkit-font-smoothing:antialiased;word-break:keep-all;overflow-wrap:break-word}
.page{width:${PAGE_WIDTH}px;margin:0 auto;background:var(--bg)}
.sec{position:relative;padding:120px 72px;overflow:hidden}
.sec.flush{padding:0}
.align-center{text-align:center}
.align-left{text-align:left}
.bg-base{background:var(--bg)}
.bg-soft{background:var(--soft)}
.bg-primary{background:var(--primary)}
.bg-secondary{background:var(--secondary)}
.bg-dark{background:var(--dark)}
.on-dark{color:var(--on-primary)}
.on-dark .subtitle,.on-dark .body,.on-dark .caption,.on-dark .card-body{color:color-mix(in srgb,var(--on-primary) 78%,transparent)}
.on-dark strong{color:var(--accent)}
.on-dark .eyebrow{color:var(--accent)}
.eyebrow{font-size:22px;font-weight:700;letter-spacing:.12em;color:var(--secondary);margin-bottom:22px;text-transform:uppercase}
.title{font-family:var(--font-heading);font-size:54px;line-height:1.3;font-weight:var(--heading-weight);letter-spacing:-.025em}
.subtitle{font-size:26px;line-height:1.65;color:var(--muted);margin-top:28px}
.body{font-size:25px;line-height:1.8;color:var(--muted);margin-top:30px}
.caption{font-size:19px;line-height:1.6;color:var(--muted);margin-top:28px}
.caption.pad{padding:24px 72px 48px}
strong{color:var(--primary);font-weight:800}
.title strong,.title mark,.stat-v strong{font-weight:inherit}
mark{background:linear-gradient(transparent 55%,color-mix(in srgb,var(--accent) 60%,transparent) 0);color:inherit;padding:0 .08em}
.mt{margin-top:64px}.mb{margin-bottom:56px}
.img{width:100%;display:block;object-fit:cover;border-radius:var(--radius)}
.flush>.img{border-radius:0}
.ph{display:flex;align-items:center;justify-content:center;background:repeating-linear-gradient(45deg,#eceef2 0 18px,#e3e6eb 18px 36px);color:#8a90a0;font-size:24px;font-weight:600;border:2px dashed #c3c8d2;aspect-ratio:4/3}
.ph span{background:rgba(255,255,255,.85);padding:10px 20px;border-radius:999px}

/* hero */
.t-hero .hero-text{padding:110px 72px 64px}
.t-hero .hero-img{padding:0 72px 96px}
.hero-title{font-size:66px;line-height:1.22}
.badges{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-bottom:32px}
.align-left .badges{justify-content:flex-start}
.badge{font-size:20px;font-weight:700;padding:10px 22px;border-radius:999px;background:var(--primary);color:var(--on-primary)}

/* hook */
.bubbles{list-style:none;display:flex;flex-direction:column;gap:22px;margin-top:56px}
.bubbles li{font-size:26px;line-height:1.5;padding:26px 34px;border-radius:28px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);text-align:left;position:relative}
.bg-base .bubbles li,.bg-soft .bubbles li{background:#fff;border-color:#e3e6eb;box-shadow:0 8px 24px rgba(20,30,50,.06)}
.bubbles li::before{content:'“';font-family:Georgia,serif;font-size:44px;line-height:0;vertical-align:-14px;margin-right:12px;color:var(--accent)}
.closing{font-size:34px;font-weight:800;margin-top:64px;line-height:1.45}

/* point */
.pt-num{display:inline-block;font-size:22px;font-weight:800;letter-spacing:.14em;color:var(--on-primary);background:var(--primary);padding:10px 22px;border-radius:999px;margin-bottom:28px}
.on-dark .pt-num{background:var(--accent);color:var(--dark)}
.pt-img{margin-top:64px}
.t-point .pt-img:first-child{margin:0 0 64px}

/* grid / cards */
.grid{display:grid;gap:22px;margin-top:64px}
.cols-1{grid-template-columns:1fr}.cols-2{grid-template-columns:1fr 1fr}.cols-3{grid-template-columns:1fr 1fr 1fr}.cols-4{grid-template-columns:repeat(4,1fr)}
.card{background:var(--soft);border-radius:var(--radius);padding:40px 28px;text-align:center}
.bg-soft .card{background:#fff}
.on-dark .card{background:rgba(255,255,255,.07)}
.card .img{margin-bottom:24px}
.icon{font-size:56px;margin-bottom:18px}
.card-title{font-size:26px;font-weight:800;line-height:1.4}
.card-body{font-size:20px;line-height:1.65;color:var(--muted);margin-top:12px}

/* detail gallery */
.gallery{display:grid;gap:16px;margin-top:64px}
.gallery.n1{grid-template-columns:1fr}.gallery.n2{grid-template-columns:1fr 1fr}.gallery.n3{grid-template-columns:1fr 1fr 1fr}.gallery.n4{grid-template-columns:1fr 1fr}
.gallery figcaption{font-size:19px;color:var(--muted);margin-top:12px}

/* comparison */
.cmp{width:100%;border-collapse:separate;border-spacing:0;margin-top:64px;font-size:23px;text-align:center}
.cmp th{font-size:24px;padding:24px 12px;background:#e8eaef;color:#5b6170}
.cmp th.ours{background:var(--primary);color:var(--on-primary);border-radius:var(--radius) var(--radius) 0 0}
.cmp td{padding:26px 12px;border-bottom:1px solid #e3e6eb;color:#7a8090}
.cmp td.lbl{font-weight:700;color:var(--text);width:24%}
.cmp td.ours{background:color-mix(in srgb,var(--primary) 7%,#fff);color:var(--primary);font-weight:800}

/* options */
.opt .img{margin-bottom:20px}
.opt-name{font-size:25px;font-weight:800}
.opt-desc{font-size:20px;color:var(--muted);margin-top:8px;line-height:1.5}

/* howto */
.steps{list-style:none;display:flex;flex-direction:column;gap:40px;margin-top:64px;text-align:left}
.steps li{display:grid;grid-template-columns:300px 1fr;gap:36px;align-items:center}
.steps li:not(:has(.img)){grid-template-columns:1fr}
.step-no{display:inline-block;font-size:18px;font-weight:800;letter-spacing:.12em;color:var(--secondary);margin-bottom:10px}

/* review */
.rating{display:flex;gap:16px;align-items:center;justify-content:center;margin-top:40px;font-size:24px;color:var(--muted)}
.rating b{font-size:48px;color:var(--text)}
.stars,.rv-stars{color:#ffb400;letter-spacing:2px}
.stars{font-size:34px}
.reviews{display:flex;flex-direction:column;gap:20px;margin-top:56px;text-align:left}
.rv{background:#fff;border-radius:var(--radius);padding:34px 38px;box-shadow:0 8px 28px rgba(20,30,50,.06)}
.rv p{font-size:22px;line-height:1.7;margin-top:12px;color:#3a3f4b}
.rv-stars{font-size:22px}
.rv-author{font-size:18px;color:#9aa0ad;margin-top:14px}

/* stats */
.stats{display:flex;justify-content:center;gap:24px;margin-top:64px}
.stat{flex:1;padding:34px 10px;border-radius:var(--radius);background:rgba(255,255,255,.1)}
.bg-base .stat,.bg-soft .stat{background:var(--soft)}
.stat-v{font-size:56px;font-weight:var(--heading-weight);font-family:var(--font-heading);letter-spacing:-.02em}
.on-dark .stat-v{color:var(--accent)}
.stat-l{font-size:21px;margin-top:10px;opacity:.85}

/* spec */
.spec{width:100%;border-collapse:collapse;margin-top:56px;font-size:22px;text-align:left;border-top:3px solid var(--text)}
.spec th{width:30%;padding:24px 22px;background:var(--soft);font-weight:700;vertical-align:top}
.spec td{padding:24px 22px;line-height:1.6;color:#3a3f4b}
.spec tr{border-bottom:1px solid #e3e6eb}

/* faq */
.faq{display:flex;flex-direction:column;gap:18px;margin-top:56px;text-align:left}
.qa{background:#fff;border-radius:var(--radius);padding:32px 36px}
.q,.a{display:flex;gap:18px;font-size:23px;line-height:1.6}
.q{font-weight:800}
.a{color:var(--muted);margin-top:14px}
.q b,.a b{flex:none;width:38px;height:38px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:20px}
.q b{background:var(--primary);color:var(--on-primary)}
.a b{background:#e3e6eb;color:#5b6170}

/* notice */
.t-notice .title{font-size:34px}
.notice{list-style:none;margin-top:36px;text-align:left;border-top:2px solid #d5d9e0}
.notice li{font-size:19px;line-height:1.65;color:var(--muted);padding:16px 4px;border-bottom:1px solid #e9ebef}
.notice li::before{content:'· ';font-weight:900}

/* banner / cta */
.t-banner{padding:100px 72px}
.banner-title{font-size:58px}
.btn{display:inline-block;margin-top:56px;padding:28px 72px;border-radius:999px;background:var(--accent);color:var(--dark);font-size:28px;font-weight:900}
`;

// theme.style = "clean": 사진은 가장자리까지 크게, 글자는 크고 굵게, 장식은 줄이고 여백은 넓게
const CLEAN_CSS = `
.style-clean .sec{padding:150px 64px}
.style-clean .sec.flush{padding:0}
.style-clean .title{font-size:62px;line-height:1.28;letter-spacing:-.035em}
.style-clean .hero-title{font-size:78px;line-height:1.18}
.style-clean .eyebrow{font-size:21px;letter-spacing:.06em;color:var(--primary);margin-bottom:26px}
.style-clean .on-dark .eyebrow{color:var(--accent)}
.style-clean .subtitle{font-size:28px;line-height:1.6;margin-top:30px}
.style-clean .body{font-size:28px;line-height:1.75;margin-top:34px;color:color-mix(in srgb,var(--text) 72%,#fff)}
.style-clean .on-dark .body{color:color-mix(in srgb,var(--on-primary) 82%,transparent)}
.style-clean .img{border-radius:0}
.style-clean .t-hero .hero-text{padding:140px 64px 90px}
.style-clean .t-hero .hero-img{padding:0}
.style-clean .badge{background:transparent;color:var(--primary);border:2px solid var(--primary);font-size:21px;padding:10px 24px}
.style-clean .pt-num{background:none;color:var(--primary);padding:0;border-radius:0;font-size:24px;letter-spacing:.18em;margin-bottom:22px}
.style-clean .on-dark .pt-num{background:none;color:var(--accent)}
.style-clean .pt-img,.style-clean .t-intro .mt,.style-clean .t-hook .mt,.style-clean .t-cta .mb,.style-clean .gallery{margin-left:-64px;margin-right:-64px}
.style-clean .pt-img{margin-top:90px}
.style-clean .t-point .pt-img:first-child{margin:-150px -64px 100px}
.style-clean .t-point .pt-img:last-child{margin-bottom:-150px}
.style-clean .t-intro .mt{margin-top:80px;margin-bottom:-150px}
.style-clean .t-cta .mb{margin-top:-150px;margin-bottom:110px}
.style-clean .gallery{gap:6px;margin-top:80px}
.style-clean .gallery figcaption{font-size:21px;margin:18px 0 6px}
.style-clean .bubbles{gap:16px;margin-top:64px}
.style-clean .bubbles li{font-size:27px;border-radius:16px;padding:30px 36px;box-shadow:none;background:#fff;border:1px solid color-mix(in srgb,var(--text) 10%,transparent)}
.style-clean .on-dark .bubbles li{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.12)}
.style-clean .bubbles li::before{content:none}
.style-clean .closing{font-size:38px}
.style-clean .steps{gap:56px;margin-top:80px}
.style-clean .steps li{grid-template-columns:340px 1fr;gap:40px}
.style-clean .steps li:not(:has(.img)){grid-template-columns:1fr;background:var(--bg);border-radius:16px;padding:36px 44px}
.style-clean .steps:not(:has(.img)){gap:20px}
.style-clean .steps .img{border-radius:14px}
.style-clean .card-title{font-size:30px}
.style-clean .card-body{font-size:23px}
.style-clean .step-no{font-size:19px;color:var(--primary)}
.style-clean .rv{box-shadow:none;border:1px solid color-mix(in srgb,var(--text) 10%,transparent);border-radius:16px}
.style-clean .rv p{font-size:25px}
.style-clean .spec{font-size:24px}
.style-clean .t-notice .title{font-size:38px}
.style-clean .notice li{font-size:22px;padding:20px 4px}
.style-clean .caption.pad{padding:28px 64px 56px;font-size:21px}
.style-clean .btn{font-size:30px;padding:30px 84px}
`;

// ---------------------------------------------------------------- html
const FONT_LINKS = `
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Jua&family=Noto+Serif+KR:wght@400;700;900&display=swap">`;

function buildHtml(page) {
  if (tplModule) {
    return tplModule.buildHtml(page, { esc, photo: photoOf, natRatio: imageRatio, warn: (m) => { if (!warnings.includes(m)) warnings.push(m); } });
  }
  const sections = list(page.sections).map(renderSection).join('\n');
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=${PAGE_WIDTH}">
<title>${esc(page.meta?.productName || '상세페이지')}</title>
${FONT_LINKS}
<style>${themeCss(page.theme)}${CSS}${page.theme?.style === 'clean' ? CLEAN_CSS : ''}${page.customCss || ''}</style>
</head><body><main class="page${page.theme?.style ? ` style-${esc(page.theme.style)}` : ''}">
${sections}
</main></body></html>`;
}

// ---------------------------------------------------------------- chrome / CDP
function findChrome() {
  const c = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].filter(Boolean);
  const hit = c.find((p) => fs.existsSync(p));
  if (!hit) throw new Error('Chrome/Edge 를 찾지 못했습니다. CHROME_PATH 환경변수로 경로를 지정하세요.');
  return hit;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launchChrome() {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hookable-chrome-'));
  const proc = spawn(findChrome(), [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--allow-file-access-from-files', '--remote-debugging-port=0', `--user-data-dir=${userDir}`, 'about:blank',
  ], { stdio: 'ignore' });
  const portFile = path.join(userDir, 'DevToolsActivePort');
  for (let i = 0; i < 150; i++) {
    if (fs.existsSync(portFile)) {
      const port = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim();
      if (port) return { proc, port, userDir };
    }
    await sleep(100);
  }
  proc.kill();
  throw new Error('헤드리스 Chrome 시작 시간 초과');
}

async function connectPage(port) {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const t = targets.find((x) => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(`${msg.error.message}`)) : resolve(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      listeners.get(msg.method).forEach((fn) => fn(msg.params));
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  const once = (method) => new Promise((resolve) => {
    const arr = listeners.get(method) || [];
    const fn = (p) => { listeners.set(method, (listeners.get(method) || []).filter((f) => f !== fn)); resolve(p); };
    arr.push(fn);
    listeners.set(method, arr);
  });
  return { send, once, close: () => ws.close() };
}

async function capture(cdp, clip, scale) {
  const r = await cdp.send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: true,
    clip: { x: 0, y: clip.y, width: PAGE_WIDTH, height: clip.h, scale: 1 },
  });
  return Buffer.from(r.data, 'base64');
}

// ---------------------------------------------------------------- png stitch
// 같은 폭의 PNG(8bit, 비인터레이스)를 세로로 이어 붙인다. 외부 의존성 없이 zlib만 사용.
// 각 조각의 행 필터는 그대로 복사하고, 이전 행을 참조하는 조각 첫 행만 필터를 풀어 None(0)으로 다시 쓴다.
function readPng(buf) {
  let off = 8, ihdr = null;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('latin1', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') ihdr = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), depth: data[8], color: data[9], interlace: data[12] };
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  return { ...ihdr, raw: zlib.inflateSync(Buffer.concat(idat)) };
}

function pngChunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), data])) >>> 0);
  return Buffer.concat([head, data, crc]);
}

function stitchPng(buffers) {
  const imgs = buffers.map(readPng);
  const { width, depth, color } = imgs[0];
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[color];
  if (depth !== 8 || !channels || imgs.some((i) => i.width !== width || i.color !== color || i.depth !== depth || i.interlace)) {
    throw new Error('이어 붙일 수 없는 PNG 형식');
  }
  const bpp = channels, stride = width * bpp + 1;
  const rows = [];
  for (const im of imgs) {
    const raw = Buffer.from(im.raw);
    // 첫 행: 위 행이 0이라고 보고 필터를 푼다
    const f = raw[0], line = raw.subarray(1, stride);
    for (let x = 0; x < line.length; x++) {
      const left = x >= bpp ? line[x - bpp] : 0;
      if (f === 1 || f === 4) line[x] = (line[x] + left) & 255;
      else if (f === 3) line[x] = (line[x] + (left >> 1)) & 255;
    }
    raw[0] = 0;
    rows.push(raw);
  }
  const height = imgs.reduce((a, i) => a + i.height, 0);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = color; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(Buffer.concat(rows), { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// 섹션 경계에서 끊어 한 장당 높이 한계를 넘지 않게 묶는다
function groupParts(secs, scale) {
  const max = Math.floor(MAX_CAPTURE_DEVICE_PX / scale);
  const parts = [];
  let cur = null;
  for (const s of secs) {
    if (!cur || cur.h + s.h > max) { cur = { y: s.y, h: 0 }; parts.push(cur); }
    cur.h += s.h;
  }
  return parts;
}

// ---------------------------------------------------------------- export
// 작업 폴더(projects/<slug>)와 별개로, 찾기 쉬운 <루트>/output/<상품명>/ 에 최종 결과물만 모은다
function defaultOutputRoot(dir) {
  const parent = path.dirname(dir);
  return path.basename(parent) === 'projects' ? path.join(path.dirname(parent), 'output') : path.join(parent, 'output');
}

const safeName = (s) => String(s).replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'detail-page';

function exportResults(page, outDir, opts) {
  const dest = path.join(opts.outputRoot || defaultOutputRoot(projectDir), safeName(page.meta?.productName || path.basename(projectDir)));
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const f of fs.readdirSync(outDir)) {
    if (/^page.*\.png$/.test(f)) fs.copyFileSync(path.join(outDir, f), path.join(dest, f));
  }
  if (fs.existsSync(path.join(outDir, 'sections')) && fs.readdirSync(path.join(outDir, 'sections')).length) {
    fs.cpSync(path.join(outDir, 'sections'), path.join(dest, 'sections'), { recursive: true });
  }
  inlineImages = true;
  fs.writeFileSync(path.join(dest, 'page.html'), buildHtml(page), 'utf8');
  inlineImages = false;
  return dest;
}

// ---------------------------------------------------------------- main
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  projectDir = opts.dir;
  const page = JSON.parse(fs.readFileSync(path.join(projectDir, 'page.json'), 'utf8'));
  tplModule = await loadTemplate(page.template);
  if (tplModule) {
    PAGE_WIDTH = tplModule.WIDTH;
    opts.scale ??= tplModule.DEFAULT_SCALE ?? 1;
  }
  opts.scale ??= 1;
  const htmlPath = path.join(projectDir, 'page.html');
  fs.writeFileSync(htmlPath, buildHtml(page), 'utf8');
  console.log(`HTML: ${htmlPath}`);
  if (missingImages.length) console.log(`이미지 자리표시(${missingImages.length}): ${[...new Set(missingImages)].join(' | ')}`);
  for (const w of warnings) console.log(`규격 경고: ${w}`);
  if (opts.htmlOnly) return;

  const outDir = path.join(projectDir, 'out');
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(outDir, 'sections'), { recursive: true });

  const chrome = await launchChrome();
  try {
    const cdp = await connectPage(chrome.port);
    await cdp.send('Page.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: PAGE_WIDTH, height: 1400, deviceScaleFactor: opts.scale, mobile: false });
    const loaded = cdp.once('Page.loadEventFired');
    await cdp.send('Page.navigate', { url: pathToFileURL(htmlPath).href });
    await Promise.race([loaded, sleep(20000)]);
    const { result } = await cdp.send('Runtime.evaluate', {
      awaitPromise: true, returnByValue: true,
      expression: `(async () => {
        await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 8000))]);
        await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const page = document.querySelector('.page').getBoundingClientRect();
        // data-maxw 가 붙은 글줄이 허용 폭을 넘는지 (하나농수산형: 줄을 직접 끊으므로 넘치면 안 된다)
        // 템플릿 모듈의 블록은 높이가 소수가 될 수 있어 정수로 올린다 (이어 붙일 때 이음매 방지)
        document.querySelectorAll('.tpl .sec').forEach(s => { s.style.height = Math.ceil(s.getBoundingClientRect().height) + 'px'; });
        await new Promise(r => requestAnimationFrame(r));
        // 블록 안쪽이 zoom 으로 확대된 템플릿(하나형 등)은 설계 단위로 되돌려 비교한다
        const zf = (e) => parseFloat(getComputedStyle(e.closest('.in') || document.body).zoom) || 1;
        const tw = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width / zf(e); };
        const over = [...document.querySelectorAll('[data-maxw]')].filter(e => tw(e) > +e.dataset.maxw + 1)
          .map(e => ({ sec: e.closest('.sec')?.dataset.id, text: e.textContent.trim(), w: Math.round(tw(e)), max: +e.dataset.maxw }));
        return { over, left: page.left, secs: [...document.querySelectorAll('.sec')].map(s => {
          const r = s.getBoundingClientRect();
          return { id: s.dataset.id, type: s.dataset.type, y: Math.round(r.top + scrollY), h: Math.round(r.height) };
        }) };
      })()`,
    });
    const { secs, over } = result.value;
    for (const o of over) console.log(`글줄 넘침: [${o.sec}] "${o.text}" ${o.w}px > ${o.max}px`);
    const total = secs.reduce((a, s) => a + s.h, 0);

    // 높이 한계 때문에 조각으로 캡처한 뒤, 한 장짜리 page.png 로 이어 붙인다 (조각도 함께 남김)
    const parts = groupParts(secs, opts.scale);
    const shots = [];
    for (let i = 0; i < parts.length; i++) {
      shots.push(await capture(cdp, parts[i], opts.scale));
      if (parts.length > 1) fs.writeFileSync(path.join(outDir, `page_part${String(i + 1).padStart(2, '0')}.png`), shots[i]);
    }
    fs.writeFileSync(path.join(outDir, 'page.png'), shots.length === 1 ? shots[0] : stitchPng(shots));
    if (opts.sections) {
      for (let i = 0; i < secs.length; i++) {
        const s = secs[i];
        const name = `${String(i + 1).padStart(2, '0')}_${s.type}.png`;
        fs.writeFileSync(path.join(outDir, 'sections', name), await capture(cdp, s, opts.scale));
      }
    }
    fs.writeFileSync(path.join(outDir, 'layout.json'), JSON.stringify({ width: PAGE_WIDTH, scale: opts.scale, totalHeight: total, sections: secs }, null, 2));
    console.log(`PNG: ${outDir} (${secs.length}개 섹션, 전체 ${PAGE_WIDTH}x${total}px @${opts.scale}x, ${parts.length}장)`);
    cdp.close();

    if (opts.export) {
      const exportDir = exportResults(page, outDir, opts);
      console.log(`결과물: ${exportDir}`);
    }
  } finally {
    chrome.proc.kill();
    await sleep(300);
    try { fs.rmSync(chrome.userDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => { console.error(`render 실패: ${e.message}`); process.exit(1); });
