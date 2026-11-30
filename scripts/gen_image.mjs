#!/usr/bin/env node
// 부족한 상세페이지 컷을 OpenAI 이미지 API 로 생성한다.
// --ref 를 주면 /v1/images/edits 로 실제 상품 사진을 참조해 상품 외형을 유지한다.
//
// 사용법:
//   node gen_image.mjs --prompt "..." --out <file.png> [--ref a.jpg --ref b.jpg]
//                      [--size 1024x1024|1024x1536|1536x1024] [--quality low|medium|high]
//                      [--model gpt-image-2] [--dry-run]
//
// API 키: 환경변수 OPENAI_API_KEY, 없으면 현재 폴더부터 위로 올라가며 .env 를 찾는다.
// 모델:   --model > 환경변수/.env OPENAI_IMAGE_MODEL > gpt-image-2

import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const o = { refs: [], size: '1024x1024', quality: 'high', dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--prompt') o.prompt = argv[++i];
    else if (a === '--prompt-file') o.prompt = fs.readFileSync(argv[++i], 'utf8');
    else if (a === '--out') o.out = argv[++i];
    else if (a === '--ref') o.refs.push(argv[++i]);
    else if (a === '--size') o.size = argv[++i];
    else if (a === '--quality') o.quality = argv[++i];
    else if (a === '--model') o.model = argv[++i];
    else if (a === '--dry-run') o.dryRun = true;
  }
  if (!o.prompt || !o.out) {
    console.error('usage: node gen_image.mjs --prompt "..." --out file.png [--ref img ...] [--size WxH] [--quality high]');
    process.exit(2);
  }
  return o;
}

function readDotEnv() {
  const env = {};
  let dir = process.cwd();
  for (;;) {
    const f = path.join(dir, '.env');
    if (fs.existsSync(f)) {
      for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && !(m[1] in env)) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    }
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return env;
}

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const dotenv = readDotEnv();
  const key = process.env.OPENAI_API_KEY || dotenv.OPENAI_API_KEY;
  const model = o.model || process.env.OPENAI_IMAGE_MODEL || dotenv.OPENAI_IMAGE_MODEL || 'gpt-image-2';
  for (const r of o.refs) {
    if (!fs.existsSync(r)) throw new Error(`참조 이미지 없음: ${r}`);
    if (!MIME[path.extname(r).toLowerCase()]) throw new Error(`지원하지 않는 참조 형식(png/jpg/webp만): ${r}`);
  }
  const mode = o.refs.length ? 'edits' : 'generations';
  if (o.dryRun) {
    console.log(JSON.stringify({ mode, model, size: o.size, quality: o.quality, refs: o.refs, out: o.out, hasKey: !!key, prompt: o.prompt }, null, 2));
    return;
  }
  if (!key) throw new Error('OPENAI_API_KEY 가 없습니다. 프로젝트 루트 .env 에 OPENAI_API_KEY=sk-... 를 넣어 주세요.');

  let res;
  if (mode === 'edits') {
    const form = new FormData();
    form.append('model', model);
    form.append('prompt', o.prompt);
    form.append('size', o.size);
    form.append('quality', o.quality);
    form.append('n', '1');
    for (const r of o.refs) {
      form.append('image[]', new Blob([fs.readFileSync(r)], { type: MIME[path.extname(r).toLowerCase()] }), path.basename(r));
    }
    res = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form });
  } else {
    res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt: o.prompt, size: o.size, quality: o.quality, n: 1 }),
    });
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${body?.error?.message || JSON.stringify(body).slice(0, 400)}`);
  const item = body.data?.[0];
  let buf;
  if (item?.b64_json) buf = Buffer.from(item.b64_json, 'base64');
  else if (item?.url) buf = Buffer.from(await (await fetch(item.url)).arrayBuffer());
  else throw new Error('응답에 이미지가 없습니다.');
  fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true });
  fs.writeFileSync(o.out, buf);
  const usage = body.usage ? ` tokens=${body.usage.total_tokens}` : '';
  console.log(`생성됨: ${o.out} (${mode}, ${model}, ${o.size}, ${o.quality}${usage})`);
}

main().catch((e) => { console.error(`gen_image 실패: ${e.message}`); process.exit(1); });
