// src/ 를 index.html 한 파일로 묶습니다.  실행: npm run build
import { build, transform } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const js = await build({
  entryPoints: ['src/main.jsx'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  jsx: 'automatic',
  jsxImportSource: 'preact',
  charset: 'utf8',
  legalComments: 'none',
  loader: { '.png': 'dataurl', '.webp': 'dataurl' },
  define: { 'process.env.NODE_ENV': '"production"' },
  write: false,
});
const css = await transform(await readFile('src/styles.css', 'utf8'), { loader: 'css', minify: true, charset: 'utf8' });

const script = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const favicon = `data:image/png;base64,${(await readFile('assets/icons/favicon-64.png')).toString('base64')}`;

// 휴대폰에서는 화면이 커 보이지 않게 85% 크기를 기본으로
const viewport = 'width=device-width, initial-scale=1, viewport-fit=cover';
const phoneScale = `if(Math.min(screen.width,screen.height)<600)document.querySelector('meta[name=viewport]').content='${viewport.replace('initial-scale=1', 'initial-scale=0.85')}'`;

const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="${viewport}">
<script>${phoneScale}</script>
<meta name="robots" content="noindex">
<title>ELMU 모의고사 관리</title>
<link rel="icon" type="image/png" href="${favicon}">
<link rel="apple-touch-icon" href="assets/icons/icon-180.png">
<link rel="manifest" href="assets/manifest.webmanifest">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="ELMU">
<meta name="theme-color" content="#ffffff">
<style>${css.code}</style>
</head>
<body>
<div id="app"></div>
<div id="print-root"></div>
<script>${script}</script>
</body>
</html>
`;
await writeFile('index.html', html);
console.log(`index.html ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
