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

// 방문자가 이 사무소의 연락처나 상담 신청 방법을 직접 물었는지 봅니다(지침 5항의 예외).
// '전화로 해고했어요'처럼 연락 수단이 사건 내용으로 나오는 질문, 회사·공단 같은 다른 곳의 연락처를 묻는 질문은 빼도록 좁혔습니다.
const CONTACT_ITEM = /연락처|전화\s*번호|전화\s*(좀|를|는)?\s*(알려|뭐|몇)|이메일|메일\s*주소|사무(실|소)\s*(주소|위치)|오시는\s*길/;
const ASK_FORM = /알려|뭐|무엇|어디|어떻게|있나요|있어요|있을까|주세요|줘|궁금|몇|\?/;
// 이 사무소를 가리키는 말입니다. '상담'은 '공단 상담 신청'처럼 다른 기관에도 쓰여 여기 넣지 않습니다.
const OFFICE_WORD = /노무사|노무법인|사무소|여기|이곳/;
// 다른 기관·사람을 가리키는 말입니다. 이 사무소를 가리키는 말 없이 이런 말이 있으면 그 기관의 연락 방법을 묻는 것으로 봅니다.
const OTHER_PARTY =
  /회사|사장|사업주|대표|상사|팀장|공단|노동부|고용노동부|고용센터|노동청|노동위|근로감독|병원|경찰|법원|검찰|구청|시청|군청|주민센터|국민연금|건강보험|보험사|학교|어린이집/;
const CONSULT_REQUEST =
  /(상담|예약|방문|출장)\s*(을|를|은|는)?\s*(신청|예약|하려면|받으려면|받고\s*싶|하고\s*싶|가능|어떻게|방법|할\s*수)|(어떻게|어디로|어디에)\s*(연락|상담|신청|예약|문의)|(연락|문의)\s*(을|를)?\s*(하려면|드리려면|방법|어떻게|할\s*수|드리고\s*싶)/;

// '회사에서 다쳤는데 상담 예약하려면?'처럼 회사·공단이 사건 내용으로만 나오고 상담을 청하는 질문은 이 사무소에 묻는 것으로 봅니다.
// '공단 상담 신청', '고용센터 방문 예약'처럼 기관 이름이 상담·예약에 바로 붙으면 그 기관에 묻는 것으로 봅니다.
const CONSULT_SEEK =
  /(상담|예약)\s*(을|를|은|는)?\s*(신청|예약|하려면|받으려면|받고\s*싶|하고\s*싶|가능|어떻게|방법|할\s*수|받을\s*수)|(어떻게|어디로|어디에|어디서)\s*(상담|예약)/;
const OTHER_PARTY_CONSULT = new RegExp(
  `(${OTHER_PARTY.source})(에서|에|의|이랑|과|와)?\\s*(전화|방문|대면|온라인)?\\s*(상담|예약)`,
);

export function isContactQuestion(question: string): boolean {
  if (OTHER_PARTY.test(question) && !OFFICE_WORD.test(question)) {
    return CONSULT_SEEK.test(question) && !OTHER_PARTY_CONSULT.test(question);
  }
  if (CONSULT_REQUEST.test(question)) return true;
  return CONTACT_ITEM.test(question) && ASK_FORM.test(question);
}

// 5의 배수가 아닌 차례의 답에서 정해진 안내 문구를 지웁니다.
// 방문자가 이 사무소의 연락 방법을 직접 물었으면 안내 문구가 곧 답이므로 본문과 함께 그대로 둡니다('네' + 안내 → '네'만 남는 일 방지).
// 그 밖에는 안내 문구를 지우고, 지운 뒤 아무것도 남지 않으면 짧은 답변 불가 안내(COUNSEL_HINT)로 바꿉니다.
export function replyWithoutFooter(text: string, lastUserText = ""): string {
  if (isContactQuestion(lastUserText)) return text.trim();
  return stripCounselFooter(text) || COUNSEL_HINT;
}
