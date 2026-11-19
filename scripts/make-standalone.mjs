import fs from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd();
const base=path.join(root,'dist/client');
const index=await fs.readFile(path.join(base,'index.html'),'utf8');
const jsPath=index.match(/src="([^"]+\.js)"/)[1];
const cssPath=index.match(/href="([^"]+\.css)"/)[1];
let js=await fs.readFile(path.join(base,jsPath),'utf8');
let css=await fs.readFile(path.join(base,cssPath),'utf8');
for(const url of [...css.matchAll(/url\(([^)]+)\)/g)]){
  const name=url[1].replace(/["']/g,'');
  if(name.startsWith('data:'))continue;
  const buffer=await fs.readFile(path.join(base,name));
  const mime=name.endsWith('woff2')?'font/woff2':'font/woff';
  css=css.replace(url[0],`url(data:${mime};base64,${buffer.toString('base64')})`);
}
// The browser build downloads OCR assets on demand. Embed them for the standalone file.
const ocrAsset = /"\/assets\/((?:worker\.min|tesseract-core-lstm\.wasm|(?:chi_sim|eng)\.traineddata)-[^"/]+\.(?:js|gz))"/g;
for (const match of js.matchAll(ocrAsset)) {
  const buffer = await fs.readFile(path.join(base, "assets", match[1]));
  const type = match[1].endsWith(".gz") ? "application/gzip" : "text/javascript";
  js = js.replace(match[0], JSON.stringify("data:" + type + ";base64," + buffer.toString("base64")));
}
js=js.replace(/<\/script/gi,'<\\/script');
const logo=await fs.readFile(path.join(root,'src/assets/logo.svg'));
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AILearner</title><link rel="icon" href="data:image/svg+xml;base64,${logo.toString('base64')}"><style>${css}</style></head><body><div id="root"></div><script type="module" src="data:text/javascript;base64,${Buffer.from(js).toString('base64')}"></script></body></html>`;
await fs.writeFile(path.join(root,'preview.html'),html);
if (!process.argv.includes('--project-only')) await fs.writeFile(path.join(root,'..','学习助手预览.html'),html);
console.log('Created standalone HTML with embedded scripts, styles, icons, and Geist fonts.');
