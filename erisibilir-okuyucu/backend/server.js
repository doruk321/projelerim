const express = require("express");
const cors = require("cors");
const fetch = require("node-fetch");
const { MsEdgeTTS, OUTPUT_FORMAT } = require("msedge-tts");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

const ALLOWED_NEURAL_VOICES = new Set([
  "tr-TR-EmelNeural",
  "tr-TR-AhmetNeural"
]);

async function synthesizeNeuralTTS(text, voiceName = "tr-TR-EmelNeural") {
  const safeVoice = ALLOWED_NEURAL_VOICES.has(voiceName)
    ? voiceName
    : "tr-TR-EmelNeural";
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(safeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text);
    const chunks = [];
    await new Promise((resolve, reject) => {
      audioStream.on("data", (chunk) => chunks.push(chunk));
      audioStream.on("end", resolve);
      audioStream.on("error", reject);
    });
    return Buffer.concat(chunks);
  } finally {
    try {
      tts.close();
    } catch (_) {}
  }
}

// CORS Entegrasyonu - Gelen uzantı taleplerine ve özel BYOK başlığına izin verir
app.use(cors({
  origin: "*",
  allowedHeaders: ["Content-Type", "x-gemini-api-key"]
}));
app.use(express.json());

// Sağlık kontrolü testi (Healthcheck)
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "Erişilebilir Okuyucu güvenli vekil sunucusu çalışıyor." });
});

// Güvenli Gemini API Vekil Sonu (Proxy Endpoint — .env veya istemci x-gemini-api-key destekli)
app.post("/api/query-gemini", async (req, res) => {
  const { prompt, context } = req.body;
  const apiKey = req.headers["x-gemini-api-key"] || process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.error("Hata: Sunucuda GEMINI_API_KEY tanımlanmamış!");
    return res.status(500).json({ error: "Sunucu hatası: Gemini API anahtarı sunucu üzerinde tanımlanmamış." });
  }

  if (!prompt || !context) {
    return res.status(400).json({ error: "Eksik parametre: prompt ve context alanları zorunludur." });
  }

  try {
    const fullPrompt = `Kullanıcı Sorusu: ${prompt}\n\nİlgili Metin:\n"""\n${context}\n"""\n\nLütfen yukarıdaki metne göre soruyu Türkçe olarak çok akıcı, anlaşılır ve detaylı bir şekilde açıkla. Önemli maddeleri kalın veya listeler halinde sun.`;

    console.log(`[Gemini Proxy] Sorgu alindi. Context boyutu: ${context.length} karakter.`);

    const apiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: fullPrompt
            }]
          }]
        })
      }
    );

    if (!apiResponse.ok) {
      const errText = await apiResponse.text();
      console.error(`Gemini API Hatası (${apiResponse.status}):`, errText);
      return res.status(apiResponse.status).json({ error: `Gemini API Hatası: ${errText}` });
    }

    const data = await apiResponse.json();
    const answer = data.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!answer) {
      throw new Error("API'den geçersiz veya boş yanıt döndü.");
    }

    res.json({ answer });
  } catch (err) {
    console.error("Vekil sunucuda genel hata oluştu:", err.message);
    res.status(500).json({ error: `Vekil Sunucu Hatası: ${err.message}` });
  }
});

// Ücretsiz Microsoft Edge Neural TTS Vekil Sonu (API key gerektirmez)
app.post("/api/tts-neural", async (req, res) => {
  const { text, voice } = req.body;
  if (!text) {
    return res.status(400).json({ error: "Eksik parametre: text alanı zorunludur." });
  }

  try {
    const audioBuffer = await synthesizeNeuralTTS(text, voice || "tr-TR-EmelNeural");
    res.setHeader("Content-Type", "audio/mpeg");
    res.send(audioBuffer);
  } catch (err) {
    console.error("Neural TTS hatası:", err.message);
    res.status(500).json({ error: `Neural TTS Hatası: ${err.message}` });
  }
});

// Güvenli ElevenLabs TTS Vekil Sonu (Proxy Endpoint — key yoksa/hata olursa ücretsiz Neural TTS'e düşer)
app.post("/api/tts-elevenlabs", async (req, res) => {
  const { text, voice_id } = req.body;
  const apiKey = process.env.ELEVENLABS_API_KEY;

  if (!text) {
    return res.status(400).json({ error: "Eksik parametre: text alanı zorunludur." });
  }

  if (!apiKey || !voice_id) {
    try {
      const audioBuffer = await synthesizeNeuralTTS(text, "tr-TR-EmelNeural");
      res.setHeader("Content-Type", "audio/mpeg");
      return res.send(audioBuffer);
    } catch (fallbackErr) {
      return res.status(500).json({ error: `Neural TTS fallback hatası: ${fallbackErr.message}` });
    }
  }

  try {
    const apiResponse = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice_id)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          "Accept": "audio/mpeg"
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_flash_v2_5",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75
          }
        })
      }
    );

    if (!apiResponse.ok) {
      const errText = await apiResponse.text();
      console.warn(`ElevenLabs API Hatası (${apiResponse.status}), ücretsiz Neural TTS'e düşülüyor:`, errText);
      const audioBuffer = await synthesizeNeuralTTS(text, "tr-TR-EmelNeural");
      res.setHeader("Content-Type", "audio/mpeg");
      return res.send(audioBuffer);
    }

    res.setHeader("Content-Type", "audio/mpeg");
    apiResponse.body.pipe(res);
  } catch (err) {
    console.warn("ElevenLabs hatası, ücretsiz Neural TTS'e düşülüyor:", err.message);
    try {
      const audioBuffer = await synthesizeNeuralTTS(text, "tr-TR-EmelNeural");
      res.setHeader("Content-Type", "audio/mpeg");
      return res.send(audioBuffer);
    } catch (fallbackErr) {
      res.status(500).json({ error: `Vekil Sunucu Hatası: ${fallbackErr.message}` });
    }
  }
});

// Güvenli ElevenLabs Sesleri Listeleme Vekil Sonu (Proxy Endpoint)
app.get("/api/voices-elevenlabs", async (req, res) => {
  const apiKey = process.env.ELEVENLABS_API_KEY;

  if (!apiKey) {
    console.error("Hata: Sunucuda ELEVENLABS_API_KEY tanımlanmamış!");
    return res.status(500).json({ error: "Sunucu hatası: ElevenLabs API anahtarı sunucu üzerinde tanımlanmamış." });
  }

  try {
    const apiResponse = await fetch("https://api.elevenlabs.io/v1/voices", {
      headers: {
        "xi-api-key": apiKey
      }
    });

    if (!apiResponse.ok) {
      const errText = await apiResponse.text();
      console.error(`ElevenLabs API Hatası (${apiResponse.status}):`, errText);
      return res.status(apiResponse.status).json({ error: `ElevenLabs API Hatası: ${errText}` });
    }

    const data = await apiResponse.json();
    res.json(data);
  } catch (err) {
    console.error("Vekil sunucuda ElevenLabs ses listesi hatası oluştu:", err.message);
    res.status(500).json({ error: `Vekil Sunucu Hatası: ${err.message}` });
  }
});


if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`================================================================`);
    console.log(`🚀 Erişilebilir Okuyucu Güvenli Sunucusu Başlatıldı!`);
    console.log(`🔗 Yerel URL: http://localhost:${PORT}`);
    console.log(`⚡ Gemini & ElevenLabs API İstekleri bu sunucu üzerinden güvenle geçecek.`);
    console.log(`================================================================`);
  });
}

module.exports = app;
