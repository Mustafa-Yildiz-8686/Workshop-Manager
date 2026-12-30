# Workshop Manager: Devir Dosyası

Son güncelleme: 30 Aralık 2026. Projeyi devralan kişi ya da yapay zekâ aracı buradan başlasın.

> Bu depo herkese açık. Buraya gerçek oda kodu, şifre, yedek veya üye adı yazmayın. Oda kodu giriş anahtarı gibidir.

## Durum

- Uygulama canlıda: <https://mustafa-yildiz-8686.github.io/Workshop-Manager/>
- Sürüm 2.0.0. Son büyük değişiklik [PR #1](https://github.com/Mustafa-Yildiz-8686/Workshop-Manager/pull/1) ile birleşti.
- Sıradaki aşama: gerçek kullanıcılarla test ve geri bildirime göre düzeltme.
- Firebase adımlarını (yedek, kurallar, Anonymous girişi, eski üye hesabının silinmesi, lider şifresi) proje sahibi 30 Aralık 2026'da tamamladığını bildirdi. Kodu yazan taraf bunu canlıda ayrıca doğrulamadı.

## Ne işe yarar

Atölye ekipmanlarını, raf/masa konumlarını ve ekiplere verilen zimmetleri takip eden, telefona kurulabilen bir web uygulaması (PWA). Türkçe ve İngilizce. İki çalışma biçimi var:

- **Yerel mod:** Veri yalnızca o tarayıcıda durur, internetsiz çalışır.
- **Oda modu:** Veri Firebase'de durur, cihazlar arasında anlık eşitlenir. İnternet yoksa salt okunurdur; internetsiz açılırsa oda verisi gösterilemez, çünkü cihazda bilerek saklanmaz.

## Roller

| Rol | Nasıl girer | Ne yapabilir |
| --- | --- | --- |
| Üye | Oda kodu veya `?room=KOD` linki, şifresiz | Görür, zimmet alır, iade eder (admin kapatabilir) |
| Lider | `leader@workshop.local` şifresi | Ayrıca ekipman, kategori, ekip, çöpten geri yükleme |
| Admin | `admin@workshop.local` şifresi | Her şey: odalar, atölyeler, şifreler, içe aktarma, kayıtlar |

- Lider değişiklikleri için veritabanında `config/leaderEnabled` değeri `true` olmalı. Admin panelinden lider şifresi kaydedilince kendiliğinden ayarlanır.
- Üyeler Anonymous girişi kullanır. Bu kapalıysa uygulama cihaza özel rastgele bir hesap açar.
- Lider şifresi `adminSecrets/leaderPass` altında **düz metin** durur, yalnızca admin okuyabilir. Firebase'den alınan yedekler bu şifreyi içerir.

## Teknik yapı

React 18, Vite 6, Tailwind 3, Firebase Auth ve Realtime Database (`workshop-manager-b1e10`, europe-west1), GitHub Pages.

| Dosya | Görevi |
| --- | --- |
| `src/App.jsx` | Ana ekran, yerel/oda verisi arasında geçiş, içe ve dışa aktarma |
| `src/useFirebaseSync.js` | Giriş, roller, canlı eşitleme, oda işlemleri |
| `src/helpers.js` | Saf fonksiyonlar: tarih, stok, izinler, içe aktarma temizliği, fark hesabı |
| `src/i18n.js` | Tüm metinler. Yeni anahtar iki dile de eklenmeli |
| `src/components/` | Ekranlar: Dashboard, Assets, Checkout, Teams, History, AdminPanel vb. |
| `database.rules.json` | Veritabanı güvenlik kuralları |
| `tests/` | Birim testleri ve kural testleri |

Veritabanı: `rooms/<KOD>/{workshops, assets, categories, teams, checkouts, trash, logs, settings, createdAt}`, `roomMeta/<KOD>`, `config`, `adminSecrets`.

### Bilmeden değiştirmeyin

- **Eski liste biçimi:** Bazı odalar kayıtları kimlik yerine sıra numarasıyla (0, 1, 2…) tutuyor olabilir. Üye yazmaları bu yüzden kaydın gerçek anahtarını kullanır (`remapPatchKeys`). Lider veya admin bir koleksiyonu değiştirince o koleksiyon yeni biçime geçer.
- **Son ürün yarışı:** `createRoomCheckout` zimmeti yazar, sunucu saatine göre stoku yeniden kontrol eder, geç kalanı geri alır. Kuralların tanıdığı 60 saniyelik iptal hakkı bunun içindir.
- **Sunucudan gelen veri geri yazılmaz** (`remoteArraysRef`). Kaldırılırsa cihazlar birbirinin değişikliğini ezebilir.
- **Zimmet kaydına yeni alan eklemek:** Kurallar tanımadığı alanı reddeder. Alanı önce `database.rules.json`'a ekleyip yayınlayın.
- **Yeni kayıt türü** (`logRoomActivity`) için `i18n.js`'e `log_<tür>` çevirisi ekleyin; test bunu denetler.

## Çalıştırma ve yayınlama

```bash
npm install
npm run dev          # http://localhost:5173/Workshop-Manager/ (dikkat: canlı Firebase'e bağlanır)
npm test             # birim testleri
npm run test:rules   # kural testleri, yerel emülatörde (Java gerekir)
npm run deploy       # derler ve siteyi yayınlar
```

- `npm run deploy` **yalnızca siteyi** yayınlar. Kurallar ayrıca yüklenir: Firebase Console → Realtime Database → Rules, ya da README'deki komut (önce `npx -y firebase-tools@14 login`).
- CI yok; testleri yayından önce elle çalıştırın.
- Son sonuçlar (30 Aralık 2026): birim 15/15, kurallar 56/56, yerel emülatörde tarayıcı denemesi 29/29. Tarayıcı denemesinin betiği depoda değil.

## Yedek

Firebase Console → Realtime Database → Data → ⋮ → **Export JSON**. Dosyayı `backups/` klasörüne koyun; klasör git dışında ve yalnızca bu bilgisayarda. Otomatik yedek yok. Tek bir oda admin panelinden de indirilebilir. Geri yükleme: uygulamada **JSON Yedeği Yükle** (odanın mevcut verisinin üzerine yazar).

## Bilinen sınırlar

- Oda kodunu bilen herkes o odayı, çöp kutusu ve kayıtlar dahil, okuyabilir; zimmet de alabilir. Kod sızarsa yeni oda açıp yedeği içe aktarın, eskisini silin.
- Üyeler hesapsız olduğundan zimmet alan kişi listeden seçilir; kimliği doğrulanmaz.
- Admin panelindeki oda listesi bütün odaları fotoğraflarıyla indirir; veri büyürse yavaşlar.
- Aktivite kayıtları kendiliğinden silinmez; ekranda son 100 kayıt görünür, admin temizleyebilir.
- Eski ortak üye şifresi git geçmişinde duruyor. Kodda kullanılmıyor; ilgili hesap Firebase'den silinmiş olmalı.

## Ertelenen işler

- Süresi dolan zimmet için Telegram bildirimi (bilerek ertelendi). Bot anahtarı tarayıcıya konulamaz, küçük bir sunucu gerekir.
- APK / mağaza uygulaması (Capacitor ile).
- Önerilip seçilmeyenler: ekip araması, geçmişte tarih filtresi, tarayıcı bildirimi, toplu işlem, grafikler.

## Sorun giderme

| Belirti | Olası neden |
| --- | --- |
| "Değişiklik buluta kaydedilemedi" | Sayfa eski sürümde (yenileyin) ya da yetki yok |
| Lider giriyor ama değişiklikleri geri alınıyor | Lider şifresi admin panelinden yeniden kaydedilmeli |
| Üye odaya katılamıyor | Anonymous girişi kapalı ya da internet yok |
| Yeni sürüm görünmüyor | Sayfayı bir iki kez yenileyin; PWA eski sürümü saklar |

## Çalışma kuralları

- Commit, PR ve issue'larda yapay zekâ imzası veya ortak yazar satırı kullanılmaz.
- `backups/`, `notes/` ve `dist/` git dışındadır. Eski planlar ve inceleme raporu bu bilgisayardaki `notes/` klasöründedir.
