// Gram altın kuru → altin.json
// Kaynak: TCMB EVDS web servisi (resmî, ücretsiz; anahtar gerekir).
// Anahtar GitHub secret'ı EVDS_API_KEY olarak durur; yoksa iş sessizce atlanır.
// Seri varsayılanı: TP.MK.KUL.YTL (Külçe altın satış fiyatı, TL/gr). EVDS_SERI ile değiştirilebilir.
import { readFile, writeFile } from "node:fs/promises";

const ANAHTAR = (process.env.EVDS_API_KEY || "").trim();
const SERI = (process.env.EVDS_SERI || "TP.MK.KUL.YTL").trim();
const DOSYA = "altin.json";

if (!ANAHTAR) {
  console.log("EVDS_API_KEY yok → altın kuru atlandı.");
  process.exit(0);
}

const gg = (d) => `${String(d.getUTCDate()).padStart(2, "0")}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${d.getUTCFullYear()}`;
const bitis = new Date();
const baslangic = new Date(bitis.getTime() - 20 * 864e5);
const sorgu = `series=${SERI}&startDate=${gg(baslangic)}&endDate=${gg(bitis)}&type=json`;
const TABANLAR = [
  "https://evds3.tcmb.gov.tr/igmevdsms-dis/",
  "https://evds2.tcmb.gov.tr/service/evds/",
];

async function cek() {
  let sonHata = "";
  for (const taban of TABANLAR) {
    try {
      const r = await fetch(taban + sorgu, { headers: { key: ANAHTAR, "User-Agent": "torpido-veri" }, signal: AbortSignal.timeout(20000) });
      const metin = await r.text();
      if (!r.ok) { sonHata = `${new URL(taban).host}: HTTP ${r.status} ${metin.slice(0, 120)}`; console.log(sonHata); continue; }
      try { return JSON.parse(metin); } catch { sonHata = `${new URL(taban).host}: JSON değil: ${metin.slice(0, 120)}`; console.log(sonHata); }
    } catch (e) { sonHata = `${new URL(taban).host}: ${e.message}`; console.log(sonHata); }
  }
  throw new Error("EVDS'ten veri alınamadı. " + sonHata);
}

const veri = await cek();
const alan = SERI.replace(/\./g, "_");
const satirlar = (veri.items || []).filter((s) => s[alan] != null && s[alan] !== "");
if (!satirlar.length) {
  console.log("Yanıt alanları:", Object.keys((veri.items || [])[0] || {}).join(", ") || "(boş)");
  throw new Error(`${SERI} için son 20 günde değer yok.`);
}
const son = satirlar[satirlar.length - 1];
const gram = Math.round(parseFloat(String(son[alan]).replace(",", ".")) * 100) / 100;
const [g, a, y] = String(son.Tarih).split("-");
const tarih = `${y}-${a}-${g}`;
if (!(gram > 500 && gram < 100000)) throw new Error(`Şüpheli değer: ${gram}`);
console.log(`${SERI} ${tarih}: ${gram} TL/gr`);

let eski = null;
try { eski = JSON.parse(await readFile(DOSYA, "utf8")); } catch {}
if (eski && eski.gram === gram && eski.tarih === tarih) { console.log("Değişiklik yok."); process.exit(0); }

const cikti = { surum: 1, kaynak: "TCMB", seri: SERI, aciklama: "Külçe altın satış fiyatı (TL/gr)", tarih, gram, guncelleme: new Date().toISOString() };
await writeFile(DOSYA, JSON.stringify(cikti, null, 2) + "\n");
console.log("altin.json yazıldı.");
