import { detectVoiceProvider, normalizeTranscript, canSpeak } from "./voice";

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    failures++;
    console.error(`FAIL ${name}: got ${a}, want ${e}`);
  } else {
    console.log(`ok   ${name}`);
  }
}

check("strips trailing period", normalizeTranscript("Balance."), "Balance");
check("strips exclamation", normalizeTranscript("Yes!"), "Yes");
check("converts 50 rand to R50", normalizeTranscript("Send 50 rand to Bob."), "Send R50 to Bob");
check("converts decimal rand", normalizeTranscript("Pay Mama 25.50 rand"), "Pay Mama R25.50");
check("tightens R 50", normalizeTranscript("send R 50 to Bob"), "send R50 to Bob");

check("no provider when env empty", detectVoiceProvider({}), null);
check("elevenlabs is highest priority", detectVoiceProvider({ ELEVENLABS_API_KEY: "el", GEMINI_API_KEY: "gm" }), "elevenlabs");
check("prefers gemini over groq", detectVoiceProvider({ GEMINI_API_KEY: "abc", GROQ_API_KEY: "xyz" }), "gemini");
check("detects groq", detectVoiceProvider({ GROQ_API_KEY: "xyz" }), "groq");
check("detects openai", detectVoiceProvider({ OPENAI_API_KEY: "sk-123" }), "openai");
check("canSpeak false without key", canSpeak({}), false);
check("canSpeak true with key", canSpeak({ ELEVENLABS_API_KEY: "el-key" }), true);

if (failures > 0) {
  console.error(`\n${failures} test(s) failed`);
  process.exit(1);
}
console.log("\nAll voice tests passed");