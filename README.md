# English Practice Bot

Sesli İngilizce konuşma pratiği botu. Mikrofona İngilizce konuşursunuz, bot sizi dinler, yapay zekâ modeline gönderir, cevabı ekrana yazar ve sesli okur. Gramer hatalarınızı ayrı bir "Correction" kutusunda düzeltir.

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
2. **Metin → AI:** Backend, seçtiğiniz partner/mod/seviyeye göre bir öğretmen prompt'u hazırlar ve son mesajlarla birlikte modele gönderir. Model `{"reply": ..., "correction": ...}` biçiminde JSON döner.
3. **AI cevabı → Ekran + Ses (TTS):** Cevap sohbet balonunda gösterilir ve `speechSynthesis` ile sesli okunur. Düzeltme sadece ekranda gösterilir, okunmaz.

## Özellikler

- 🎤 Sesli giriş (canlı transkript), istenirse klavyeyle de yazılabilir
- 🔊 Cevapların sesli okunması, ses ve konuşma hızı seçimi, "Listen again" butonu
- ✍️ Hatalı cümlelerin düzeltilmiş hâli ve kısa açıklaması
- 🎭 3 partner: **Emma** (öğretmen), **Jake** (arkadaş), **Sarah** (iş görüşmecisi)
- 💬 5 mod: Free talk, Grammar, Vocabulary, Travel, Business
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

Tarayıcıda **http://localhost:8000** adresini açın, mikrofon izni verin ve 🎤 butonuna basarak konuşmaya başlayın.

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
| `APP_HOST` / `APP_PORT` | Sunucu adresi | `127.0.0.1` / `8000` |

> İpucu: Daha büyük modeller (ör. Groq'taki 70B) daha doğru gramer açıklamaları yapar. Küçük yerel modeller hızlıdır ama açıklamaları bazen hatalı olabilir.

## Proje yapısı

```
├── backend/
│   ├── config.py       # .env ayarları
│   ├── ai_service.py   # prompt'lar + Groq/Ollama çağrısı + JSON ayrıştırma
│   └── main.py         # FastAPI: /api/chat, /api/greeting, /api/health + statik dosyalar
├── frontend/
│   ├── index.html      # arayüz
│   ├── style.css       # stil (açık/koyu tema)
│   └── app.js          # Speech-to-Text, Text-to-Speech, sohbet mantığı
├── run.py              # sunucuyu başlatır
├── start.bat / start.sh
├── requirements.txt
└── .env.example
```

## API

`POST /api/chat`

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
