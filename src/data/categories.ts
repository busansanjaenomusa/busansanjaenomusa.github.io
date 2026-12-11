export const CATEGORIES = [
  { name: '산재·직업병', slug: 'sanjae' },
  { name: '공무상 재해', slug: 'gongmu' },
  { name: '임금체불·퇴직금', slug: 'wage' },
  { name: '부당해고·괴롭힘', slug: 'dismissal' },
  { name: '4대보험·휴가', slug: 'insurance' },
  { name: '사업주 실무', slug: 'employer' },
  { name: '상담 사례', slug: 'cases' },
] as const;

export type CategoryName = (typeof CATEGORIES)[number]['name'];
export const CATEGORY_NAMES = CATEGORIES.map((c) => c.name) as [CategoryName, ...CategoryName[]];

export const categorySlug = (name: string) =>
  CATEGORIES.find((c) => c.name === name)?.slug ?? 'etc';
