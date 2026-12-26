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
