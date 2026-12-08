// После сборки вписывает в dist/sw.js список всех файлов и хеш версии (офлайн-кеш целиком).
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const dist = 'dist'; const out = []; const h = crypto.createHash('sha1'); let bytes = 0;
(function walk(d) {
  for (const f of fs.readdirSync(d).sort()) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) { walk(p); continue; }
    const rel = path.relative(dist, p).split(path.sep).join('/');
    if (rel === 'sw.js' || rel.endsWith('.map')) continue;
    const buf = fs.readFileSync(p); bytes += buf.length; out.push('./' + rel); h.update(rel); h.update(buf);
  }
})(dist);
out.push('./');
const swPath = path.join(dist, 'sw.js');
fs.writeFileSync(swPath, fs.readFileSync(swPath, 'utf8').replace('__VER__', h.digest('hex').slice(0, 10)).replace('__FILES__', JSON.stringify(out)));
console.log(`sw: ${out.length} файлов, ${(bytes / 1048576).toFixed(2)} МБ`);
