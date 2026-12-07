<p align="center">
  <a href="https://speakup-en.vercel.app"><img src="docs/banner.png" alt="SpeakUp" width="640"></a>
</p>

<p align="center">
  <b>Emma, Jake ve Sarah ile sesli İngilizce pratiği.</b><br>
  Mikrofona konuşursun, cevap verirler; cümlendeki hatalar Grammarly gibi altı çizili gelir.
</p>

<p align="center">
  <a href="https://github.com/Cagla-CAGLAYAN/EnglishPracticeBot/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/Cagla-CAGLAYAN/EnglishPracticeBot?style=flat-square&labelColor=1c2766&color=cfe2d6&label=release"></a>
  <img alt="Windows" src="https://img.shields.io/badge/Windows-10%20%C2%B7%2011-cfe2d6?style=flat-square&labelColor=1c2766&color=cfe2d6">
  <img alt="Web" src="https://img.shields.io/badge/web-Vercel-cfe2d6?style=flat-square&labelColor=1c2766&color=cfe2d6&logo=vercel&logoColor=cfe2d6">
  <img alt="Python" src="https://img.shields.io/badge/Python-FastAPI-cfe2d6?style=flat-square&labelColor=1c2766&color=cfe2d6&logo=python&logoColor=cfe2d6">
  <img alt="Groq" src="https://img.shields.io/badge/AI-Groq-cfe2d6?style=flat-square&labelColor=1c2766&color=cfe2d6">
</p>

<p align="center">
  <a href="https://speakup-en.vercel.app">Site</a> ·
  <a href="https://github.com/Cagla-CAGLAYAN/EnglishPracticeBot/releases/latest/download/EnglishPractice-Setup.exe">Windows için indir</a> ·
  <a href="#nasıl-çalışır">Nasıl çalışır</a> ·
  <a href="#ders-programı">Ders programı</a> ·
  <a href="#kendi-bilgisayarında-çalıştırmak">Kaynaktan çalıştırmak</a>
</p>

<p align="center"><img src="docs/tour.gif" alt="Tur: şifreyle giriş, ilk ders, mikrofonla cevap, altı çizili hatalar ve kartı, Apply all, ders sonu, serbest sohbet ve Finish" width="800"></p>

## Neden

İngilizce okuyup yazabilen ama konuşurken takılan biri için asıl eksik, karşısında sabırla cevap
bekleyen biri. Uygulamalar ya kelime ezberletiyor ya da konuşmayı bitirdikten sonra cümleyi baştan
yazıp önüne koyuyor; neyi yanlış söylediğin o yeni cümlenin içinde kayboluyor.

Burada cümlen olduğu gibi kalır. Yanlış kelimelerin altı çizilir, her birinin yanında neden yanlış
olduğu yazar, düzeltmeyi istersen tek tıkla uygularsın. Dersler sırayla ilerler ve soru sırası
modelin keyfine değil programa bağlıdır.

## Özellikler

- **Bir sahne, üç karakter.** Emma, Jake ya da Sarah sohbetin yanında durur; konuşurken ağzı oynar,
  seni dinlerken bekler, cevabına göre tepki verir.
- **Sesin bir dalga olarak.** Konuşurken alttaki ince çizgi sesinin gerçek frekanslarını gösterir;
  karşındaki konuşurken onun sesini.
- **12 ders, 4 aşama, bir yol.** Günlük hayattan iş görüşmesine; ana sayfada dersler bir yol üstünde
  sıralanır. Her ders kısa bir girişle başlar, 6 anahtar kelime ve 5 soruyla devam eder, sonunda ne
  yaptığını ve neye çalışman gerektiğini söyler.
- **Grammarly tarzı düzeltme.** Dilbilgisi düz, kelime seçimi dalgalı, yazım noktalı çizgiyle
  işaretlenir. Her çizginin bir kartı var: **Apply** kelimeyi yerinde değiştirir, **Apply all** hepsini,
  **Undo** geri alır.
- **Konuşarak cevap.** Groq Whisper sesini yazıya döker ve hatalarını düzeltmeden bırakır, böylece
  düzeltilecek bir şey kalır. Sustuğunda kayıt kendiliğinden biter. İstersen yazarak da cevaplarsın.
