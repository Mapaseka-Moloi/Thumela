export type VoiceProvider = "gemini" | "groq" | "openai";

export function detectVoiceProvider(env: NodeJS.ProcessEnv = process.env): VoiceProvider | null {
  if (env.GEMINI_API_KEY?.trim()) return "gemini";
  if (env.GROQ_API_KEY?.trim()) return "groq";
  if (env.OPENAI_API_KEY?.trim()) return "openai";
  return null;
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

export async function transcribeAudio(
  audio: Buffer,
  mimeType = "audio/ogg",
  env: NodeJS.ProcessEnv = process.env
): Promise<string> {
  const provider = detectVoiceProvider(env);
  if (!provider) {
    throw new Error("Voice notes are not enabled yet (no GEMINI_API_KEY, GROQ_API_KEY, or OPENAI_API_KEY set).");
  }

  let text: string;
  if (provider === "gemini") {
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
    signal: AbortSignal.timeout(20_000),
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
    signal: AbortSignal.timeout(20_000),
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
