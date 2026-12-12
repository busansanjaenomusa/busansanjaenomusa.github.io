export const SITE = {
  url: 'https://busansanjaenomusa.github.io',
  name: '부산산재노무사 신명석',
  shortName: '부산산재노무사',
  firm: '대신노무법인 송정',
  title: '부산산재노무사 신명석 | 산재·임금체불 상담과 무료 계산기·서식',
  description:
    '부산 공인노무사 신명석(대신노무법인 송정)의 홈페이지입니다. 산재·직업병, 공무상 재해, 임금체불·퇴직금 상담과 산재 보상금·연차·월급 실수령액 등 무료 계산기, 사직서·근로계약서 서식을 제공합니다.',
  intro:
    '부산산재노무사 신명석 공인노무사(대신노무법인 송정). 산재·직업병·공무상 재해, 임금체불·퇴직금·부당해고 상담',
  tel: '051-832-7227',
  telHref: 'tel:051-832-7227',
  email: 'daesin7227@naver.com',
  kakao: 'https://open.kakao.com/o/sDnRsbtf',
  address: '부산광역시 강서구 녹산산단232로 38-26',
  addressDetail: '부산진해경제자유구역청 304호',
  map: 'https://www.google.com/maps/search/?api=1&query=%EB%B6%80%EC%82%B0%EA%B4%91%EC%97%AD%EC%8B%9C%20%EA%B0%95%EC%84%9C%EA%B5%AC%20%EB%85%B9%EC%82%B0%EC%82%B0%EB%8B%A8232%EB%A1%9C%2038-26',
  youtube: 'https://www.youtube.com/channel/UCsyCEW2RVe-kRBz0NTYJSgQ',
  blog: 'https://blog.naver.com/mappack200',
  tistory: 'https://note95242.tistory.com/',
  tiktok: 'https://www.tiktok.com/@shinnomu7',
  counselForm: 'https://docs.google.com/forms/d/e/1FAIpQLSeNWCvBmsJE7Ca7977fDL_7joY3UBAvwyQxhinpvDDERxwnxA/viewform',
  // AI 상담 도우미 중계 주소(Cloudflare Worker). 비워 두면 도우미가 화면에 나오지 않습니다.
  chatEndpoint: 'https://busansanjae-chat.alskejdj8.workers.dev',
  naverVerification: '64c129edf52575c7992093e9ad9b9a5f94254691',
  ga4Id: 'G-RRK32S9T4X',
};

export const abs = (path: string) => (path.startsWith('http') ? path : SITE.url + path);
