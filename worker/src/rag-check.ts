// 위키 조각이 Vectorize에 실제로 들어 있고 검색되는지 확인하는 읽기 전용 점검입니다.
// 공개 저장소에 있는 조각의 id와 점수만 돌려주고, 방문자 상담 내용은 다루지 않습니다.
// 임의의 질문은 받지 않으며, 결과를 KV에 저장해 두어 여러 번 불러도 검색 비용이 늘지 않습니다.
import { EMBED_MODEL, MIN_SCORE, TOP_K } from "./rag";
import { WIKI_BATCHES } from "./wiki-data";
import { chunkMetadata, syncWiki, wikiHash } from "./wiki-loader";

type CheckEnv = { AI?: Ai; VECTORIZE?: VectorizeIndex; DAILY: KVNamespace };
type CheckResult = { status: number; body: Record<string, unknown> };

const PAGE_SIZE = 20; // getByIds가 한 번에 받는 id 수에 맞춥니다.
const KEEP_OK = 30 * 24 * 3600;
const KEEP_PROBLEM = 60;

// 방문자가 실제로 쓸 법한 말투의 질문과, 그때 검색되어야 하는 조각(하나라도 나오면 통과)입니다.
const PROBES: { q: string; expect: string[] }[] = [
  { q: "출퇴근 산재 지침 알려줘", expect: ["jaehae-116", "jaehae-047"] },
  { q: "출근하다가 빙판길에 넘어졌는데 산재 되나요", expect: ["jaehae-047", "jaehae-117"] },
  { q: "오토바이 타고 퇴근하다 사고났어요", expect: ["jaehae-117", "jaehae-047"] },
  { q: "택배 일 하는데 집에서 터미널로 가다가 사고났어요", expect: ["jaehae-125", "jaehae-123"] },
  { q: "택배회사와 위탁계약한 택배기사인데 제가 따로 산재보험 가입을 안 했어요. 출근길 사고도 되나요", expect: ["jaehae-125"] },
  { q: "허리 수술 안 했는데 척추분절 불안정증이면 장해등급 나오나요", expect: ["jaehae-124"] },
  { q: "반성문 식으로 시말서 쓰라는데 안 썼다고 징계한대요", expect: ["budang-044"] },
  { q: "노동위원회 위원이 회사랑 아는 사이 같은데 바꿔달라고 할 수 있나요", expect: ["budang-045"] },
  { q: "부당해고 심문회의에 증인을 부르고 싶은데 언제까지 신청해야 하나요", expect: ["budang-038"] },
  { q: "조기재취업수당 언제 얼마나 받아요", expect: ["silup-034"] },
  { q: "회사가 문 닫았는데 밀린 월급 나라에서 얼마까지 줘요", expect: ["wage-107"] },
  { q: "아파트 계단에서 굴렀는데 출근길이었어요", expect: ["jaehae-048", "jaehae-118"] },
  { q: "주말에 본가 갔다가 금요일 퇴근길에 사고", expect: ["jaehae-118"] },
  { q: "퇴근하고 마트 들렀다가 집에 가는 길에 다쳤어요", expect: ["jaehae-121", "jaehae-049"] },
  { q: "애 어린이집 데려다주고 출근하다 교통사고", expect: ["jaehae-122"] },
  { q: "집에서 바로 거래처 가다가 다쳤어요", expect: ["jaehae-120"] },
  { q: "회사 통근버스 사고도 산재예요?", expect: ["jaehae-123", "jaehae-047"] },
  { q: "술 마시고 운전해서 출근하다 사고나면 산재 안되나요", expect: ["jaehae-050", "jaehae-083"] },
  { q: "과로로 뇌출혈 왔는데 몇 시간 일해야 산재 인정돼요", expect: ["jaehae-058", "jaehae-060"] },
  { q: "근골격계 추정의 원칙이 뭐예요", expect: ["jaehae-072", "jaehae-073", "jaehae-038"] },
  { q: "일용직인데 근무기간 며칠을 1년으로 쳐주나요", expect: ["jaehae-073"] },
  { q: "직장 괴롭힘으로 우울증 왔는데 산재 되나요", expect: ["goerop-010", "goerop-011"] },
  { q: "일하다 기절해서 머리 다쳤는데 원래 병 때문이래요", expect: ["jaehae-089"] },
  { q: "산재 특별진찰 기간 치료비는 누가 내요", expect: ["jaehae-100"] },
  { q: "산재인데 상급병실 비용도 나오나요", expect: ["jaehae-103"] },
  { q: "회사가 망했는데 대지급금 얼마까지 받아요", expect: ["wage-006", "wage-007"] },
  { q: "괴롭힘 신고하면 회사가 뭘 해야 하나요", expect: ["goerop-001", "goerop-002"] },
  { q: "문자로 해고 통보 받았는데 효력 있나요", expect: ["budang-001"] },
];

