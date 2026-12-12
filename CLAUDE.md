# Aurora-26 · Eve Dönüş Görev Kontrolü

Jingle Web Jam 2026 hackathon projesi. Tam şartname: `PLAN.md`.

## Komutlar
- `npm run dev`: geliştirme sunucusu
- `npm test`: motor testleri (Vitest)
- `npm run build`: tip kontrolü + üretim derlemesi (`dist/`)
- `npm run preview`: derlenmiş sürümü yerelde aç
- Yayın: `main` dalına push → GitHub Actions testleri çalıştırıp https://burakoztekin.github.io/aurora-26/ adresine yayınlar. (Netlify kredisi bitti; `public/_headers` yine de dursun.)
- GitHub Pages başlık desteklemez: CSP ve referrer `vite.config.ts` içinde derlemede `<meta>` olarak eklenir.

## Değişmez kurallar
- `src/engine/*` saf ve immutable: React'e bağımlı değil, girdiyi değiştirmez.
- Doğrulama sırası PLAN.md §5.3. Geçersiz komut hiçbir kaynak veya süre tüketmez.
- O₂ hızı komuttan **önceki** duruma göre alınır (yaşam destek onarımının kendi süresinde 2/dk).
- Saat her zaman simülasyon saatidir ve UTC biçimlenir (`formatUtc`). Gerçek saat kullanılmaz.
- `src/data/space_station.json` değiştirilmez (SHA-256: 3fbd2a78…f22d).

## Yasaklar
- `innerHTML`, `dangerouslySetInnerHTML`, `eval`, `new Function`
- Harici CDN, font, analitik veya ağ isteği (CSP `'self'`)
- Login/kayıt ekranı, API anahtarı

## Arayüz
- Dil Türkçe. Kırmızı yalnızca kritik alarm içindir; Noel süsünde kırmızı yok.
- Durumlar her zaman ikon + metinle gösterilir, yalnızca renkle değil.
- `prefers-reduced-motion` açıkken animasyon yok.
