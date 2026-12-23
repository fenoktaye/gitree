<div align="center">

<img src="assets/icon.png" width="96" alt="">

# gitree

Windows, macOS ve Linux için masaüstü git arayüzü.

[English](README.md) · **Türkçe**

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/history-dark.png">
  <img src="docs/images/history-light.png" alt="Commit grafiği, dallar, commit ayrıntısı ve dosya farkıyla geçmiş ekranı">
</picture>

## Öne çıkanlar

- **Okunaklı geçmiş:** commit grafiği, dallar, etiketler, uzak dallar ve stash'ler tek ekranda
- **Parça parça commit:** dosya ya da hunk bazında stage ve unstage, son commit'i düzeltme (amend)
- **Günlük işler:** fetch, pull (merge ya da rebase), push, branch, merge ve stash; canlı git çıktısı ve iptal
- **Sekmeler:** her depo ayrı sekmede, yeniden açılışta geri gelir
- **GitHub ve GitLab hesapları:** depoları listeleme ve klonlama, parolayı şifreli saklama
- **Senin git'in:** kurulu `git` komutunu kullanır; ayarların, hook'ların ve kimlik bilgilerin aynen geçerlidir
- **Açık ve koyu tema**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/file-status-dark.png">
  <img src="docs/images/file-status-light.png" alt="Staged ve unstaged dosyalar, hunk bazında fark ve commit iletisi alanı">
</picture>

## Durum

gitree erken aşamadadır (0.5.0) ve hazır paketi yoktur, kaynaktan çalıştırılır. Tag ve Search yerlerinde durur ama henüz çalışmaz. Force push ve sunucudaki dalı silme bilerek yoktur.

| Sistem | Durum |
| --- | --- |
| Linux x64 (Ubuntu 24.04) | Kaynaktan ve paketten uçtan uca denendi |
| Windows x64 | **Çalıştırılmadı** |
| macOS arm64 | 0.1.0 kaynaktan çalıştırıldı; sonraki geliştirme sürümü kaynaktan uçtan uca, paketten yalnızca hesap ve klonlama akışıyla denendi |
| macOS x64 | **Çalıştırılmadı** |

## Çalıştırma

Gerekenler: [Node.js](https://nodejs.org) 22.18 veya üstü, git 2.25 veya üstü.

```sh
npm ci
npm start
```

İlk `npm start` Electron'u indirir (yaklaşık 100-150 MB), bu yüzden internet ister. macOS'ta uygulama önce `release/` altında paketlenir ve oradan açılır; Dock'ta ve menü çubuğunda Electron yerine gitree görünmesi bunu gerektirir.

Paket üretmek için: [Geliştirme](docs/development.tr.md#paketleme).

## Kısayollar

| İşlem | macOS | Windows / Linux |
| --- | --- | --- |
| Depo aç | ⌘O | Ctrl+O |
| Yeni sekme (depo listesi) | ⌘T ya da ⌘0 | Ctrl+T ya da Ctrl+0 |
| Sekmeyi kapat | ⌘W | Ctrl+W |
| Sonraki / önceki sekme | ⌃Tab / ⌃⇧Tab | Ctrl+Tab / Ctrl+Shift+Tab |
| Genel ayarlar / depo ayarları | ⌘, / ⇧⌘, | Ctrl+, / Ctrl+Shift+, |
| File status / History | ⌘1 / ⌘2 | Ctrl+1 / Ctrl+2 |
| Fetch / Pull / Push | ⇧⌘F / ⇧⌘L / ⇧⌘P | Ctrl+Shift+F / L / P |
| Branch / Merge / Stash | ⇧⌘B / ⇧⌘M / ⇧⌘S | Ctrl+Shift+B / M / S |
| Commit ekranı | ⇧⌘C | Ctrl+Shift+C |
| Commit'i gönder | ⌘Enter | Ctrl+Enter |
| Seçileni stage / unstage et | ⇧⌘= / ⇧⌘- | Ctrl+Shift+= / Ctrl+Shift+- |
| Terminal | ⌃⌘T | Ctrl+` |
| Yenile | ⌘R | Ctrl+R |
| Kenar çubuğu | ⇧⌘K | Ctrl+Shift+K |

## Belgeler

- [Kullanım](docs/guide.tr.md): bütün özellikler, hesaplar ve parola güvenliği, terminal, ayarlar, bilinen sınırlar
- [Geliştirme](docs/development.tr.md): paketleme, testler, neden Electron
