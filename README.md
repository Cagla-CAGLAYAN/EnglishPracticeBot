# English Practice Bot

Sesli İngilizce konuşma eğitimi programı. Bot, aşamalı bir **ders programı** üzerinden ilerler: her derste bir konuyu (günlük yaşam, bilim, tarih, çevre, teknoloji, ekonomi…) kısaca anlatır, ardından programdaki soruları sırayla sorar. Siz mikrofona İngilizce cevap verirsiniz; bot cevabınızı değerlendirir, gramer hatalarınızı düzeltir, konuyla ilgili bilgi ekler ve sıradaki soruya geçer. Böylece hem konuşma pratiği yapar hem de farklı konularda bilgi edinirsiniz.

> [algsoch/english_bot](https://github.com/algsoch/english_bot) projesi örnek alınarak sadeleştirilmiş bir sürümdür: veritabanı, kullanıcı hesabı ve Node/React derlemesi yoktur; tek komutla çalışır.

## Nasıl çalışır?

```
 🎤 Kullanıcı konuşur
     │  Speech-to-Text  (tarayıcının Web Speech API'si – SpeechRecognition)
     ▼
 📝 Metin  ──POST /api/chat──►  FastAPI backend  ──►  AI modeli (Groq veya Ollama)
                                                        │
 🔊 Cevap sesli okunur  ◄── Text-to-Speech ◄── 💬 Cevap metni ekrana yazılır
     (speechSynthesis)                           + gramer düzeltmesi
```

1. **Konuşma → Metin (STT):** Tarayıcıdaki `SpeechRecognition` API'si konuşmanızı canlı olarak yazıya çevirir. Siz durunca metin otomatik gönderilir.
2. **Metin → AI:** Backend; dersin notlarını, anahtar kelimelerini ve o anki soruyu içeren bir öğretmen prompt'u hazırlar ve son mesajlarla birlikte modele gönderir. Model `{"correction", "answered", "reply"}` biçiminde JSON döner. `answered` true ise backend programdaki **sıradaki soruyu** ekler; false ise (soru sorduysanız, anlamadıysanız) aynı soruda kalınır. Soru sırası modelin elinde değil, programdadır.
3. **AI cevabı → Ekran + Ses (TTS):** Cevap ve sıradaki soru sohbet balonunda gösterilir ve `speechSynthesis` ile sesli okunur. Düzeltme sadece ekranda gösterilir, okunmaz.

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

- 🎤 Sesli giriş (canlı transkript), istenirse klavyeyle de yazılabilir
- 🔊 Cevapların sesli okunması; 3 ses motoru (tarayıcı sesi, **Kokoro 1.0**, **Supertonic 3**), ses ve konuşma hızı seçimi, "Preview" ve "Listen again" butonları
- ✍️ Hatalı cümlelerin düzeltilmiş hâli ve kısa açıklaması
- 📚 12 derslik, 4 aşamalı eğitim programı ve ilerleme takibi
- 🗣️ Serbest sohbet sekmesi (Free talk): Grammar, Vocabulary, Travel, Business konuları
- 🎭 3 partner: **Emma** (öğretmen), **Jake** (arkadaş), **Sarah** (iş görüşmecisi, serbest sohbette)
- 📶 3 seviye: Beginner, Intermediate, Advanced
- 🙌 Eller serbest mod: bot konuşmasını bitirince mikrofon otomatik tekrar açılır
- 🔇 Yankı önleme: bot konuşurken mikrofon dinlemez
- ⌨️ Boşluk tuşu ile mikrofonu aç/kapat

## Kurulum

Gereksinimler: **Python 3.9+** ve **Google Chrome** ya da **Microsoft Edge** (konuşma tanıma bu tarayıcılarda çalışır).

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
pip install -r requirements.txt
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

## Ayarlar (`.env`)

| Değişken | Açıklama | Varsayılan |
|---|---|---|
| `AI_PROVIDER` | `groq` veya `ollama` | `groq` |
| `GROQ_API_KEY` | Groq API anahtarı | – |
| `GROQ_MODEL` | Groq modeli | `llama-3.3-70b-versatile` |
| `OLLAMA_HOST` | Ollama adresi | `http://localhost:11434` |
| `OLLAMA_MODEL` | Ollama modeli | `llama3.1:8b` |
| `TEMPERATURE` | Yaratıcılık (0–1) | `0.8` |
| `MAX_TOKENS` | Cevap uzunluk sınırı | `300` |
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
│   ├── ai_service.py   # prompt'lar + Groq/Ollama çağrısı + JSON ayrıştırma
│   ├── tts_service.py  # Kokoro 1.0 ve Supertonic 3 ile yerel seslendirme
│   └── main.py         # FastAPI: /api/curriculum, /api/lesson/*, /api/chat + statik dosyalar
├── frontend/
│   ├── index.html      # arayüz
│   ├── style.css       # stil (açık/koyu tema)
│   └── app.js          # Speech-to-Text, Text-to-Speech, sohbet mantığı
├── run.py              # sunucuyu başlatır
├── download_models.py  # TTS modellerini önceden indirir
├── start.bat / start.sh
├── requirements.txt
└── .env.example
```

## API

| Uç nokta | Açıklama |
|---|---|
| `GET /api/curriculum` | Aşamalar ve dersler (kavrama sorularının cevapları sunucuda kalır) |
| `POST /api/lesson/start` | `{lesson_id}` → giriş metni + ilk soru |
| `POST /api/lesson/chat` | `{lesson_id, step, message, history}` → tepki, düzeltme, sıradaki soru, ders bitti mi, özet |
| `POST /api/chat` | Serbest sohbet |
| `GET /api/tts/voices` | Kullanılabilir ses motorları ve sesleri |
| `POST /api/tts` | `{engine, voice, text, speed}` → WAV ses |

Örnek ders cevabı (`POST /api/lesson/chat`):

```json
{
  "reply": "Actually, Jupiter is the largest planet, not Saturn. More than 1,300 Earths could fit inside it.",
  "correction": "",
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
  "correction": "Yesterday I went to the park with my dog. Use 'went' (past tense) for yesterday."
}
```

## Sık karşılaşılan sorunlar

- **Mikrofon butonu pasif:** Tarayıcınız konuşma tanımayı desteklemiyor. Chrome veya Edge kullanın (Firefox desteklemez).
- **"Microphone access was blocked":** Adres çubuğundaki kilit simgesinden mikrofon iznini açın.
- **"Speech recognition needs an internet connection":** Chrome konuşmayı Google sunucularında yazıya çevirir. Ollama kullansanız bile STT için internet gerekir.
- **Mikrofon başka cihazdan/ağdan açılmıyor:** Tarayıcılar mikrofonu sadece `https://` veya `localhost` üzerinde açar.
- **Cevap yerine "AI provider error":** `.env` içindeki API anahtarını ya da Ollama'nın çalıştığını (`ollama list`) kontrol edin.
