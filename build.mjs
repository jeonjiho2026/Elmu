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
  define: { 'process.env.NODE_ENV': '"production"' },
  write: false,
});
const css = await transform(await readFile('src/styles.css', 'utf8'), { loader: 'css', minify: true, charset: 'utf8' });

const script = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%234453d6'/%3E%3Ccircle cx='11' cy='21' r='5' fill='%2367d3a8'/%3E%3Ccircle cx='22' cy='13' r='5' fill='%23ff7fae'/%3E%3C/svg%3E";

const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>ELMU 모의고사 관리</title>
<link rel="icon" href="${icon}">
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
