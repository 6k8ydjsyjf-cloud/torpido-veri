/**
 * Torpido — il bazlı akaryakıt pompa fiyatları (kaynak: Opet'in halka açık web sitesi verisi).
 * Günde birkaç kez GitHub Actions ile çalışır, yakit.json'u günceller.
 *
 * İlkeler:
 *  - Fiyat değişmediyse dosyaya DOKUNMAZ (gereksiz commit yok).
 *  - Veri şüpheliyse (az il, saçma fiyat) ESKİ dosyayı korur ve hata ile çıkar.
 *  - Bir önceki fiyat "...Onceki" alanında saklanır → uygulama zam/indirim bildirimini buradan üretir.
 *  - Kaynağa yük bindirmemek için istekler sırayla ve aralıklı atılır.
 */
import { readFile, writeFile } from "node:fs/promises";

const TABAN = "https://api.opet.com.tr/api/fuelprices";
const UA = { "User-Agent": "TorpidoVeri/1.0 (+https://github.com/6k8ydjsyjf-cloud/torpido-veri)", Accept: "application/json" };
const DOSYA = "yakit.json";
const TURLER = ["benzin", "motorin"];
const bekle = ms => new Promise(r => setTimeout(r, ms));

async function getJson(url, deneme = 3) {
  for (let i = 1; i <= deneme; i++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i === deneme) throw e;
      await bekle(1500 * i);
    }
  }
}

/** En sık görülen değer (ilçelerin çoğu aynı fiyatı uygular); eşitlikte ortanca. */
function tipikDeger(dizi) {
  const v = dizi.filter(x => typeof x === "number" && x > 0);
  if (!v.length) return null;
  const say = new Map();
  v.forEach(x => say.set(x, (say.get(x) || 0) + 1));
  const enCok = Math.max(...say.values());
  const adaylar = [...say.entries()].filter(([, n]) => n === enCok).map(([x]) => x).sort((a, b) => a - b);
  return adaylar[Math.floor((adaylar.length - 1) / 2)];
}

function ilFiyatlari(ilceler) {
  const benzin = [], motorin = [];
  for (const d of ilceler) {
    const p = d.prices || [];
    const b = p.find(x => x.productCode === "A100" || /benzin\s*95/i.test(x.productName || ""));
    if (b) benzin.push(b.amount);
    const m = p.filter(x => /^motorin/i.test(x.productName || "")).map(x => x.amount);
    if (m.length) motorin.push(Math.min(...m));
  }
  return { benzin: tipikDeger(benzin), motorin: tipikDeger(motorin) };
}

const makulMu = f => f == null || (f > 10 && f < 1000);

const iller = await getJson(`${TABAN}/provinces`);
const yeni = {};
for (const il of iller) {
  try {
    const ilceler = await getJson(`${TABAN}/prices?ProvinceCode=${il.code}&IncludeAllProducts=true`);
    const f = ilFiyatlari(ilceler);
    if ((f.benzin || f.motorin) && makulMu(f.benzin) && makulMu(f.motorin)) yeni[String(il.code)] = { ad: il.name, ...f };
  } catch (e) {
    console.warn(`! ${il.name}: ${e.message}`);
  }
  await bekle(250);
}

const adet = Object.keys(yeni).length;
console.log(`${adet} il okundu`);
if (adet < 70) {
  console.error("Çok az il okundu, mevcut dosya korunuyor.");
  process.exit(1);
}

let eski = null;
try { eski = JSON.parse(await readFile(DOSYA, "utf8")); } catch { /* ilk çalışma */ }

const simdi = new Date().toISOString();
let degisti = !eski;
const iller2 = {};
for (const [kod, f] of Object.entries(yeni)) {
  const o = eski?.iller?.[kod];
  if (!o) degisti = true;
  const kayit = { ad: f.ad };
  for (const tur of TURLER) {
    kayit[tur] = f[tur];
    if (o && o[tur] != null && f[tur] != null && o[tur] !== f[tur]) {
      // Fiyat değişti → önceki değeri ve değişim zamanını kaydet
      kayit[`${tur}Onceki`] = o[tur];
      kayit[`${tur}Degisim`] = simdi;
      degisti = true;
    } else if (o) {
      // Değişmediyse son değişim bilgisini taşı
      if (o[`${tur}Onceki`] != null) kayit[`${tur}Onceki`] = o[`${tur}Onceki`];
      if (o[`${tur}Degisim`]) kayit[`${tur}Degisim`] = o[`${tur}Degisim`];
      if (o[tur] !== f[tur]) degisti = true; // biri null'dan değere geçti
    }
  }
  iller2[kod] = kayit;
}

if (!degisti) {
  console.log("Fiyat değişikliği yok, dosya güncellenmedi.");
  process.exit(0);
}

const veri = {
  surum: 1,
  kaynak: "Opet",
  aciklama: "Opet istasyonlarının il bazlı pompa fiyatları (TL/L, vergiler dahil). Diğer markalarda fiyat farklı olabilir.",
  guncelleme: simdi,
  iller: iller2,
};
await writeFile(DOSYA, JSON.stringify(veri) + "\n");
console.log("yakit.json güncellendi.");
