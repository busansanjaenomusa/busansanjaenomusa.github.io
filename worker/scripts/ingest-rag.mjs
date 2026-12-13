#!/usr/bin/env node
// 위키 조각(JSON)을 Workers AI로 임베딩해서 Cloudflare Vectorize에 넣는 스크립트입니다.
//
// 준비(한 번만)
//   1) 인덱스 만들기
//      npx wrangler vectorize create busansanjae-wiki --dimensions=1024 --metric=cosine
//   2) API 토큰 만들기 (Cloudflare 대시보드 > My Profile > API Tokens)
//      권한: Account > Workers AI > Read, Account > Vectorize > Edit
//   3) 환경변수 넣기 (쉘에서만, 파일에 저장하지 않습니다)
//      export CLOUDFLARE_ACCOUNT_ID=...      # 대시보드 오른쪽 Account ID
//      export CLOUDFLARE_API_TOKEN=...       # 2)에서 만든 토큰
//
// 실행
//   node scripts/ingest-rag.mjs                 # data/rag-batch-001.json 적재
//   node scripts/ingest-rag.mjs --dry-run       # 임베딩만 확인하고 업로드는 안 함
//   node scripts/ingest-rag.mjs --file data/rag-batch-002.json --index busansanjae-wiki
//
// 같은 id는 덮어쓰기(upsert)되므로 다시 돌려도 중복이 쌓이지 않습니다.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const EMBED_MODEL = "@cf/baai/bge-m3";
const DIMENSIONS = 1024;
const EMBED_BATCH = 8; // 한 번에 임베딩할 조각 수
const UPSERT_BATCH = 100; // 한 번에 올릴 벡터 수(Vectorize 상한 1,000)
const RETRIES = 3;

const here = path.dirname(fileURLToPath(import.meta.url));
const workerDir = path.resolve(here, "..");

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const value = process.argv[i + 1];
  return value && !value.startsWith("--") ? value : true;
}

const fileArg = arg("file", "data/rag-batch-001.json");
const indexPath = arg("index", "busansanjae-wiki");
const dryRun = process.argv.includes("--dry-run");
const dataFile = path.isAbsolute(fileArg) ? fileArg : path.resolve(workerDir, fileArg);

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;

function requireEnv() {
  const missing = [];
  if (!ACCOUNT_ID) missing.push("CLOUDFLARE_ACCOUNT_ID");
  if (!API_TOKEN) missing.push("CLOUDFLARE_API_TOKEN");
  if (missing.length) {
    console.error(`환경변수가 없습니다: ${missing.join(", ")}`);
    console.error("README.md의 '위키 검색(RAG) 적재' 항목을 보고 설정한 뒤 다시 실행해 주세요.");
    process.exit(1);
  }
}

/** 조각 하나를 임베딩·검색에 쓰는 한 덩어리 글자로 만듭니다. */
function chunkText(chunk) {
  const lines = [];
  if (chunk.topic) lines.push(chunk.topic);
  if (chunk.question) lines.push(`질문: ${chunk.question}`);
  if (chunk.conclusion) lines.push(`핵심 결론: ${chunk.conclusion}`);
  if (Array.isArray(chunk.legal_basis) && chunk.legal_basis.length) {
    lines.push(`법적 근거: ${chunk.legal_basis.join(" / ")}`);
  }
  if (chunk.caution) lines.push(`주의: ${chunk.caution}`);
  return lines.join("\n");
}

