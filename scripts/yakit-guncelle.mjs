/**
 * Torpido — il bazlı akaryakıt fiyatları (kaynak: EPDK İllere Göre Akaryakıt Bayi Fiyatları web servisi).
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

// Kaynak: EPDK "İllere Göre Akaryakıt Bayi Fiyatları" XML web servisi (resmî, herkese açık).
// Dağıtıcıların EPDK'ya il il bildirdiği fiyatlar. Opet'in bildirimi esas alınır (önceki
// verimizle birebir aynı); Opet bildirimi olmayan ilde tüm markaların ortancası kullanılır.
// (Opet'in kendi API'si 24 Ara 2026'dan beri Cloudflare ile otomatik erişimi engelliyor.)
const SERVIS = "https://lisansws.epdk.gov.tr/services/bildirimPetrolAkaryakitFiyatlari.bildirimPetrolAkaryakitFiyatlariHttpsSoap11Endpoint";
const DOSYA = "yakit.json";
const TURLER = ["benzin", "motorin"];
const bekle = ms => new Promise(r => setTimeout(r, ms));
const MARKA = "OPET";
const TIP = { benzin: "Kurşunsuz Benzin 95 Oktan", motorin: "Motorin" };
const GUN = 864e5;

// Bizim il anahtarı → EPDK il kodu (İstanbul iki bölge: 341 Anadolu, 342 Avrupa)
const IL_KODLARI = [];
for (let i = 1; i <= 81; i++) if (i !== 34) IL_KODLARI.push([String(i), String(i).padStart(2, "0")]);
IL_KODLARI.push(["34", "341"], ["934", "342"]);

function zarf(ilKod) {
  return `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:gen="http://genel.service.ws.epvys.g222.tubitak.gov.tr/"><soapenv:Body><gen:genelSorgu><sorguNo>72</sorguNo><parametreler>${ilKod}</parametreler></gen:genelSorgu></soapenv:Body></soapenv:Envelope>`;
}
const cozHtml = t => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");

async function ilSorgula(ilKod, deneme = 3) {
  for (let i = 1; i <= deneme; i++) {
    try {
      const r = await fetch(SERVIS, {
        method: "POST", body: zarf(ilKod), signal: AbortSignal.timeout(150000),
        headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: "genelSorgu", "User-Agent": "TorpidoVeri/1.0 (+https://github.com/6k8ydjsyjf-cloud/torpido-veri)" },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const t = cozHtml(await r.text());
      const kayitlar = [];
      const re = /<Tarih>(.*?)<\/Tarih>\s*<YakitTipi>(.*?)<\/YakitTipi>\s*<Il>(.*?)<\/Il>\s*<FirmaMarkasi>(.*?)<\/FirmaMarkasi>\s*<Fiyat>(.*?)<\/Fiyat>/g;
      let m;
      while ((m = re.exec(t))) kayitlar.push({ tarih: Date.parse(m[1].slice(0, 10) + "T12:00:00Z"), tip: m[2].trim(), il: m[3].trim(), marka: m[4].trim(), fiyat: parseFloat(m[5]) });
      return kayitlar;
    } catch (e) {
      if (i === deneme) throw e;
      await bekle(5000 * i);
    }
  }
}

function ortanca(dizi) {
  const v = [...dizi].sort((a, b) => a - b);
  if (!v.length) return null;
  const o = Math.floor(v.length / 2);
  return v.length % 2 ? v[o] : (v[o - 1] + v[o]) / 2;
}

/** Bir ilin kayıtlarından benzin/motorin fiyatı: önce Opet'in son bildirimi, yoksa güncel bildirimlerin ortancası. */
function ilFiyatlari(kayitlar) {
  const simdi = Date.now();
  const sonuc = { benzin: null, motorin: null, opetYok: false, markalar: {} };
  for (const tur of TURLER) {
    const tipK = kayitlar.filter(k => k.tip === TIP[tur] && k.fiyat > 0 && simdi - k.tarih < 60 * GUN);
    if (!tipK.length) continue;
    // Site için: güncel bildirimi olan her markanın son fiyatı
    const enYeniTip = Math.max(...tipK.map(k => k.tarih));
    for (const k of tipK) {
      if (enYeniTip - k.tarih > 15 * GUN) continue;
      const m = (sonuc.markalar[k.marka] ||= {});
      if (!m[tur + "T"] || k.tarih > m[tur + "T"]) { m[tur] = Math.round(k.fiyat * 100) / 100; m[tur + "T"] = k.tarih; }
    }
    const opet = tipK.filter(k => k.marka === MARKA).sort((a, b) => b.tarih - a.tarih)[0];
    if (opet && simdi - opet.tarih < 30 * GUN) { sonuc[tur] = Math.round(opet.fiyat * 100) / 100; continue; }
    const enYeni = Math.max(...tipK.map(k => k.tarih));
    const guncel = tipK.filter(k => enYeni - k.tarih <= 10 * GUN).map(k => k.fiyat);
    const o = ortanca(guncel);
    if (o != null) { sonuc[tur] = Math.round(o * 100) / 100; sonuc.opetYok = true; }
  }
  return sonuc;
}

