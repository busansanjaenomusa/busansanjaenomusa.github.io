export const CATEGORIES = [
  { name: '산재·직업병', slug: 'sanjae', image: '/uploads/cat-sanjae.jpg' },
  { name: '공무상 재해', slug: 'gongmu', image: '/uploads/cat-gongmu.jpg' },
  { name: '임금체불·퇴직금', slug: 'wage', image: '/uploads/cat-wage.jpg' },
  { name: '부당해고·괴롭힘', slug: 'dismissal', image: '/uploads/cat-dismissal.jpg' },
  { name: '4대보험·연차휴가', slug: 'insurance', image: '/uploads/cat-insurance.jpg' },
  { name: '사업주 실무', slug: 'employer', image: '/uploads/cat-employer.jpg' },
  { name: '상담 사례', slug: 'cases', image: '/uploads/cat-cases.jpg' },
] as const;

export type CategoryName = (typeof CATEGORIES)[number]['name'];
export const CATEGORY_NAMES = CATEGORIES.map((c) => c.name) as [CategoryName, ...CategoryName[]];

export const categoryImage = (name: string) =>
  CATEGORIES.find((c) => c.name === name)?.image;

export const categorySlug = (name: string) =>
  CATEGORIES.find((c) => c.name === name)?.slug ?? 'etc';
