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
import { createSign } from "node:crypto";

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
/** Bildirim gönderilecek fiyat değişimleri: { kod, ad, tur, onceki, yeni } */
const degisimler = [];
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
      degisimler.push({ kod, ad: f.ad, tur, onceki: o[tur], yeni: f[tur] });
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
  // Fiyat aynı: yalnızca "kontrol" zamanını yenile (uygulama veri eskidi mi buna bakar).
  eski.kontrol = simdi;
  await writeFile(DOSYA, JSON.stringify(eski) + "\n");
  console.log("Fiyat değişikliği yok; kontrol zamanı yenilendi.");
  process.exit(0);
}

const veri = {
  surum: 1,
  kaynak: "Opet",
  aciklama: "Opet istasyonlarının il bazlı pompa fiyatları (TL/L, vergiler dahil). Diğer markalarda fiyat farklı olabilir.",
  guncelleme: simdi,
  kontrol: simdi,
  iller: iller2,
};
await writeFile(DOSYA, JSON.stringify(veri) + "\n");
console.log("yakit.json güncellendi.");

// ───────────── ZAM / İNDİRİM PUSH BİLDİRİMİ (FCM HTTP v1, konu bazlı) ─────────────
// Uygulama "yakit_<il>_<benzin|motorin>" konusuna abone olur. Burada yalnızca değişen
// il+tür için mesaj gönderilir. Secret yoksa sessizce atlanır (veri güncellemesi etkilenmez).
// ⚠️ Kanal kimliği uygulamadaki notifications.ts ile AYNI olmalı: torpido_fiyat_v1
const ESIK = 0.10;            // 10 kuruştan küçük oynamalar için bildirim yok
const KANAL = "torpido_fiyat_v1";

function ilAdi(ad) {
  return ad.toLocaleLowerCase("tr-TR").split(/\s+/).map(k => k.charAt(0).toLocaleUpperCase("tr-TR") + k.slice(1)).join(" ");
}
const tl = n => n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const b64url = b => Buffer.from(b).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

async function erisimJetonu(sa) {
  const simdiSn = Math.floor(Date.now() / 1000);
  const baslik = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const govde = b64url(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: simdiSn, exp: simdiSn + 3600,
  }));
  const imza = createSign("RSA-SHA256").update(`${baslik}.${govde}`).sign(sa.private_key);
  const jwt = `${baslik}.${govde}.${b64url(imza)}`;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  if (!r.ok) throw new Error(`OAuth ${r.status}: ${await r.text()}`);
  return (await r.json()).access_token;
}

const gonderilecek = degisimler.filter(d => Math.abs(d.yeni - d.onceki) >= ESIK);
const saHam = process.env.FCM_SERVICE_ACCOUNT;
if (!gonderilecek.length) {
  console.log("Bildirim gerektiren değişim yok.");
} else if (!saHam) {
  console.log(`${gonderilecek.length} değişim var ama FCM_SERVICE_ACCOUNT tanımlı değil; bildirim atlandı.`);
} else {
  try {
    const sa = JSON.parse(saHam);
    const jeton = await erisimJetonu(sa);
    let ok = 0, hata = 0;
    for (const d of gonderilecek) {
      const fark = d.yeni - d.onceki;
      const turAd = d.tur === "benzin" ? "Benzine" : "Motorine";
      const mesaj = {
        message: {
          topic: `yakit_${d.kod}_${d.tur}`,
          notification: {
            title: `${turAd} ${tl(Math.abs(fark))}₺ ${fark > 0 ? "zam" : "indirim"}`,
            body: `${ilAdi(d.ad)}: ${tl(d.onceki)}₺ → ${tl(d.yeni)}₺/L (Opet pompa fiyatı)`,
          },
          android: { priority: "NORMAL", notification: { channel_id: KANAL } },
        },
      };
      const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
        method: "POST", headers: { Authorization: `Bearer ${jeton}`, "Content-Type": "application/json" },
        body: JSON.stringify(mesaj),
      });
      if (r.ok) ok++; else { hata++; console.warn(`! FCM ${d.kod}/${d.tur}: ${r.status} ${await r.text()}`); }
      await bekle(50);
    }
    console.log(`Bildirim: ${ok} gönderildi, ${hata} hata.`);
  } catch (e) {
    // Bildirim hatası veri güncellemesini bozmasın
    console.warn(`! Bildirim gönderilemedi: ${e.message}`);
  }
}
