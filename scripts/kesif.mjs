// Geçici keşif: EPDK bülten formunu PrimeFaces AJAX ile gönder, dönen tabloyu gör.
const UA = "Mozilla/5.0 (TorpidoVeri; +https://github.com/6k8ydjsyjf-cloud/torpido-veri)";
const URL_ = "https://bildirim.epdk.gov.tr/bildirim-portal/faces/pages/tarife/petrol/yonetim/bultenSorgula.xhtml";
const r1 = await fetch(URL_, { headers: { "User-Agent": UA } });
const cerez = (r1.headers.getSetCookie?.() || []).map(c => c.split(";")[0]).join("; ");
const html = await r1.text();
const vs = html.match(/name="javax\.faces\.ViewState"[^>]*value="([^"]+)"/)[1];
const tarihAd = html.match(/name="(bultenKriterleriForm:[^"]+_input)"/)[1];
const tarih = html.match(/name="bultenKriterleriForm:[^"]+_input"[^>]*value="([^"]+)"/)[1];
const btn = html.match(/<button id="(bultenKriterleriForm:[^"]+)"/)[1];
console.log({ cerez: !!cerez, tarihAd, tarih, btn });
const govde = new URLSearchParams({
  "javax.faces.partial.ajax": "true", "javax.faces.source": btn,
  "javax.faces.partial.execute": "@all", "javax.faces.partial.render": "bultenSorguSonucu messages",
  [btn]: btn, bultenKriterleriForm: "bultenKriterleriForm", [tarihAd]: tarih, "javax.faces.ViewState": vs,
});
const r2 = await fetch(URL_, { method: "POST", headers: { "User-Agent": UA, Cookie: cerez,
  "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "Faces-Request": "partial/ajax", "X-Requested-With": "XMLHttpRequest" }, body: govde });
const t = await r2.text();
console.log("POST", r2.status, t.length);
const temiz = t.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<[^>]+>/g, "|").replace(/\|+/g, "|").replace(/\s+/g, " ");
console.log(temiz.slice(0, 5000));
