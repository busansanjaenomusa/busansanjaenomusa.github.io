// 질문 5번째·10번째·15번째…(5의 배수)에만 답변 끝에 붙이는 상담 안내입니다.
export const COUNSEL_EVERY = 5;
export const COUNSEL_FOOTER =
  "노무사의 답변이 필요하시면 아래 '노무사에게 상담 신청 남기기' 버튼으로 간단한 상황과 연락처를 남겨 주세요. 노무사에게 바로 전달되어 연락드립니다. 급하시면 전화 051-832-7227로 연락해 주세요.";
export const COUNSEL_HINT =
  "이 질문은 제가 답하기 어렵습니다. 상담 신청(/counsel/)이나 전화 051-832-7227로 문의해 주세요.";

// 앞 답변에 붙은 상담 안내를 그대로 모델에 다시 보내면 모델이 다음 답에도 따라 씁니다(2027-01-01 점검: 5의 배수가 아닌 답 13개에 붙음).
// 그래서 모델에 보내는 대화 기록과, 5의 배수가 아닌 차례의 답에서는 이 정해진 안내 문구만 지웁니다.
// 띄어쓰기·줄바꿈이 달라도 같은 문구로 봅니다. 전화번호를 알려 주는 다른 문장(연락처를 직접 물은 답, COUNSEL_HINT)은 지우지 않습니다.
const FOOTER_PATTERN = new RegExp(
  "\\s*" +
    COUNSEL_FOOTER.trim()
      .split(/\s+/)
      .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("\\s+"),
  "g",
);

export function stripCounselFooter(text: string): string {
  return text.replace(FOOTER_PATTERN, "").replace(/\s+$/, "");
}

// 안내 문구만 있던 앞 답변은 빈 칸으로 보낼 수 없어서, 안내 문구 대신 이 중립 문장을 기록으로 보냅니다.
export const COUNSEL_ONLY_HISTORY = "(앞 답변에서는 노무사 상담 신청 방법만 안내했습니다.)";

// 모델에 보낼 앞 답변에서 정해진 안내 문구를 지웁니다. 안내 문구만 있던 답변은 중립 문장으로 바꿉니다.
export function historyWithoutFooter(text: string): string {
  const stripped = stripCounselFooter(text);
  return stripped || COUNSEL_ONLY_HISTORY;
}

// 5의 배수가 아닌 차례의 답에서 정해진 안내 문구를 지웁니다.
// 질문이 연락처 질문인지 낱말로 가려내지 않습니다(다른 기관 이름·사건 배경과 섞여 세 번 잘못 갈렸습니다, 2027-01-01 닷츠 검수).
// 대신 답 자체를 봅니다. 안내 문구를 지우고 남는 글이 짧아 혼자 답이 되지 않으면('네' 같은 한두 마디이거나 아무것도 없으면)
// 안내 문구가 곧 답이므로 지우지 않고 그대로 둡니다. 연락처를 묻는 답은 지침 5항대로 모델이 자기 말로 씁니다.
export const MIN_STANDALONE_CHARS = 15;

export function replyWithoutFooter(text: string): string {
  const stripped = stripCounselFooter(text);
  return stripped.replace(/\s/g, "").length >= MIN_STANDALONE_CHARS ? stripped : text.trim();
}
