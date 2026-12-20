/**
 * FCM bağlantı testi: hizmet hesabıyla erişim jetonu alır ve "validate_only" ile
 * örnek bir konu mesajını DOĞRULATIR. Hiçbir cihaza bildirim GİTMEZ.
 * Elle çalıştırma: Actions → Yakit fiyatlari → Run workflow → "FCM bağlantısını test et".
 */
import { createSign } from "node:crypto";
const b64url = b => Buffer.from(b).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const ham = process.env.FCM_SERVICE_ACCOUNT;
if (!ham) { console.error("FCM_SERVICE_ACCOUNT tanımlı değil."); process.exit(1); }
let sa;
try { sa = JSON.parse(ham); } catch { console.error("FCM_SERVICE_ACCOUNT geçerli bir JSON değil (eksik/fazla kopyalanmış olabilir)."); process.exit(1); }
console.log("Proje:", sa.project_id, "| Hesap türü:", sa.type);
const sn = Math.floor(Date.now() / 1000);
const h = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
const g = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: sn, exp: sn + 3600 }));
const jwt = `${h}.${g}.${b64url(createSign("RSA-SHA256").update(`${h}.${g}`).sign(sa.private_key))}`;
const t = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }) });
if (!t.ok) { console.error("Erişim jetonu alınamadı:", t.status, await t.text()); process.exit(1); }
console.log("✓ Erişim jetonu alındı");
const jeton = (await t.json()).access_token;
const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
  method: "POST", headers: { Authorization: `Bearer ${jeton}`, "Content-Type": "application/json" },
  body: JSON.stringify({ validate_only: true, message: { topic: "yakit_934_benzin", notification: { title: "Test", body: "Doğrulama" }, android: { notification: { channel_id: "torpido_fiyat_v1" } } } }),
});
const govde = await r.text();
if (!r.ok) { console.error("FCM doğrulaması başarısız:", r.status, govde); process.exit(1); }
console.log("✓ FCM mesaj doğrulaması başarılı (validate_only — bildirim gönderilmedi)");
