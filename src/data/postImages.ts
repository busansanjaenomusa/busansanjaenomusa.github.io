import type { CollectionEntry } from 'astro:content';
import { CATEGORIES, categoryPool } from './categories';
import { getPosts } from './posts';

/**
 * 글에 대표 이미지(image)를 넣지 않았을 때 쓸 사진을 정합니다.
 *
 * 같은 분류의 글에 사진을 올린 날 순서(오래된 글 먼저)대로 한 장씩 돌려 배정합니다.
 * 그래서 ① 같은 분류라도 글마다 다른 사진이 나오고(사진이 글이나 분류 사진 수보다
 * 많으면 겹치지 않음), ② 목록·개별 글·공유 미리보기가 모두 같은 사진을 쓰며,
 * ③ 새 글은 맨 뒤에 붙어 이미 있던 글의 사진을 바꾸지 않습니다.
 * (글 주소 해시만 쓰면 사진이 2~3장일 때 두 글이 같은 사진을 받는 일이 잦습니다.)
 */

const assignment = new Map<string, string>();

let built: Promise<void> | undefined;

const build = async (): Promise<void> => {
  const posts = await getPosts();
  for (const cat of CATEGORIES) {
    const pool = categoryPool(cat.name);
    if (pool.length === 0) continue;
    const group = posts
      .filter((p) => p.data.category === cat.name)
      .sort(
        (a, b) =>
          a.data.date.getTime() - b.data.date.getTime() ||
          (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      );
    group.forEach((p, i) => assignment.set(p.id, pool[i % pool.length]));
  }
};

/** 글 id → 기본 사진. 같은 빌드 안에서는 한 번만 계산합니다. */
export const postImageMap = async (): Promise<Map<string, string>> => {
  built ??= build();
  await built;
  return assignment;
};

/** 글 하나의 대표 사진. 글에 image가 있으면 그것을 그대로 씁니다. */
export const postImage = async (post: CollectionEntry<'posts'>): Promise<string | undefined> => {
  if (post.data.image) return post.data.image;
  return (await postImageMap()).get(post.id);
};
