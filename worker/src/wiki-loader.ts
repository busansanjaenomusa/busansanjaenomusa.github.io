// 위키 조각을 Worker가 스스로 Vectorize에 넣는(적재) 모듈입니다.
// 별도 API 토큰 없이 Worker의 AI·VECTORIZE 바인딩만 씁니다.
//
// 동작: 요청이 들어오면 응답을 보낸 뒤(waitUntil) 전체 조각의 지문(hash)을 KV와 비교하고,
// 바뀐 묶음만 임베딩해 upsert합니다. 같은 id는 덮어쓰므로 여러 번 돌아도 중복이 쌓이지 않습니다.
// 방문자 응답은 기다리지 않으며, 실패하면 오류 종류만 기록하고 다음 요청 때 다시 시도합니다.
import { WIKI_BATCHES, type WikiChunk } from "./wiki-data";

const EMBED_MODEL = "@cf/baai/bge-m3";
const DIMENSIONS = 1024;
const EMBED_BATCH = 8;
const VERSION = "v1"; // 조각 글자 구성이나 메타데이터 형식을 바꾸면 올려서 전부 다시 넣습니다.

type LoaderEnv = { AI?: Ai; VECTORIZE?: VectorizeIndex; DAILY: KVNamespace };

let syncedHash = ""; // 같은 실행 환경(isolate) 안에서는 KV를 다시 읽지 않습니다.

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function chunkText(c: WikiChunk): string {
  const lines: string[] = [];
  if (c.topic) lines.push(c.topic);
  if (c.question) lines.push(`질문: ${c.question}`);
  if (c.conclusion) lines.push(`핵심 결론: ${c.conclusion}`);
  if (c.legal_basis?.length) lines.push(`법적 근거: ${c.legal_basis.join(" / ")}`);
  if (c.caution) lines.push(`주의: ${c.caution}`);
  return lines.join("\n");
}

/** 지금 배포된 조각 전체의 지문. KV의 rag:all 값과 같으면 적재가 끝난 상태입니다. */
export async function wikiHash(): Promise<string> {
  return sha256(VERSION + JSON.stringify(WIKI_BATCHES));
}

// 방문자에게 보여 줄 수 있는 필드만 메타데이터로 둡니다(출처 경로 등은 넣지 않음).
export function chunkMetadata(c: WikiChunk, batch: string): Record<string, string> {
  return {
    batch,
    category: c.category ?? "",
    topic: c.topic ?? "",
    question: c.question ?? "",
    conclusion: c.conclusion ?? "",
    legal_basis: (c.legal_basis ?? []).join(" / "),
    caution: c.caution ?? "",
  };
}

async function loadBatch(env: Required<Pick<LoaderEnv, "AI" | "VECTORIZE">>, name: string, chunks: WikiChunk[]) {
  const valid = chunks.filter((c) => c && typeof c.id === "string" && c.id);
  for (let i = 0; i < valid.length; i += EMBED_BATCH) {
    const slice = valid.slice(i, i + EMBED_BATCH);
    const out = (await env.AI.run(EMBED_MODEL, { text: slice.map(chunkText) })) as { data?: number[][] };
    const data = out?.data ?? [];
    if (data.length !== slice.length || data.some((v) => !Array.isArray(v) || v.length !== DIMENSIONS)) {
      throw new Error("embed_shape");
    }
    await env.VECTORIZE.upsert(
      slice.map((c, k) => ({ id: c.id, values: data[k], metadata: chunkMetadata(c, name) })),
    );
  }
}

export async function syncWiki(env: LoaderEnv): Promise<void> {
  if (!env.AI || !env.VECTORIZE) return;
  try {
    const allHash = await wikiHash();
    if (syncedHash === allHash) return;
    if ((await env.DAILY.get("rag:all")) === allHash) {
      syncedHash = allHash;
      return;
    }
    if (await env.DAILY.get("rag:lock")) return; // 다른 요청이 이미 넣는 중
    await env.DAILY.put("rag:lock", "1", { expirationTtl: 120 });
    try {
      for (const b of WIKI_BATCHES) {
        const key = `rag:batch:${b.name}`;
        const h = await sha256(VERSION + JSON.stringify(b.chunks));
        if ((await env.DAILY.get(key)) === h) continue;
        await loadBatch({ AI: env.AI, VECTORIZE: env.VECTORIZE }, b.name, b.chunks);
        await env.DAILY.put(key, h);
        console.log("rag_sync_batch", b.name, b.chunks.length);
      }
      await env.DAILY.put("rag:all", allHash);
      syncedHash = allHash;
    } finally {
      await env.DAILY.delete("rag:lock");
    }
  } catch (err) {
    console.error("rag_sync_error", err instanceof Error ? err.message : "unknown");
  }
}
