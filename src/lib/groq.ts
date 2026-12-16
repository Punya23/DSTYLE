/**
 * Minimal Groq client (OpenAI-compatible chat completions over fetch — no SDK
 * dependency). Powers the AI stylist and the admin AI insights. Everything
 * degrades gracefully: with no key, or on any network/parse error, the callers
 * fall back to their non-AI paths, so the storefront never hangs or breaks.
 */

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

// Default is a strong, fast, inexpensive model — good for a storefront concierge
// and a small token budget. Override with GROQ_MODEL. Groq retires models: the
// previous default (llama-3.3-70b-versatile) started answering 404, which the
// callers absorb quietly, so check `[groq] HTTP 404` in the logs if the stylist
// ever sounds scripted again.
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

/** Smaller sibling with its own rate allowance, tried once when the first can't answer. */
const FALLBACK_GROQ_MODEL = "openai/gpt-oss-20b";

export type GroqMessage = { role: "system" | "user" | "assistant"; content: string };

/** Reads the key under any of the names the project might use. */
export function groqKey(): string | null {
  return (
    process.env.GROQ_API_KEY ||
    process.env.GROK_API_KEY ||
    process.env.grok ||
    null
  );
}

export function groqConfigured(): boolean {
  return Boolean(groqKey());
}

/**
 * Calls Groq in JSON mode and returns the parsed object, or null on any failure.
 * The caller's prompt MUST describe the exact JSON shape and use the word "json"
 * somewhere (required by OpenAI-compatible json_object mode).
 */
export async function groqJSON<T>(opts: {
  messages: GroqMessage[];
  model?: string;
  maxTokens?: number;
  temperature?: number;
}): Promise<T | null> {
  const key = groqKey();
  if (!key) return null;

  const first = opts.model || process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL;
  for (const model of new Set([first, FALLBACK_GROQ_MODEL])) {
    const answer = await askModel<T>(key, model, opts);
    if (answer !== "retry") return answer;
  }
  return null;
}

/** `"retry"` means this model is busy or gone and another one is worth asking. */
async function askModel<T>(
  key: string,
  model: string,
  opts: { messages: GroqMessage[]; maxTokens?: number; temperature?: number }
): Promise<T | null | "retry"> {
  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      // A shopper is watching; past this the keyword stylist answers instead.
      signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({
        model,
        messages: opts.messages,
        temperature: opts.temperature ?? 0.6,
        max_completion_tokens: opts.maxTokens ?? 800,
        // The gpt-oss models think before answering and bill it to the same
        // token cap; "low" keeps the reply quick and leaves room for the JSON.
        ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
        response_format: { type: "json_object" },
      }),
    });

    if (!res.ok) {
      console.error("[groq] HTTP", res.status, model, (await res.text().catch(() => "")).slice(0, 300));
      return res.status === 429 || res.status === 404 ? "retry" : null;
    }

    const data = await res.json();
    const content: unknown = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string") return null;
    return JSON.parse(content) as T;
  } catch (err) {
    console.error("[groq] error:", err);
    return null;
  }
}
