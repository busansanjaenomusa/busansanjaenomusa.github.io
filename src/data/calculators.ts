// href: 이 저장소 안의 페이지는 '/'로 시작, 다른 저장소(-Repository, shift)나 Netlify는 전체 주소.
const MAIN = 'https://busansanjaenomusa.github.io';

export type Tool = { title: string; href: string; desc: string; external?: boolean };
export type ToolGroup = { name: string; id: string; items: Tool[] };

export const TOOL_GROUPS: ToolGroup[] = [
  {
    name: '산재·공무원',
    id: 'sanjae',
    items: [
      { title: '산재 보상금 계산기', href: 'https://busansanjaenomusa-01.netlify.app/', external: true, desc: '휴업급여와 장해급여 예상액을 계산합니다. 건설 일용직 통상근로계수(0.73)도 자동으로 반영됩니다.' },
      { title: '공무원 장해급여 계산기', href: 'https://busansanjaenomusa-gongmuwon.netlify.app/', external: true, desc: '등급별 장해연금·장해일시금 예상액을 계산하고, 공단 결정 금액을 검산합니다.' },
      { title: '공무원 연금·유족승계 시뮬레이터', href: `${MAIN}/-Repository/gongmuwon-pension-simulator.html`, desc: '퇴직 예정 공무원의 퇴직연금, 공무상 장해연금, 공제일시금, 이혼 분할연금, 사후 배우자 유족연금을 2027년 기준(2026년 선택 가능)으로 한 번에 추정합니다.' },
      { title: '산재 유족급여·장례비 계산기', href: `${MAIN}/-Repository/yujok-jangrye-calculator.html`, desc: '업무상 사망 때 유족보상연금·일시금과 장례비 예상액을 사망일에 맞춰 2027년·2026년 기준으로 계산합니다. 유족마다 연금 자격도 확인합니다.' },
    ],
  },
  {
    name: '임금·근로',
    id: 'wage',
    items: [
      { title: '알바 급여 계산기', href: 'https://busansanjaenomusa-juhyu.netlify.app/', external: true, desc: '주휴수당, 연장·야간·휴일수당까지 한 번에 계산합니다.' },
      { title: '교대근무 월급계산기', href: `${MAIN}/shift/`, desc: '4조 2교대, 3조 2교대 등 근무표대로 야간·연장·휴일수당을 계산하고 급여명세서와 비교합니다.' },
      { title: '포괄임금 월급 진단 계산기', href: `${MAIN}/-Repository/inclusive-wage-calculator.html`, desc: '연장수당이 포함된 월급을 시급으로 바꿔 최저임금 미달과 더 받을 금액을 확인합니다.' },
      { title: '연차수당 계산기', href: 'https://stellular-souffle-9feffc.netlify.app/', external: true, desc: '입사일 기준과 회계연도 기준을 비교해 퇴사할 때 받을 연차수당을 계산합니다.' },
      { title: '연차 계산기', href: '/annual-leave/', desc: '휴직·결근 기간까지 반영해 연차가 며칠 생기는지 계산합니다. 1년 계약직, 회계연도 정산, 육아휴직 기간도 판례와 법 기준대로 반영합니다.' },
      { title: '월급 실수령액 계산기', href: `${MAIN}/-Repository/net-pay-calculator.html`, desc: '2027년·2026년 지급월을 골라 세전 월급에서 4대보험과 소득세를 근로소득 간이세액표대로 계산해 실수령액을 알려 드립니다. 일용근로자도 계산됩니다.' },
      { title: '상시근로자수 산정기', href: `${MAIN}/-Repository/sangsi-worker-calculator.html`, desc: '우리 사업장이 5인 이상인지 근무표로 계산합니다. 주휴일·교대 비번·결근·휴직을 시행령과 대법원 판결 기준대로 반영하고, 해석이 갈리는 부분은 세 가지로 비교해 보여 드립니다.' },
      { title: '건설일용직 퇴직금 계산기', href: '/construction-daily-severance.html', desc: '일용근로내역을 날짜별로 넣으면 계속근로가 끊겼는지 따지고, 퇴직 전 3개월 평균임금으로 퇴직금을 계산합니다. 현장을 옮긴 기간과 1.5공까지 반영합니다.' },
    ],
  },
  {
    name: '보험·휴가',
    id: 'insurance',
    items: [
      { title: '지역가입자 건강보험료 계산기', href: `${MAIN}/-Repository/jiyeok/`, desc: '2027년·2026년 중 골라 소득과 재산으로 지역가입자 월 건강보험료와 장기요양보험료를 계산합니다. 휴대폰에 설치해서 쓸 수 있습니다.' },
      { title: '모성보호 플래너', href: `${MAIN}/-Repository/parental.html`, desc: '출산예정일만 넣으면 출산전후휴가·육아휴직 일정과 신청 기한, 예상 고용보험 급여를 한 번에 계산합니다.' },
    ],
  },
  {
    name: '서식',
    id: 'forms',
    items: [
      { title: '사유별 사직서 양식 8종', href: '/resign-forms/', desc: '권고사직, 개인 사정, 이사, 가족 간병, 계약 만료, 질병, 임금 체불, 육아. 실업급여에 맞게 사유를 적는 한글(HWP) 사직서를 무료로 받으세요.' },
      { title: '고용형태별 근로계약서 양식 27종', href: '/contract-forms/', desc: '정규직·연봉·시급·일당·계약직·수습·알바·일용·외국인·경비·미화·병동·프리랜서·임원까지. 2026년 법령 기준으로 검토한 한글 근로계약서를 무료로 받으세요.' },
    ],
  },
];

// 첫 화면에 먼저 보여 줄 계산기 (임금체불 2, 해고 1, 산재 1, 공무상재해 1, 연차 1)
export const FEATURED = ['월급 실수령액 계산기', '건설일용직 퇴직금 계산기', '상시근로자수 산정기', '산재 보상금 계산기', '공무원 장해급여 계산기', '연차 계산기'];

export const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.items);

// 글 카테고리별 하단에 자동 노출할 관련 무료 계산기·서식 (2열 그리드 맞춤)
const CATEGORY_TOOL_TITLES: Record<string, string[]> = {
  '산재·직업병': ['산재 보상금 계산기', '산재 유족급여·장례비 계산기'],
  '공무상 재해': ['공무원 장해급여 계산기', '공무원 연금·유족승계 시뮬레이터'],
  '임금체불·퇴직금': ['포괄임금 월급 진단 계산기', '건설일용직 퇴직금 계산기', '월급 실수령액 계산기', '교대근무 월급계산기'],
  '부당해고·괴롭힘': ['상시근로자수 산정기', '사유별 사직서 양식 8종'],
  '4대보험·연차휴가': ['연차 계산기', '연차수당 계산기', '모성보호 플래너', '지역가입자 건강보험료 계산기'],
  '사업주 실무': ['고용형태별 근로계약서 양식 27종', '상시근로자수 산정기'],
  '상담 사례': ['산재 보상금 계산기', '연차 계산기'],
};

export function toolsForCategory(category: string): Tool[] {
  const titles = CATEGORY_TOOL_TITLES[category] ?? ['산재 보상금 계산기', '월급 실수령액 계산기'];
  return titles
    .map((title) => ALL_TOOLS.find((t) => t.title === title))
    .filter((t): t is Tool => Boolean(t));
}
