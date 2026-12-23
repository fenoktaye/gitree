# Kullanım

[English](guide.md) · **Türkçe** · [README](../README.tr.md)

## Özellikler

- Her depo ayrı sekmede; sekmelerin yanındaki **+** depo listesini açar, sekmeler yeniden açılışta geri gelir
- Commit grafiği, dal, etiket, uzak dal ve stash listesi, commit ayrıntısı
- Dosya farkı (çalışma kopyası, staged ve geçmiş commit'ler)
- Dosya ya da hunk bazında stage ve unstage
- Commit ve son commit'i düzeltme (amend)
- Çift tıkla checkout: yerel dal, uzak dal (yerel dal oluşturarak), etiket ve commit
- Fetch, Pull (merge ya da rebase) ve Push; ilerleme satırı ve iptal
- Branch: yeni dal, dal silme (yalnızca yerel); Merge: dal ya da commit birleştirme
- Stash: kaydetme (istenirse yeni dosyalarla), çift tıkla uygulama, silme
- Dal, etiket, stash ve commit üzerinde sağ tık menüsü
- İşlem pencerelerinde canlı git çıktısı; hata kırmızı görünür ve pencere açık kalır, başarıda kapatılabilir bir bildirim çıkar
- Terminal: seçili deponun klasöründe yalnızca git komutları, yanında hazır komutlar paneli
- Çakışmada kalan merge ve rebase için devam ve vazgeçme
- Klonlama: https ya da ssh adresinden
- Hesaplar: GitHub ve GitLab depolarını listeleme ve klonlama, parolayı şifreli saklama, cihazda kayıtlı git girişlerini kullanma
- Genel ayarlar: git yazarı, tema, farktaki bağlam satırı ve sekme genişliği, açılışta sekmeler, varsayılan klasör
- Depo ayarları: remote'lar, depoya özel yazar, depoya özel ignore listesi
- Açık ve koyu tema

Tag ve Search yerlerinde durur ama henüz çalışmaz. Force push ve sunucudaki dalı silme yoktur.

## Sunucuya giriş

Yeni sekmede **Remote** seçilince iki tür hesap listelenir:

- **gitree'ye eklenenler:** GitHub ve GitLab için erişim jetonu (token), diğer sunucular için kullanıcı adı ve parola. Parola, anahtarını işletim sisteminin sakladığı (macOS anahtar zinciri, Windows DPAPI, GNOME Keyring ya da KWallet) bir şifrelemeyle gitree'nin veri klasöründeki `accounts.json` dosyasına yazılır. Linux'ta anahtarlık yoksa kaydedilmez.
- **Cihazda kayıtlı olanlar:** git'in kendi kimlik yardımcısından (`git credential`) okunur, gitree'ye kopyalanmaz. Yardımcılar kayıtlarını listeleyemediği için yalnızca github.com, gitlab.com, bitbucket.org ve listedeki depoların sunucuları sorulur.

**Clone…** ile adres elle de yazılabilir: `https://…`, `ssh://…` ya da `git@sunucu:ekip/depo.git`. https adresinde o sunucunun hesabı kendiliğinden bulunur, birden çoksa seçilir; ssh adresinde ssh anahtarların kullanılır. İçinde parola olan adres reddedilir, çünkü git onu şifresiz saklardı.

Bazı araçlar jetonu kullanıcı adı yerine bir numara ya da başka bir adla kaydeder. GitHub ve GitLab'da gitree böyle bir jetonun sahibini kendi sunucusuna sorar ve yalnızca adresteki kullanıcıya aitse kullanır.

Hesap seçilince depoları listelenir; bilgisayarda olan açılır, olmayan klonlanır. Listeleme GitHub ve GitLab'da (kendi sunucunuzdakiler dahil) çalışır. Diğer sunucularda hesap yalnızca klonlanmış depolarda giriş için kullanılır.

Fetch, Pull, Push, klonlama ve terminal önce gitree'deki hesabı, yoksa git'in kayıtlı bilgisini kullanır. Parola yalnızca kendi sunucusuna ve yalnızca https ile verilir. Komut satırına, loga ya da deponun ayarına yazılmaz; ancak git'in ortam değişkenlerinde bulunduğu için o sırada çalışan hook'lar okuyabilir. ssh için kendi anahtarların kullanılır.

Fetch, Pull ve Push yerel bir sunucu deposuyla ve yanıt vermeyen ya da parola isteyen bir HTTP sunucusuyla denendi. Hesap ekleme, listeleme ve klonlama GitLab gibi yanıt veren yerel bir sunucuyla denendi. Push, macOS'ta gerçek GitHub ile de denendi. Gerçek GitLab, Bitbucket ve ssh ile **denenmedi**.

## Terminal

Komutlar bir kabuktan geçmez: `cd`, `|`, `>`, `&&` ve `$(...)` çalışmaz, `-C`, `--git-dir` ve `--work-tree` reddedilir. Editör açan ya da soru soran komutlar (mesajsız `git commit`, `git rebase -i`, `git add -p`) da çalışmaz. Bu bir güvenlik sınırı değildir: kendi git takma adların ve hook'ların tanımladığın her şeyi çalıştırabilir.

## Ayarlar nereye yazılır

- Genel yazar adı ve e-postası `git config --global` ile yazılır; diğer git araçları da bunu kullanır.
- Depo ayarları deponun kendi `.git/config` ve `.git/info/exclude` dosyalarına yazılır.
- Diğer ayarlar, sekmeler ve depo listesi gitree'nin kendi veri klasöründe durur.

## Bilinen sınırlar

- UTF-8 olmayan dosyalar Windows-1254 (Türkçe) olarak gösterilir. Bu yalnızca görüntüyü etkiler, commit edilen baytlar değişmez.
- Değişiklikler pencere öne gelince ya da Yenile ile okunur; dosyalar sürekli izlenmez.
- 5000 satırdan uzun farkların yalnızca başı gösterilir.
- Hesap için sunucuya yapılan istekler sistemin ya da git'in vekil sunucu (proxy) ayarını kullanmaz.
- Geçmiş 1000'er commit yüklenir; henüz yüklenmemiş bir commit'e kenar çubuğundan gidilirse ayrıntısı açılır ama liste oraya kaymaz.
- `npm audit`, paketleme aracının `plist` bağımlılığı için uyarı verir. Uygulamanın içine girmez.
