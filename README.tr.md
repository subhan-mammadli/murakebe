# murakebe

[English](./README.md) · **Türkçe**

[![Son sürüm](https://img.shields.io/github/v/release/subhan-mammadli/murakebe?sort=semver&label=s%C3%BCr%C3%BCm)](https://github.com/subhan-mammadli/murakebe/releases/latest)
[![Lisans: GPL-3.0](https://img.shields.io/badge/lisans-GPL--3.0-blue)](./LICENSE)
[![Android 8+](https://img.shields.io/badge/Android-8.0%2B-3DDC84?logo=android&logoColor=white)](#android)

> Bakmak ile görmek arasında.

murakebe, platformun geride bıraktığı insanlar için sakin bir YouTube istemcisidir:
akış, öneri, yorum, otomatik oynatma ve Google hesabı olmadan arar, oynatır ve indirir.
Yerel önceliklidir, Google Play Hizmetleri olmadan çalışır ve ebeveynin engellediği
kelime ve kanalları uygulayan ayrı bir Kids sürümü hazırlanıyor.

**Site ve indirmeler: [subhan-mammadli.github.io/murakebe](https://subhan-mammadli.github.io/murakebe/)**

## Neden murakebe

- **Derin odak.** Ara, izle, çık. Akış yok, öneri yok, yorum yok, otomatik oynatma
  yok; sıradaki video asla kuyruğa girmez.
- **Boykot eden Müslümanlar için.** Pek çok Müslüman İsrail'i boykot ediyor ve
  YouTube'u da boykot edilecek bir ürün olarak görüyor, ama mecbur kaldığı için
  kullanıyor. murakebe onlara destek olmak için de tasarlandı: temiz oynatmada hiç
  reklam yüklenmez; böylece YouTube'a reklam geliri gitmez ve haram reklam içeriği
  riski de olmaz. Desteğini sürdürmek istersen "Reklamlı izle" yine YouTube'un kendi
  oynatıcısını açar.
- **Google hizmetleri olmadan.** APK'da Play Hizmetleri veya Firebase bağımlılığı
  yoktur ve hesap istenmez. GApps'siz telefon kullananlar ya da YouTube'u yalnızca
  tarayıcıdan açabilen eski telefon sahipleri gerçek bir uygulama kazanır.
- **Çok eski bilgisayarlarda.** Murakebe Lite (planlanan, harici fork) Windows 7 ve
  8.1'i, 32 ve 64-bit, modern YouTube sayfasını açamayan zayıf laptopları hedefler.
- **Ebeveynler ve çocuklar için.** Murakebe Kids ayrı bir APK olarak hazırlanıyor:
  ebeveyn web panelinden Google ile giriş yapar, engellenen kelimeleri ve kanalları
  ayarlar, çocuğun cihazını eşleştirir. Mevcut sürüm bu engel listesini uygular ve
  eşleştirme kaybolursa kilitlenir; çocuğun yalnızca izin verileni görmesini sağlayan
  izin listesi henüz yoktur ve yayından önce planlanmaktadır.

## Özellikler

### Arama ve keşif

- Video ve kanal araması, iki dilli arayüz (Türkçe ve İngilizce), video bilgileri
  arayüz dilinde getirilir.
- Yükleme tarihi filtresi (tüm zamanlar, son 1 saat, bugün, bu hafta, bu ay, bu yıl).
  YouTube'un kendi aralıkları kullanılır; "son 1 saat" Bugün'e düşer ve arayüz bunu
  söyler.
- Arama sonuçları, kanal araması ve kanalın video sekmesi için açık **Daha fazla
  yükle** sayfalama. Sonsuz kaydırma yok.
- Yapıştırılan bağlantılar (YouTube, Shorts, TikTok, Instagram) doğrudan açılır;
  arama kutusu bir bağlantıyı asla metin sorgusuna çevirmez.

### İzleme

- Her video **temiz / reklamlı** seçimiyle başlar ve seçim asla hatırlanmaz. Temiz
  oynatma kendi oynatıcımızı kullanır, reklam yok; reklamlı oynatma YouTube'un
  oynatıcısını gömer ve asla varsayılan değildir.
- Uyarlanabilir DASH oynatma, elle kalite seçimi ve varsayılan kalite ayarı.
- Dil seçimli altyazı parçaları.
- Çok dilli videolarda **ses dili seçimi**: varsayılan orijinaldir, dublaj
  parçaları yalnızca varsa gösterilir.
- Kaldığın yerden devam, yerel izleme geçmişi ve YouTube çıkarımı reddettiğinde
  dürüst "kullanılamıyor / bot kontrolü" mesajı.
- Android'de resim içinde resim: uygulamadan çıkınca video küçük pencerede kalır
  (yalnızca video), oynarken ekran uyumaz.
- Android'de arka planda oynatma: uygulama arka planda ya da ekran kapalıyken ses
  devam eder; bildirimde duraklat düğmesi var. Ayarlar → Oynatma'dan kapatılabilir.

### Kanallar, listeler, gönderiler

- Videolar, Shorts, topluluk gönderileri ve oynatma listeleriyle kanal sayfaları.
- Açıklamalı ve tam video listeli oynatma listesi sayfaları.
- Kanal sayfasından elle "kanalı engelle" (parola korumalı).

### TikTok ve Instagram

- Tek bir herkese açık gönderi aynı sakin oynatıcıda açılır; profiller, akışlar ve
  hikâyeler asla çözülmez.
- Başlık, yükleyen, süre, platformun verdiği açıklama ve gönderinin kendi medyası.
- Masaüstünde ve Android'de MP4/MP3 indirme.

### İndirmeler

- 1080p'ye kadar MP4 ve 128/192/256/320 kbps MP3, canlı ilerleme ve iptal.
- Seçilen ses dili indirmelere de uygulanır.
- Android'de dosyalar `Downloads/Murakebe` klasörüne düşer; masaüstünde tarayıcı
  üzerinden akar.
- İndirmeler, herhangi bir çıkarım başlamadan önce ebeveyn kurallarıyla filtrelenir.

### Ebeveyn filtresi

- Kelime ve tırnaklı ifade engelleme, `-kelime` istisnaları.
- Kanallar ad/kullanıcı adıyla, ilk sayfasıyla (ağırlıklı olarak engelli konuyla
  ilgiliyse) ve açıklama eşleşmesi yeterli sayıda örnekle birleştiğinde engellenir.
  Yalnızca açıklama eşleşirse kanal gizlenmez, açıklama boşaltılır.
- Metadata'nın göremediği durumlar için kimlikle elle kanal engelleme.
- Önizlemeli, parola korumalı ebeveyn paneli ve asla engellenemeyen korumalı dini
  terimlerin herkese açık listesi.

### Murakebe Kids (ayrı APK)

- Ayrı `applicationId` (`io.github.subhanmammadli.murakebe.kids`) ve ayrı APK;
  henüz yayımlanmadı. Yalnızca katılım: uygulamada aile oluşturma yok.
- Aile kuralları, elle kanallar ve eşleştirme kodu/QR için Google girişli ebeveyn
  web paneli (Cloudflare Worker + D1).
- Kısa ömürlü tek kullanımlık kodla cihaz eşleştirme; uygulama yalnızca rastgele bir
  cihaz kimliği ve bearer token'ı uygulamaya özel depoda saklar.
- Kurallar her açılışta sunucudan alınır ve uygulama kapalı devredir: iptal edilen
  eşleştirme, silinen uygulama verisi ya da ulaşılamayan sunucu kilit ekranı gösterir.
- Mevcut kural kümesi: engellenen kelime/ifadeler ve elle engellenen kanallar (ana
  uygulamadaki filtrenin aynısı). Bu **henüz bir izin listesi değildir** — çocuk,
  engel listesinde olmayan her şeyi arayıp izleyebilir. Açık izin listesi Kids APK'sı
  yayımlanmadan önce planlanmaktadır.
- Kids sürümü kuralları sunucuda saklar (cihazdan çıkar) ve bu durum ayrıca
  [docs/kids-privacy.md](./docs/kids-privacy.md) içinde açıklanır. Ana uygulama
  hesapsız ve yerel kalır.

### Temalar

- İki tema: **Mürekkep** (koyu, varsayılan) ve **Aharî** (açık); ikisi de NİSBET
  tasarım diliyle çizilir. Eski tema paketi kimlikleri en yakın iki temaya taşınır.
- Başlıktaki düğme Mürekkep ile Aharî arasında geçer.
- Mevcut uygulamada tema galerisi, JSON tema içe/dışa aktarma veya özel tema paketi
  yoktur.

### Bugün (görevler ve rutinler) ve Notlar

- İsteğe bağlı saatli, elle sıralanabilir yerel görev listesi ve ana ekranda Bugün
  kartı.
- Rutinler her gün, seçilen hafta günlerinde ya da N günde bir tekrarlanır.
- Özel günlük notlar (Notlar) ve karşılaşıp saklamak istediğin kelimeler için küçük
  tekrar listeli kişisel sözlük (Kelimeler).

### Maneviyat

- Bu repoda tutulan dua/zikir/hadis kataloğu, günde bir kez 04:00'ten sonra
  yenilenir; uygulamayla gelen kopya çevrimdışı yedektir.
- Her hadis kaynağıyla gelir; uygulama asla dini hüküm yazmaz.

### Güncellemeler ve platform ayrıntıları

- GitHub release'lerine karşı uygulama içi güncelleme kontrolü; Android'de APK'yı
  indirip kurulum ekranını açar (onayı yine sistem ister).
- İki tema (Mürekkep koyu, Aharî açık), klavye dostu gezinme ve mobilde alt sekme
  çubuğu.

## İndirme

| Platform       | Dosya                                                                                                         | Notlar                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Android 8+     | [`murakebe.apk`](https://github.com/subhan-mammadli/murakebe/releases/latest/download/murakebe.apk)           | ~51 MB, arm64 ve x86_64, Play Store gerekmez |
| Linux x86_64   | [`Murakebe.AppImage`](https://github.com/subhan-mammadli/murakebe/releases/latest/download/Murakebe.AppImage) | ~189 MB, tek dosya, kurulum yok              |
| Linux (Debian) | [`Murakebe.deb`](https://github.com/subhan-mammadli/murakebe/releases/latest/download/Murakebe.deb)           | ~160 MB, `/opt/Murakebe` altına kurulur      |
| Windows x86_64 | [`Murakebe.exe`](https://github.com/subhan-mammadli/murakebe/releases/latest/download/Murakebe.exe)           | ~159 MB, taşınabilir, yönetici izni yok      |

Tüm bağlantılar her zaman en yeni sürüme gider. AppImage `chmod +x` sonrası
çalıştırılabilir; içinde `yt-dlp` ve `ffmpeg` taşır, önce bir şey kurmak gerekmez.
Windows için de aynı araçlar paketlenir. Murakebe Kids, Worker'ı deploy edildikten
sonra ayrıca (`murakebe-kids.apk`) yayınlanır. macOS henüz yayınlanmadı; bkz.
[apps/desktop](./apps/desktop).

## Ekran görüntüleri

| Arama                                             | İzleme                                                   |
| ------------------------------------------------- | -------------------------------------------------------- |
| ![Arama sonuçları](./docs/screenshots/search.png) | ![Temiz / reklamlı seçimi](./docs/screenshots/watch.png) |
| **Kanal: videolar, Shorts ve gönderiler**         | **Ayarlar**                                              |
| ![Kanal sayfası](./docs/screenshots/channel.png)  | ![Ayarlar](./docs/screenshots/settings.png)              |

## Bağlantıların açılması

Android uygulaması `youtube.com`, `youtu.be`, `tiktok.com` (`vm.` ve `vt.` kısa
bağlantılar dahil) ve `instagram.com` bağlantılarını üstlenir; böylece dokunulan
bir bağlantı tarayıcı yerine doğrudan murakebe'de açılabilir. Android 12'den beri
bir uygulamanın doğrulayamadığı alan adları için tarayıcı yine önce yanıt verebilir;
ayarlar sayfasındaki **Bağlantı ayarları** düğmesi sistemin "Varsayılan olarak aç"
ekranını açar, Firefox'un da kendi "Open links in apps" anahtarı vardır. Herhangi
bir uygulamadan **Paylaş → murakebe** her zaman çalışır.

Masaüstünde web uygulaması aynı bağlantıları sorgu dizesiyle kabul eder; kısayollar
ve başlatıcılar için kullanışlıdır:
`http://127.0.0.1:5173/?url=https://youtu.be/…`. Arama kutusuna yapıştırılan
bağlantı her iki platformda da çalışır.

## Oynatma seçimi

Her video oynamadan önce **temiz / reklamlı** sorar ve cevap asla hatırlanmaz.
Temiz oynatma kendi oynatıcımızı kullanır, reklam yok. Reklamlı oynatma YouTube'un
kendi oynatıcısını gömer ve murakebe'nin kalite, altyazı ve indirme kontrollerini
gizler; gömme çalamazsa uygulama temiz oynatmaya düşer ve bunu söyler.

Temiz seçenek, içerik üreticisinin haklarını riske atabileceğini belirtir.
"Niçin?" sayfası (`/why-clean`) teknik, hukuki ve vicdani dengeyi sade bir dille
anlatır. Hiçbir fetva ve dini hüküm yayınlamaz; bir hocanın metni izinli ve
atıflıysa eklenebilir.

## Video başlamazsa

YouTube bazen çıkarıma **"Sign in to confirm you're not a bot"** yanıtı verir. Bu
bozuk bir bağlantı değildir: YouTube pek çok VPN, proxy ve veri merkezi adresini
şüpheli sayar. Meta veri yine genel izleme sayfasından yüklenir ve oynatıcı, VPN
veya proxy'yi kapatıp tekrar denemeni isteyen özel bir mesaj gösterir. Ev
bağlantıları normal çalar. `yt-dlp` çerezleri paketlenmez, yani murakebe asla bir
YouTube hesabı istemez.

## İndirmeler ve araçlar

İndirmeler masaüstünde `yt-dlp` ile hazırlanır: seçilen yüksekliğe kadar MP4 ve
128, 192, 256 veya 320 kbps MP3, seçilen ses dilinde. Tarayıcı dosyayı canlı
ilerlemeyle akıtır ve iptal edilebilir. MP3 `ffmpeg` ister; o olmadan MP4 yolu tek
bir ilerlemeli akışla çalışır. Ayarlar mevcut `yt-dlp` ve `ffmpeg` durumunu gösterir
ve elle güncelleme sunar.

`yt-dlp` ayrıca açılıştan 20 saniye sonra ve sonra günde bir kendini günceller,
çünkü YouTube değişiklikleri çıkarımı bozar. Kapatmak için
`MURAKABE_AUTO_UPDATE=off`.

## TikTok ve Instagram

Yapıştırılan tek gönderilik TikTok veya Instagram bağlantısı akış yerine aynı sakin
oynatıcıda açılır. Masaüstünde `yt-dlp` gönderiyi çözer ve murakebe medyayı Range
desteğiyle vekil eder; sayfa orijinal bağlantıyı paylaşabilir ve her video gibi
MP4/MP3 indirebilir. Android'de uygulama herkese açık gönderi sayfasını okur
(TikTok'un sunucu tarafında üretilen verisi ve Instagram'ın açıklamalı gömme
sayfası) ve doğrudan MP4'ü aynı Range proxy'siyle sunar; platformun akışı ve
arayüzü oynatıcıya girmez. Kısa paylaşım bağlantıları önce genişletilir.

Yalnızca tek gönderiler kabul edilir; profiller, akışlar ve hikâyeler arama olarak
kalır. Herkese açık gönderiler en iyi çalışır. Gizli veya oturum isteyen
gönderiler açık bir mesajla başarısız olur ve Instagram herkese açık reels
konusunda tutarsızdır. Cihazda çıkarım başarısız olursa Android platformun resmî
tek gönderi gömme sayfasına düşer, böylece bağlantı yine açılır.

## Diller

Metinler `apps/web/src/i18n/locales` altındadır. İngilizce kaynaktır; her dil ona
göre tiplenir, eksik anahtar `pnpm typecheck`'i düşürür. Dil eklemek iki adımdır:

1. `locales/en.ts` dosyasını kopyala, değerleri çevir ve `satisfies Translation` ekle.
2. `apps/web/src/i18n/registry.ts` (etiket, `dir`, font) ve
   `packages/shared/src/index.ts` içindeki `LANGUAGE_CODES` listesine ekle; böylece
   sunucu YouTube bilgilerini o dilde çekebilir.

Yeni kurulumlar Türkçe başlar; dil seçici kullanıcının seçimini cihazda saklar.
Registry `dir` ve font taşıdığı için sağdan sola bir dil düzen koduna dokunmadan
eklenebilir.

## Gereksinimler

Yalnızca kaynaktan derlemek için. Yayınlanan masaüstü paketleri `yt-dlp` ve
`ffmpeg` içerir; APK cihaz üstü çıkarıcıyı ve FFmpeg kütüphanelerini taşır.

- Node.js 22+
- pnpm 12+
- PATH'te `yt-dlp` (masaüstü akış çözümü ve indirmeler)
- `ffmpeg` (masaüstü birleştirme ve MP3 dönüşümü; onsuz MP4 tek akışa düşer)
- JDK 21 + Android SDK 37 (yalnızca Android derlemeleri)

## Masaüstü uygulaması

`apps/desktop`, aynı Fastify sunucusu ve React arayüzü etrafında ince bir Electron
kabuktur. Özel bir yerel portu dinler, `/api/health` bekler ve uygulamayı tarayıcı
sekmesi yerine gerçek bir pencerede gösterir. Pencere kapanınca sunucu da durur.

```sh
pnpm --filter murakebe-desktop tools     # Linux yt-dlp ve ffmpeg'i vendor/ içine al
pnpm --filter murakebe-desktop tools:win # Windows ikililerini vendor/win32/ içine al
pnpm --filter murakebe-desktop runtime   # sunucuyu paketle, web derlemesini kopyala
pnpm --filter murakebe-desktop start     # paketlemeden çalıştır
pnpm --filter murakebe-desktop dist:linux # AppImage + .deb, apps/desktop/release/
pnpm --filter murakebe-desktop dist:win   # taşınabilir .exe
```

`yt-dlp` kendini güncellediği için paketteki kopya salt-okunur AppImage'den değil,
ilk açılışta kullanıcı veri dizinine kopyalanarak çalıştırılır.

## Geliştirme

```sh
pnpm install
pnpm dev
```

- Web: http://127.0.0.1:5173
- API: http://127.0.0.1:8787

Faydalı kontroller: `pnpm typecheck`, `pnpm test`, `pnpm build`,
`bash scripts/smoke.sh`, `npx biome check .`.

## Android

```sh
pnpm --filter @murakebe/web build
cd apps/android
pnpm exec cap sync android
cd android
./gradlew assembleDebug
```

Debug APK'sı `apps/android/android/app/build/outputs/apk/standard/debug/app-debug.apk`
konumuna yazılır. Murakebe Kids sürümü ayrı derlenir (kendi `applicationId`'si,
`io.github.subhanmammadli.murakebe.kids`) ve
`apps/android/android/app/build/outputs/apk/kids/debug/murakebe-kids-debug.apk`
konumuna çıkar:

```sh
cd apps/android/android
MURAKABE_KIDS_API_URL=https://murakebe-kids.<subdomain>.workers.dev \
  ./gradlew assembleKidsRelease
```

`MURAKABE_KIDS_API_URL` (veya `-PmurakebeKidsApiUrl=...`) dağıtılmış Kids Worker
adresine ayarlanır; ayarlanmazsa Kids uygulaması derlenir ama "aile sunucusu
yapılandırılmadı" kilidiyle açılmaz. Kids APK'sı yalnızca katılım içindir: ebeveyn
web panelinden cihazı eşleştirir, uygulama her açılışta aile kurallarını sunucudan
alır.

İndirmeler cihazda da çalışır: NewPipeExtractor akışları verir, OkHttp indirir ve
FFmpegKit (`libmp3lame` içeren `audio` paketi) videoyu sesle birleştirir veya MP3'e
dönüştürür. Tamamlanan dosyalar Android 10+ üzerinde `Downloads/Murakebe` klasörüne
düşer; eski sürümler uygulamanın harici İndirilenler klasörünü kullanır. FFmpeg
kütüphaneleri paketlendiği için APK daha büyüktür (yaklaşık 51 MB).

Sürüm derlemesi için Gradle'ı ortam değişkenleriyle bir keystore'a yönlendir:

```sh
export MURAKABE_KEYSTORE=/absolute/path/to/murakebe.jks
export MURAKABE_KEYSTORE_PASSWORD=...
export MURAKABE_KEY_ALIAS=...
export MURAKABE_KEY_PASSWORD=...
cd apps/android/android && ./gradlew assembleRelease
```

Bu değişkenler olmadan sürüm APK'sı kurulabilir kalması için debug anahtarıyla
imzalanır. `v*` etiketlerinde APK'yı derleyip eklemek için hazır bir GitHub Actions iş
akışı [`docs/ci/android.yml`](./docs/ci/android.yml) konumunda; `.github/workflows/android.yml`
olarak kopyala. Bu dosyayı oluşturmak `workflow` yetkisi olan bir jeton gerektirir
(`gh auth refresh -s workflow`). CI derlemelerini imzalamak için dört değeri depo
sırları olarak ekle (`MURAKABE_KEYSTORE_BASE64`, `MURAKABE_KEYSTORE_PASSWORD`,
`MURAKABE_KEY_ALIAS`, `MURAKABE_KEY_PASSWORD`).

## Mimari

| Yol               | Nedir                                                                                                                   |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `apps/web`        | Vite + React arayüzü (web, masaüstü ve Android ortak)                                                                   |
| `apps/server`     | `/api/*` sözleşmesini uygulayan Fastify sunucusu                                                                        |
| `apps/desktop`    | Gömülü `yt-dlp`/`ffmpeg` ile Electron kabuğu                                                                            |
| `apps/android`    | Capacitor uygulaması; `MurakebeServer.kt` içinde cihaz üstü sunucu (NanoHTTPD + NewPipeExtractor), ayrıca Kids flavor'ı |
| `apps/kids`       | Murakebe Kids ebeveyn paneli + Cloudflare Worker/D1 arka ucu                                                            |
| `apps/telemetry`  | Anonim sayaç için Cloudflare Worker                                                                                     |
| `packages/shared` | Zod şemaları, filtre motoru ve maneviyat kataloğu                                                                       |

Android'in yerel sunucusu `apps/server` ile aynı `/api` sözleşmesini konuşur.
Filtre kuralları istek başlıklarında gider (`x-murakebe-blocked`,
`x-murakebe-blocked-channels`); sunucu durumsuzdur ve bunları asla saklamaz ya da
loglamaz. Kids flavor'ında yerel sunucu otoritedir: bu başlıkları yok sayar ve
ancak aile yapılandırması alındıktan sonra içerik sunar.

## Gizlilik

murakebe'de hesap yok, akış yok ve kim olduğunu bilen bir Murakebe sunucusu yok.
Aramalar, videolar, kanallar, indirmeler, notlar ve izleme geçmişi yalnızca cihazda
saklanır. Sonuç veya medya almak için sorgun ya da bağlantın, senin bağlantından
doğrudan seçtiğin platforma (YouTube, TikTok veya Instagram) gider; bir Murakebe
vekiline değil. İlk açılışta yazmayı seçtiğin görünen ad cihazda kalır ve hiçbir yere
gönderilmez.

Tek istisna anonim kullanım sayacıdır: **0.1.9'dan itibaren yeni kurulumlarda
varsayılan olarak kapalıdır**. Açıldığında **günde en fazla bir istek** gönderir;
rastgele kurulum kimliği, platform, sürüm ve dil taşır. Ülke Cloudflare'in kenarında
çözülür ve iki harfli kod olarak saklanır; IP adresi hiç okunmaz, saklanmaz veya
loglanmaz ve kurulum kimliği veritabanına ulaşmadan önce hash'lenir. Ayarlar →
Gizlilik'te açma/kapama anahtarı ve tam yükün canlı önizlemesi vardır. Ham kayıtlar 90
gün sonra silinir. 0.1.8 ve öncesi sürümlerde sayaç varsayılan açıktı ve isteğe bağlı
görünen adı taşıyabiliyordu; 0.1.9 adı hiç göndermez ve yeni kurulumlarda sayacı
kapalı başlatır.

Tam metin, istek gövdesi dahil, [PRIVACY.md](./PRIVACY.md) içinde; worker kaynağı
[`apps/telemetry`](./apps/telemetry) altında ve uç nokta derleme sırasında
`VITE_TELEMETRY_ENDPOINT` ile değiştirilebilir.

Murakebe Kids farklıdır ve bunu söyler: ebeveynin Google hesabı ve engellenen
kelimeler kendi Cloudflare D1 veritabanında saklanır; eşleştirilen çocuk cihazı
kuralları alır. Bkz. [docs/kids-privacy.md](./docs/kids-privacy.md). Ana uygulama
o Worker'a asla bağlanmaz.

Anahtar kelime filtresinin korumalı terim listesi
[`packages/shared/blocking/protected.json`](./packages/shared/blocking/protected.json)
içinde herkese açıktır; ebeveynin engellediği kelimeler cihazdan çıkmaz. Filtreleme
yalnızca metadata üzerindedir: başlığı, kanalı ve açıklaması engelli bir konudan
bahsetmeyen video yine geçer.

## Lisans

GPL-3.0. Fontlar (Geist, Cormorant Garamond, Noto Naskh Arabic) ve gömülü QR
kütüphanesi kendi açık lisanslarını korur.
