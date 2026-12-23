# Geliştirme

[English](development.md) · **Türkçe** · [README](../README.tr.md)

Mimari ve kod kuralları [AGENTS.md](../AGENTS.md) içindedir.

## Paketleme

Kurulabilir klasör üretmek için:

```sh
npm run package                                  # bulunduğun sistem için
node scripts/package.mjs win32/x64 darwin/arm64  # başka sistemler için (önce npm run build)
```

Çıktı `release/` altına yazılır. Paketler imzasızdır: Windows SmartScreen ve macOS Gatekeeper uyarı verebilir. macOS paketini macOS üzerinde üret.

## Testler

Uçtan uca deneme sanal ekranda gerçek uygulamayı sürer; yalnızca işletim sisteminin klasör seçme penceresinin yanıtı test tarafından verilir.

```sh
npm run typecheck
npm test           # git katmanı, ayarlar, sekmeler ve graf yerleşimi
npm run test:e2e   # ekranı olmayan Linux'ta başına: xvfb-run -a
```

README görüntüleri gerçek uygulamadan, uydurma bir depoyla alınır. Arayüz değişince yenile:

```sh
npm run screenshots
```

## Arayüz metinleri ve kısayollar

- Arayüz metinleri İngilizce. Hepsi `src/shared/strings.ts` içinde, çeviri eklenebilir.
- Kısayollar macOS'a göre belirlenir; Windows ve Linux'ta ⌘ yerine Ctrl.

## Neden Electron

| | Artısı | Eksisi |
| --- | --- | --- |
| **Electron** | Üç sistemde aynı Chromium; arayüz bir kez denenir | En büyük paket |
| Tauri | Çok daha küçük paket | Her sistemde farklı web motoru; Linux'ta WebKitGTK sorunları; Rust gerekir |
| Qt | Yerel bileşenler, olgun | C++ (ya da Python); kapalı kaynak dağıtımda LGPL yükümlülükleri |
| Flutter | Tek çizim motoru | Çoklu pencere API'si hâlâ deneysel |

Grafik ve fark ekranı yoğun metin ve çizim içeriyor; üç sistemde aynı görünmesi paket boyutundan daha değerli. Git işleri kurulu `git` komutuyla yapıldığı için kullanıcının ayarları, hook'ları ve kimlik bilgileri aynen geçerlidir. Git katmanı (`src/main/git.ts`) Electron'a bağlı değildir.

Kaynaklar (Aralık 2026'da bakıldı): [Better Stack ölçümleri](https://betterstack.com/community/guides/scaling-nodejs/tauri-vs-electron-vs-deno-vs-electrobun/), [Tauri ile altı ay](https://hackernoon.com/six-months-with-tauri-the-benefits-and-the-bill), [Qt LGPL yükümlülükleri](https://www.qt.io/development/open-source-lgpl-obligations), [Flutter pencere API'si](https://flutter.dev/blog/desktop-windowing-apis), [Electron sürümleri](https://releases.electronjs.org/).
