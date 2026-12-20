// Tek seferlik: EVDS'te altın serilerini bulur (anahtar loglanmaz).
const K = process.env.EVDS_API_KEY.trim();
const TABAN = ["https://evds3.tcmb.gov.tr/igmevdsms-dis/", "https://evds2.tcmb.gov.tr/service/evds/"];
async function al(yol) {
  for (const t of TABAN) {
    try {
      const r = await fetch(t + yol, { headers: { key: K }, signal: AbortSignal.timeout(20000) });
      const m = await r.text();
      console.log(`${new URL(t).host} ${yol.split("/")[0]} → ${r.status} ${m.length}b`);
      if (r.ok) { try { return JSON.parse(m); } catch { console.log(m.slice(0, 200)); } }
    } catch (e) { console.log(t, e.message); }
  }
  return null;
}
const gruplar = await al("datagroups/mode=0&type=json");
const liste = Array.isArray(gruplar) ? gruplar : (gruplar?.items || []);
console.log("grup sayısı", liste.length, liste[0] ? Object.keys(liste[0]).join(",") : "");
const altinG = liste.filter(g => /alt[ıi]n|k[ıi]ymetli|gold/i.test(JSON.stringify(g)));
for (const g of altinG) {
  console.log("GRUP", g.DATAGROUP_CODE, "|", g.DATAGROUP_NAME, "|", g.END_DATE ?? "");
  const s = await al(`serieList/type=json&code=${g.DATAGROUP_CODE}`);
  for (const x of (Array.isArray(s) ? s : [])) console.log("  SERI", x.SERIE_CODE, "|", x.SERIE_NAME, "|", x.START_DATE, "-", x.END_DATE, "|", x.FREQUENCY_STR);
}
