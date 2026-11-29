export type VoiceProvider = "elevenlabs" | "gemini" | "groq" | "openai";

/** ElevenLabs voice ID used for TTS receipts (Rachel — natural, warm, African-English friendly). */
const ELEVENLABS_VOICE_ID =
  process.env.ELEVENLABS_VOICE_ID?.trim() || "21m00Tcm4TlvDq8ikWAM";

export function detectVoiceProvider(env: NodeJS.ProcessEnv = process.env): VoiceProvider | null {
  if (env.ELEVENLABS_API_KEY?.trim()) return "elevenlabs";
  if (env.GEMINI_API_KEY?.trim()) return "gemini";
  if (env.GROQ_API_KEY?.trim()) return "groq";
  if (env.OPENAI_API_KEY?.trim()) return "openai";
  return null;
}

/** True when ElevenLabs TTS is available (requires ELEVENLABS_API_KEY). */
export function canSpeak(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!env.ELEVENLABS_API_KEY?.trim();
}

/**
 * Cleans up speech-to-text output so it matches the text command parser:
 * strips trailing punctuation and converts "50 rand" -> "R50".
 */
export function normalizeTranscript(raw: string): string {
  return raw
    .trim()
    .replace(/[.!?]+$/g, "")
    .replace(/\b(\d+(?:\.\d{1,2})?)\s*rand\b/gi, "R$1")
    .replace(/\bR\s+(\d)/gi, "R$1")
    .trim();
}

/** Speech-to-text: returns a normalised transcript of the audio buffer. */
export async function transcribeAudio(
  audio: Buffer,
  mimeType = "audio/ogg",
  env: NodeJS.ProcessEnv = process.env
): Promise<string> {
  const provider = detectVoiceProvider(env);
  if (!provider) {
    throw new Error(
      "Voice notes are not enabled yet. Set ELEVENLABS_API_KEY, GEMINI_API_KEY, GROQ_API_KEY, or OPENAI_API_KEY in .env."
    );
  }

  let text: string;
  if (provider === "elevenlabs") {
    text = await transcribeWithElevenLabs(audio, mimeType, env.ELEVENLABS_API_KEY!.trim());
  } else if (provider === "gemini") {
    const model = env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
    text = await transcribeWithGemini(audio, mimeType, env.GEMINI_API_KEY!.trim(), model);
  } else if (provider === "groq") {
    text = await transcribeWithWhisper(
      audio,
      mimeType,
      env.GROQ_API_KEY!.trim(),
      "https://api.groq.com/openai/v1/audio/transcriptions",
      "whisper-large-v3-turbo"
    );
  } else {
    text = await transcribeWithWhisper(
      audio,
      mimeType,
      env.OPENAI_API_KEY!.trim(),
      "https://api.openai.com/v1/audio/transcriptions",
      "whisper-1"
    );
  }

  return normalizeTranscript(text);
}

/**
 * Text-to-speech: converts text to an audio Buffer (mp3) using ElevenLabs.
 * Returns null when ELEVENLABS_API_KEY is not set.
 */
export async function speakText(
  text: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Buffer | null> {
  const apiKey = env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) return null;

  const voiceId = env.ELEVENLABS_VOICE_ID?.trim() || ELEVENLABS_VOICE_ID;
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: 0.5, similarity_boost: 0.75 },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`ElevenLabs TTS failed (${res.status}): ${body.slice(0, 200)}`);
    return null;
  }

  return Buffer.from(await res.arrayBuffer());
}

// ---------------------------------------------------------------------------
// STT providers
// ---------------------------------------------------------------------------

/** ElevenLabs Scribe speech-to-text. */
async function transcribeWithElevenLabs(
  audio: Buffer,
  mimeType: string,
  apiKey: string
): Promise<string> {
  const form = new FormData();
  const ext = mimeType.includes("mpeg") || mimeType.includes("mp3") ? "mp3" : "ogg";
  form.append("file", new Blob([new Uint8Array(audio)], { type: mimeType }), `voice.${ext}`);
  form.append("model_id", "scribe_v1");

  const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: { "xi-api-key": apiKey },
    body: form,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`ElevenLabs transcription failed (${res.status}): ${body.slice(0, 200)}`);
  }

  const data = (await res.json()) as { text?: string };
  const out = data.text ?? "";
  if (!out.trim()) throw new Error("Could not hear any speech in that voice note.");
  return out;
}

async function transcribeWithGemini(
  audio: Buffer,
  mimeType: string,
  apiKey: string,
  model: string
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text:
                "Transcribe this voice note into a short plain-text command " +
                "(for example: 'send R50 to Bob', 'pay Mama R100', 'balance', 'contacts', or 'yes'). " +
                "Convert spoken Rand amounts like 'fifty rand' to 'R50'. " +
                "Return ONLY the transcribed text and nothing else.",
            },
            {
              inline_data: {
                mime_type: mimeType,
                data: audio.toString("base64"),
              },
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Gemini transcription failed (${res.status}): ${body.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const out = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  if (!out.trim()) throw new Error("Could not hear any speech in that voice note.");
  return out;
}

async function transcribeWithWhisper(
  audio: Buffer,
  mimeType: string,
  apiKey: string,
  endpoint: string,
  model: string
): Promise<string> {
  const form = new FormData();
  const ext = mimeType.includes("mpeg") || mimeType.includes("mp3") ? "mp3" : "ogg";
  form.append("file", new Blob([new Uint8Array(audio)], { type: mimeType }), `voice.${ext}`);
  form.append("model", model);
  form.append("prompt", "send R50 to Mama, pay Bob R100, balance, contacts, yes");

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Audio transcription failed (${res.status}): ${body.slice(0, 200)}`);
  }

  const data = (await res.json()) as { text?: string };
  const out = data.text ?? "";
  if (!out.trim()) throw new Error("Could not hear any speech in that voice note.");
  return out;
}
