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

// 안내 문구를 지운 뒤 남는 답이 비었거나 '네' 같은 맞장구뿐일 때 대신 보내는 문장입니다.
// 연락처를 물은 방문자에게는 직접 답이 되고, 다른 질문이었어도 상담 길을 알려 주는 안전한 답이 됩니다.
export const COUNSEL_FALLBACK =
  "노무사 상담은 전화 051-832-7227이나 이 대화창 아래 '노무사에게 상담 신청 남기기' 버튼으로 신청하실 수 있습니다.";

// 맞장구만 남은 경우('네', '예.', '알겠습니다!' 등)는 혼자 답이 되지 않으므로 빈 답으로 봅니다.
const FILLER_ONLY = /^(네|예|넵|넹|응|알겠습니다|좋습니다|그럼요|물론입니다|물론이죠|감사합니다)[\s.,!~…]*$/;

// 5의 배수가 아닌 차례의 답에서는 정해진 안내 문구를 길이나 질문과 상관없이 늘 지웁니다(2027-01-01 닷츠 19:56 검수).
// 질문 낱말이나 답 길이로 목적을 짐작하지 않습니다. 연락처를 묻는 답은 지침 5항대로 모델이 자기 말로 씁니다.
// 지운 뒤 답이 비거나 맞장구뿐이면 COUNSEL_FALLBACK을 보냅니다. 5의 배수 차례에는 index.ts가 안내 문구를 붙입니다.
export function replyWithoutFooter(text: string): string {
  const stripped = stripCounselFooter(text).trim();
  // 지울 안내 문구가 처음부터 없었으면('감사합니다.' 같은 답도) 원래 답을 그대로 둡니다(2027-01-01 닷츠 20:48 검수).
  if (stripped === text.trim()) return text.trim();
  if (!stripped || FILLER_ONLY.test(stripped)) return COUNSEL_FALLBACK;
  return stripped;
}
