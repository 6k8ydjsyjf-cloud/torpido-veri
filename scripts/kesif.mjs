// Geçici keşif betiği: veri kaynaklarının erişilebilirliğini ve biçimini görmek için.
const UA = { "User-Agent": "Mozilla/5.0 (TorpidoVeri; +https://github.com/6k8ydjsyjf-cloud/torpido-veri)" };
async function dene(ad, url, opts = {}) {
  try {
    const r = await fetch(url, { headers: UA, ...opts });
    const t = await r.text();
    console.log(`\n=== ${ad} → ${r.status} ${r.headers.get("content-type")} (${t.length} bayt)`);
    console.log(t.slice(0, 1500));
    return t;
  } catch (e) { console.log(`\n=== ${ad} HATA: ${e.message}`); return ""; }
}
const sayfa = await dene("EPDK bülten", "https://bildirim.epdk.gov.tr/bildirim-portal/faces/pages/tarife/petrol/yonetim/bultenSorgula.xhtml");
const formlar = [...sayfa.matchAll(/<(form|input|select|option)[^>]{0,300}>/gi)].map(m => m[0]).slice(0, 120);
console.log("\n--- EPDK form öğeleri ---\n" + formlar.join("\n"));
await dene("Opet iller", "https://api.opet.com.tr/api/fuelprices/provinces");
await dene("Opet 34", "https://api.opet.com.tr/api/fuelprices/prices?ProvinceCode=34&IncludeAllProducts=true");
