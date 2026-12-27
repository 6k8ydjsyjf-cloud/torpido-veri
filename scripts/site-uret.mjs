/**
 * Torpido · Akaryakıt Fiyatları — statik site üreticisi.
 * yakit.json + markalar.json → _site/ (GitHub Pages). Her veri güncellemesinden sonra çalışır.
 * Amaç: "<il> benzin fiyatı" aramalarından gelenleri Torpido'ya yönlendirmek.
 * Kaynak: EPDK İllere Göre Akaryakıt Bayi Fiyatları (dağıtıcıların EPDK'ya bildirimi).
 */
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";

const TABAN_URL = (process.env.SITE_URL || "https://6k8ydjsyjf-cloud.github.io/torpido-veri").replace(/\/$/, "");
const CIKTI = "_site";
const PLAY = (kampanya) =>
  `https://play.google.com/store/apps/details?id=com.noventra.torpido&referrer=${encodeURIComponent(`utm_source=site&utm_medium=web&utm_campaign=${kampanya}`)}`;

const yakit = JSON.parse(await readFile("yakit.json", "utf8"));
let markalar = { iller: {} };
try { markalar = JSON.parse(await readFile("markalar.json", "utf8")); } catch {}

const TZ = "Europe/Istanbul";
const bugun = new Date();
const tarihUzun = (d) => new Date(d).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: TZ });
const tarihKisa = (d) => new Date(d).toLocaleDateString("tr-TR", { day: "numeric", month: "long", timeZone: TZ });
const saat = (d) => new Date(d).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const tl = (n) => n == null ? "—" : n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tl0 = (n) => Math.round(n).toLocaleString("tr-TR");
const kac = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const baslikHarf = (s) => s.toLocaleLowerCase("tr-TR").split(/\s+/).map((k) => k ? k.charAt(0).toLocaleUpperCase("tr-TR") + k.slice(1) : k).join(" ");
const slug = (s) => s.toLocaleLowerCase("tr-TR").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o")
  .replace(/ş/g, "s").replace(/ü/g, "u").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** Bulunma eki: İzmir'de, Adana'da, Sinop'ta, İstanbul Avrupa Yakası'nda */
function de(ad) {
  const k = ad.toLocaleLowerCase("tr-TR");
  const unluler = k.match(/[aeıioöuü]/g) || ["a"];
  const son = unluler[unluler.length - 1];
  const kalin = "aıou".includes(son);
  if (/yakası$/.test(k)) return `${ad}'nda`;
  const sert = /[fstkçşhp]$/.test(k);
  return `${ad}'${sert ? "t" : "d"}${kalin ? "a" : "e"}`;
}
const ortanca = (v) => { const a = v.filter((x) => x != null).sort((x, y) => x - y); if (!a.length) return null; const o = a.length >> 1; return a.length % 2 ? a[o] : (a[o - 1] + a[o]) / 2; };

/** İl ortancasından %2'den fazla sapan bildirimleri (hatalı/eski) çıkar; iki yakıtı da makul olan kalır. */
function makulMarkalar(liste) {
  const mb = ortanca(liste.map((m) => m.benzin)), mm = ortanca(liste.map((m) => m.motorin));
  const iyi = (v, o) => v != null && o != null && Math.abs(v - o) / o <= 0.02;
  return liste.filter((m) => m.marka.trim().length >= 2 && iyi(m.benzin, mb) && iyi(m.motorin, mm));
}
const iller = Object.entries(yakit.iller).map(([kod, f]) => {
  let ad = baslikHarf(f.ad);
  if (/^İstanbul (Avrupa|Anadolu)$/.test(ad)) ad += " Yakası";
  return { ...f, kod, ad, slug: slug(ad), markalar: makulMarkalar(markalar.iller?.[kod] || []) };
}).sort((a, b) => a.ad.localeCompare(b.ad, "tr-TR"));

const trBenzin = ortanca(iller.map((i) => i.benzin));
const trMotorin = ortanca(iller.map((i) => i.motorin));
const kontrol = yakit.kontrol || yakit.guncelleme;

function sonDegisim(il, tur) {
  const onceki = il[tur + "Onceki"], zaman = il[tur + "Degisim"];
  if (onceki == null || !zaman || il[tur] == null) return null;
  const fark = Math.round((il[tur] - onceki) * 100) / 100;
  if (!fark) return null;
  return { fark, zaman };
}
const degisimMetni = (d, tur) => d
  ? `${tarihKisa(d.zaman)} tarihinde ${tur}e <b class="${d.fark > 0 ? "zam" : "ind"}">${tl(Math.abs(d.fark))}₺ ${d.fark > 0 ? "zam" : "indirim"}</b> geldi`
  : `Son günlerde ${tur} fiyatında değişiklik yok`;

