// 위키 검색(RAG) 보조 모듈.
// 방문자 질문을 Workers AI(@cf/baai/bge-m3)로 임베딩하고 Vectorize에서 관련 조각을 찾아
// 시스템 지침 뒤에 붙일 참고 자료 문단을 만듭니다.
//
// 바인딩(AI/VECTORIZE)이 아직 없거나 호출이 실패하면 빈 문자열을 돌려주고,
// 호출부는 기존 knowledge.ts 정적 지식만으로 그대로 답합니다. (조용한 폴백)

export type RagBindings = {
  AI?: Ai;
  VECTORIZE?: VectorizeIndex;
};

export const EMBED_MODEL = "@cf/baai/bge-m3";
export const TOP_K = 8; // 검색할 조각 수
export const MIN_SCORE = 0.45; // 이보다 낮은 유사도는 버립니다(코사인 유사도)
const MAX_CONTEXT_CHARS = 7000; // 프롬프트에 넣는 참고 자료 전체 길이 상한
const TIMEOUT_MS = 4000; // 바인딩 응답이 늦으면 기다리지 않고 폴백

type ChunkMetadata = {
  topic?: string;
  category?: string;
  question?: string;
  conclusion?: string;
  legal_basis?: string;
  caution?: string;
  source?: string;
};

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("rag_timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

// 개인정보(질문 원문·조각 ID) 없이 건수만 남깁니다. Workers Logs에서 "rag_stats" 줄 수가 채팅 수,
// embed_inputs 합이 임베딩 입력 수, queries 합이 검색 횟수, static_only=true 건수가 정적 자료만 쓴 횟수입니다.
function logStats(embedInputs: number, queries: number, queryOk: number, queryFail: number, staticOnly: boolean, reason: string): void {
  console.log(
    "rag_stats",
    JSON.stringify({ embed_inputs: embedInputs, queries, query_ok: queryOk, query_fail: queryFail, static_only: staticOnly, reason }),
  );
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function formatChunk(metadata: ChunkMetadata): string {
  const lines: string[] = [];
  const topic = asString(metadata.topic);
  const question = asString(metadata.question);
  const conclusion = asString(metadata.conclusion);
  const legalBasis = asString(metadata.legal_basis);
  const caution = asString(metadata.caution);
  if (topic) lines.push(`#### ${topic}`);
  if (question) lines.push(`- 자주 묻는 질문: ${question}`);
  if (conclusion) lines.push(`- 핵심 결론: ${conclusion}`);
  if (legalBasis) lines.push(`- 법적 근거: ${legalBasis}`);
  if (caution) lines.push(`- 주의할 점: ${caution}`);
  return lines.join("\n");
}

/**
 * 질문에 맞는 위키 조각을 찾아 참고 자료 문단으로 만듭니다.
 * "그럼 일용직은요?" 같은 이어지는 질문도 찾을 수 있게, 바로 앞 질문을 붙인 문장으로도 한 번 더 찾습니다.
 * 실패하거나 쓸 만한 조각이 없으면 빈 문자열입니다.
 */
export async function retrieveWikiContext(question: string, env: RagBindings, previousQuestion = ""): Promise<string> {
  const text = question.replace(/\s+/g, " ").trim();
  if (!text) return "";
  const previous = previousQuestion.replace(/\s+/g, " ").trim();
  const queries = [text.slice(0, 800)];
  if (previous) queries.push(`${previous.slice(0, 400)} ${text.slice(0, 400)}`);
  const embedInputs = queries.length;
  if (!env.AI || !env.VECTORIZE) {
    logStats(0, 0, 0, 0, true, "no_binding");
    return "";
  }

  let vectors: number[][] = [];
  try {
    const embedded = await withTimeout(env.AI.run(EMBED_MODEL, { text: queries }), TIMEOUT_MS);
    vectors = ((embedded as { data?: number[][] })?.data ?? []).filter((v) => Array.isArray(v) && v.length > 0);
    if (vectors.length === 0) {
      console.error("rag_embed_empty");
      logStats(embedInputs, 0, 0, 0, true, "embed_empty");
      return "";
    }
  } catch (err) {
    console.error("rag_embed_error", err instanceof Error ? err.message : "unknown");
    logStats(embedInputs, 0, 0, 0, true, "embed_error");
    return "";
  }

  let matches: VectorizeMatch[] = [];
  let queryOk = 0;
  let queryFail = 0;
  const queryCount = vectors.length;
  try {
    const index = env.VECTORIZE;
    // 검색은 서로 독립입니다. 한쪽이 실패하거나 4초를 넘겨도 다른 쪽 성공분은 살립니다(검색마다 4초 제한).
    const settled = await Promise.allSettled(
      vectors.map((v) => withTimeout(index.query(v, { topK: TOP_K, returnMetadata: "all", returnValues: false }), TIMEOUT_MS)),
    );
    const results: VectorizeMatch[][] = [];
    for (const [i, result] of settled.entries()) {
      if (result.status === "fulfilled") {
        queryOk += 1;
        results.push(result.value?.matches ?? []);
      } else {
        queryFail += 1;
        console.error("rag_query_error", i + 1, result.reason instanceof Error ? result.reason.message : "unknown");
      }
    }
    if (queryOk === 0) {
      logStats(embedInputs, queryCount, queryOk, queryFail, true, "query_error");
      return "";
    }
    // 검색들에 모두 나온 조각은 높은 점수 하나만 남기고, 점수 순으로 TOP_K개를 고릅니다.
    const best = new Map<string, VectorizeMatch>();
    for (const m of results.flat()) {
      if (typeof m.score !== "number" || m.score < MIN_SCORE) continue;
      const kept = best.get(m.id);
      if (!kept || m.score > kept.score) best.set(m.id, m);
    }
    matches = [...best.values()].sort((a, b) => b.score - a.score).slice(0, TOP_K);
  } catch (err) {
    console.error("rag_query_error", err instanceof Error ? err.message : "unknown");
    logStats(embedInputs, queryCount, queryOk, queryFail, true, "query_error");
    return "";
  }

  if (matches.length === 0) {
    logStats(embedInputs, queryCount, queryOk, queryFail, true, "no_match");
    return "";
  }

  const parts: string[] = [];
  let used = 0;
  const seen = new Set<string>();
  for (const match of matches) {
    const metadata = (match.metadata ?? {}) as ChunkMetadata;
    const block = formatChunk(metadata);
    if (!block) continue;
    if (seen.has(block)) continue;
    seen.add(block);
    if (used + block.length > MAX_CONTEXT_CHARS) continue; // 긴 조각 하나 때문에 뒤의 짧은 조각까지 버리지 않습니다
    parts.push(block);
    used += block.length;
  }
  if (parts.length === 0) {
    logStats(embedInputs, queryCount, queryOk, queryFail, true, "no_context");
    return "";
  }
  logStats(embedInputs, queryCount, queryOk, queryFail, false, "ok");

  return [
    "## 위키 참고 자료 (사무소가 정리한 공개 기준 요약)",
    "아래는 방문자의 질문과 비슷한 자료를 검색한 것입니다. 질문에 맞는 자료가 있으면 그 핵심 결론을",
    "답의 중심에 놓고 분명하게 설명합니다. 질문과 관계없는 자료는 쓰지 않고, 자료가 있다는 말도 하지 않습니다.",
    "이 자료와 기준 자료 어디에도 없는 금액·기한·조문 번호·사건번호는 지어내지 않습니다.",
    "개별 사건의 결론을 약속하지 않습니다.",
    "",
    parts.join("\n\n"),
  ].join("\n");
}
