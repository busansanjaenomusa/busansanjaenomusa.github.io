import Anthropic from "@anthropic-ai/sdk";
import { PHOTO_PROMPT, SYSTEM_PROMPT } from "./prompt";
import { pickKnowledge } from "./knowledge";
import { COUNSEL_EVERY, COUNSEL_FOOTER, COUNSEL_HINT, historyWithoutFooter, replyWithoutFooter } from "./counsel";
import { retrieveWikiContext } from "./rag";
import { handleRagCheck } from "./rag-check";
import { syncWiki } from "./wiki-loader";
import { isPhotoRequest, photoFetch, photoKey, PHOTO_DAILY_MAX, PHOTO_LIMIT_HINT, readPhotoForm } from "./photo";

interface Env {
  ANTHROPIC_API_KEY: string;
  ALLOWED_ORIGIN: string;
  DAILY: KVNamespace; // 접속자별 하루 질문 횟수(접속 주소는 알아볼 수 없게 바꾼 값만, 2일 뒤 자동 삭제)
  // 아래 둘은 아직 배포 전이어도 동작하도록 optional입니다. 없으면 기존 정적 지식만 씁니다.
  AI?: Ai; // Workers AI(임베딩)
  VECTORIZE?: VectorizeIndex; // 위키 검색 인덱스
}

type Turn = { role: "user" | "assistant"; content: string };

const MODEL = "claude-sonnet-5-5";
const MAX_QUESTIONS = 20; // 대화 한 번에 받는 방문자 질문 수 상한(토큰 절약)
const MAX_TURNS = MAX_QUESTIONS * 2 - 1; // 질문 20번 + 그 사이 답변 19번
const MAX_CHARS = 800; // 방문자 말 한 번의 글자 수 상한
const MAX_TOKENS = 2500; // 답변 길이 상한(1536에서는 긴 답이 중간에 잘렸습니다. 2026-12-26 점검)

const PHOTO_MAX_TOKENS = 6000; // 사진 답변은 계산을 확인하는 생각 단계까지 이 안에서 씁니다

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

// ── 상담 신청(챗봇 창 안의 신청서) ─────────────────────────────
// 홈페이지 /counsel/ 페이지의 Google 설문지와 같은 설문지로 보냅니다(새 주소·새 계정 없음).
// 신청 내용은 이 서버에 저장하지 않고 설문지로 바로 넘깁니다.
const COUNSEL_FORM_POST =
  "https://docs.google.com/forms/d/e/1FAIpQLSeNWCvBmsJE7Ca7977fDL_7joY3UBAvwyQxhinpvDDERxwnxA/formResponse";
const COUNSEL_FIELDS = ["산재·직업병", "공무상 재해", "임금체불·퇴직금", "부당해고·괴롭힘", "4대보험·휴가", "사업주 실무", "기타"];
const COUNSEL_METHODS = ["이메일", "전화"];
const CONSENT_REQUIRED = "위 내용을 확인하였으며 개인정보 수집·이용에 동의합니다.";
const CONSENT_HEALTH = "산재·질병 상담에 필요한 건강 관련 정보 처리에 동의합니다.";
const CONSENT_CASE = "이름·연락처·사업장명을 제거한 익명 상담 사례 활용에 동의합니다.";
const COUNSEL_DAILY_MAX = 3; // 같은 접속자 하루 신청 수

async function counselKey(ip: string): Promise<string> {
  const day = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`busansanjae-counsel:${day}:${ip}`));
  const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `c:${day}:${hex.slice(0, 32)}`;
}

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