- **Doğal sesler.** Sitede Groq'un Orpheus sesleri (günde 100 cevap ücretsiz, sonra cihazın sesi).
  Windows uygulamasında bilgisayarda çalışan Kokoro 1.0 (28 ses) ve Supertonic 3 (10 ses), günlük sınır yok.
- **Her oturuma bir ses.** Windows'ta istersen her ders ya da sohbet başında indirdiğin seslerden biri
  rastgele seçilir ve oturum boyunca değişmez. Üstteki **Voice** menüsü sadece o oturumun sesini değiştirir.
- **Serbest sohbet.** Grammar, Vocabulary, Travel ve Business konularında Emma (öğretmen), Jake
  (arkadaş) ya da Sarah (iş görüşmecisi) ile. **Finish** sohbeti bitirip özetini gösterir.
- **Eller serbest.** Bot konuşmayı bitirince mikrofon yeniden açılır; bot konuşurken dinlemez.
  Boşluk tuşu mikrofonu açar, Esc keser.
- **Gündüz ve gece renkleri**, sesler (üstten kapatılır), telefon ve klavye ile tam kullanım.
- **Kendi kendini günceller.** Windows uygulaması yeni sürüm çıkınca haber verir ve kurar.

## Ekranlar

<table>
  <tr>
    <td width="50%"><img src="docs/board.png" alt="Ana sayfa: derslerin yolu, Emma, anahtar kelimeler ve serbest sohbet"></td>
    <td width="50%"><img src="docs/feedback.png" alt="Cümlenin üzerinde altı çizili üç hata, go yerine went kartı ve Apply all"></td>
  </tr>
  <tr>
    <td><img src="docs/listening.png" alt="Mikrofon dinlerken alttaki ince dalga sesin frekanslarını çiziyor"></td>
    <td><img src="docs/settings.png" alt="Ayarlar: seviye, ses motoru ve sesler"></td>
  </tr>
  <tr>
    <td><img src="docs/night.png" alt="Gece renkleri"></td>
    <td><img src="docs/download.png" alt="İndirme sayfası: son sürüm, boyutu ve kurulum adımları"></td>
  </tr>
  <tr>
    <td align="center" colspan="2"><img src="docs/phone.png" alt="Telefonda ders" width="260"></td>
  </tr>
</table>

## Kurulum

### Windows

