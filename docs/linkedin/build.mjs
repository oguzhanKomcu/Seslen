// LinkedIn kaydırmalı gönderisi için 1080x1350 slaytlar üretir.
// Kullanım: node docs/linkedin/build.mjs  (Chrome ya da Edge gerekir)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const dir = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const out = path.join(dir, 'slides');
fs.mkdirSync(out, { recursive: true });

const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
];
const browser = BROWSERS.find(b => fs.existsSync(b));

const img = name => 'data:image/png;base64,' + fs.readFileSync(path.join(dir, 'src', name)).toString('base64');

const ICON = `<svg viewBox="0 0 108 108" xmlns="http://www.w3.org/2000/svg">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2DD4BF"/><stop offset="1" stop-color="#4F6FE0"/></linearGradient></defs>
  <rect width="108" height="108" rx="26" fill="url(#g)"/>
  <g transform="translate(24 24) scale(2.5)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <g transform="translate(-3 0)"><path d="M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0"/><path d="M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4"/></g>
    <path d="M18.24 7.76a6 6 0 0 1 0 8.48"/><path d="M20.36 5.64a9 9 0 0 1 0 12.72" stroke-opacity="0.6"/>
  </g></svg>`;

const css = `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1080px; height: 1350px; overflow: hidden; }
body {
  font-family: 'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif;
  color: #F4F6FB; background: #0A0F1E; position: relative;
}
.glow { position: absolute; inset: 0; background:
  radial-gradient(900px 700px at 85% 0%, rgba(45,212,191,.22), transparent 60%),
  radial-gradient(800px 700px at 0% 100%, rgba(91,141,239,.22), transparent 60%); }
.page { position: relative; height: 100%; padding: 84px 84px 0; display: flex; flex-direction: column; }
.kicker { display: inline-flex; align-items: center; gap: 12px; font-size: 26px; font-weight: 700;
  letter-spacing: 3px; text-transform: uppercase; color: var(--c, #2DD4BF); }
.kicker i { width: 12px; height: 12px; border-radius: 6px; background: var(--c, #2DD4BF); }
h1 { font-size: 76px; line-height: 1.05; font-weight: 800; letter-spacing: -1.5px; margin-top: 22px; }
p.lead { font-size: 34px; line-height: 1.4; color: #A3AEC4; margin-top: 22px; max-width: 880px; }
.phone-wrap { flex: 1; display: flex; justify-content: center; align-items: flex-start; margin-top: 48px; }
.phone { width: 432px; border-radius: 64px; padding: 16px; background: #1B2236;
  box-shadow: 0 0 0 2px rgba(255,255,255,.08), 0 40px 120px rgba(0,0,0,.6), 0 0 120px var(--shadow, rgba(45,212,191,.18)); }
.screen { width: 400px; height: 820px; border-radius: 44px; overflow: hidden; background: #0A0F1E; }
/* Durum çubuğunu ve sağ kenardaki Samsung Edge panel tutamacını gizle */
.screen img, .screen canvas { width: 102%; display: block; margin-top: -34px; }
.foot { position: absolute; left: 84px; right: 84px; bottom: 56px; display: flex; justify-content: space-between;
  align-items: center; font-size: 24px; color: #6F7A93; }
.brand { display: flex; align-items: center; gap: 14px; font-weight: 700; color: #F4F6FB; font-size: 28px; }
.brand svg { width: 44px; height: 44px; }
.dots { display: flex; gap: 10px; }
.dots b { width: 12px; height: 12px; border-radius: 6px; background: #232F52; }
.dots b.on { background: #F4F6FB; width: 34px; }
`;

const foot = n => `<div class="foot"><div class="brand">${ICON}Seslen</div>
  <div class="dots">${[1, 2, 3, 4, 5, 6].map(i => `<b class="${i === n ? 'on' : ''}"></b>`).join('')}</div></div>`;

// mask: [x, y, w, h] — bu bölge, hemen üstündeki pikselin rengiyle boyanır (yeni sürümde olmayan "Test" etiketi).
const shotHtml = (shot, mask) => !mask ? `<img src="${img(shot)}">` : `<canvas id="c"></canvas><script>
  const im = new Image(); im.onload = () => { const c = document.getElementById('c'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0); const [x, y, w, h] = ${JSON.stringify(mask)};
    const p = g.getImageData(x, y - 6, 1, 1).data; g.fillStyle = 'rgb(' + p[0] + ',' + p[1] + ',' + p[2] + ')'; g.fillRect(x, y, w, h); };
  im.src = '${img(shot)}';</script>`;

const feature = (n, { kicker, color, title, lead, shot, shadow, mask }) => `
<div class="glow"></div>
<div class="page" style="--c:${color};--shadow:${shadow}">
  <div><span class="kicker"><i></i>${kicker}</span></div>
  <h1>${title}</h1>
  <p class="lead">${lead}</p>
  <div class="phone-wrap"><div class="phone"><div class="screen">${shotHtml(shot, mask)}</div></div></div>
</div>

${foot(n)}`;

