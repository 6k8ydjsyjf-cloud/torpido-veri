/**
 * Tüm kullanıcılara duyuru: "duyuru" konusuna tek bildirim gönderir.
 * Elle çalıştırılır: Actions → Duyuru gonder → Run workflow.
 * GONDER=evet değilse yalnızca DOĞRULAR (validate_only), kimseye bildirim gitmez.
 */
import { createSign } from "node:crypto";
const b64url = (b) => Buffer.from(b).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const baslik = (process.env.BASLIK || "").trim();
const metin = (process.env.METIN || "").trim();
const gercek = process.env.GONDER === "evet";
if (!baslik || !metin) { console.error("Başlık ve metin boş olamaz."); process.exit(1); }
if (baslik.length > 60) { console.error(`Başlık çok uzun (${baslik.length}/60).`); process.exit(1); }
if (metin.length > 200) { console.error(`Metin çok uzun (${metin.length}/200).`); process.exit(1); }
let sa;
try { sa = JSON.parse(process.env.FCM_SERVICE_ACCOUNT || ""); } catch { console.error("FCM_SERVICE_ACCOUNT okunamadı."); process.exit(1); }
const sn = Math.floor(Date.now() / 1000);
const h = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
const g = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: sn, exp: sn + 3600 }));
const jwt = `${h}.${g}.${b64url(createSign("RSA-SHA256").update(`${h}.${g}`).sign(sa.private_key))}`;
const t = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }) });
if (!t.ok) { console.error("Erişim jetonu alınamadı:", t.status); process.exit(1); }
const jeton = (await t.json()).access_token;
const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
  method: "POST", headers: { Authorization: `Bearer ${jeton}`, "Content-Type": "application/json" },
  body: JSON.stringify({ validate_only: !gercek, message: { topic: "duyuru", notification: { title: baslik, body: metin },
    android: { priority: "NORMAL", notification: { channel_id: "torpido_duyuru_v1" } } } }),
});
const govde = await r.text();
if (!r.ok) { console.error("Gönderilemedi:", r.status, govde); process.exit(1); }
console.log(`Başlık: ${baslik}\nMetin: ${metin}`);
console.log(gercek ? "✓ DUYURU GÖNDERİLDİ (duyuru konusuna abone tüm cihazlar)" : "✓ Test başarılı — bildirim GÖNDERİLMEDİ. Göndermek için 'evet' seç.");
