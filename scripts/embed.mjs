// Junta o build em um único arquivo HTML (sem <html>/<head>) para a prévia incorporada.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const dir = 'dist-embed/assets';
const files = readdirSync(dir);
const css = files.filter((f) => f.endsWith('.css')).map((f) => readFileSync(`${dir}/${f}`, 'utf8')).join('\n');
const js = files.filter((f) => f.endsWith('.js')).map((f) => readFileSync(`${dir}/${f}`, 'utf8')).join('\n');
const html = `<title>Aposentados do Arthur F.C</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@600;700;800&display=swap">
<style>${css}</style>
<div id="root"></div>
<script type="module">${js.replace(/<\/script/g, '<\\/script')}</script>
`;
writeFileSync('dist-embed/racha-facil.html', html);
console.log('dist-embed/racha-facil.html', (html.length / 1024).toFixed(0) + ' KB');