[Son sürümden](https://github.com/Cagla-CAGLAYAN/EnglishPracticeBot/releases/latest) `EnglishPractice-Setup.exe`'yi indirip açın.
Uygulama henüz imzalı olmadığı için Windows "bilgisayarınızı korudu" diyebilir: **Ek bilgi**, sonra
**Yine de çalıştır**. Yönetici izni istemez, sadece sizin kullanıcınıza kurulur.

Kurulumda hangi seslerin indirileceğini seçersiniz:

| Ses | İndirme | Not |
| --- | --- | --- |
| Kokoro 1.0 | 338 MB | 28 ses, Amerikan ve İngiliz aksanı. Daha küçük olduğu için seçili gelir. |
| Supertonic 3 | 385 MB | 10 ses, biraz daha duygulu okur. |

İkisi de seçilirse ikisi de iner. Hiçbiri seçilmezse kurulum Windows'un robotik sesleriyle devam
edebileceğinizi söyler ve en az birini indirmenizi önerir. Dosyalar yayıncılarından indirilir ve
SHA-256 ile kontrol edilir.

Uygulama ilk açıldığında Ayarlar'da Groq anahtarınızı ister. Ücretsiz anahtarı
[console.groq.com/keys](https://console.groq.com/keys) adresinden alırsınız; anahtar sadece
`%LOCALAPPDATA%\EnglishPractice\.env` içinde, sizin bilgisayarınızda durur.

### Web

[speakup-en.vercel.app](https://speakup-en.vercel.app) şifreyle açılır. Şifreyi bilen herkes
tarayıcıdan kullanabilir, kurulum gerekmez.

### Kendi bilgisayarında çalıştırmak

Python 3.9+ ve bir [Groq anahtarı](https://console.groq.com/keys) gerekir.

```bash
git clone https://github.com/Cagla-CAGLAYAN/EnglishPracticeBot
cd EnglishPracticeBot
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements-voices.txt
copy .env.example .env             # macOS/Linux: cp; sonra GROQ_API_KEY'i yazın
python run.py
```

Tarayıcı http://localhost:8000 adresini açar. Windows'ta `start.bat` aynı adımları yapar.
İnternetsiz çalışmak için `AI_PROVIDER=ollama` ile yerel bir model kullanılabilir (konuşma tanıma
yine Groq ile yapılır).

Windows uygulamasını derlemek: `pip install -r requirements-desktop.txt`, ardından
`pyinstaller desktop/EnglishPractice.spec` ve [Inno Setup 6](https://jrsoftware.org/isinfo.php) ile
`ISCC /DAppVersion=<sürüm> desktop/installer.iss`. Sürüm `backend/version.py` ile ve git etiketiyle
(`vX.Y.Z`) aynı olmalı; release dosyasının adı `EnglishPractice-Setup.exe` kalmalı, uygulama
güncellemeyi bu adla arar.

## Nasıl çalışır

```
 mikrofon ──► /api/stt ──► Groq Whisper ──► metin
                                             │
 metin ──► /api/lesson/chat ──► ders notları + sıradaki soru ile prompt ──► Groq (gpt-oss-120b)
                                             │
            { "reply", "edits": [{from, to, type, why}], "answered" }
                                             │
 sunucu her düzeltmeyi cümlendeki yerine bağlar, bulamadığını atar
                                             │
 ekran: altı çizili cümle + kartlar      ses: /api/tts (Orpheus, Kokoro, Supertonic) ya da cihaz sesi
```

1. **Konuşma yazıya döner.** Kayıt Groq Whisper'a gider. Whisper hatalı dilbilgisini düzeltmeden yazar.
2. **Model cevaplar.** Sunucu dersin notlarını, anahtar kelimelerini ve o anki soruyu prompt'a koyar.
   Model cevabını ve küçük düzeltmelerini JSON olarak döner; cümlenin tamamını baştan yazmaz.
3. **Düzeltmeler yerine oturur.** Her `from` cümlende kelime sınırlarıyla aranır. Cümlede geçmeyen,
   birbiriyle çakışan ya da sadece noktalama ve büyük harf değiştiren öneriler atılır.
4. **Ders ilerler.** `answered` doğruysa sunucu programdaki sıradaki soruyu ekler; soru sorduysan ya da
   anlamadıysan aynı soruda kalınır. Soru sırası programda, modelde değil.

### Ders programı

| Aşama | Seviye | Dersler |
|---|---|---|
| 1. Everyday English | Beginner (A1–A2) | Nice to Meet You · My Daily Routine · Food Around the World |
| 2. The World Around Us | Elementary (A2–B1) | Travelling Abroad · Our Solar System · Healthy Body, Healthy Mind |
| 3. Knowledge and Ideas | Intermediate (B1–B2) | Ancient Civilizations · Inventions That Changed the World · Our Changing Planet |
| 4. The Modern World | Upper-intermediate (B2–C1) | Artificial Intelligence in Our Lives · Money Matters · Getting the Job |

Dersler `backend/curriculum.json` içindedir; kod değiştirmeden ders eklenebilir. Bot yalnızca dersin
`notes` alanındaki bilgileri kullanacak şekilde yönlendirilir.

### Sesler

| Motor | Nerede | Sesler |
| --- | --- | --- |
| Groq Orpheus | Site ve Windows, internetten | 6 ses: Hannah, Autumn, Diana, Troy, Austin, Daniel. Anahtar başına günde 100 cevap ücretsiz; bitince cihaz sesi okur. |
| Kokoro 1.0 | Windows ve kaynaktan, bilgisayarda | 28 ses, ilk kullanımda ya da kurulumda iner |
| Supertonic 3 | Windows ve kaynaktan, bilgisayarda | 10 ses |
| Cihaz sesi | Her yerde | İşletim sisteminin sesleri |

Orpheus'u kullanmak için Groq hesabında modelin şartlarını bir kez kabul etmek gerekir
([console.groq.com/playground](https://console.groq.com/playground?model=canopylabs%2Forpheus-v1-english)).

### Ayarlar (`.env`)

| Değişken | Açıklama | Varsayılan |
|---|---|---|
| `AI_PROVIDER` | `groq` veya `ollama` | `groq` |
| `GROQ_API_KEY` | Groq API anahtarı | – |
| `GROQ_MODEL` | Groq modeli | `openai/gpt-oss-120b` |
| `GROQ_STT_MODEL` | Konuşma tanıma modeli | `whisper-large-v3-turbo` |
| `STT_LANGUAGE` | Konuşma tanıma dili | `en` |
| `SITE_PASSWORD` | Doluysa site şifreyle açılır | – (kapalı) |
| `SESSION_SECRET` | Giriş çerezini imzalayan gizli metin | şifreden türetilir |
| `SESSION_DAYS` | Girişin geçerli olduğu gün sayısı | `30` |
| `OLLAMA_HOST` | Ollama adresi | `http://localhost:11434` |
| `OLLAMA_MODEL` | Ollama modeli | `llama3.1:8b` |
| `TEMPERATURE` | Yaratıcılık (0–1) | `0.8` |
| `MAX_TOKENS` | Cevap uzunluk sınırı (düşünen modellerde düşünme payı dahil) | `1024` |
| `HISTORY_LIMIT` | Modele gönderilen önceki mesaj sayısı | `12` |
| `KOKORO_MODEL_PATH` / `KOKORO_VOICES_PATH` | Kokoro model dosyaları | `models/kokoro/...` |
| `SUPERTONIC_MODEL_DIR` | Supertonic 3 model klasörü | `models/supertonic-3` |
| `TTS_AUTO_DOWNLOAD` | Eksik model dosyalarını ilk kullanımda indir | `true` |
| `APP_HOST` / `APP_PORT` | Sunucu adresi | `127.0.0.1` / `8000` |

Sitede (Vercel) gereken ortam değişkenleri: `AI_PROVIDER=groq`, `GROQ_API_KEY`, `SITE_PASSWORD` ve
giriş çerezini imzalayan uzun rastgele bir `SESSION_SECRET`. Şifre depoda durmaz, sadece Vercel'de.

### API

| Uç nokta | Açıklama |
|---|---|
| `GET /api/curriculum` | Aşamalar ve dersler (kavrama sorularının cevapları sunucuda kalır) |
| `POST /api/lesson/start` | `{lesson_id}` → giriş metni + ilk soru |
| `POST /api/lesson/chat` | `{lesson_id, step, message, history}` → tepki, düzeltme, sıradaki soru, ders bitti mi, özet |
| `POST /api/chat` | Serbest sohbet |
| `POST /api/stt` | Gövde: ses dosyası (`audio/webm`, `audio/mp4`…) → `{text}` |
| `POST /api/login` / `POST /api/logout` | Şifre kapısı açıkken giriş/çıkış |
| `GET /api/tts/voices` | Kullanılabilir ses motorları ve sesleri |
| `POST /api/tts` | `{engine, voice, text, speed}` → WAV ses |

Windows uygulamasında ayrıca `POST /api/key` (anahtarı kaydeder), `GET /api/update` ve
`POST /api/update/install` vardır; sitede bu uç noktalar 404 döner.

### Proje yapısı

```
├── backend/
│   ├── config.py       # .env ayarları
│   ├── curriculum.json # ders programı: aşamalar, dersler, kelimeler, sorular
│   ├── curriculum.py   # programı yükler ve doğrular
│   ├── ai_service.py   # prompt'lar + Groq/Ollama çağrısı + düzeltmeleri cümleye bağlama
│   ├── stt_service.py  # Groq Whisper ile konuşma tanıma
│   ├── auth.py         # şifre kapısı (SITE_PASSWORD)
│   ├── tts_service.py  # Groq Orpheus, Kokoro 1.0 ve Supertonic 3 ile seslendirme
│   ├── desktop.py      # Windows uygulamasında Groq anahtarını kaydeder
│   ├── updates.py      # Windows uygulaması için GitHub'da yeni sürüm arar ve kurar
│   ├── version.py      # uygulamanın sürümü
│   └── main.py         # FastAPI: /api/curriculum, /api/lesson/*, /api/chat, /api/stt, /api/login + statik dosyalar
├── frontend/
│   ├── index.html      # arayüz: ders yolu, konuşma sahnesi, mikrofon, ayarlar
│   ├── paint.css       # renkler ve temalar (gündüz/gece)
│   ├── style.css       # ekranlar ve hareketler
│   ├── core.js         # ayarlar, ilerleme, API, sesler, ayarlar penceresi
│   ├── home.js         # ders yolu ve serbest sohbet seçimi
│   ├── talk.js         # konuşma: kayıt, sesli okuma, sıra
│   ├── fixes.js        # cümle üzerinde düzeltmeler, Apply / Apply all, ders sonu
│   ├── chars.js        # Emma, Jake ve Sarah (SVG karakterler)
│   ├── wave.js         # ses dalgası: gerçek frekanslar
│   ├── sfx.js, boot.js # sesler; açılış
│   ├── login.html/.css/.js  # şifre sayfası
│   ├── download.html/.css/.js  # /download: Windows uygulamasının son sürümü
│   ├── vendor/, assets/ # GSAP, lottie-web, canvas-confetti; Kenney sesleri, Lottie animasyonları
│   └── fonts/          # Gabarito, Figtree (lisanslarıyla)
├── desktop/
│   ├── launcher.py     # Windows uygulaması: sunucuyu başlatır, pencereyi açar
│   ├── EnglishPractice.spec  # PyInstaller
│   └── installer.iss   # Inno Setup kurulum sihirbazı ve ses seçimi
├── docs/               # README görselleri
├── api/index.py        # Vercel giriş noktası
├── vercel.json, .vercelignore, public/robots.txt
├── run.py              # sunucuyu başlatır
├── download_models.py  # TTS modellerini önceden indirir
├── start.bat / start.sh
├── requirements.txt          # sunucu çekirdeği (Vercel)
├── requirements-voices.txt   # çekirdek + yerel sesler
└── .env.example
```

## Sık karşılaşılan sorunlar

- **"Voice answers are off":** `GROQ_API_KEY` tanımlı değil. Anahtarı `.env`'e ekleyin (Ollama kullansanız bile konuşma tanıma Groq ile yapılır).
- **"The microphone is blocked":** Adres çubuğundaki kilit simgesinden mikrofon iznini açın.
- **Mikrofon başka cihazdan/ağdan açılmıyor:** Tarayıcılar mikrofonu sadece `https://` veya `localhost` üzerinde açar.
- **Cevap yerine "AI provider error":** `.env` içindeki API anahtarını ya da Ollama'nın çalıştığını (`ollama list`) kontrol edin.

## Durum

Site ve Windows uygulaması gerçek Groq anahtarıyla uçtan uca denendi: dersler, serbest sohbet,
mikrofon, düzeltmeler, üç ses motoru ve kurulum sihirbazı. Uygulama henüz imzalı değil ve sadece
Windows 10/11 64-bit için derleniyor. Bir şey ters giderse
[issue açın](https://github.com/Cagla-CAGLAYAN/EnglishPracticeBot/issues); Windows'ta `%LOCALAPPDATA%\EnglishPractice\app.log`
dosyası ne olduğunu gösterir.

## Lisans

Deponun kendi lisans dosyası henüz yok. İçinde kullanılan parçaların lisansları:

- Kokoro 1.0 modeli Apache 2.0, [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) MIT.
- Supertonic 3 modeli BigScience OpenRAIL-M, kodu MIT.
- Windows paketindeki [phonemizer](https://github.com/bootphon/phonemizer) ve espeak-ng GPL-3.0;
  kaynak kodları bu depoda ve yayıncılarında açık.
- Yazı tipleri: Gabarito ve Figtree, SIL Open Font License (`frontend/fonts/`).
- Arayüz kütüphaneleri ve sesler: GSAP (standart ücretsiz lisans), lottie-web ve canvas-confetti (MIT), Kenney arayüz sesleri (CC0). Ayrıntı: `frontend/LICENSES.md`.

[algsoch/english_bot](https://github.com/algsoch/english_bot) örnek alınarak başladı.