const slides = [
  // 1. Kapak
  `<div class="glow" style="background:
      radial-gradient(1000px 800px at 80% 10%, rgba(45,212,191,.35), transparent 60%),
      radial-gradient(900px 800px at 10% 95%, rgba(91,141,239,.35), transparent 60%)"></div>
   <div class="page" style="justify-content:center;padding-bottom:120px">
     <div style="width:200px;height:200px;filter:drop-shadow(0 30px 60px rgba(45,212,191,.35))">${ICON}</div>
     <h1 style="font-size:132px;margin-top:56px">Seslen</h1>
     <p class="lead" style="font-size:52px;color:#F4F6FB;font-weight:600;line-height:1.25;margin-top:28px">
       Duyamadığınız sesleri<br><span style="color:#2DD4BF">hissedin.</span></p>
     <p class="lead" style="margin-top:44px">İşitme engelliler için çevredeki önemli sesleri titreşime, ışığa ve
       tam ekran uyarıya dönüştüren ücretsiz Android uygulaması.</p>
   </div>
   <div class="foot"><div style="font-size:26px">Kaydırın →</div>
     <div class="dots">${[1, 2, 3, 4, 5, 6].map(i => `<b class="${i === 1 ? 'on' : ''}"></b>`).join('')}</div></div>`,

  // 2. Tehlike uyarısı
  feature(2, {
    kicker: 'Tehlike sesleri', color: '#F43F5E', shadow: 'rgba(244,63,94,.25)',
    title: 'Arkanızdaki kornayı<br>kaçırmayın.',
    lead: 'Korna, siren, yangın alarmı… Ekran kapalıyken bile tam ekran uyarı açılır; siz TAMAM’a basana kadar titreşir.',
    shot: 'horn.png',
    mask: [300, 1370, 480, 90],
  }),

  // 3. İsim
  feature(3, {
    kicker: 'İsim algılama', color: '#2DD4BF', shadow: 'rgba(45,212,191,.25)',
    title: 'Size seslenildiğini<br>bilin.',
    lead: 'Adınızı ya da “anne”, “baba” gibi kelimeleri ekleyin. Biri size seslendiğinde ekranda görün.',
    shot: 'name.png',
  }),

  // 4. Titreşim desenleri
  feature(4, {
    kicker: 'Titreşim desenleri', color: '#A78BFA', shadow: 'rgba(167,139,250,.22)',
    title: 'Her sesin kendi<br>titreşimi var.',
    lead: 'Kapı zili, bebek ağlaması, köpek, telefon, cam kırılması… Telefona bakmadan neyin olduğunu hissedin.',
    shot: 'sounds.png',
  }),

  // 5. Dinleme
  feature(5, {
    kicker: 'Gizlilik ve pil', color: '#5B8DEF', shadow: 'rgba(91,141,239,.25)',
    title: 'Sizin için dinler,<br>kimseyle paylaşmaz.',
    lead: 'Tüm analiz telefonda yapılır; ses kaydedilmez, internete gönderilmez. Gün boyu çalışacak kadar pil dostu.',
    shot: 'home.png',
  }),

  // 6. Kapanış
  `<div class="glow" style="background:
      radial-gradient(1000px 800px at 20% 10%, rgba(91,141,239,.3), transparent 60%),
      radial-gradient(900px 800px at 90% 95%, rgba(45,212,191,.3), transparent 60%)"></div>
   <div class="page" style="justify-content:center;align-items:center;text-align:center;padding-bottom:140px">
     <div style="width:160px;height:160px">${ICON}</div>
     <h1 style="font-size:88px;margin-top:48px">Ücretsiz ve<br>açık kaynak.</h1>
     <p class="lead" style="margin-top:32px">Hangi sesler eksik, ne işinize yarardı?<br>
       İşitme engelli bireylerin ve ailelerinin görüşlerini bekliyorum.</p>
     <div style="margin-top:64px;padding:26px 44px;border-radius:999px;background:#F4F6FB;color:#0A0F1E;
       font-size:34px;font-weight:700">github.com/oguzhanKomcu/Seslen</div>
     <p class="lead" style="font-size:26px;margin-top:28px;color:#6F7A93">Android 9 ve üstü · Türkçe · İnternetsiz çalışır</p>
   </div>
   <div class="foot" style="justify-content:flex-end">
     <div class="dots">${[1, 2, 3, 4, 5, 6].map(i => `<b class="${i === 6 ? 'on' : ''}"></b>`).join('')}</div></div>`,
];

const tmp = path.join(out, '_tmp.html');
slides.forEach((body, i) => {
  fs.writeFileSync(tmp, `<!doctype html><html lang="tr"><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`);
  const file = path.join(out, `seslen-${i + 1}.png`);
  execFileSync(browser, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--window-size=1080,1350', '--virtual-time-budget=3000', `--screenshot=${file}`, 'file:///' + tmp.replace(/\\/g, '/'),
  ], { stdio: 'ignore' });
  console.log(file);
});
fs.rmSync(tmp);