const ALL = WIKI_BATCHES.flatMap((b) => b.chunks.map((chunk) => ({ chunk, batch: b.name })));
const PAGES = Math.ceil(ALL.length / PAGE_SIZE);

async function search(env: Required<Pick<CheckEnv, "AI" | "VECTORIZE">>, texts: string[]) {
  const out = (await env.AI.run(EMBED_MODEL, { text: texts })) as { data?: number[][] };
  const vectors = out?.data ?? [];
  if (vectors.length !== texts.length) throw new Error("embed_shape");
  const results = await Promise.all(vectors.map((v) => env.VECTORIZE.query(v, { topK: TOP_K })));
  return results.map((r) => r.matches.filter((m) => m.score >= MIN_SCORE));
}

const round = (n: number) => Math.round(n * 1000) / 1000;

async function checkChunks(env: Required<Pick<CheckEnv, "AI" | "VECTORIZE">>, page: number) {
  const rows = ALL.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const stored = new Map((await env.VECTORIZE.getByIds(rows.map((r) => r.chunk.id))).map((v) => [v.id, v]));
  const missing: string[] = [];
  const stale: string[] = [];
  for (const { chunk, batch } of rows) {
    const saved = stored.get(chunk.id);
    if (!saved) {
      missing.push(chunk.id);
      continue;
    }
    const metadata = (saved.metadata ?? {}) as Record<string, unknown>;
    // 빈 값은 저장소가 지울 수 있어 없음과 빈 문자열을 같게 봅니다.
    if (Object.entries(chunkMetadata(chunk, batch)).some(([k, v]) => (metadata[k] ?? "") !== v)) stale.push(chunk.id);
  }
  const found = await search(env, rows.map((r) => r.chunk.question || r.chunk.topic || r.chunk.id));
  const search_results = rows.map(({ chunk }, i) => {
    const at = found[i].findIndex((m) => m.id === chunk.id);
    return { id: chunk.id, rank: at < 0 ? null : at + 1, score: at < 0 ? null : round(found[i][at].score) };
  });
  const not_found = search_results.filter((r) => r.rank === null).map((r) => r.id);
  const ok = missing.length + stale.length + not_found.length === 0;
  return { ok, checked: rows.length, missing, stale, not_found, search_results };
}

async function checkProbes(env: Required<Pick<CheckEnv, "AI" | "VECTORIZE">>) {
  const found = await search(env, PROBES.map((p) => p.q));
  const results = PROBES.map((p, i) => ({
    q: p.q,
    pass: found[i].some((m) => p.expect.includes(m.id)),
    expect: p.expect,
    top: found[i].map((m) => `${m.id} ${round(m.score)}`),
  }));
  const failed = results.filter((r) => !r.pass).map((r) => r.q);
  return { ok: failed.length === 0, checked: results.length, failed, results };
}

export async function handleRagCheck(url: URL, env: CheckEnv, ctx: ExecutionContext): Promise<CheckResult> {
  const pageParam = url.searchParams.get("page") ?? "1";
  const page = pageParam === "probes" ? 0 : Number(pageParam);
  if (!Number.isInteger(page) || page < 0 || page > PAGES || (page === 0 && pageParam !== "probes")) {
    return { status: 400, body: { error: `page는 1~${PAGES} 또는 probes입니다.` } };
  }
  const base = { total: ALL.length, pages: PAGES, page: page || "probes" };
  const { AI, VECTORIZE } = env;
  if (!AI || !VECTORIZE) return { status: 503, body: { ...base, error: "검색 저장소가 연결되어 있지 않습니다." } };

  try {
    const hash = await wikiHash();
    if ((await env.DAILY.get("rag:all")) !== hash) {
      ctx.waitUntil(syncWiki(env));
      return { status: 200, body: { ...base, synced: false, note: "자료를 넣는 중입니다. 3~4분 뒤 다시 확인하세요." } };
    }
    // PROBES만 바뀐 배포에서도 옛 결과를 보여 주지 않도록 질문 목록의 지문을 키에 넣습니다.
    const cacheKey = `rag:check:${hash.slice(0, 16)}:${pageParam === "probes" ? await probesKey() : page}`;
    const cached = await env.DAILY.get(cacheKey);
    if (cached) return { status: 200, body: JSON.parse(cached) as Record<string, unknown> };

    const result = page === 0 ? await checkProbes({ AI, VECTORIZE }) : await checkChunks({ AI, VECTORIZE }, page);
    const body = { ...base, synced: true, checked_at: new Date().toISOString(), ...result };
    await env.DAILY.put(cacheKey, JSON.stringify(body), { expirationTtl: result.ok ? KEEP_OK : KEEP_PROBLEM });
    return { status: 200, body };
  } catch (err) {
    console.error("rag_check_error", err instanceof Error ? err.message : "unknown");
    return { status: 502, body: { ...base, error: "점검하지 못했습니다. 잠시 뒤 다시 시도하세요." } };
  }
}

async function probesKey(): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(PROBES)));
  return `probes-${[...new Uint8Array(buf)].slice(0, 6).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}
