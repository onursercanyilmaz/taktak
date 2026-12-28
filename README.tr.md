<p align="center">
  <img src="public/logo.svg" width="104" height="104" alt="TakTak logosu" />
</p>

<h1 align="center">TakTak</h1>

<p align="center">
  <strong>Windows, macOS ve Linux için açık kaynak, gizlilik odaklı mekanik klavye sesi simülatörü.</strong>
</p>

<p align="center">
  <a href="https://onursercanyilmaz.github.io/taktak/"><strong>Web Sitesi & İndir</strong></a> ·
  <a href="https://github.com/onursercanyilmaz/taktak/releases/latest"><strong>Sürümler (Releases)</strong></a> ·
  <span>Türkçe</span> ·
  <a href="README.md">English</a>
</p>

<p align="center">
  <a href="https://github.com/onursercanyilmaz/taktak/actions/workflows/ci.yml"><img src="https://github.com/onursercanyilmaz/taktak/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-amber.svg" alt="MIT Lisansı" /></a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-2ea44f" alt="Platformlar" />
</p>

<p align="center">
  <img src="public/preview.png" width="440" alt="TakTak masaüstü uygulama önizlemesi" />
</p>

---

## Neden TakTak'ı Yaptık?

Klack gibi sevilen mekanik klavye sesi uygulamaları çok şık — ancak **ücretli** ve **yalnızca macOS** için sunuluyor. Mevcut platformlar arası alternatiflerin çoğu ise hantal, eski veya yapay sentetik bip sesleri kullanıyor.

**TakTak**, gerçek stüdyo kayıtlı mekanik switch akustiklerini **Windows, macOS ve Linux** için sunar:

- **Ücretsiz ve MIT Açık Kaynak** — abonelik yok, hesap yok, paywall yok.
- **Native ve Hafif** — **Tauri v2 + Rust (`rodio` + `rdev`) + React** ile geliştirildi.
- **Gizlilik Öncelikli** — yazdığınız hiçbir metin kaydedilmez, saklanmaz veya gönderilmez.
- **Her Uygulamada Çalışır** — sistem tepsisinde sessizce bekler; VS Code, tarayıcı, terminal, Discord ve Not Defteri dahil her yerde ses verir.

## İndir & Kur

