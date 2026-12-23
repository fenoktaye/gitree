# AGENTS.md

gitree: Windows, macOS ve Linux için masaüstü git arayüzü. Electron + React + TypeScript; git işleri kurulu `git` komutuyla yapılır. Tanıtım, kısayollar ve denenen sistemler [README.md](README.md), özelliklerin tamamı ve bilinen sınırlar [docs/guide.md](docs/guide.md), paketleme ve teknoloji seçiminin gerekçesi [docs/development.md](docs/development.md) içindedir.

## Komutlar

Node.js **22.18+** gerekir: testler `.ts` dosyalarını derlemeden çalıştırır, daha eski Node `ERR_UNKNOWN_FILE_EXTENSION` verir. git 2.25+ gerekir; daha yeni git isteyen bir seçenek kullanma.

```sh
npm ci
npm start            # derler ve açar; macOS'ta önce release/ altına paketler
npm run typecheck
npm test             # birim testleri, Electron gerekmez
npm run test:e2e     # derler, gerçek uygulamayı sürer; ekransız Linux'ta başına: xvfb-run -a
npm run package      # bulunulan sistem için release/ altına
npm run screenshots  # README görüntülerini docs/images/ altına yeniden alır
```

Tek test: `node --test --test-name-pattern="amends" test/git.test.ts`

- Lint ya da biçimlendirme aracı yok; çevredeki kodun biçimine uy.
- esbuild tip denetlemez: derlemenin geçmesi `typecheck` yerine geçmez.
- Yeniden yükleme (watch) yok; arayüz değişikliğini görmek için `npm start` yeniden çalıştırılır.
- E2E ekran görüntülerini `test-output/` altına yazar. `GITREE_APP=<çalıştırılabilir dosya>` ile paketlenmiş uygulama denenir.

## Mimari

```
src/main/      Ana süreç. git'i çalıştıran tek yer.
  exec.ts        git süreci: ortam, sabit ayarlar, iptal, canlı çıktı, GitError
  git.ts         snapshot, log, diff, stage/unstage, hunk, commit
  branches.ts stash.ts sync.ts config.ts   konuya göre diğer git işlemleri
  credentials.ts git'e giriş bilgisi verme, cihazdaki kayıtlı girişleri sorma
  hosting.ts     GitHub ve GitLab API'si
  accounts.ts    gitree hesapları (safeStorage ile şifreli)
  main.ts        pencere, IPC işleyicileri, depo başına kuyruk
  menu.ts        uygulama menüsü ve kısayollar
  store.ts       ayarlar, sekmeler, depo listesi (userData altında JSON)
src/preload/   window.gitree köprüsü
src/renderer/  React arayüzü. App.tsx sekmeler, Repository.tsx bir deponun bütün durumu
src/shared/    İki tarafın kullandığı saf kod: tipler, metinler, diff/graf/sekme mantığı
test/          *.test.ts birim, e2e*.ts Playwright ile uçtan uca
```

- Ana süreçte yalnızca `main.ts`, `menu.ts`, `store.ts` ve `accounts.ts` Electron'u içe aktarır. Git katmanı Electron'suz kalmalı; birim testleri buna dayanır.
- `src/shared` Node, Electron ya da DOM API'si kullanmaz.
- Durum kütüphanesi yok. Arayüz `snapshot()` sonucundan çizilir; her değişiklikten sonra snapshot baştan okunur.

### Yeni bir IPC çağrısı eklemek

1. `src/shared/types.ts`: `GitreeApi` içine imza.
2. `src/main/main.ts`: depo yolu alıyorsa `onRepo`, almıyorsa `onApp` (ve `AppHandlers`).
3. `src/preload/preload.ts`: `names` listesine ad. **Buradaki eksiği typecheck yakalamaz**, çağrı çalışırken patlar.

`onRepo` işleyicileri yalnızca kullanıcının açtığı depolarda çalışır (`opened`). Depo yolunu ilk argüman yap ve bu denetimi atlama.

Yeni menü komutu: `MenuCommand` tipi, `menu.ts`, sonra `App.tsx` ya da `Repository.tsx` içindeki `onMenu`.

## Git katmanı kuralları

- git'i yalnızca `exec.ts` üzerinden çalıştır: okuma için `read` (ya da `run` + `readOnly: true`), değiştirme için `run`. `runTyped` yalnızca terminal içindir. Kabuk kullanma, argümanları dizi olarak ver.
- Index'e, çalışma kopyasına ya da depo ayarına yazan her şey `queue` içinden geçer. Çıktısı gösterilen ve iptal edilebilen işler ayrıca `operate` ile sarılır. Fetch ve push bilerek kuyruğa girmez.
- Arayüzden gelen değerlere güvenme: hash için `checkHash`, dal adı için `branchRef`, remote için `checkRemote`. `-` ile başlayan ad seçenek sanılabilir; tam ref adı ya da `--` kullan.
- Çıktıyı makine biçiminde iste (`-z`, `--porcelain=v2`, `--format`). Kullanıcı ayarı ayrıştırılan çıktıyı değiştirebiliyorsa `FIXED_CONFIG` ya da `DIFF_FLAGS` ile sabitle.
- Dosya yolları desen değildir: yol alan yeni bir komut kullanıyorsan `TAKES_PATHS` kümesine bak. `--literal-pathspecs` seçeneğini `stash` için açma (gerekçesi kodda).
- Baytları koru: hunk yamaları `latin1` ile gidip gelir, UTF-8 çözme yalnızca gösterim içindir. Hunk uygulanmadan önce diff kimliği karşılaştırılır.
- Stash'e numarasıyla değil hash'iyle başvur; numaralar kayar.
- Kullanıcıya gösterilecek hataları `GitError` ile ver. Çakışmayı stdout'ta anlatan komutlarda `allOutput: true` kullan.
- Force push ve sunucudaki dalı silme bilerek yok; istenmeden ekleme.

