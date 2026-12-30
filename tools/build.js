// Сборка в один HTML-файл без внешних зависимостей: dist/index.html (автономный) и dist/artifact.html (для превью).
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const order = ['config', 'format', 'i18n_new', 'lang_pl', 'lang_uk', 'lang_de', 'lang_es', 'lang_pt', 'lang_fr', 'lang_tr', 'lang_it', 'i18n', 'icons', 'sound', 'tutorial', 'economy', 'market', 'news', 'worldmap', 'billing', 'ads', 'cloud', 'north', 'state', 'tasks', 'game', 'report', 'portscene', 'northui', 'ui', 'main'];
let js = '';
for (const m of order) {
  let src = fs.readFileSync(path.join(root, 'src', m + '.js'), 'utf8');
  const names = [];
  src = src.replace(/^import \* as (\w+) from '\.\/(\w+)\.js';?$/gm, (_, a, f) => `const ${a} = M_${f};`);
  src = src.replace(/^import \{([^}]*)\} from '\.\/(\w+)\.js';?$/gm, (_, a, f) => `const {${a}} = M_${f};`);
  src = src.replace(/^export (async function|function|const|let) (\w+)/gm, (_, k, n) => { names.push(n); return `${k} ${n}`; });
  js += `const M_${m} = (function () {\n${src}\nreturn { ${names.join(', ')} };\n})();\n`;
}
const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const body = html.match(/<body>([\s\S]*)<\/body>/)[1].replace(/<script type="module"[^>]*><\/script>/, '');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/index.html'),
  `<!doctype html>\n<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Бизнес-империя</title>\n<meta name="theme-color" content="#0f766e"><link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png">\n<style>${css}</style></head><body>${body}<script>\n${js}\n</script><script>if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});</script></body></html>\n`);
fs.writeFileSync(path.join(root, 'dist/artifact.html'),
  `<title>Бизнес-империя</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;800&family=Unbounded:wght@500;700&display=swap">\n<style>${css}</style>${body}<script>\n${js}\n</script>\n`);
// PWA: манифест, иконки и сервис-воркер (версия кэша = время сборки)
for (const f of fs.readdirSync(path.join(root, 'public'))) {
  let d = fs.readFileSync(path.join(root, 'public', f));
  if (f === 'sw.js') d = d.toString('utf8').replace('__BUILD__', String(Date.now()));
  if (f !== 'icon.svg') fs.writeFileSync(path.join(root, 'dist', f), d);
}
console.log('built', fs.statSync(path.join(root, 'dist/index.html')).size, 'bytes');
