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
// 네 분야(임금체불·해고·산재·공무상 재해)를 고르게 봅니다. 새 자료가 들어와 같은 답을 하는 조각이 늘면 expect에 더합니다.
// 주의: 여기서 pass는 expect ID 중 하나라도 검색되는지만 보는 것입니다. 실제 답변이 정확한지(금액·기한·예외),
// 보수표 경계값·공무원 신분 구분처럼 정적 지식·지침에 담긴 내용이 답변에 맞게 나오는지는 이 점검으로 알 수 없습니다.
// 실제 답변 검증은 배포 뒤 질문→답변 대조로 따로 합니다(docs/dots-review-2026-12-26.md).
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
  { q: "산재 신청하고 결과 기다리는 동안 병원비는 제가 내요?", expect: ["jaehae-135", "jaehae-100"] },
  { q: "무릎 연골 파열인데 퇴행성이라 산재 안 된대요", expect: ["jaehae-136", "jaehae-112"] },
  { q: "월급이 밀려서 생활비가 없는데 나라에서 빌려주나요", expect: ["wage-017"] },
  { q: "산재인데 상급병실 비용도 나오나요", expect: ["jaehae-103"] },
  { q: "회사가 망했는데 대지급금 얼마까지 받아요", expect: ["wage-006", "wage-007", "wage-024"] },
  { q: "퇴사했는데 월급 두 달치를 못 받았어요 어디에 신고해요", expect: ["wage-009", "wage-010"] },
  { q: "3년 넘은 밀린 월급도 받을 수 있나요", expect: ["wage-008"] },
  { q: "3.3% 떼고 일했는데 퇴직금 받을 수 있나요", expect: ["wage-026"] },
  { q: "월급이 늦게 나왔는데 이자도 받을 수 있나요", expect: ["wage-031", "wage-095"] },
  { q: "공무원인데 공무상 요양으로 도수치료 몇 번까지 돼요", expect: ["gongmu-003"] },
  { q: "회사가 급여명세서를 안 주면 과태료 얼마예요", expect: ["wage-112"] },
  { q: "정년은 그대로인데 임금피크제로 월급을 깎는대요", expect: ["budang-005"] },
  { q: "산재로 입원했는데 아내가 간병하면 간병료 나와요", expect: ["jaehae-138"] },
  { q: "프레스에 검지 끝마디가 잘렸는데 장해 몇 급이에요", expect: ["jaehae-097"] },
  { q: "산재로 엄지발가락이 잘렸는데 장해 몇 급이고 얼마 받아요", expect: ["jaehae-110"] },
  { q: "산재 끝났는데 재발해서 다시 수술하면 휴업급여는 어느 월급 기준이에요", expect: ["jaehae-003"] },
  { q: "허리 압박골절로 나사못 고정 수술했는데 장해등급 어떻게 돼요", expect: ["jaehae-094", "jaehae-095"] },
  { q: "아이가 입원해서 일주일만 육아휴직 쓰고 싶어요", expect: ["budang-010"] },
  { q: "산재 요양 중에 하루 4시간만 일하면 휴업급여 어떻게 돼요", expect: ["jaehae-132"] },
  { q: "소음성 난청 청력검사를 다시 받으래요", expect: ["jaehae-127"] },
  { q: "대지급금 신청 기간이 정해져 있나요", expect: ["wage-045", "wage-007"] },
  { q: "괴롭힘 신고하면 회사가 뭘 해야 하나요", expect: ["goerop-001", "goerop-002"] },
  { q: "문자로 해고 통보 받았는데 효력 있나요", expect: ["budang-001"] },
  { q: "부당해고 구제신청 언제까지 해야 돼요", expect: ["budang-002", "budang-038"] },
  { q: "입사 4개월인데 당장 나가래요 해고예고수당 받나요", expect: ["budang-014"] },
  { q: "계약직인데 재계약을 안 해준대요", expect: ["budang-007", "budang-040", "budang-041"] },
  { q: "사직서 냈는데 취소하고 싶어요", expect: ["budang-026"] },
  { q: "일 못한다고 해고당했어요", expect: ["budang-020", "budang-042", "budang-043"] },
  { q: "공무원이 다치면 산재예요 공상이에요", expect: ["gongmu-001"] },
  { q: "공무원 장해등급은 어떻게 정해요", expect: ["gongmu-004", "gongmu-027", "gongmu-028"] },
  { q: "공무상 요양 불승인 났는데 어떻게 불복해요", expect: ["gongmu-005"] },
  { q: "공무원 심사청구 180일 지나면 못 하나요", expect: ["gongmu-005"] },
  { q: "소방관인데 허리디스크 공상 되나요", expect: ["gongmu-007", "gongmu-014", "gongmu-022"] },
  { q: "경찰관이 우울증 걸리면 공상 인정돼요", expect: ["gongmu-012", "gongmu-020"] },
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
  return {
    ok: failed.length === 0,
    checked: results.length,
    failed,
    note: "expect ID 중 하나라도 검색되는지만 보는 점검입니다. 실제 답변의 정확성(금액·기한·예외, 보수표, 신분 구분)은 별도 검증이 필요합니다.",
    results,
  };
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