const CSS = `*{box-sizing:border-box;margin:0;padding:0}body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#0B0F14;color:#E8ECF1;line-height:1.5}
a{color:#F5B849;text-decoration:none}a:hover{text-decoration:underline}.k{max-width:760px;margin:0 auto;padding:20px 16px 48px}
header{display:flex;align-items:center;gap:10px;padding:6px 0 18px;border-bottom:1px solid #1E252E;margin-bottom:22px}header b{font-size:17px}header span{color:#8B95A3;font-size:13px}
.logo{width:30px;height:30px;border-radius:8px;background:#F5B849;display:inline-flex;align-items:center;justify-content:center;color:#0B0F14;font-weight:900}
h1{font-size:27px;line-height:1.25;letter-spacing:-.3px;margin-bottom:6px}h2{font-size:19px;margin:30px 0 12px}.alt{color:#8B95A3;font-size:14px}
.kartlar{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:20px 0}.kart{background:#131921;border:1px solid #1E252E;border-radius:14px;padding:16px}
.kart .e{color:#8B95A3;font-size:13px}.kart .f{font-size:32px;font-weight:800;letter-spacing:-.5px}.kart .f small{font-size:15px;color:#8B95A3;font-weight:500}.kart .d{font-size:12.5px;color:#AEB6C2;margin-top:4px}
.zam{color:#F0795B}.ind{color:#4CC38A}table{width:100%;border-collapse:collapse;font-size:14.5px}th,td{text-align:left;padding:10px 8px;border-bottom:1px solid #1E252E}th{color:#8B95A3;font-weight:600;font-size:12.5px}td.s,th.s{text-align:right;font-variant-numeric:tabular-nums}
.cta{display:flex;gap:14px;align-items:center;background:linear-gradient(135deg,#2a2210,#131921);border:1px solid #4a3a14;border-radius:16px;padding:18px;margin:26px 0}
.cta p{font-size:14px;color:#D8DEE6}.cta b{display:block;font-size:16px;color:#fff;margin-bottom:2px}.btn{flex-shrink:0;background:#F5B849;color:#0B0F14!important;font-weight:800;padding:11px 16px;border-radius:11px;white-space:nowrap}
.btn:hover{text-decoration:none;filter:brightness(1.05)}input{width:100%;padding:12px 14px;border-radius:11px;border:1px solid #2A313B;background:#131921;color:#E8ECF1;font-size:15px;margin-bottom:10px}
.sss details{background:#131921;border:1px solid #1E252E;border-radius:12px;padding:12px 14px;margin-bottom:8px}.sss summary{cursor:pointer;font-weight:600}.sss p{color:#AEB6C2;font-size:14px;margin-top:8px}
footer{margin-top:36px;padding-top:16px;border-top:1px solid #1E252E;color:#6B7583;font-size:12.5px}.etiket{display:inline-block;font-size:11px;background:#1E252E;color:#AEB6C2;border-radius:6px;padding:1px 6px;margin-left:6px}
@media(max-width:480px){h1{font-size:23px}.kart .f{font-size:27px}.cta{flex-direction:column;align-items:flex-start}}`;

function sayfa({ baslik, aciklama, yol, govde, jsonld = [] }) {
  const url = `${TABAN_URL}${yol}`;
  return `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${kac(baslik)}</title><meta name="description" content="${kac(aciklama)}"><link rel="canonical" href="${url}">
<meta property="og:title" content="${kac(baslik)}"><meta property="og:description" content="${kac(aciklama)}"><meta property="og:url" content="${url}"><meta property="og:type" content="website"><meta property="og:locale" content="tr_TR">
<meta name="theme-color" content="#0B0F14"><style>${CSS}</style>
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join("")}</head>
<body><div class="k"><header><span class="logo">T</span><div><b><a href="${TABAN_URL}/" style="color:#fff">Torpido · Akaryakıt Fiyatları</a></b><br><span>81 ilde güncel benzin ve motorin</span></div></header>
${govde}
<footer>Fiyatlar, akaryakıt dağıtım şirketlerinin EPDK'ya il bazında bildirdiği bayi fiyatlarıdır (EPDK İllere Göre Akaryakıt Bayi Fiyatları). İl fiyatı olarak Opet'in bildirimi esas alınır. İstasyondaki pompa fiyatı ilçeye ve istasyona göre farklı olabilir. Bu site hiçbir akaryakıt şirketiyle bağlantılı değildir.<br>
Son kontrol: ${tarihUzun(kontrol)} ${saat(kontrol)} · <a href="${PLAY("footer")}">Torpido – Yakıt ve Masraf Takip</a> · Noventra Studios</footer></div></body></html>`;
}

