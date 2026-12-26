import { categoryImage, categorySlug, type CategoryName } from './categories';

// 홈페이지의 네 축입니다. 메뉴, 첫 화면, 꼬리글, 분야별 쪽, 구조화 데이터가 모두 이 목록을 함께 씁니다.
// 순서나 문구를 바꾸려면 여기만 고치면 됩니다. (분야별 쪽 주소는 기존 분류 주소를 그대로 씁니다)
export type Area = {
  key: 'wage' | 'dismissal' | 'sanjae' | 'gongmu';
  menu: string; // 메뉴·첫 화면에 쓰는 짧은 이름
  category: CategoryName;
  href: string; // 메뉴를 누르면 가는 곳
  line: string; // 첫 화면 바로가기의 한 줄
  title: string; // 분야별 쪽의 큰 문장
  lead: string;
  does: string[];
  prepare: string[];
  ask: string; // 챗봇에 바로 보내는 대표 질문
  askLabel: string;
};

const catHref = (name: CategoryName) => `/posts/category/${categorySlug(name)}/`;

export const DISMISSAL_PAGE = '/dismissal/';
export const DISMISSAL_FORM = '/dismissal/questionnaire/';

export const AREAS: Area[] = [
  {
    key: 'wage',
    menu: '임금체불',
    category: '임금체불·퇴직금',
    href: catHref('임금체불·퇴직금'),
    line: '밀린 월급·퇴직금, 대지급금',
    title: '일한 만큼 받지 못하셨다면',
    lead: '밀린 월급과 수당, 퇴직금이 얼마인지 자료로 계산하고 노동청 진정과 대지급금 청구를 돕습니다.',
    does: ['밀린 월급·수당 노동청 진정', '퇴직금 청구와 금액 계산', '3.3% 프리랜서의 근로자성 판단'],
    prepare: ['근로계약서, 급여명세서', '통장 입금 내역', '출퇴근 기록, 업무 지시 문자'],
    ask: '월급이 밀렸을 때 어떻게 해야 하나요?',
    askLabel: '월급이 밀렸어요',
  },
  {
    key: 'dismissal',
    menu: '해고',
    category: '부당해고·괴롭힘',
    href: DISMISSAL_PAGE,
    line: '노동위원회 구제신청, 착수금 0원',
    title: '갑자기 나오지 말라는 말을 들으셨다면',
    lead: '해고가 정당한지, 구제신청을 할 수 있는 사건인지 먼저 검토하고 노동위원회 절차를 함께합니다.',
    does: ['노동위원회 부당해고 구제신청', '구두 해고, 수습·계약만료 통보 검토', '해고예고수당 확인'],
    prepare: ['해고 통보 문자·문서', '근로계약서, 급여 입금 내역', '있었던 일을 날짜순으로 적은 메모'],
    ask: '회사에서 갑자기 나오지 말라고 했어요. 부당해고 구제신청은 어떻게 하나요?',
    askLabel: '갑자기 해고됐어요',
  },
  {
    key: 'sanjae',
    menu: '산재',
    category: '산재·직업병',
    href: catHref('산재·직업병'),
    line: '업무상 사고·직업병, 장해급여',
    title: '일하다 다치거나 병을 얻으셨다면',
    lead: '산재 신청부터 휴업급여·장해급여 청구, 불승인에 대한 심사·재심사 청구까지 돕습니다.',
    does: ['업무상 사고와 직업병 산재 신청', '휴업급여·장해급여 청구와 금액 검산', '불승인, 낮은 장해등급에 대한 심사·재심사 청구'],
    prepare: ['진단서, 진료기록, 영상자료(MRI 등)', '하던 일과 일한 기간을 적은 메모', '공단에서 받은 통지서'],
    ask: '산재 신청은 어떤 순서로 하나요?',
    askLabel: '산재 신청 순서',
  },
  {
    key: 'gongmu',
    menu: '공무상재해',
    category: '공무상 재해',
    href: catHref('공무상 재해'),
    line: '공무원 장해급여, 요양 승인 상담',
    title: '공무 중 다치거나 병을 얻으셨다면',
    lead: '공무원 재해보상법에 따른 장해급여 청구와 불승인에 대한 심사청구를 돕고, 공무상 요양 승인 신청도 상담해 드립니다.',
    does: ['퇴직 공무원 장해급여 청구', '장해진단서(소견서)와 장해등급 준비', '공단 결정 금액 검산'],
    prepare: ['진단서, 진료기록, 영상자료(MRI 등)', '재해 경위와 담당 업무를 적은 메모', '공단·인사혁신처에서 받은 통지서'],
    ask: '공무원이 일하다 다치면 어디에 어떻게 신청하나요?',
    askLabel: '공무원이 다쳤을 때',
  },
];

export const areaByCategory = (name: string) => AREAS.find((a) => a.category === name);
export const areaImage = (a: Area) => categoryImage(a.category);

/* ── 부당해고 사건 보수 ─────────────────────────────────────────────
   「성공보수 약정서」 제3조와 같은 내용입니다. 약정서를 바꾸면 여기와
   worker/src/prompt.ts 의 부당해고 보수 안내를 함께 고쳐 주세요. */
export const DISMISSAL_PROMISE = ['착수금 0원.', '단, 검토 후 수임하지 않을 수 있습니다.'] as const;
export const DISMISSAL_FEES = [
  { result: '받은 돈이 800만 원 이상', fee: '받은 돈의 25%', example: '1,000만 원이면 250만 원' },
  { result: '600만 원 이상 800만 원 미만', fee: '200만 원', example: '700만 원이면 200만 원' },
  { result: '600만 원 미만', fee: '받은 돈의 3분의 1', example: '300만 원이면 100만 원' },
  { result: '돈을 받지 않고 복직', fee: '200만 원', example: '2~4회로 나누어 낼 수 있음' },
];
// 요약 문구도 위 보수표와 같은 내용이어야 합니다. '최소 200만 원'처럼 표와 어긋나는 표현을 쓰지 않습니다.
// 300만 원이면 100만 원, 599만 원이면 약 199만 6,667원(3분의 1), 600만 원·799만 원·800만 원이면 200만 원입니다.
export const DISMISSAL_FEE_SUMMARY =
  '받은 돈이 600만 원 미만이면 받은 돈의 3분의 1, 600만 원 이상 800만 원 미만이면 200만 원, 800만 원 이상이면 받은 돈의 25%입니다. 돈을 받지 않고 복직하면 200만 원입니다.';
export const DISMISSAL_FEE_ZERO = '패소했거나 금전 보상도 복직도 없으면 0원';
