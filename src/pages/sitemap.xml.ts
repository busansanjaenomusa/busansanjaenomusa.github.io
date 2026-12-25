import type { APIRoute } from 'astro';
import { SITE } from '../data/site';
import { CATEGORIES } from '../data/categories';
import { getPosts, postUrl, isoDate } from '../data/posts';

// 다른 저장소(-Repository, shift)에 있는 페이지도 같은 주소 아래에 있으므로 함께 알립니다.
const OTHER_REPO_PAGES = [
  '/shift/',
  '/-Repository/yujok-jangrye-calculator.html',
  '/-Repository/sangsi-worker-calculator.html',
  '/-Repository/gongmuwon-pension-simulator.html',
  '/-Repository/inclusive-wage-calculator.html',
  '/-Repository/net-pay-calculator.html',
  '/-Repository/jiyeok/',
  '/-Repository/parental.html',
];
const STATIC_PAGES = ['/', '/dismissal/', '/dismissal/questionnaire/', '/posts/', '/calculators/', '/about/', '/counsel/', '/privacy/', '/annual-leave/', '/construction-daily-severance.html', '/resign-forms/', '/contract-forms/'];

export const GET: APIRoute = async () => {
  const posts = (await getPosts()).filter((p) => !p.data.draft);
  const urls = [
    ...STATIC_PAGES.map((p) => ({ loc: SITE.url + p })),
    ...CATEGORIES.map((c) => ({ loc: `${SITE.url}/posts/category/${c.slug}/` })),
    ...posts.map((p) => ({ loc: SITE.url + postUrl(p), lastmod: isoDate(p.data.updated ?? p.data.date) })),
    ...OTHER_REPO_PAGES.map((p) => ({ loc: SITE.url + p })),
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u.loc}</loc>${'lastmod' in u && u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
