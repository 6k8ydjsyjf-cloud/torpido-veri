# torpido-veri

[Torpido](https://play.google.com/store/apps/details?id=com.noventra.torpido) uygulamasının kullandığı herkese açık veri dosyaları.

## yakit.json

Opet istasyonlarının il bazlı akaryakıt pompa fiyatları (TL/L, vergiler dahil). Günde 3 kez GitHub Actions ile güncellenir; fiyat değişmediyse dosyaya dokunulmaz.

- `iller.<kod>.benzin` / `motorin`: güncel fiyat
- `benzinOnceki` / `motorinOnceki`: son değişimden önceki fiyat
- `benzinDegisim` / `motorinDegisim`: son değişimin zamanı (ISO)

Diğer markalarda fiyatlar farklı olabilir. Bu repo kullanıcı verisi içermez.