En güncel kurulum dosyalarını **[İndirme Sayfasından](https://onursercanyilmaz.github.io/taktak/)** veya **[GitHub Releases](https://github.com/onursercanyilmaz/taktak/releases/latest)** üzerinden indirebilirsiniz:

| Platform | Kurulum Paketi |
| --- | --- |
| **Windows** | `.exe` (NSIS Kurulum) / `.msi` |
| **macOS** | `.dmg` |
| **Linux** | `.AppImage` / `.deb` |

### Platform Notları
- **Windows:** İmzalanmamış açık kaynak build — SmartScreen *"Windows bilgisayarınızı korudu"* uyarısı gösterirse **Ek bilgi → Yine de çalıştır** seçeneğine tıklayın.
- **macOS:** Tüm sistemde ses çalabilmesi için **Sistem Ayarları → Gizlilik ve Güvenlik → Erişilebilirlik** altından izin verin.
- **Linux:** X11 ortamlarında doğrudan çalışır (`libasound2`, `libxtst`, `libxdo`, `libxi`). Wayland güvenlik kısıtları pencere dışı tuş dinlemeyi engelleyebilir.

## Dahili Gerçek Switch Profilleri

Her pakette **104 farklı fiziksel tuş kaydı** (toplam **624 gerçek stüdyo kaydı**) bulunur:

| Profil | Tip | Keycap | Karakter |
| --- | --- | --- | --- |
| **EG Oreo** | Thocky | PBT | Derin, kremsi, tok hissiyat *(varsayılan)* |
| **Cherry MX Blue** | Clicky | PBT | Klasik keskin klik ve parlak geri dönüş |
| **Cherry MX Brown** | Tactile | PBT | Dengeli, sıcak günlük tactile ton |
| **Cherry MX Red** | Lineer | PBT | Pürüzsüz, temiz lineer klak |
| **Cherry MX Black** | Lineer | PBT | Ağır, tok ve derin lineer vuruş |
| **Crystal Purple** | Tactile | PBT | Net, canlı ve tok tactile akustik |

## Teknik Mimari

```
┌──────────────────────────────────────────────────────────┐
│                 TakTak Desktop (Tauri v2)                │
│                                                          │
│  ┌────────────────────┐      ┌────────────────────────┐  │
│  │  React 19 + TS UI  │◄────►│  Tauri IPC Komutları   │  │
│  │  Switch Seçici     │      │  & Sistem Tepsisi      │  │
│  │  Canlı Test Alanı  │      └───────────┬────────────┘  │
│  └────────────────────┘                  │               │
│                                          ▼               │
│  ┌────────────────────┐      ┌────────────────────────┐  │
│  │  rdev Global Hook  │─────►│  Rust SoundEngine      │  │
│  │  (Sadece Tuş Adı)  │ mpsc │  • Paralel Ön Yükleme  │  │
│  │  • Repeat filtresi │      │  • Sıfır Kopya PCM     │  │
│  │  • 600ms zaman aş. │      │  • Cihaz Hot-Reconnect │  │
│  └────────────────────┘      └───────────┬────────────┘  │
│                                          ▼               │
│                              rodio::play_raw (2ms fade)  │
└──────────────────────────────────────────────────────────┘
```

### Öne Çıkan Mühendislik Detayları
- **Sıfır Kopya PCM Sprite Motoru (`src-tauri/src/engine.rs`)**: Her `sound.ogg` dosyası bir kez belleğe `Arc<Vec<f32>>` olarak decode edilir. Tuş vuruşları özel `SliceSource` (`rodio::Source`) ve 2 ms fade-in/out ile doğrudan `OutputStreamHandle::play_raw` üzerinden çalınır.
- **Paralel Arka Plan Ön Yükleme**: 6 paketin tamamı açılışta ayrı thread'lerde paralel decode edilir ve `AudioMsg::CachePack` ile ses thread'ine gönderilir; switch değişimi ses motorunu asla bloklamaz.
- **Otomatik Ses Cihazı Yenileme (Hot-Reconnect)**: `cpal` üzerinden varsayılan ses cihazı takip edilir. Kulaklık çıkarılır, Bluetooth uyursa veya çıktı cihazı değişirse `OutputStream::try_default()` otomatik olarak yeniden açılır.
- **Dayanıklı Global Klavye Dinleyici (`src-tauri/src/listener.rs`)**: `HashSet<Key>` yerine zaman damgalı `HashMap<Key, Instant>` (`600 ms` timeout) kullanılır; `Alt+Tab` gibi durumlarda kaçan `KeyRelease` olayları tuşları kalıcı olarak susturamaz.
- **Sistem Tepsisi (Tray) (`src-tauri/src/lib.rs`)**: Pencere kapatıldığında uygulama arka planda tray ikonu ve `Toggle Sound` / `Open TakTak` / `Quit` menüsü ile çalışmaya devam eder.

## Gizlilik Garantisi

TakTak **keylogger değildir**:
- Yazdığınız hiçbir metin, parola veya pano içeriği kaydedilmez, diske yazılmaz veya ağ üzerinden gönderilmez.
- Tuş olayları yalnızca ses kesiti ofsetini bulmak için akustik sprite adına (`KeyF`, `Space`, `Return` vb.) çevrilir.
- Sıfır telemetri, sıfır analitik, sıfır sunucu.

## Yerel Geliştirme

```bash
npm install      # Bağımlılıkları kur
npm test         # Birim testlerini çalıştır
npm run build    # Production web build al
npm run dev      # Tarayıcı önizleme (UI + Web Audio test)
npx tauri dev    # Masaüstü uygulamasını (tüm sistemde aktif) başlat
npx tauri build  # İşletim sisteminize uygun kurulum paketini üret
```

## Ses Paketi Lisansı

`public/sounds/real/` altındaki gerçek mekanik klavye kayıtları MIT Lisansı ile [Muneer320/klicky](https://github.com/Muneer320/klicky) deposundan alınmıştır (`Copyright (c) 2026 Muneer Alam and Sauhard Gupta`). Ayrıntılar: [public/sounds/real/LICENSE.md](public/sounds/real/LICENSE.md).

## Lisans

MIT — [LICENSE](LICENSE) dosyasına bakın.
