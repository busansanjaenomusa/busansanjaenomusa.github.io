// 질문 5번째·10번째·15번째…(5의 배수)에만 답변 끝에 붙이는 상담 안내입니다.
export const COUNSEL_EVERY = 5;
export const COUNSEL_FOOTER =
  "노무사의 답변이 필요하시면 아래 '노무사에게 상담 신청 남기기' 버튼으로 간단한 상황과 연락처를 남겨 주세요. 노무사에게 바로 전달되어 연락드립니다. 급하시면 전화 051-832-7227로 연락해 주세요.";
export const COUNSEL_HINT =
  "이 질문은 제가 답하기 어렵습니다. 상담 신청(/counsel/)이나 전화 051-832-7227로 문의해 주세요.";

// 앞 답변에 붙은 상담 안내를 그대로 모델에 다시 보내면 모델이 다음 답에도 따라 씁니다(2027-01-01 점검: 5의 배수가 아닌 답 13개에 붙음).
// 그래서 모델에 보내는 대화 기록과, 5의 배수가 아닌 차례의 답에서는 이 문구를 지웁니다.
export function stripCounselFooter(text: string): string {
  return text.split(COUNSEL_FOOTER).join("").replace(/\s+$/, "");
}
