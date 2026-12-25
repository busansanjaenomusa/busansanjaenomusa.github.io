import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const CATEGORIES = [
  // 앞의 네 분류가 홈페이지의 네 축입니다(src/data/areas.ts).
  { name: '임금체불·퇴직금', slug: 'wage', image: '/uploads/cat-wage.jpg' },
  { name: '부당해고·괴롭힘', slug: 'dismissal', image: '/uploads/cat-dismissal.jpg' },
  { name: '산재·직업병', slug: 'sanjae', image: '/uploads/cat-sanjae.jpg' },
  { name: '공무상 재해', slug: 'gongmu', image: '/uploads/cat-gongmu.jpg' },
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

/* ────────────────────────────────────────────────────────────────
   카테고리별 사진 풀
   글에 image 필드가 비어 있으면, 같은 분류라도 글마다 다른 사진이
   나오도록 분류 안에서 사진을 돌려 배정합니다(src/data/postImages.ts).

   사진은 아래 세 곳에서 빌드할 때 자동으로 모입니다.
   1) public/uploads/pool/{slug}/...     여기에 사진을 넣으면 풀이 늘어남
   2) public/uploads/cat-{slug}-2.jpg    업로드 폴더 바로 아래에 번호를 붙여도 됨
   3) public/uploads/cat-{slug}.jpg      기본 사진(지금 있는 7장) — 사진함이 비었을 때 씀
   확장자는 .jpg .jpeg .png .webp 를 읽습니다. 풀이 비어 있으면 기본 사진 한 장만 씁니다.
   ──────────────────────────────────────────────────────────────── */

const IMAGE_FILE = /\.(jpe?g|png|webp)$/i;
const UPLOADS = join(process.cwd(), 'public', 'uploads');

const listImages = (dir: string, filter: (name: string) => boolean): string[] => {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.') && IMAGE_FILE.test(e.name) && filter(e.name))
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  } catch {
    return []; // 폴더가 없으면 조용히 넘어갑니다.
  }
};

const uploadUrl = (...parts: string[]) => '/uploads/' + parts.map((p) => encodeURIComponent(p)).join('/');

const poolCache = new Map<string, string[]>();

const poolFor = (slug: string): string[] => {
  const cached = poolCache.get(slug);
  if (cached) return cached;

  const base = `cat-${slug}.jpg`;
  const photos: string[] = [];
  for (const f of listImages(UPLOADS, (n) => n.startsWith(`cat-${slug}-`))) photos.push(uploadUrl(f));
  for (const f of listImages(join(UPLOADS, 'pool', slug), () => true)) photos.push(uploadUrl('pool', slug, f));
  // 기본 사진은 사진함이 비었을 때 쓰는 마지막 한 장으로 둡니다.
  if (existsSync(join(UPLOADS, base))) photos.push(uploadUrl(base));

  const pool = [...new Set(photos)];
  poolCache.set(slug, pool);
  return pool;
};

/** 그 분류에 쓸 수 있는 사진 목록(사진함 사진 먼저, 기본 사진이 마지막). */
export const categoryPool = (name: string): string[] => {
  const cat = CATEGORIES.find((c) => c.name === name);
  return cat ? poolFor(cat.slug) : [];
};

// 글마다 사진을 정하는 일은 src/data/postImages.ts 에서 합니다(분류 안에서 순서대로 돌려 배정).
