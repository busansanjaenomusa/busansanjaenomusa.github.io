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
- 질문 한 번 800자, 대화 한 번에 12번 주고받기까지만 받습니다.
- 대화 내용은 저장하거나 기록하지 않습니다(오류 종류만 남김).
- 지침은 src/prompt.ts 에 있습니다.
- 안전 판단으로 답이 거절되면 같은 요청을 다른 Claude 모델이 이어받는
  서버측 대체 기능(fallbacks: "default")을 켜 두었습니다.
