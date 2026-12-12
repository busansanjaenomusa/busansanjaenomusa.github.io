import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT } from "./prompt";
import { pickKnowledge } from "./knowledge";

interface Env {
  ANTHROPIC_API_KEY: string;
  ALLOWED_ORIGIN: string;
  DAILY: KVNamespace; // 접속자별 하루 질문 횟수(접속 주소는 알아볼 수 없게 바꾼 값만, 2일 뒤 자동 삭제)
}

type Turn = { role: "user" | "assistant"; content: string };

const MODEL = "claude-sonnet-5-5";
const MAX_QUESTIONS = 20; // 대화 한 번에 받는 방문자 질문 수 상한(토큰 절약)
const MAX_TURNS = MAX_QUESTIONS * 2 - 1; // 질문 20번 + 그 사이 답변 19번
const MAX_CHARS = 800; // 방문자 말 한 번의 글자 수 상한
const MAX_TOKENS = 1536; // 답변 길이 상한

const LIMIT_HINT =
  "AI 상담은 한 번에 질문 20번까지 이용하실 수 있습니다. 더 궁금하신 점은 전화 051-832-7227이나 상담 신청(/counsel/)으로 문의해 주세요. 노무사가 직접 자세히 안내해 드립니다.";

// 같은 접속자(접속 주소 기준)가 하루에 할 수 있는 질문 수. 새로고침해도 줄지 않습니다.
const DAILY_MAX = 40;
const DAILY_HINT =
  "오늘 AI 상담 이용 한도(하루 질문 40번)를 모두 쓰셨습니다. 내일 다시 이용하시거나, 지금 바로 전화 051-832-7227 또는 상담 신청(/counsel/)으로 문의해 주세요. 노무사가 직접 안내해 드립니다.";

// 한국 날짜 + 접속 주소를 SHA-256으로 바꾼 값만 키로 씁니다(원래 주소는 저장하지 않음).
async function dailyKey(ip: string): Promise<string> {
  const day = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`busansanjae-chat:${day}:${ip}`));
  const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `d:${day}:${hex.slice(0, 32)}`;
}

// 질문 5번째·10번째·15번째…(5의 배수)에만 답변 끝에 붙이는 상담 안내입니다.
const COUNSEL_EVERY = 5;
const COUNSEL_FOOTER =
  "상담 문의는 전화 051-832-7227 또는 상담 신청 페이지(/counsel/)를 이용해 주세요. 사건 내용을 간단히 알려 주시면 어떤 부분을 도와드릴 수 있는지 안내해 드리겠습니다.";
const COUNSEL_HINT =
  "이 질문은 제가 답하기 어렵습니다. 상담 신청(/counsel/)이나 전화 051-832-7227로 문의해 주세요.";

function cors(env: Env, origin: string | null): Record<string, string> {
  const allowed = origin === env.ALLOWED_ORIGIN ? origin : env.ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(body: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function validate(input: unknown): Turn[] | string {
  if (!input || typeof input !== "object" || !Array.isArray((input as { messages?: unknown }).messages)) {
    return "잘못된 요청입니다.";
  }
  const list = (input as { messages: unknown[] }).messages;
  if (list.length === 0) return "잘못된 요청입니다.";
  if (list.length > MAX_TURNS) return LIMIT_HINT;
  const turns: Turn[] = [];
  for (const [i, m] of list.entries()) {
    if (!m || typeof m !== "object") return "잘못된 요청입니다.";
    const { role, content } = m as { role?: unknown; content?: unknown };
    const expected = i % 2 === 0 ? "user" : "assistant";
    if (role !== expected || typeof content !== "string" || !content.trim()) return "잘못된 요청입니다.";
    if (role === "user" && content.length > MAX_CHARS) return `질문은 ${MAX_CHARS}자 안으로 써 주세요.`;
    turns.push({ role: expected, content: content.slice(0, 4000) });
  }
  if (turns[turns.length - 1].role !== "user") return "잘못된 요청입니다.";
  return turns;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("Origin");
    const headers = cors(env, origin);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return json({ error: "POST만 받습니다." }, 405, headers);
    if (origin !== env.ALLOWED_ORIGIN) return json({ error: "허용되지 않은 출처입니다." }, 403, headers);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: "잘못된 요청입니다." }, 400, headers);
    }
    const turns = validate(body);
    if (typeof turns === "string") return json({ error: turns }, 400, headers);

    // 하루 한도 확인. 저장소에 문제가 있으면 막지 않고 그대로 답합니다.
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    let key = "";
    let used = 0;
    try {
      key = await dailyKey(ip);
      used = Number((await env.DAILY.get(key)) || 0);
    } catch (err) {
      console.error("daily_read_error");
    }
    if (used >= DAILY_MAX) return json({ error: DAILY_HINT, daily_limit: true }, 429, headers);

    // 최근 질문 3개에 맞는 분야의 공개 기준 자료만 지침 뒤에 붙입니다.
    const recentUserText = turns.filter((t) => t.role === "user").slice(-3).map((t) => t.content).join(" ");
    const knowledge = pickKnowledge(recentUserText);
    const system = knowledge
      ? [{ type: "text" as const, text: SYSTEM_PROMPT }, { type: "text" as const, text: knowledge }]
      : SYSTEM_PROMPT;

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    try {
      // Claude Sonnet 5.5: 생각 단계는 끄고(between_tools, effort low), 안내 답변만 받습니다.
      // between_tools는 Sonnet 5.5 전용이라 대체 모델(fallbacks)은 쓰지 않고, 거절되면 아래에서 상담 안내 문구로 바꿉니다.
      const response = await client.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        thinking: { type: "between_tools" },
        output_config: { effort: "low" },
        cache_control: { type: "ephemeral" },
        system,
        messages: turns,
      });

      if (response.stop_reason === "refusal") {
        return json({ reply: COUNSEL_HINT }, 200, headers);
      }
      const text = response.content
        .flatMap((block) => (block.type === "text" ? [block.text] : []))
        .join("\n")
        .trim();
      if (!text) return json({ reply: COUNSEL_HINT }, 200, headers);
      let reply = response.stop_reason === "max_tokens" ? `${text}…` : text;
      const questionNo = turns.filter((t) => t.role === "user").length;
      if (questionNo % COUNSEL_EVERY === 0 && !reply.includes("051-832-7227")) {
        reply = `${reply}\n\n${COUNSEL_FOOTER}`;
      }
      if (key) {
        try {
          await env.DAILY.put(key, String(used + 1), { expirationTtl: 2 * 24 * 3600 });
        } catch {
          console.error("daily_write_error");
        }
      }
      return json({ reply }, 200, headers);
    } catch (err) {
      // 대화 내용은 기록하지 않고, 오류 종류만 남깁니다.
      if (err instanceof Anthropic.RateLimitError) {
        return json({ error: "지금 문의가 많습니다. 잠시 뒤 다시 시도해 주세요." }, 429, headers);
      }
      if (err instanceof Anthropic.APIError) {
        console.error("anthropic_error", err.status);
      } else {
        console.error("worker_error");
      }
      return json({ error: "잠시 답변을 드릴 수 없습니다. 전화 051-832-7227로 문의해 주세요." }, 502, headers);
    }
  },
};
