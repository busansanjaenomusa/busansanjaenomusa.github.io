import { existsSync } from 'node:fs';
import { join } from 'node:path';

// 새 사진 자리. public/uploads에 아래 이름으로 파일을 올리면 자동으로 바뀌고,
// 없으면 지금 있는 사진을 대신 씁니다.
const has = (p: string) => existsSync(join(process.cwd(), 'public', p));
const pick = (want: string, fallback: string) => (has(want) ? want : fallback);

export const PHOTOS = {
  band: pick('/uploads/band-home.jpg', '/uploads/cat-cases.jpg'),
  office: pick('/uploads/office.jpg', '/uploads/hero.jpg'),
  profile: has('/uploads/profile.jpg') ? '/uploads/profile.jpg' : undefined,
  about: pick('/uploads/banner-about.jpg', '/uploads/cat-employer.jpg'),
  counsel: pick('/uploads/banner-counsel.jpg', '/uploads/cat-cases.jpg'),
  calculators: pick('/uploads/banner-calculators.jpg', '/uploads/cat-wage.jpg'),
};

export const GROUP_PHOTO: Record<string, string> = {
  sanjae: '/uploads/cat-sanjae.jpg',
  wage: '/uploads/cat-wage.jpg',
  insurance: '/uploads/cat-insurance.jpg',
  forms: '/uploads/cat-employer.jpg',
};
