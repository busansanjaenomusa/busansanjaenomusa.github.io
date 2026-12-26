# AI 상담 도우미 중계 서버 (Cloudflare Worker)

홈페이지 채팅창의 질문을 받아 Claude Sonnet 5.5에 전달하고 답을 돌려줍니다.
API 키는 이 서버에만 숨겨 두고, 홈페이지에는 드러나지 않습니다.

## 본인이 하실 일 (한 번만)
1. Anthropic 콘솔(console.anthropic.com)에 가입하고 결제 수단을 등록합니다.
   콘솔의 Limits에서 월 사용 한도를 정해 두면 비용이 그 이상 나가지 않습니다.
2. 콘솔에서 API 키를 만듭니다. 키는 채팅이나 메일로 보내지 말고 아래 4번에서 직접 넣습니다.
3. Cloudflare(dash.cloudflare.com)에 무료로 가입합니다.
4. 이 폴더에서 아래 명령을 차례로 실행합니다.
   - npm install
   - npx wrangler login
   - npx wrangler secret put ANTHROPIC_API_KEY  (물어보면 2번의 키를 붙여 넣기)
   - npx wrangler deploy
5. 배포가 끝나면 나오는 주소(https://busansanjae-chat.….workers.dev)를
   src/data/site.ts 의 chatEndpoint 에 넣으면 채팅창이 나타납니다.

## 안전장치
- 이 홈페이지(busansanjaenomusa.github.io)에서 온 요청만 받습니다.
- 질문 한 번 800자, 대화 한 번에 20번 주고받기까지만 받습니다.
- 대화 내용은 저장하거나 기록하지 않습니다(오류 종류만 남김).
- 사진(급여명세서·근로계약서)은 접속 주소마다 하루 2장까지 받습니다(`src/photo.ts`). 저장하지 않고 Anthropic으로 넘기기만 합니다.
  장수는 KV(`p:` 키)에 세고, 셀 수 없으면 사진을 받지 않습니다. 사진은 올린 질문에만 한 번 보내고, 이어지는 질문은 답변의 [읽은 내용]으로 답합니다.
- 지침은 src/prompt.ts 에 있습니다.
- 안전 판단으로 답이 거절되면 같은 요청을 다른 Claude 모델이 이어받는
  서버측 대체 기능(fallbacks: "default")을 켜 두었습니다.

---

# 위키 검색(RAG) — 옵시디언 볼트 위키를 답변 근거로 쓰기

방문자 질문을 Workers AI(`@cf/baai/bge-m3`)로 임베딩하고, Cloudflare Vectorize에서
관련 위키 조각을 찾아 시스템 지침 뒤에 참고 자료로 붙입니다.

- 정적 지식: `src/knowledge.ts` (분야별 공개 기준 요약, 지금도 그대로 동작)
- 위키 검색: `src/rag.ts` (질문 → 임베딩 → Vectorize topK 8, 유사도 0.45 미만 제외)
- 검색 자료 파일: `data/rag-batch-001.json` (1차 10건, 19개 조각) · `data/rag-batch-002.json` (2차 15건, 27개 조각) · `data/rag-batch-003.json` (3차 15건, 30개 조각) — 합계 76개 조각
- 자동 적재: `src/wiki-loader.ts` — 배포 뒤 첫 질문이 들어오면 Worker가 바뀐 묶음만 스스로
  임베딩해 Vectorize에 넣습니다. API 토큰이 필요 없습니다. 적재 기록은 KV(`rag:` 키)에 남습니다.
- 새 묶음 추가: `data/rag-batch-00N.json`을 만들고 `src/wiki-data.ts`에 import 한 줄과 목록 한 줄을
  더한 뒤 main에 반영하면 됩니다. 지문(hash)이 바뀐 묶음만 다시 임베딩하므로 기존 묶음을 또 넣지 않습니다.
  `scripts/ingest-rag.mjs`는 토큰으로 직접 넣고 싶을 때 쓰는 예비 수단입니다.
- 2차분(`rag-batch-002`)은 위키 15건을 재가공한 27개 조각, 3차분(`rag-batch-003`)은 15건을 재가공한 30개 조각이며,
  배포 후 첫 질문에서 자동 적재됩니다. 토큰으로 직접 넣으려면
  `node scripts/ingest-rag.mjs --file data/rag-batch-003.json` 을 실행합니다.

`AI`·`VECTORIZE` 바인딩이 없거나, 임베딩·검색이 실패하거나, 2.5초 안에 응답이 없으면
**조용히 빈 문자열로 폴백**합니다. 이때는 기존 `knowledge.ts` 정적 지식만으로 답합니다.
방문자에게 오류가 보이지 않습니다.

## 적재·검색 점검 (`GET /rag-check`)
배포된 조각이 Vectorize에 실제로 들어 있는지, 관련 질문에서 검색되는지 확인하는 읽기 전용 주소입니다(`src/rag-check.ts`).
AI 답변을 만들지 않으므로 하루 질문 한도를 쓰지 않습니다.
- `/rag-check?page=1` … 조각을 20개씩 나눠 확인합니다. `missing`(없음), `stale`(옛 내용), `not_found`(자기 질문으로도 상위 8개에 안 나옴)가 비어 있으면 정상입니다.
- `/rag-check?page=probes` … 코드에 적어 둔 실제 말투의 질문으로 기대한 조각이 나오는지 확인합니다. 질문은 `PROBES`에 추가합니다.
- `synced: false`이면 적재 중이니 3~4분 뒤 다시 엽니다.
- 결과는 KV에 저장해 두고 다시 보여 주므로 여러 번 열어도 비용이 늘지 않습니다. 임의의 질문은 받지 않습니다.

## 배포 순서
1. Vectorize 인덱스를 만듭니다(1024차원·코사인 유사도, 한 번만).
   ```
   npx wrangler vectorize create busansanjae-wiki --dimensions=1024 --metric=cosine
   ```
2. Cloudflare API 토큰을 만듭니다.
   대시보드 > My Profile > API Tokens > Create Token 에서
   `Account > Workers AI > Read` 와 `Account > Vectorize > Edit` 권한을 줍니다.
3. 위키 조각을 적재합니다. 토큰은 파일에 저장하지 않고 셸 환경변수로만 넣습니다.
   ```
   export CLOUDFLARE_ACCOUNT_ID=<대시보드의 Account ID>
   export CLOUDFLARE_API_TOKEN=<2번 토큰>
   node scripts/ingest-rag.mjs --dry-run     # 임베딩만 확인
   node scripts/ingest-rag.mjs               # 실제 적재(같은 id는 덮어씀)
   ```
4. 배포합니다.
   ```
   npx wrangler deploy
   ```

`wrangler.toml`의 `[ai]`(binding `AI`)와 `[[vectorize]]`(binding `VECTORIZE`,
index_name `busansanjae-wiki`)는 이미 들어 있습니다. **1번 인덱스 생성을 먼저 하세요.**
인덱스가 없는 상태에서 배포하면 wrangler가 인덱스를 찾지 못해 배포가 실패할 수 있습니다
(이 저장소에서는 인덱스 생성 전 배포를 실제로 시험하지 않았습니다).

코드는 인덱스가 없거나 검색이 실패해도 정적 지식만으로 답하도록 방어해 두었지만,
그 방어는 **배포가 성공한 뒤 런타임에서 검색이 실패하는 경우**를 위한 것입니다.

## 조각(JSON) 형식
`data/rag-batch-001.json`은 조각 객체의 배열입니다.

```json
{
  "id": "jaehae-001",
  "category": "산재·직업병",
  "topic": "퇴행성 기왕증이 있는 허리 질환의 업무관계성 판단",
  "question": "디스크가 원래 퇴행성이라고 해서 산재를 못 받는다는데, 다툴 방법이 있나요?",
  "conclusion": "핵심 결론 두세 문장",
  "legal_basis": ["산업재해보상보험법 제37조", "..."],
  "caution": "주의할 점",
  "source": { "doc": "원본 문서 제목" }
}
```

`id`는 고유해야 하고(같으면 덮어씀), 임베딩에는 `topic`·`question`·`conclusion`·
`legal_basis`·`caution`을 합친 글자가 쓰입니다. `source`는 메타데이터로만 저장됩니다.

## 넣으면 안 되는 것
이 데이터는 방문자에게 그대로 답변 근거가 됩니다. 다음은 넣지 않습니다.
- 의뢰인·사건 당사자의 실명, 사건번호, 사업장명
- 사무소 내부 메모, 수임 전략, 상담 원문
- 개인 휴대폰 번호 (사무소 대표번호 051-832-7227 외)
- 확인되지 않은 금액·기한·조문·판례번호
