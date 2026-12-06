# English Practice Bot

Sesli İngilizce konuşma eğitimi programı. Bot, aşamalı bir **ders programı** üzerinden ilerler: her derste bir konuyu (günlük yaşam, bilim, tarih, çevre, teknoloji, ekonomi…) kısaca anlatır, ardından programdaki soruları sırayla sorar. Siz mikrofona İngilizce cevap verirsiniz; bot cevabınızı değerlendirir, gramer hatalarınızı düzeltir, konuyla ilgili bilgi ekler ve sıradaki soruya geçer. Böylece hem konuşma pratiği yapar hem de farklı konularda bilgi edinirsiniz.

> [algsoch/english_bot](https://github.com/algsoch/english_bot) projesi örnek alınarak sadeleştirilmiş bir sürümdür: veritabanı, kullanıcı hesabı ve Node/React derlemesi yoktur; tek komutla çalışır.

## Nasıl çalışır?

```
 🎤 Kullanıcı konuşur
     │  MediaRecorder ile kayıt  ──POST /api/stt──►  Groq Whisper (whisper-large-v3-turbo)
     ▼
 📝 Metin  ──POST /api/chat──►  FastAPI backend  ──►  AI modeli (Groq veya Ollama)
                                                        │
 🔊 Cevap sesli okunur  ◄── Text-to-Speech ◄── 💬 Cevap metni ekrana yazılır
     (cihaz sesi veya Kokoro / Supertonic)        + cümlenin üzerinde düzeltme önerileri
```

1. **Konuşma → Metin (STT):** Mikrofon şeridine basınca ses kaydedilir; şeritte sesinizin seviyesi ve süresi canlı çizilir. Siz susunca (1,4 sn) kayıt kendiliğinden biter ve ses Groq'un Whisper modeline gönderilir. Her tarayıcıda ve masaüstü uygulamasında aynı çalışır.
2. **Metin → AI:** Backend; dersin notlarını, anahtar kelimelerini ve o anki soruyu içeren bir öğretmen prompt'u hazırlar ve son mesajlarla birlikte modele gönderir. Model `{"edits", "answered", "reply"}` biçiminde JSON döner. `answered` true ise backend programdaki **sıradaki soruyu** ekler; false ise (soru sorduysanız, anlamadıysanız) aynı soruda kalınır. Soru sırası modelin elinde değil, programdadır.
3. **AI cevabı → Ekran + Ses (TTS):** Cevap ve sıradaki soru konuşma metnine eklenir ve sesli okunur. Düzeltmeler sadece ekranda gösterilir, okunmaz.

### Düzeltmeler (Grammarly tarzı)

Bot cümlenizi baştan yazmaz. Model yalnızca küçük düzeltmeler döner: cümlenizden **birebir kopyalanmış** kelimeler (`from`), önerisi (`to`), türü (`grammar`, `word choice`, `spelling`) ve kısa bir nedeni (`why`). Sunucu her düzeltmeyi cümlenizdeki yerine bağlar; cümlede geçmeyen, birbiriyle çakışan veya sadece noktalama/büyük harf değiştiren öneriler atılır.

Ekranda kendi cümleniz olduğu gibi kalır; sorunlu kelimelerin altı çizilir (düz çizgi = dilbilgisi, dalgalı = kelime seçimi, noktalı = yazım). Her çizginin bir öneri kartı vardır; **Apply** kelimeyi yerinde değiştirir, eskisi üstü çizili olarak görünür kalır. **Apply all** hepsini uygular.

## Ders programı

| Aşama | Seviye | Dersler |
|---|---|---|
| 1. Everyday English | Beginner (A1–A2) | Nice to Meet You · My Daily Routine · Food Around the World |
| 2. The World Around Us | Elementary (A2–B1) | Travelling Abroad · Our Solar System · Healthy Body, Healthy Mind |
| 3. Knowledge and Ideas | Intermediate (B1–B2) | Ancient Civilizations · Inventions That Changed the World · Our Changing Planet |
| 4. The Modern World | Upper-intermediate (B2–C1) | Artificial Intelligence in Our Lives · Money Matters · Getting the Job |

Her ders şunları içerir:

- **Giriş:** Bot konuyu birkaç cümleyle anlatır (ör. Göbekli Tepe'nin 11.000 yıllık olması, Mars'ın neden kırmızı olduğu).
- **Ders notları:** Hedefler, konu metni ve 6 anahtar kelime (anlamı ve örnek cümlesiyle). Konuşurken kullandığınız kelimeler ✓ ile işaretlenir.
- **5 soru:** Kişisel görüş soruları ve dersteki bilgilerle ilgili kavrama soruları. Soruyu anlamazsanız ya da bot'a bir şey sorarsanız ders ilerlemez; bot açıklar ve soruyu basitleştirerek tekrar sorar.
- **Ders sonu raporu:** Cevaplanan soru sayısı, düzeltme sayısı, kullanılan anahtar kelimeler ve kişisel geri bildirim. İlerleme tarayıcıda saklanır, sıradaki ders önerilir.

### Yeni ders eklemek

Dersler `backend/curriculum.json` dosyasındadır; kod değiştirmeden yeni ders eklenebilir. Her ders şu alanlara sahiptir: `id`, `stage`, `level`, `category`, `title`, `description`, `objectives`, `intro` (sesli okunan giriş), `notes` (botun bilgi kaynağı), `vocabulary` (`word`, `meaning`, `example`) ve `questions` (`text`, kavrama sorularında `answer`). Bot yalnızca `notes` içindeki bilgileri kullanacak şekilde yönlendirilir; böylece uydurma bilgi riski azalır.

## Özellikler

- 🎤 Sesli giriş (Groq Whisper), konuşma bitince kendiliğinden durur; istenirse klavyeyle de yazılabilir
- ✍️ Grammarly tarzı geri bildirim: kendi cümlenizin üzerinde altı çizili hatalar, öneri kartları, Apply / Apply all
- 🔒 Web sürümü için şifre kapısı (`SITE_PASSWORD`)
- 🔊 Cevapların sesli okunması; 3 ses motoru (tarayıcı sesi, **Kokoro 1.0**, **Supertonic 3**), ses ve konuşma hızı seçimi, "Preview" ve "Listen again" butonları
- 📚 12 derslik, 4 aşamalı eğitim programı ve ilerleme takibi
- 🗣️ Serbest sohbet sekmesi (Free talk): Grammar, Vocabulary, Travel, Business konuları
- 🎭 3 partner: **Emma** (öğretmen), **Jake** (arkadaş), **Sarah** (iş görüşmecisi, serbest sohbette)
- 📶 3 seviye: Beginner, Intermediate, Advanced
- 🙌 Eller serbest mod: bot konuşmasını bitirince mikrofon otomatik tekrar açılır
- 🔇 Yankı önleme: bot konuşurken mikrofon dinlemez
- ⌨️ Boşluk tuşu ile mikrofonu aç/kapat, Esc ile dinlemeyi veya konuşmayı kes
- 🌗 Gündüz / gece renkleri (cihaza uyar ya da elle seçilir)

## Kurulum

Gereksinimler: **Python 3.9+** ve güncel bir tarayıcı. Sesli cevap için bir **Groq API anahtarı** gerekir (konuşma tanıma Groq Whisper ile yapılır); anahtar yoksa cevaplar yazılarak verilir.

### 1. Yapay zekâ sağlayıcısını seçin

**Seçenek A – Groq (bulut, ücretsiz, önerilen):**
[console.groq.com/keys](https://console.groq.com/keys) adresinden ücretsiz bir API anahtarı alın.

**Seçenek B – Ollama (yerel, internetsiz):**
[ollama.com](https://ollama.com) adresinden Ollama'yı kurun ve bir model indirin:

```bash
ollama pull llama3.1:8b
```

### 2. Projeyi çalıştırın

**Windows:** `start.bat` dosyasına çift tıklayın. İlk çalıştırmada `.env` dosyası oluşturulur. Bu dosyayı açıp `GROQ_API_KEY` değerini girin (ya da `AI_PROVIDER=ollama` yapın) ve `start.bat`'ı tekrar çalıştırın.

**Elle kurulum (tüm sistemler):**

```bash
python -m venv .venv
# Windows:  .venv\Scripts\activate
# macOS/Linux:  source .venv/bin/activate
pip install -r requirements-voices.txt   # sunucu + yerel sesler (Kokoro, Supertonic)
cp .env.example .env        # Windows: copy .env.example .env
# .env dosyasını düzenleyin
python run.py
```

Tarayıcı otomatik olarak **http://localhost:8000** adresini açar (port `.env` içindeki `APP_PORT` ile değiştirilebilir). **Program** sekmesinden bir ders seçin, mikrofon izni verin ve 🎤 butonuna (ya da boşluk tuşuna) basarak cevap verin.

## Ses motorları (Text-to-Speech)

Ayarlar → **Voice engine** menüsünden seçilir; seçilen motor ve ses tarayıcıda hatırlanır.

| Motor | Nasıl çalışır | Sesler |
|---|---|---|
| Browser voice | Tarayıcının/işletim sisteminin kendi sesleri (`speechSynthesis`) | Sisteme göre değişir |
| **Kokoro 1.0** | [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx), 82M parametre, bilgisayarınızda CPU'da çalışır | 28 İngilizce ses: Heart, Bella, Michael, Emma, George… (Amerikan ve İngiliz aksanı) |
| **Supertonic 3** | Supertone'un [supertonic](https://github.com/supertone-inc/supertonic) modeli, bilgisayarınızda CPU'da çalışır | 10 ses: Female 1–5, Male 1–5 |

- Model dosyaları ilk kullanımda `models/` klasörüne otomatik indirilir (Kokoro ≈ 350 MB, Supertonic 3 ≈ 400 MB). Önceden indirmek için: `python download_models.py`
- Metin cümle gruplarına bölünür; ilk cümle çalarken sonraki hazırlanır, böylece bekleme kısalır.
- Bellek tasarrufu için aynı anda yalnızca bir model bellekte tutulur.
- Neural motor hata verirse bot otomatik olarak tarayıcı sesine geçer.
- Lisanslar: Kokoro modeli Apache 2.0; Supertonic 3 modeli OpenRAIL-M (kod MIT).

## Web'de yayınlama (Vercel)

Proje tek bir Python fonksiyonu olarak Vercel'de çalışır (`api/index.py`, `vercel.json`). Vercel sadece `requirements.txt`'i kurar (yerel ses modelleri yoktur; web'de cihazın kendi sesleri kullanılır). Sadece `public/` klasörü statik olarak sunulur; arayüz ve ders dosyaları şifre kapısının arkasında, fonksiyon üzerinden gelir.

Vercel'de tanımlanacak ortam değişkenleri:

| Değişken | Değer |
|---|---|
| `AI_PROVIDER` | `groq` |
| `GROQ_API_KEY` | Groq anahtarı |
| `SITE_PASSWORD` | giriş şifresi |
| `SESSION_SECRET` | uzun rastgele bir metin (giriş çerezini imzalar) |

## Ayarlar (`.env`)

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

> İpucu: Daha büyük modeller (ör. Groq'taki 70B) daha doğru gramer açıklamaları yapar. Küçük yerel modeller hızlıdır ama açıklamaları bazen hatalı olabilir.

## Proje yapısı

```
├── backend/
│   ├── config.py       # .env ayarları
│   ├── curriculum.json # ders programı: aşamalar, dersler, kelimeler, sorular
│   ├── curriculum.py   # programı yükler ve doğrular
│   ├── ai_service.py   # prompt'lar + Groq/Ollama çağrısı + düzeltmeleri cümleye bağlama
│   ├── stt_service.py  # Groq Whisper ile konuşma tanıma
│   ├── auth.py         # şifre kapısı (SITE_PASSWORD)
│   ├── tts_service.py  # Kokoro 1.0 ve Supertonic 3 ile yerel seslendirme
│   └── main.py         # FastAPI: /api/curriculum, /api/lesson/*, /api/chat, /api/stt, /api/login + statik dosyalar
├── frontend/
│   ├── index.html      # arayüz: ders tabelası, konuşma metni, mikrofon şeridi, ayarlar
│   ├── paint.css       # ortak tasarım katmanı (tek mürekkep, gündüz/gece)
│   ├── style.css       # uygulama ekranları
│   ├── app.js          # kayıt, sesli okuma, düzeltme önerileri, ders akışı
│   ├── login.html/.css/.js  # şifre sayfası
│   └── fonts/          # Atkinson Hyperlegible Next, Yellowtail (lisanslarıyla)
├── api/index.py        # Vercel giriş noktası
├── vercel.json, .vercelignore, public/robots.txt
├── run.py              # sunucuyu başlatır
├── download_models.py  # TTS modellerini önceden indirir
├── start.bat / start.sh
├── requirements.txt          # sunucu çekirdeği (Vercel)
├── requirements-voices.txt   # çekirdek + yerel sesler
└── .env.example
```

## API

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

Örnek ders cevabı (`POST /api/lesson/chat`):

```json
{
  "reply": "Actually, Jupiter is the largest planet, not Saturn. More than 1,300 Earths could fit inside it.",
  "edits": [],
  "answered": true,
  "step": 5,
  "total": 5,
  "question": "",
  "finished": true,
  "closing": "That was the last question. Well done, you have completed the lesson \"Our Solar System\"!",
  "summary": "You explained your ideas clearly. Next time, practise comparatives like 'bigger than'."
}
```

Serbest sohbet: `POST /api/chat`

```json
{
  "message": "yesterday i go to park with my dog",
  "history": [{"role": "assistant", "content": "Hi, I'm Emma! How are you doing today?"}],
  "mode": "grammar",
  "level": "intermediate",
  "personality": "teacher"
}
```

Cevap:

```json
{
  "reply": "That sounds lovely! What's your dog's name?",
  "edits": [
    {"start": 12, "end": 14, "original": "go", "replacement": "went", "type": "grammar",
     "why": "Use the past tense for something that happened yesterday."},
    {"start": 15, "end": 22, "original": "to park", "replacement": "to the park", "type": "grammar",
     "why": "Say 'the park' when you mean one particular park."}
  ],
  "corrected": "yesterday i went to the park with my dog",
  "explanation": "Use the past tense for something that happened yesterday. Say 'the park' when you mean one particular park."
}
```

## Sık karşılaşılan sorunlar

- **"Voice answers are off":** `GROQ_API_KEY` tanımlı değil. Anahtarı `.env`'e ekleyin (Ollama kullansanız bile konuşma tanıma Groq ile yapılır).
- **"The microphone is blocked":** Adres çubuğundaki kilit simgesinden mikrofon iznini açın.
- **Mikrofon başka cihazdan/ağdan açılmıyor:** Tarayıcılar mikrofonu sadece `https://` veya `localhost` üzerinde açar.
- **Cevap yerine "AI provider error":** `.env` içindeki API anahtarını ya da Ollama'nın çalıştığını (`ollama list`) kontrol edin.