/** Vectorize 메타데이터는 문자열·숫자·불리언만 담을 수 있어 문자열로 눕힙니다. */
function chunkMetadata(chunk, batch) {
  return {
    batch,
    id: chunk.id,
    category: chunk.category ?? "",
    topic: chunk.topic ?? "",
    question: chunk.question ?? "",
    conclusion: chunk.conclusion ?? "",
    legal_basis: Array.isArray(chunk.legal_basis) ? chunk.legal_basis.join(" / ") : "",
    caution: chunk.caution ?? "",
    source_doc: chunk.source?.doc ?? "",
    source_path: chunk.source?.wiki_path ?? "",
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function callApi(url, init, label) {
  let lastError;
  for (let attempt = 1; attempt <= RETRIES; attempt += 1) {
    try {
      const res = await fetch(url, init);
      const body = await res.text();
      if (!res.ok) {
        throw new Error(`${label} HTTP ${res.status}: ${body.slice(0, 300)}`);
      }
      if (!body) return {};
      try {
        return JSON.parse(body);
      } catch {
        return { raw: body };
      }
    } catch (err) {
      lastError = err;
      if (attempt < RETRIES) {
        console.warn(`  ${label} 실패(${attempt}/${RETRIES}) — ${err.message}. 잠시 뒤 다시 시도합니다.`);
        await sleep(1000 * attempt);
      }
    }
  }
  throw lastError;
}

async function embed(texts) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/ai/run/${EMBED_MODEL}`;
  const payload = await callApi(
    url,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: texts }),
    },
    "embedding",
  );
  const vectors = payload?.result?.data;
  if (!Array.isArray(vectors) || vectors.length !== texts.length) {
    throw new Error(`임베딩 응답 형식이 예상과 다릅니다: ${JSON.stringify(payload).slice(0, 300)}`);
  }
  for (const vector of vectors) {
    if (!Array.isArray(vector) || vector.length !== DIMENSIONS) {
      throw new Error(`임베딩 차원이 ${DIMENSIONS}이 아닙니다(${vector?.length}). 인덱스 설정을 확인해 주세요.`);
    }
  }
  return vectors;
}

async function upsert(records) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/vectorize/v2/indexes/${indexPath}/upsert`;
  const ndjson = records.map((r) => JSON.stringify(r)).join("\n");
  return callApi(
    url,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${API_TOKEN}`, "Content-Type": "application/x-ndjson" },
      body: ndjson,
    },
    "upsert",
  );
}

async function main() {
  requireEnv();
  const raw = await readFile(dataFile, "utf8");
  const chunks = JSON.parse(raw);
  if (!Array.isArray(chunks) || chunks.length === 0) {
    throw new Error("JSON 파일이 조각 배열이 아닙니다.");
  }
  const batch = path.basename(dataFile, ".json");
  const ids = new Set();
  for (const chunk of chunks) {
    if (!chunk.id || typeof chunk.id !== "string") throw new Error("id가 없는 조각이 있습니다.");
    if (ids.has(chunk.id)) throw new Error(`id가 겹칩니다: ${chunk.id}`);
    ids.add(chunk.id);
    if (!chunkText(chunk).trim()) throw new Error(`내용이 비어 있습니다: ${chunk.id}`);
  }

  console.log(`파일: ${path.relative(process.cwd(), dataFile)}`);
  console.log(`조각: ${chunks.length}건 / 인덱스: ${indexPath} / 모델: ${EMBED_MODEL} (${DIMENSIONS}차원)`);
  if (dryRun) console.log("(--dry-run: 임베딩 확인만 하고 업로드는 하지 않습니다)");

  const records = [];
  for (let i = 0; i < chunks.length; i += EMBED_BATCH) {
    const slice = chunks.slice(i, i + EMBED_BATCH);
    const texts = slice.map(chunkText);
    const vectors = await embed(texts);
    slice.forEach((chunk, k) => {
      records.push({ id: chunk.id, values: vectors[k], metadata: chunkMetadata(chunk, batch) });
    });
    console.log(`  임베딩 ${Math.min(i + EMBED_BATCH, chunks.length)}/${chunks.length}`);
  }

  if (dryRun) {
    console.log(`임베딩 완료: ${records.length}건. (업로드 생략)`);
    console.log(`업로드할 첫 조각 id: ${records[0]?.id}`);
    return;
  }

  for (let i = 0; i < records.length; i += UPSERT_BATCH) {
    const slice = records.slice(i, i + UPSERT_BATCH);
    await upsert(slice);
    console.log(`  업로드 ${Math.min(i + UPSERT_BATCH, records.length)}/${records.length}`);
  }
  console.log("완료. `npx wrangler deploy`로 워커를 배포하면 검색이 켜집니다.");
}

main().catch((err) => {
  console.error("실패:", err.message);
  process.exit(1);
});