const KAYNAK = "Opet (EPDK)";
const ACIKLAMA = "Opet'in EPDK'ya bildirdiği il bazlı fiyatlar (TL/L, vergiler dahil); Opet bildirimi olmayan ilde tüm markaların ortancası. Kaynak: EPDK İllere Göre Akaryakıt Bayi Fiyatları web servisi.";
const makulMu = f => f == null || (f > 10 && f < 1000);

let eskiAdlar = {};
try { eskiAdlar = Object.fromEntries(Object.entries(JSON.parse(await readFile(DOSYA, "utf8")).iller).map(([k, v]) => [k, v.ad])); } catch {}

const yeni = {};
const markaVerisi = {};
const kuyruk = [...IL_KODLARI];
async function isci() {
  while (kuyruk.length) {
    const [anahtar, epdk] = kuyruk.shift();
    try {
      const kayitlar = await ilSorgula(epdk);
      const f = ilFiyatlari(kayitlar);
      const ad = eskiAdlar[anahtar] || (kayitlar[0]?.il || "").replace(/[()]/g, "").replace(/\s+/g, " ").trim();
      if ((f.benzin || f.motorin) && makulMu(f.benzin) && makulMu(f.motorin) && ad) {
        yeni[anahtar] = { ad, benzin: f.benzin, motorin: f.motorin };
        markaVerisi[anahtar] = Object.entries(f.markalar)
          .map(([marka, v]) => ({ marka, benzin: v.benzin ?? null, motorin: v.motorin ?? null, tarih: new Date(Math.max(v.benzinT || 0, v.motorinT || 0)).toISOString().slice(0, 10) }))
          .filter(x => makulMu(x.benzin) && makulMu(x.motorin))
          .sort((a, b) => (a.benzin ?? 999) - (b.benzin ?? 999));
        if (f.opetYok) console.log(`  ${ad}: Opet bildirimi yok, il ortancası kullanıldı`);
      } else console.warn(`! ${anahtar}: veri yok`);
    } catch (e) {
      console.warn(`! ${anahtar} (${epdk}): ${e.message}`);
    }
    await bekle(500);
  }
}
const baslangic = Date.now();
await Promise.all([isci(), isci(), isci()]);
console.log(`Süre: ${Math.round((Date.now() - baslangic) / 1000)} sn`);

const adet = Object.keys(yeni).length;
console.log(`${adet} il okundu`);
if (adet < 70) {
  console.error("Çok az il okundu, mevcut dosya korunuyor.");
  process.exit(1);
}

// Marka bazlı fiyatlar (yalnızca web sitesi kullanır; uygulama okumaz)
await writeFile("markalar.json", JSON.stringify({ surum: 1, kaynak: "EPDK", kontrol: new Date().toISOString(), iller: markaVerisi }) + "\n");

let eski = null;
try { eski = JSON.parse(await readFile(DOSYA, "utf8")); } catch { /* ilk çalışma */ }

const simdi = new Date().toISOString();
let degisti = !eski;
/** Bildirim gönderilecek fiyat değişimleri: { kod, ad, tur, onceki, yeni } */
const ESIK = 0.10; // ₺ — 10 kuruştan küçük oynamalar değişim sayılmaz, bildirim gitmez
const degisimler = [];
const iller2 = {};
for (const [kod, f] of Object.entries(yeni)) {
  const o = eski?.iller?.[kod];
  if (!o) degisti = true;
  const kayit = { ad: f.ad };
  for (const tur of TURLER) {
    kayit[tur] = f[tur];
    const fark = o && o[tur] != null && f[tur] != null ? Math.abs(f[tur] - o[tur]) : 0;
    if (fark >= ESIK) {
      // Gerçek zam/indirim → önceki değeri ve değişim zamanını kaydet
      kayit[`${tur}Onceki`] = o[tur];
      kayit[`${tur}Degisim`] = simdi;
      degisti = true;
      degisimler.push({ kod, ad: f.ad, tur, onceki: o[tur], yeni: f[tur] });
    } else if (o) {
      // Değişmediyse son değişim bilgisini taşı
      if (o[`${tur}Onceki`] != null) kayit[`${tur}Onceki`] = o[`${tur}Onceki`];
      if (o[`${tur}Degisim`]) kayit[`${tur}Degisim`] = o[`${tur}Degisim`];
      // 10 kuruşun altındaki oynamalar (bildirim/yuvarlama farkı) zam/indirim sayılmaz;
      // fiyat sessizce güncellenir, son değişim bilgisi korunur.
      if (o[tur] !== f[tur]) degisti = true;
    }
  }
  iller2[kod] = kayit;
}

if (!degisti) {
  // Fiyat aynı: yalnızca "kontrol" zamanını yenile (uygulama veri eskidi mi buna bakar).
  eski.kontrol = simdi;
  eski.kaynak = KAYNAK; eski.aciklama = ACIKLAMA;
  await writeFile(DOSYA, JSON.stringify(eski) + "\n");
  console.log("Fiyat değişikliği yok; kontrol zamanı yenilendi.");
  process.exit(0);
}

const veri = {
  surum: 1,
  kaynak: KAYNAK,
  aciklama: ACIKLAMA,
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
