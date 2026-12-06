# 📖 Erişilebilir Okuyucu — Yapay Zekâ Destekli Chrome Eklentisi (Manifest V3)

Görme engelli, az gören veya okuma güçlüğü (disleksi vb.) yaşayan kişilerin web içeriklerine kolayca erişebilmesi için geliştirilmiş, **sosyal sorumluluk ve dijital erişilebilirlik odaklı** bir Chrome eklentisi.

**Sunucu gerekmez:** Eklenti tamamen tarayıcıda çalışır. Kullanıcı kendi ücretsiz API anahtarını bir kez girer, hepsi bu.

---

## ✨ Özellikler

- **Odak ve Okuma Modu:** Reklamları, çerez pencerelerini ve dikkat dağıtan öğeleri temizleyip sade, yüksek kontrastlı bir okuma ekranı açar.
- **Sesli Okuma (TTS):**
  - **ElevenLabs (opsiyonel):** Doğal, insan sesine yakın Türkçe seslendirme. Bir sonraki paragraf arka planda önceden yüklenir (*pre-fetch*), böylece paragraflar arasında bekleme olmaz.
  - **Tarayıcının dahili sesi (Web Speech API):** ElevenLabs anahtarı girilmezse veya kota biterse otomatik olarak devreye girer.
- **Yapay Zekâ Asistanı (Google Gemini):** Sayfada seçilen metni özetler, sadeleştirir ve sorulan soruları Türkçe yanıtlar.
- **Kişiselleştirme:** Yazı boyutu, satır aralığı, okuma hızı ve açık/koyu tema ayarları kalıcı olarak saklanır.
- **Paragrafa tıkla, oradan oku:** Sayfadaki herhangi bir paragrafa tıklayınca okuma oradan devam eder.

---

## 🚀 Kurulum (2 dakika)

### 1. Eklentiyi Chrome'a yükleyin
1. Bu repoyu indirin (**Code → Download ZIP**) ve klasöre çıkarın.
2. Chrome'da `chrome://extensions/` adresine gidin.
3. Sağ üstten **Geliştirici modu**nu açın.
4. **Paketlenmemiş öğe yükle** butonuna basıp bu klasörü seçin.

### 2. API anahtarlarınızı girin
Eklenti simgesine tıklayın → en alttaki **⚙️ API Ayarları** paneli (ilk açılışta otomatik açılır).

| Anahtar | Ne için? | Nereden alınır? | Ücret |
| :--- | :--- | :--- | :--- |
| **Gemini API Key** (`AIza...`) | AI'a Sor / özetleme | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → **Create API key** | Ücretsiz katman |
| **ElevenLabs API Key** (`sk_...`) | Doğal ses (opsiyonel) | [elevenlabs.io → API Keys](https://elevenlabs.io/app/settings/api-keys) → **Create API Key** | Ücretsiz plan (~10.000 karakter/ay) |

**Kaydet**'e basın. Artık hazırsınız.

---

## 🔒 Güvenlik

- Kaynak kodda **hiçbir API anahtarı yoktur**.
- Kullanıcının girdiği anahtarlar yalnızca kendi tarayıcısında, `chrome.storage.local` içinde saklanır.
- İstekler doğrudan resmi API'lere (`generativelanguage.googleapis.com`, `api.elevenlabs.io`) gider; arada aracı sunucu yoktur.
- `host_permissions` yalnızca bu iki alan adıyla sınırlıdır.

```text
[Chrome Eklentisi] ──(kullanıcının Gemini anahtarı)──────> Google Gemini API
        │
        ├──(kullanıcının ElevenLabs anahtarı)───────────> ElevenLabs TTS API
        │
        └──(anahtar yoksa)──> Tarayıcının dahili Web Speech API sesi
```

---

## 🛠️ Kullanılan Teknolojiler

- **Eklenti:** JavaScript (ES6+), HTML5, CSS3, Chrome Extension API (Manifest V3), `chrome.storage`, `declarativeNetRequest`, Web Speech API
- **Harici API'ler:** Google Gemini API (`gemini-2.5-flash`), ElevenLabs Text-to-Speech API (`eleven_multilingual_v2`)

> `backend/` klasörü, anahtarı sunucuda tutmak isteyenler için opsiyonel bir Express.js vekil sunucusu örneğidir. Eklentinin çalışması için **gerekli değildir**.
