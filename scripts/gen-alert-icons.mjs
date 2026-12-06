// lucide ikonlarını Android VectorDrawable'a çevirir (tam ekran uyarı ve bildirim için).
// Kullanım: node scripts/gen-alert-icons.mjs
import fs from 'node:fs';
import path from 'node:path';

const ICONS = {
  door: 'door-open', horn: 'car', siren: 'siren', alarm: 'flame', baby: 'baby', dog: 'dog',
  phone: 'phone-call', glass: 'glass-water', name: 'speech', custom: 'sparkles',
};
const src = path.resolve('node_modules/lucide-react-native/dist/esm/icons');
const out = path.resolve('android/app/src/main/res/drawable');

const n = v => Number(v ?? 0);
function toPath(tag, a) {
  switch (tag) {
    case 'path': return a.d;
    case 'line': return `M${a.x1} ${a.y1}L${a.x2} ${a.y2}`;
    case 'polyline': case 'polygon': {
      const p = a.points.trim().split(/[\s,]+/);
      let d = `M${p[0]} ${p[1]}`;
      for (let i = 2; i < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
      return tag === 'polygon' ? d + 'Z' : d;
    }
    case 'circle': {
      const cx = n(a.cx), cy = n(a.cy), r = n(a.r);
      return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
    }
    case 'ellipse': {
      const cx = n(a.cx), cy = n(a.cy), rx = n(a.rx), ry = n(a.ry);
      return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0`;
    }
    case 'rect': {
      const x = n(a.x), y = n(a.y), w = n(a.width), h = n(a.height);
      const r = Math.min(n(a.rx ?? a.ry), w / 2, h / 2);
      if (!r) return `M${x} ${y}h${w}v${h}h${-w}Z`;
      return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}` +
        `h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
    }
    default: throw new Error('desteklenmeyen öğe: ' + tag);
  }
}

for (const [id, file] of Object.entries(ICONS)) {
  const text = fs.readFileSync(path.join(src, file + '.mjs'), 'utf8');
  // Paket içindeki ikon dosyası react-native'i içe aktardığından, yalnızca veri dizisini metinden okuyoruz.
  const __iconNode = new Function('return ' + text.match(/node: (\[[\s\S]*?\n {2}\])/)[1])();
  const paths = __iconNode.map(([tag, a]) =>
    `  <path android:pathData="${toPath(tag, a)}" android:strokeColor="#FFFFFF" android:strokeWidth="2"\n` +
    `      android:strokeLineCap="round" android:strokeLineJoin="round" android:fillColor="#00000000"/>`).join('\n');
  fs.writeFileSync(path.join(out, `ic_alert_${id}.xml`),
    `<?xml version="1.0" encoding="utf-8"?>\n<!-- ${file} (lucide, ISC). scripts/gen-alert-icons.mjs tarafından üretildi. -->\n` +
    `<vector xmlns:android="http://schemas.android.com/apk/res/android"\n    android:width="24dp" android:height="24dp"\n` +
    `    android:viewportWidth="24" android:viewportHeight="24">\n${paths}\n</vector>\n`);
  console.log('ic_alert_' + id, __iconNode.map(x => x[0]).join(','));
}
