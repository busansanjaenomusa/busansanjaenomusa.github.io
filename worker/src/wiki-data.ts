// 챗봇 위키 검색(RAG)에 쓰는 조각 파일 목록입니다.
// 새 묶음(data/rag-batch-002.json 등)을 추가하면 아래에 import 한 줄과 목록 한 줄을 더하세요.
// 배포 뒤 첫 질문이 들어올 때 Worker가 바뀐 묶음만 스스로 임베딩해 Vectorize에 넣습니다(wiki-loader.ts).
import batch001 from "../data/rag-batch-001.json";
import batch002 from "../data/rag-batch-002.json";
import batch003 from "../data/rag-batch-003.json";
import batch004 from "../data/rag-batch-004.json";
import batch005 from "../data/rag-batch-005.json";
import batch006 from "../data/rag-batch-006.json";
import batch007 from "../data/rag-batch-007.json";
import batch008 from "../data/rag-batch-008.json";
import batch009 from "../data/rag-batch-009.json";
import batch010 from "../data/rag-batch-010.json";
import batch011 from "../data/rag-batch-011.json";
import batch012 from "../data/rag-batch-012.json";
import batch013 from "../data/rag-batch-013.json";
import batch014 from "../data/rag-batch-014.json";
import batch015 from "../data/rag-batch-015.json";
import batch016 from "../data/rag-batch-016.json";
import batch017 from "../data/rag-batch-017.json";
import batch018 from "../data/rag-batch-018.json";
import batch021 from "../data/rag-batch-021.json";

export type WikiChunk = {
  id: string;
  category?: string;
  topic?: string;
  question?: string;
  conclusion?: string;
  legal_basis?: string[];
  caution?: string;
  source?: { doc?: string };
};

export const WIKI_BATCHES: { name: string; chunks: WikiChunk[] }[] = [
  { name: "rag-batch-001", chunks: batch001 as WikiChunk[] },
  { name: "rag-batch-002", chunks: batch002 as WikiChunk[] },
  { name: "rag-batch-003", chunks: batch003 as WikiChunk[] },
  { name: "rag-batch-004", chunks: batch004 as WikiChunk[] },
  { name: "rag-batch-005", chunks: batch005 as WikiChunk[] },
  { name: "rag-batch-006", chunks: batch006 as WikiChunk[] },
  { name: "rag-batch-007", chunks: batch007 as WikiChunk[] },
  { name: "rag-batch-008", chunks: batch008 as WikiChunk[] },
  { name: "rag-batch-009", chunks: batch009 as WikiChunk[] },
  { name: "rag-batch-010", chunks: batch010 as WikiChunk[] },
  { name: "rag-batch-011", chunks: batch011 as WikiChunk[] },
  { name: "rag-batch-012", chunks: batch012 as WikiChunk[] },
  { name: "rag-batch-013", chunks: batch013 as WikiChunk[] },
  { name: "rag-batch-014", chunks: batch014 as WikiChunk[] },
  { name: "rag-batch-015", chunks: batch015 as WikiChunk[] },
  { name: "rag-batch-016", chunks: batch016 as WikiChunk[] },
  { name: "rag-batch-017", chunks: batch017 as WikiChunk[] },
  { name: "rag-batch-018", chunks: batch018 as WikiChunk[] },
  { name: "rag-batch-021", chunks: batch021 as WikiChunk[] },
];
