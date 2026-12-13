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

const EMBED_MODEL = "@cf/baai/bge-m3";
const TOP_K = 5; // 검색할 조각 수
const MIN_SCORE = 0.45; // 이보다 낮은 유사도는 버립니다(코사인 유사도)
const MAX_CONTEXT_CHARS = 4500; // 프롬프트에 넣는 참고 자료 전체 길이 상한
const TIMEOUT_MS = 2500; // 바인딩 응답이 늦으면 기다리지 않고 폴백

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
 * 실패하거나 쓸 만한 조각이 없으면 빈 문자열입니다.
 */
export async function retrieveWikiContext(question: string, env: RagBindings): Promise<string> {
  const text = question.replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (!env.AI || !env.VECTORIZE) return "";

  let vector: number[] | undefined;
  try {
    const embedded = await withTimeout(env.AI.run(EMBED_MODEL, { text: [text.slice(0, 800)] }), TIMEOUT_MS);
    const first = (embedded as { data?: number[][] })?.data?.[0];
    if (!Array.isArray(first) || first.length === 0) {
      console.error("rag_embed_empty");
      return "";
    }
    vector = first;
  } catch (err) {
    console.error("rag_embed_error", err instanceof Error ? err.message : "unknown");
    return "";
  }

  let matches: VectorizeMatch[] = [];
  try {
    const result = await withTimeout(
      env.VECTORIZE.query(vector, { topK: TOP_K, returnMetadata: "all", returnValues: false }),
      TIMEOUT_MS,
    );
    matches = (result?.matches ?? []).filter((m) => typeof m.score === "number" && m.score >= MIN_SCORE);
  } catch (err) {
    console.error("rag_query_error", err instanceof Error ? err.message : "unknown");
    return "";
  }

  if (matches.length === 0) return "";

  const parts: string[] = [];
  let used = 0;
  const seen = new Set<string>();
  for (const match of matches) {
    const metadata = (match.metadata ?? {}) as ChunkMetadata;
    const block = formatChunk(metadata);
    if (!block) continue;
    if (seen.has(block)) continue;
    seen.add(block);
    if (used + block.length > MAX_CONTEXT_CHARS) break;
    parts.push(block);
    used += block.length;
  }
  if (parts.length === 0) return "";

  return [
    "## 위키 참고 자료 (사무소가 정리한 공개 기준 요약)",
    "아래는 방문자의 질문과 관련해 검색된 자료입니다. 사실관계가 맞을 때만 근거로 쓰고,",
    "질문과 관계없는 내용은 쓰지 않습니다. 여기에 없는 금액·기한·조문 번호·사건번호는",
    "지어내지 말고 상담에서 확인해 드린다고 안내합니다. 개별 사건의 결론을 약속하지 않습니다.",
    "",
    parts.join("\n\n"),
  ].join("\n");
}
