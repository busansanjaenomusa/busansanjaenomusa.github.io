import { getCollection, type CollectionEntry } from 'astro:content';

// 미리보기 빌드(PREVIEW=1)에서만 초안(draft: true) 글을 보여 줍니다.
const showDrafts = import.meta.env.DEV || process.env.PREVIEW === '1';

export type Post = CollectionEntry<'posts'>;

export async function getPosts(): Promise<Post[]> {
  const all = await getCollection('posts', ({ data }) => showDrafts || !data.draft);
  return all.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export const postUrl = (p: Post) => `/posts/${p.id}/`;

export const fmtDate = (d: Date) =>
  new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' }).format(d);

export const isoDate = (d: Date) => d.toISOString().slice(0, 10);