## Parola ve jeton kuralları

- Arayüze parola gönderme. Parola arayüzden yalnızca hesap eklenirken geçer; `Account` tipinde parola yoktur.
- Parolayı argümana, loga, hata iletisine, URL'ye ya da depo ayarına yazma. git'e `credentials.ts` içindeki `signIn` ile ortam değişkeninden verilir.
- Sunucuya bağlanan yeni git komutlarına `signIn` geçir. Yardımcı her zaman tek sunucuya bağlı kalmalı; yalnızca https (testler için loopback http) kabul edilir (`serverOf`).
- API isteklerinde yönlendirme izlenmez (`redirect: 'error'`), jeton başka sunucuya gidebilir.
- Şifreleme yoksa düz metin kaydetme, hata ver.
- Klon yalnızca kullanıcının seçtiği ya da `cloneFolder` ile önerilen klasöre yapılır (`picked`).

## Arayüz kuralları

- Görünen metinleri bileşene gömme, `src/shared/strings.ts` içine yaz ve `t` ile kullan. Arayüz dili İngilizce. Pencere açan komutların etiketi `t.dialog(...)` ile üretilir.
- git işlemi başlatan her şey `Repository.tsx` içindeki `perform` üzerinden gider (canlı çıktı, hata, bildirim, yenileme). Depo dışındaki işlemler (klon) `followOperation` kullanır. Stage gibi anlık değişiklikler `act` kullanır.
- Form pencereleri `Modal` ile yapılır; işlem başlatanlar `OperationProps` alır. Pencere açıkken menü komutları çalışmaz (`isModalOpen`).
- Bütün sekmeler bağlı kalır, arkadakiler gizlenir: menü dinleyen ya da yenileyen kod `active` değerine bakmalı.
- Renkler `styles.css` başındaki değişkenlerden gelir ve `light-dark()` ile iki temayı da kapsar; doğrudan renk yazma. İkonlar `Icon.tsx` içindeki SVG yollarıdır.
- CSP yalnızca yerel betiklere izin verir. Dış adres, CDN ya da uzak font ekleme.
- Kısayollar macOS'a göre belirlenir; Windows ve Linux'ta ⌘ yerine Ctrl. Var olan yerleşimi ve kısayolları istenmeden değiştirme.
- Başka bir git istemcisinin adını hiçbir metinde (arayüz, belge, yorum, commit iletisi) kullanma; renklerini ya da ikonlarını kopyalama.
- Erişilebilir ad ve rolleri koru; e2e testleri öğeleri çoğunlukla bunlarla bulur.

## Kod biçimi

- Noktalı virgül yok, tek tırnak, 2 boşluk. Yerel içe aktarmalar uzantılı (`./git.ts`), tipler `import type` ile.
- `erasableSyntaxOnly` açık: `enum`, `namespace` ve kurucuda parametre özelliği kullanılamaz.
- `noUncheckedIndexedAccess` açık: dizi erişimi `undefined` olabilir.
- Kod, kod yorumları ve test adları İngilizce; README ve `docs/` İngilizce, yanlarında Türkçe kopyaları (`*.tr.md`) var; bu dosya Türkçe. Yorum, kodun ne yaptığını değil nedenini anlatır.
- Paketler tam sürümle sabit ve hepsi `devDependencies` içinde, çünkü çalışan her şey `dist/` içine paketlenir. `dependencies` altına eklenen ve paketlenmeyen bir modül pakete girmez.

## Platform farkları

Kod üç sistemde de çalışmalı. Yolları `node:path` ile kur, satır sonunda `\r\n` olabileceğini hesaba kat, süreç sonlandırmada `killTree` kullan (Windows'ta `taskkill`, diğerlerinde süreç grubu). macOS'ta masaüstünden açılan uygulama kabuğun PATH değerini almaz; `EXTRA_PATHS` bunun içindir.

## Test

- Git katmanındaki değişiklik için gerçek geçici depoyla birim testi yaz: `test/helpers.ts` içindeki `emptyRepo` ve `sampleRepo`. git'i taklit etme (mock).
- Testler geliştiricinin genel git ayarına ve kayıtlı parolalarına dokunmamalı (`GIT_CONFIG_GLOBAL`, `GIT_CONFIG_NOSYSTEM`). Parola isteyen yerel sunucu `test/server.ts` içindedir.
- Örnek verilerde Türkçe karakter ve boşluklu dosya adı kullanılması bilinçlidir.
- Arayüz akışı değiştiyse `test/e2e.ts` (genel, commit, sekmeler, ayarlar), `test/e2e-sync.ts` ya da `test/e2e-accounts.ts` (hesaplar, klon) dosyasını güncelle.

## Bitirmeden önce

1. `npm run typecheck` ve `npm test` geçmeli; arayüz ya da IPC değiştiyse `npm run test:e2e` de.
2. Özellik, kısayol ya da sınır değiştiyse README'yi ve `docs/` sayfalarını iki dilde birlikte güncelle. Görünüm belirgin değiştiyse `npm run screenshots` çalıştır.
3. README'deki "Status" (Türkçesinde "Durum") tablosuna yalnızca gerçekten denenen sistemi yaz. Çalıştırmadığın şeyi denenmiş gösterme.
