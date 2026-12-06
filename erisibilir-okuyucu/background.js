// MV3 Arka Plan Hizmet Çalışanı (Background Service Worker)
// Gemini ve ElevenLabs API istekleri web sayfasının CORS/CSP kısıtlamalarına
// takılmaması için doğrudan eklenti arka planından yürütülür.

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function extractApiError(errText, fallback) {
  if (!errText) return fallback;
  try {
    const parsed = JSON.parse(errText);
    return (
      parsed?.error?.message ||
      parsed?.detail?.message ||
      (typeof parsed?.detail === "string" ? parsed.detail : null) ||
      errText
    );
  } catch {
    return errText;
  }
}

async function getStoredKeys() {
  return new Promise((resolve) => {
    chrome.storage.local.get(["userGeminiKey", "userElevenLabsKey"], (data) => {
      resolve({
        geminiKey: (data.userGeminiKey || "").trim(),
        elevenLabsKey: (data.userElevenLabsKey || "").trim()
      });
    });
  });
}

async function handleQueryGemini(prompt, context) {
  const { geminiKey } = await getStoredKeys();
  if (!geminiKey) {
    return {
      error: "Yapay zekayı kullanmak için eklentideki 'API Ayarları' bölümünden Gemini API anahtarınızı girin."
    };
  }

  const fullPrompt = `Kullanıcı Sorusu: ${prompt}\n\nİlgili Metin:\n"""\n${context}\n"""\n\nLütfen yukarıdaki metne göre soruyu Türkçe olarak akıcı, anlaşılır ve detaylı bir şekilde açıkla. Önemli maddeleri kalın veya listeler halinde sun.`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: fullPrompt }] }]
      })
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    const msg = extractApiError(errText, "İstek başarısız oldu.");
    return { error: `Gemini API Hatası (${res.status}): ${msg}` };
  }

  const data = await res.json();
  const answer = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!answer) {
    return { error: "Gemini API'den boş veya geçersiz yanıt alındı." };
  }

  return { answer };
}

async function handleElevenLabsVoices() {
  const { elevenLabsKey } = await getStoredKeys();
  if (!elevenLabsKey) {
    return { voices: [] };
  }

  const res = await fetch("https://api.elevenlabs.io/v1/voices", {
    headers: {
      "xi-api-key": elevenLabsKey,
      "Accept": "application/json"
    }
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    const msg = extractApiError(errText, "Ses listesi alınamadı.");
    return { voices: [], error: `ElevenLabs Hatası (${res.status}): ${msg}` };
  }

  const data = await res.json();
  return { voices: data.voices || [] };
}

async function requestElevenLabsTTS(elevenLabsKey, voiceId, text, modelId) {
  return fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: {
        "xi-api-key": elevenLabsKey,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg"
      },
      body: JSON.stringify({
        text,
        model_id: modelId,
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75
        }
      })
    }
  );
}

async function handleElevenLabsTTS(text, voiceId) {
  const { elevenLabsKey } = await getStoredKeys();
  if (!elevenLabsKey) {
    return { error: "ElevenLabs API anahtarı tanımlı değil." };
  }
  if (!text || !voiceId) {
    return { error: "Eksik parametre: text veya voiceId boş." };
  }

  // Güncel ve düşük gecikmeli çok dilli model (eleven_flash_v2_5); desteklenmezse eleven_multilingual_v2 dene
  let res = await requestElevenLabsTTS(elevenLabsKey, voiceId, text, "eleven_flash_v2_5");
  if (!res.ok && res.status === 400) {
    res = await requestElevenLabsTTS(elevenLabsKey, voiceId, text, "eleven_multilingual_v2");
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    const msg = extractApiError(errText, "Ses oluşturulamadı.");
    return { error: `ElevenLabs TTS Hatası (${res.status}): ${msg}` };
  }

  const buffer = await res.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  return { audioBase64: base64 };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "bgQueryGemini") {
    handleQueryGemini(msg.prompt, msg.context)
      .then(sendResponse)
      .catch((err) => sendResponse({ error: err.message }));
    return true;
  }

  if (msg.action === "bgElevenLabsVoices") {
    handleElevenLabsVoices()
      .then(sendResponse)
      .catch((err) => sendResponse({ voices: [], error: err.message }));
    return true;
  }

  if (msg.action === "bgElevenLabsTTS") {
    handleElevenLabsTTS(msg.text, msg.voiceId)
      .then(sendResponse)
      .catch((err) => sendResponse({ error: err.message }));
    return true;
  }

  return false;
});