async function handleCounsel(body: unknown, request: Request, env: Env, headers: Record<string, string>) {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (str(b.website, 200)) return json({ ok: true }, 200, headers); // 자동 입력 프로그램 걸러내기
  const name = str(b.name, 40);
  const contact = str(b.contact, 100);
  const field = str(b.field, 30);
  const region = str(b.region, 60);
  const content = str(b.content, 2000);
  const method = str(b.method, 10);
  const time = str(b.time, 60);
  if (!name || !contact || !content) return json({ error: "이름, 연락처, 상담 내용을 적어 주세요." }, 400, headers);
  if (!COUNSEL_FIELDS.includes(field)) return json({ error: "상담 분야를 골라 주세요." }, 400, headers);
  if (!COUNSEL_METHODS.includes(method)) return json({ error: "희망 연락 방법을 골라 주세요." }, 400, headers);
  if (b.consent !== true) return json({ error: "개인정보 수집·이용 동의(필수)에 체크해 주세요." }, 400, headers);

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  let key = "";
  let used = 0;
  try {
    key = await counselKey(ip);
    used = Number((await env.DAILY.get(key)) || 0);
  } catch {
    console.error("counsel_kv_read_error");
  }
  if (used >= COUNSEL_DAILY_MAX) {
    return json({ error: "오늘은 상담 신청을 이미 여러 번 남기셨습니다. 급하시면 전화 051-832-7227로 연락해 주세요." }, 429, headers);
  }

  // 부당해고 질문지(/dismissal/questionnaire/)에서 온 신청은 어디서 왔는지 알 수 있게 적습니다.
  const from = b.source === "dismissal" ? "[홈페이지 부당해고 질문지에서 접수]" : "[홈페이지 AI 상담 창에서 접수]";
  const text = [content, time ? `[연락 가능 시간] ${time}` : "", from].filter(Boolean).join("\n\n");
  const form = new URLSearchParams();
  form.set("entry.554916552", name);
  form.set("entry.1195509886", contact);
  form.set("entry.1374544007", field);
  if (region) form.set("entry.1332241637", region);
  form.set("entry.1172420266", text);
  form.set("entry.2144504187", method);
  form.append("entry.1234322635", CONSENT_REQUIRED);
  if (b.consentHealth === true) form.append("entry.268748661", CONSENT_HEALTH);
  if (b.consentCase === true) form.append("entry.1308734348", CONSENT_CASE);
  form.set("fvv", "1");
  form.set("pageHistory", "0");

  try {
    const res = await fetch(COUNSEL_FORM_POST, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      redirect: "manual",
    });
    if (res.status >= 400) {
      console.error("counsel_form_error", res.status); // 신청 내용은 기록하지 않습니다.
      return json({ error: "신청서를 보내지 못했습니다. 전화 051-832-7227이나 상담 신청 페이지(/counsel/)를 이용해 주세요." }, 502, headers);
    }
  } catch {
    console.error("counsel_fetch_error");
    return json({ error: "신청서를 보내지 못했습니다. 전화 051-832-7227이나 상담 신청 페이지(/counsel/)를 이용해 주세요." }, 502, headers);
  }
  if (key) {
    try {
      await env.DAILY.put(key, String(used + 1), { expirationTtl: 2 * 24 * 3600 });
    } catch {
      console.error("counsel_kv_write_error");
    }
  }
  return json({ ok: true }, 200, headers);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // 위키 조각이 바뀌었으면 응답과 별도로 Vectorize에 다시 넣습니다(바뀐 것이 없으면 바로 끝남).
    if (request.method === "POST") ctx.waitUntil(syncWiki(env));
    const origin = request.headers.get("Origin");
    const headers = cors(env, origin);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    // 공개 자료가 검색 저장소에 제대로 들어 있는지 보는 읽기 전용 점검 주소입니다. 상담 내용과는 관계가 없습니다.
    if (request.method === "GET" && new URL(request.url).pathname === "/rag-check") {
      const result = await handleRagCheck(new URL(request.url), env, ctx);
      return json(result.body, result.status, headers);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    // 사진 올리는 칸을 열 때 오늘 남은 장수를 보여 주기 위한 주소입니다.
    if (request.method === "GET" && new URL(request.url).pathname === "/photo-left") {
      if (origin !== env.ALLOWED_ORIGIN) return json({ error: "허용되지 않은 출처입니다." }, 403, headers);
      try {
        const n = Number((await env.DAILY.get(await photoKey(ip))) || 0);
        return json({ left: Math.max(0, PHOTO_DAILY_MAX - n) }, 200, headers);
      } catch {
        return json({ error: "photo_kv" }, 503, headers);
      }
    }
    if (request.method !== "POST") return json({ error: "POST만 받습니다." }, 405, headers);
    if (origin !== env.ALLOWED_ORIGIN) return json({ error: "허용되지 않은 출처입니다." }, 403, headers);

    let body: unknown;
    let photos: Uint8Array[] = [];
    if (isPhotoRequest(request)) {
      const read = await readPhotoForm(request);
      if (typeof read === "string") return json({ error: read }, 400, headers);
      ({ body, photos } = read);
    } else {
      try {
        body = await request.json();
      } catch {
        return json({ error: "잘못된 요청입니다." }, 400, headers);
      }
    }
    if (new URL(request.url).pathname.replace(/\/+$/, "").endsWith("/counsel")) {
      return handleCounsel(body, request, env, headers);
    }
    const turns = validate(body);
    if (typeof turns === "string") return json({ error: turns }, 400, headers);

    // 하루 한도 확인. 저장소에 문제가 있으면 막지 않고 그대로 답합니다.
    let key = "";
    let used = 0;
    try {
      key = await dailyKey(ip);
      used = Number((await env.DAILY.get(key)) || 0);
    } catch (err) {
      console.error("daily_read_error");
    }
    if (used >= DAILY_MAX) return json({ error: DAILY_HINT, daily_limit: true }, 429, headers);

    // 사진 장수 확인. 사진은 비용이 더 들어서, 셀 수 없으면 받지 않습니다. 먼저 더해 두고 답을 못 만들면 되돌립니다.
    let returnPhotos = async () => {};
    if (photos.length) {
      try {
        const pk = await photoKey(ip);
        const before = Number((await env.DAILY.get(pk)) || 0);
        if (before + photos.length > PHOTO_DAILY_MAX) {
          return json({ error: PHOTO_LIMIT_HINT, photo_left: Math.max(0, PHOTO_DAILY_MAX - before) }, 429, headers);
        }
        const save = (n: number) => env.DAILY.put(pk, String(n), { expirationTtl: 2 * 24 * 3600 });
        await save(before + photos.length);
        returnPhotos = async () => {
          try { await save(before); } catch { console.error("photo_kv_return_error"); }
        };
      } catch {
        console.error("photo_kv_error");
        return json({ error: "지금은 사진을 받을 수 없습니다. 궁금한 내용을 글로 적어 물어봐 주세요." }, 503, headers);
      }
    }

    // 최근 질문 3개에 맞는 분야의 공개 기준 자료만 지침 뒤에 붙입니다.
    const recentUserText = turns.filter((t) => t.role === "user").slice(-3).map((t) => t.content).join(" ");
    const knowledge = pickKnowledge(recentUserText);

    // 위키 검색(RAG). 바인딩이 없거나 실패하면 빈 문자열이 오고, 그때는 위 정적 지식만 씁니다.
    const userTexts = turns.filter((t) => t.role === "user").map((t) => t.content);
    const lastUser = userTexts.at(-1) ?? "";
    const previousUser = userTexts.at(-2) ?? "";
    let wiki = "";
    try {
      wiki = await retrieveWikiContext(lastUser, env, previousUser);
    } catch (err) {
      console.error("rag_unhandled", err instanceof Error ? err.message : "unknown");
    }

    const extra = [knowledge, wiki, photos.length ? PHOTO_PROMPT : ""].filter(Boolean).join("\n\n");
    const system = extra
      ? [{ type: "text" as const, text: SYSTEM_PROMPT }, { type: "text" as const, text: extra }]
      : SYSTEM_PROMPT;

    // 사진은 올린 질문에만 한 번 붙입니다. 이어지는 질문은 답변에 적힌 '사진에서 읽은 내용'으로 답합니다.
    const marks = photos.map(() => `photo-${crypto.randomUUID()}`);
    const messages: Anthropic.MessageParam[] = photos.length
      ? [
          ...turns.slice(0, -1),
          {
            role: "user",
            content: [
              ...marks.map((data) => ({
                type: "image" as const,
                source: { type: "base64" as const, media_type: "image/jpeg" as const, data },
              })),
              { type: "text" as const, text: lastUser },
            ],
          },
        ]
      : turns;
    const modelMessages: Anthropic.MessageParam[] = messages.map((m) =>
      m.role === "assistant" && typeof m.content === "string" ? { ...m, content: historyWithoutFooter(m.content) } : m,
    );

    const client = new Anthropic({
      apiKey: env.ANTHROPIC_API_KEY,
      ...(photos.length ? { fetch: photoFetch(photos, marks) } : {}),
    });
    try {
      // Claude Sonnet 5.5: 생각 단계는 끄고(between_tools, effort low), 안내 답변만 받습니다.
      // between_tools는 Sonnet 5.5 전용이라 대체 모델(fallbacks)은 쓰지 않고, 거절되면 아래에서 상담 안내 문구로 바꿉니다.
      const response = await client.messages.create({
        model: MODEL,
        // 사진은 숫자를 맞춰 봐야 해서 생각 단계를 켭니다. 다시 보내지 않으므로 캐시에는 넣지 않습니다.
        ...(photos.length
          ? { max_tokens: PHOTO_MAX_TOKENS, thinking: { type: "adaptive" as const }, output_config: { effort: "medium" as const } }
          : {
              max_tokens: MAX_TOKENS,
              thinking: { type: "between_tools" as const },
              output_config: { effort: "low" as const },
              cache_control: { type: "ephemeral" as const },
            }),
        system,
        messages: modelMessages,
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
      if (questionNo % COUNSEL_EVERY === 0) {
        if (!reply.includes("051-832-7227")) reply = `${reply}\n\n${COUNSEL_FOOTER}`;
      } else {
        reply = replyWithoutFooter(reply, lastUser);
      }
      if (key) {
        try {
          await env.DAILY.put(key, String(used + 1), { expirationTtl: 2 * 24 * 3600 });
        } catch {
          console.error("daily_write_error");
        }
      }
      return json({ reply, ...(photos.length ? { photo: true } : {}) }, 200, headers);
    } catch (err) {
      // 대화 내용과 사진은 기록하지 않고, 오류 종류만 남깁니다.
      await returnPhotos();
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