const cta = (kampanya, ilAd) => `<div class="cta"><div><b>${ilAd ? kac(de(ilAd)) : "İlinde"} zam gelince haberin olsun</b><p>Torpido; benzin veya motorin fiyatı değişince bildirim gönderir, yakıt ve araç masraflarını internetsiz takip eder. Ücretsiz.</p></div><a class="btn" href="${PLAY(kampanya)}" rel="nofollow">Torpido'yu indir</a></div>`;

await rm(CIKTI, { recursive: true, force: true });
await mkdir(CIKTI, { recursive: true });

// ───── İl sayfaları ─────
for (const il of iller) {
  const db = sonDegisim(il, "benzin"), dm = sonDegisim(il, "motorin");
  const farkB = il.benzin != null && trBenzin ? il.benzin - trBenzin : null;
  const markaSatirlari = il.markalar.slice(0, 15).map((m) =>
    `<tr><td>${kac(m.marka)}${m.marka === "OPET" ? '<span class="etiket">il fiyatı</span>' : ""}</td><td class="s">${tl(m.benzin)}</td><td class="s">${tl(m.motorin)}</td></tr>`).join("");
  const enUcuzB = il.markalar.filter((m) => m.benzin != null).sort((a, b) => a.benzin - b.benzin)[0];
  const baslik = `${il.ad} Benzin ve Motorin Fiyatı Bugün (${tarihKisa(bugun)} ${bugun.toLocaleDateString("tr-TR", { year: "numeric", timeZone: TZ })})`;
  const aciklama = `${de(il.ad)} bugün benzin ${tl(il.benzin)}₺, motorin ${tl(il.motorin)}₺. Markalara göre fiyatlar, son zam ve indirimler, depo doldurma maliyeti.`;
  const sss = [
    [`${de(il.ad)} benzin kaç lira?`, `${tarihKisa(kontrol)} itibarıyla ${de(il.ad)} kurşunsuz benzinin litresi ${tl(il.benzin)}₺. ${degisimMetni(db, "benzin").replace(/<[^>]+>/g, "")}.`],
    [`${de(il.ad)} motorin kaç lira?`, `${tarihKisa(kontrol)} itibarıyla ${de(il.ad)} motorinin litresi ${tl(il.motorin)}₺. ${degisimMetni(dm, "motorin").replace(/<[^>]+>/g, "")}.`],
    [`${de(il.ad)} en ucuz benzin hangi markada?`, enUcuzB ? `EPDK bildirimlerine göre ${de(il.ad)} en düşük benzin fiyatını ${enUcuzB.marka} bildirdi: ${tl(enUcuzB.benzin)}₺. İstasyon fiyatı farklı olabilir.` : "Bu il için marka verisi şu an yok."],
  ];
  const govde = `<h1>${kac(il.ad)} benzin ve motorin fiyatı bugün</h1><p class="alt">${tarihUzun(bugun)} · son kontrol ${saat(kontrol)}</p>
<div class="kartlar"><div class="kart"><div class="e">Benzin (95)</div><div class="f">${tl(il.benzin)}<small>₺/L</small></div><div class="d">${degisimMetni(db, "benzin")}</div></div>
<div class="kart"><div class="e">Motorin</div><div class="f">${tl(il.motorin)}<small>₺/L</small></div><div class="d">${degisimMetni(dm, "motorin")}</div></div></div>
${farkB != null ? `<p class="alt">${de(il.ad)} benzin, Türkiye ortancasından (${tl(trBenzin)}₺) ${Math.abs(farkB) < 0.01 ? "farksız" : `${tl(Math.abs(farkB))}₺ ${farkB > 0 ? "pahalı" : "ucuz"}`}.</p>` : ""}
${cta(il.slug, il.ad)}
<h2>Depo doldurmak kaça mal olur?</h2><table><tr><th>Depo</th><th class="s">Benzin</th><th class="s">Motorin</th></tr>
${[40, 50, 60].map((l) => `<tr><td>${l} litre</td><td class="s">${il.benzin ? tl0(il.benzin * l) + "₺" : "—"}</td><td class="s">${il.motorin ? tl0(il.motorin * l) + "₺" : "—"}</td></tr>`).join("")}</table>
${markaSatirlari ? `<h2>${kac(de(il.ad))} markalara göre fiyatlar</h2><table><tr><th>Marka</th><th class="s">Benzin</th><th class="s">Motorin</th></tr>${markaSatirlari}</table><p class="alt" style="margin-top:8px">Dağıtıcıların EPDK'ya bildirdiği fiyatlar, benzine göre ucuzdan pahalıya.</p>` : ""}
<h2>Sık sorulanlar</h2><div class="sss">${sss.map(([s, c]) => `<details><summary>${kac(s)}</summary><p>${kac(c)}</p></details>`).join("")}</div>
<p style="margin-top:24px"><a href="${TABAN_URL}/">← 81 ilin akaryakıt fiyatları</a></p>`;
  const jsonld = [{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: sss.map(([s, c]) => ({ "@type": "Question", name: s, acceptedAnswer: { "@type": "Answer", text: c } })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Akaryakıt Fiyatları", item: `${TABAN_URL}/` },
      { "@type": "ListItem", position: 2, name: `${il.ad} Akaryakıt Fiyatları`, item: `${TABAN_URL}/${il.slug}/` }] }];
  await mkdir(`${CIKTI}/${il.slug}`, { recursive: true });
  await writeFile(`${CIKTI}/${il.slug}/index.html`, sayfa({ baslik, aciklama, yol: `/${il.slug}/`, govde, jsonld }));
}

// ───── Ana sayfa ─────
const sirali = iller.filter((i) => i.benzin != null).sort((a, b) => a.benzin - b.benzin);
const satirlar = iller.map((i) => `<tr data-ad="${kac(i.ad.toLocaleLowerCase("tr-TR"))}"><td><a href="${TABAN_URL}/${i.slug}/">${kac(i.ad)}</a></td><td class="s">${tl(i.benzin)}</td><td class="s">${tl(i.motorin)}</td></tr>`).join("");
const anaGovde = `<h1>Bugün akaryakıt fiyatları: 81 ilde benzin ve motorin</h1><p class="alt">${tarihUzun(bugun)} · son kontrol ${saat(kontrol)}</p>
<div class="kartlar"><div class="kart"><div class="e">Benzin · Türkiye ortancası</div><div class="f">${tl(trBenzin)}<small>₺/L</small></div><div class="d">En ucuz: ${kac(sirali[0]?.ad || "")} ${tl(sirali[0]?.benzin)}₺</div></div>
<div class="kart"><div class="e">Motorin · Türkiye ortancası</div><div class="f">${tl(trMotorin)}<small>₺/L</small></div><div class="d">En pahalı benzin: ${kac(sirali.at(-1)?.ad || "")} ${tl(sirali.at(-1)?.benzin)}₺</div></div></div>
${cta("anasayfa")}
<h2>İl il benzin ve motorin fiyatları</h2><input id="ara" type="search" placeholder="İl ara (ör. Kayseri)" aria-label="İl ara">
<table id="t"><tr><th>İl</th><th class="s">Benzin ₺/L</th><th class="s">Motorin ₺/L</th></tr>${satirlar}</table>
<script>document.getElementById('ara').addEventListener('input',function(e){var q=e.target.value.toLocaleLowerCase('tr-TR').trim();document.querySelectorAll('#t tr[data-ad]').forEach(function(r){r.style.display=!q||r.dataset.ad.indexOf(q)>-1?'':'none'})})</script>`;
await writeFile(`${CIKTI}/index.html`, sayfa({
  baslik: `Akaryakıt Fiyatları Bugün (${tarihKisa(bugun)}) – 81 İl Benzin ve Motorin | Torpido`,
  aciklama: `81 ilde güncel benzin ve motorin fiyatları. Türkiye ortancası benzin ${tl(trBenzin)}₺, motorin ${tl(trMotorin)}₺. EPDK verisi, günde birkaç kez güncellenir.`,
  yol: "/", govde: anaGovde,
  jsonld: [{ "@context": "https://schema.org", "@type": "WebSite", name: "Torpido · Akaryakıt Fiyatları", url: `${TABAN_URL}/`, inLanguage: "tr" }],
}));

// ───── 404, robots, sitemap ─────
await writeFile(`${CIKTI}/404.html`, sayfa({ baslik: "Sayfa bulunamadı | Torpido", aciklama: "Aradığın sayfa yok.", yol: "/404.html",
  govde: `<h1>Sayfa bulunamadı</h1><p class="alt" style="margin:10px 0 20px">Aradığın il sayfası taşınmış olabilir.</p><a class="btn" href="${TABAN_URL}/">81 ilin fiyatları</a>` }));
const gun = bugun.toISOString().slice(0, 10);
await writeFile(`${CIKTI}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  [`${TABAN_URL}/`, ...iller.map((i) => `${TABAN_URL}/${i.slug}/`)].map((u) => `<url><loc>${u}</loc><lastmod>${gun}</lastmod><changefreq>daily</changefreq></url>`).join("\n") + "\n</urlset>\n");
await writeFile(`${CIKTI}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${TABAN_URL}/sitemap.xml\n`);
await writeFile(`${CIKTI}/.nojekyll`, "");
// Google Search Console doğrulaması (URL ön eki mülkü). Silme.
await writeFile(`${CIKTI}/google4992e93d02d6ac7c.html`, "google-site-verification: google4992e93d02d6ac7c.html");
console.log(`Site üretildi: ${iller.length} il sayfası + ana sayfa`);
