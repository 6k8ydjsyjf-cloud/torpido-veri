# torpido-veri

[Torpido](https://play.google.com/store/apps/details?id=com.noventra.torpido) uygulamasının kullandığı herkese açık veri dosyaları.

## yakit.json

Opet istasyonlarının il bazlı akaryakıt pompa fiyatları (TL/L, vergiler dahil). Günde 3 kez GitHub Actions ile güncellenir; fiyat değişmediyse dosyaya dokunulmaz.

- `iller.<kod>.benzin` / `motorin`: güncel fiyat
- `benzinOnceki` / `motorinOnceki`: son değişimden önceki fiyat
- `benzinDegisim` / `motorinDegisim`: son değişimin zamanı (ISO)

Diğer markalarda fiyatlar farklı olabilir. Bu repo kullanıcı verisi içermez.

## gecis.json

Köprü, tünel ve otoyol geçiş ücretleri (otomobil, 1. sınıf, tek yön, KDV dahil). Elle güncellenir — tarife değiştiğinde (genelde Ocak ve Temmuz) yalnızca bu dosyayı düzenlemek yeterli; uygulama güncellemesi gerekmez.

- `gecerlilik`: tarifenin başlangıç tarihi
- `ciftYon`: `false` ise yalnızca tek yönde ücret alınır (15 Temmuz, FSM)
- Otoyollarda tam hat ücreti verilir.

## muayene.json

TÜVTÜRK araç muayene ücretleri (otomobil grubu, motosiklet, ağır vasıta) ve aylık gecikme oranı. Yılda bir (Ocak) elle güncellenir.

## altin.json

Borsa İstanbul altın kapanış fiyatı (TL/gr), TCMB EVDS üzerinden. Hafta içi her gün GitHub Actions ile güncellenir (`EVDS_API_KEY` secret'ı gerekir). Kuyumcu satış fiyatları bundan biraz farklı olabilir.

- `gram`: 1 gram altın (TL)
- `tarih`: TCMB'nin fiyat tarihi

## Duyuru gönderme

Actions → **Duyuru gonder** → Run workflow. Başlık ve metni yaz; önce `gonder: hayir` ile test et, sonra `evet` ile gönder. Mesaj, uygulamanın Aralık 2026 ve sonraki sürümlerini kullanan ve bildirime izin vermiş herkese gider.

## Web sitesi

`scripts/site-uret.mjs`, yakit.json ve markalar.json'dan 81 il için statik "akaryakıt fiyatları" sitesi üretir; "Yakit fiyatlari" işinin `site` adımı her kontrolden sonra GitHub Pages'e yayınlar: https://6k8ydjsyjf-cloud.github.io/torpido-veri/

## mtv.json

Motorlu Taşıtlar Vergisi tarifeleri (yıllık TL). Uygulama MTV hesabını buradan yapar; dosya yoksa gömülü 2026 tarifesine düşer. Her yıl sonunda yeni MTV Genel Tebliği Resmî Gazete'de yayımlanınca `yil`, `kaynak` ve tablolar güncellenir — uygulama sürümü gerekmez. Oran tahminiyle rakam üretilmez; yalnızca yayımlanmış tutarlar girilir.
