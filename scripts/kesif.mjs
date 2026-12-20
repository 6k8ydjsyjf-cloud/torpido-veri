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
const govde = sayfa.slice(sayfa.indexOf("<body"));
console.log("\n--- EPDK body ---\n" + govde.replace(/<script[\s\S]*?<\/script>/gi,"[script]").slice(0, 6000));
console.log("captcha geçiyor mu:", /captcha|recaptcha/i.test(govde));
await dene("Opet 34", "https://api.opet.com.tr/api/fuelprices/prices?ProvinceCode=34&IncludeAllProducts=true").then(t=>{try{const j=JSON.parse(t);console.log("ürünler:",[...new Set(j.flatMap(d=>d.prices.map(p=>p.productName+"="+p.amount)))].join(" | "))}catch(e){}});
