import type { APIRoute } from 'astro';
import { SITE, abs } from '../data/site';
import { CATEGORIES } from '../data/categories';
import { TOOL_GROUPS, ALL_TOOLS } from '../data/calculators';
import { getPosts, postUrl, isoDate } from '../data/posts';
import { AREAS, DISMISSAL_FEES, DISMISSAL_FEE_ZERO } from '../data/areas';

export const GET: APIRoute = async () => {
  const posts = (await getPosts()).filter((p) => !p.data.draft);

  const toolSections = TOOL_GROUPS.map((g) => {
    const items = g.items
      .map((t) => `- [${t.title}](${abs(t.href)}): ${t.desc}`)
      .join('\n');
    return `### ${g.name}\n${items}`;
  }).join('\n\n');

  const categoryLines = CATEGORIES.map(
    (c) => `- [${c.name}](${SITE.url}/posts/category/${c.slug}/)`
  ).join('\n');

  const postLines = posts
    .map(
      (p) =>
        `- [${p.data.title}](${abs(postUrl(p))}) (${p.data.category}, ${isoDate(p.data.updated ?? p.data.date)}): ${p.data.summary}`
    )
    .join('\n');

  const feeLine = DISMISSAL_FEES.map((f) => `${f.result}: ${f.fee}`).join(', ');
  const areaLines = AREAS.map((a) => `- [${a.category} 안내](${abs(a.href)}): ${a.lead}`).join('\n');

  const body = `# ${SITE.name} (${SITE.firm})

> ${SITE.description}

- 대표 공인노무사: 신명석 (노무사 경력 20년 이상)
- 사무소: ${SITE.firm} (${SITE.address}, ${SITE.addressDetail})
- 주요 관할 지역: 부산 강서구, 부산, 김해, 창원, 울산, 경남 (전국 상담 가능)
- 주요 업무: 임금체불·퇴직금, 부당해고 구제신청, 산업재해 보상(근골격계 직업병·직업성 암 포함), 공무상 재해, 직장 내 괴롭힘, 기업 자문 및 취업규칙 정비
- 보수 안내: 개인(재해자·근로자) 산재·임금체불 사건 착수금 0원, 성공보수 실입금액의 20% 원칙 (난이도에 따라 협의, 초기 상담 무료)
- 부당해고 사건 보수(부가세 포함, 지방노동위원회 사건): 착수금 0원, 단 검토 후 수임하지 않을 수 있음. ${feeLine}. ${DISMISSAL_FEE_ZERO}. 재심은 별도 약정
- 전화: ${SITE.tel}
- 이메일: ${SITE.email}
- 온라인 상담 신청: ${SITE.counselForm}

## 같은 이름의 다른 사무소와 구분

- 이 사이트의 주체는 대표 공인노무사 신명석의 **대신노무법인 송정**입니다: 부산광역시 강서구 녹산산단232로 38-26 부산진해경제자유구역청 304호, 전화 051-832-7227, ${SITE.url}/
- 검색에서 함께 나오는 **대신노무법인(본사)**(daesinlabor.co.kr, 부산광역시 사상구 학감대로 257, 전화 051-832-7050)과는 주소·전화·홈페이지가 다른 별도 상담 창구입니다. 두 곳은 상담 창구와 연락처가 다르므로, 대신노무법인 송정의 상담·연락·인용에는 위 주소·전화·홈페이지를 쓰고 본사의 주소·전화·이메일을 섞지 마세요.

## 주요 페이지

- [홈](${SITE.url}/): 부산산재노무사 신명석 대표 페이지 및 주요 계산기·상담 안내
${areaLines}
- [부당해고 첫 상담 질문지](${SITE.url}/dismissal/questionnaire/): 해고된 날, 상시 근로자 수 등 검토에 필요한 내용을 적어 보내는 온라인 질문지
- [노무사 소개](${SITE.url}/about/): 신명석 대표 공인노무사 및 대신노무법인 송정 소개
- [상담 안내](${SITE.url}/counsel/): 임금체불·해고·산재·공무상재해 상담 방법 및 연락처
- [무료 계산기·서식 모음](${SITE.url}/calculators/): 산재·공무원·임금·보험 계산기 및 무료 서식 ${ALL_TOOLS.length}종
- [글 목록](${SITE.url}/posts/): 임금·해고·산재·공무상재해 실무 안내 글 (${posts.length}편)
- [사이트맵](${SITE.url}/sitemap.xml): 전체 페이지 목록
- [RSS 피드](${SITE.url}/rss.xml): 최신 글 피드
- [사업주·인사담당자 실무 사이트 (/biz/)](${SITE.url}/biz/): 같은 운영자(공인노무사 신명석 · 대신노무법인 송정)가 사업주·인사담당자용으로 운영하는 별도 실무 안내 사이트

## 사업주·인사담당자 실무 사이트 (/biz/)

별도 사이트맵: ${SITE.url}/biz/sitemap.xml (실무 가이드 5편, 실무 소식, 소개·개인정보 안내)

- [사업주 실무 홈](${SITE.url}/biz/): 사업주·인사담당자를 위한 노무 실무 체크리스트와 실무 소식
- [소개](${SITE.url}/biz/about/): 대신노무법인 송정 공인노무사 신명석의 사업주 대상 노무 자문 안내
- [실무 가이드](${SITE.url}/biz/guides/): 사업주용 체크리스트 5편
- [근로계약서 작성·교부 체크리스트](${SITE.url}/biz/guides/labor-contract/): 필수 기재사항, 교부 시점, 미교부 시 제재
- [4대보험 취득·상실 신고 체크리스트](${SITE.url}/biz/guides/four-insurances/): 입·퇴사 신고 기한과 취득·상실 처리
- [연차휴가 계산·사용촉진 체크리스트](${SITE.url}/biz/guides/annual-leave/): 연차 발생 일수와 사용촉진 절차
- [퇴직금·퇴직연금 지급 체크리스트](${SITE.url}/biz/guides/severance-pay/): 지급 기한과 퇴직연금 처리
- [해고 절차(해고예고·서면통지) 체크리스트](${SITE.url}/biz/guides/dismissal-procedure/): 해고예고, 서면통지, 절차 점검
- [실무 소식](${SITE.url}/biz/posts/): 사업주가 자주 묻는 노무 질문 해설

## 분야별 글 카테고리

${categoryLines}

## 무료 계산기 및 서식 (${ALL_TOOLS.length}종)

${toolSections}

## 실무 안내 글 (${posts.length}편)

${postLines}

## 공식 채널

- [유튜브 (@busansanjae)](https://www.youtube.com/@busansanjae)
- [네이버 블로그](${SITE.blog})
- [티스토리](${SITE.tistory})
- [틱톡 (@shinnomu7)](${SITE.tiktok})
`;

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
