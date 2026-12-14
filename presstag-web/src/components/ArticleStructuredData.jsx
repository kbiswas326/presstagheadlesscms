import { resolveSiteAssetUrl } from '../lib/seo';
import { discoverImage, DISCOVER_SIZES } from '../lib/discoverImage';
import { jsonLdString, organizationId } from '../lib/organization';

function toIsoDate(value) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function toAbsoluteUrl(value, origin) {
  const resolved = resolveSiteAssetUrl(value);
  if (!resolved) return undefined;
  try {
    return new URL(resolved, origin).toString();
  } catch {
    return undefined;
  }
}

// Authors as schema.org Person, each linked to their author page.
function getAuthors(post, origin) {
  const authors = Array.isArray(post.authors) && post.authors.length > 0
    ? post.authors
    : [post.author];

  return authors
    .map(author => {
      if (typeof author === 'string') {
        const name = author.trim();
        return /^[a-f\d]{24}$/i.test(name) ? null : { name };
      }
      const name = String(author?.name || '').trim();
      if (!name) return null;
      const slug = String(author?.slug || '').trim();
      return { name, url: slug ? new URL(`/author/${encodeURIComponent(slug)}`, origin).toString() : undefined };
    })
    .filter(Boolean)
    .map(({ name, url }) => ({ '@type': 'Person', name, ...(url ? { url } : {}) }));
}

export default function ArticleStructuredData({ post, canonicalPath, siteName, siteUrl, publisherLogo }) {
  if (!canonicalPath) return null;

  let origin;
  let articleUrl;
  try {
    const rawSiteUrl = String(siteUrl || '').trim();
    const normalizedSiteUrl = rawSiteUrl.startsWith('//')
      ? `https:${rawSiteUrl}`
      : (/^https?:\/\//i.test(rawSiteUrl) ? rawSiteUrl : `https://${rawSiteUrl}`);
    origin = new URL(normalizedSiteUrl).origin;
    articleUrl = new URL(canonicalPath, origin).toString();
  } catch {
    return null;
  }

  const imageSource =
    post?.seo?.ogImage ||
    post?.featuredImage?.url ||
    post?.featuredImage ||
    post?.banner_image ||
    post?.coverImage;
  const image = toAbsoluteUrl(imageSource, origin);
  // Google asks for 16:9, 4:3 and 1:1 versions, each at least 1200px wide.
  const sizedImages = Object.keys(DISCOVER_SIZES)
    .map((ratio) => discoverImage(imageSource, ratio, origin))
    .filter(Boolean)
    .map(({ url, width, height }) => ({ '@type': 'ImageObject', url, width, height }));
  const description = String(
    post?.seo?.metaDescription ||
    post?.summary ||
    post?.sub_title ||
    post?.content ||
    ''
  )
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
  const publishedAt = toIsoDate(post?.publishedAt || post?.publishDate || post?.createdAt);
  const modifiedAt = toIsoDate(post?.updatedAt || post?.publishedAt || post?.publishDate || post?.createdAt);
  const logo = toAbsoluteUrl(publisherLogo, origin);
  const publisher = {
    '@type': 'NewsMediaOrganization',
    '@id': organizationId(origin),
    name: siteName,
    url: `${origin}/`,
    ...(logo ? { logo: { '@type': 'ImageObject', url: logo } } : {}),
  };
  // Sponsored (partner) posts are credited to the publication, not to a
  // staff writer: the byline on the page says "Partner content" too.
  const authors = post?.sponsored === true
    ? [{ '@type': 'NewsMediaOrganization', '@id': organizationId(origin), name: siteName, url: `${origin}/` }]
    : getAuthors(post, origin);
  const category = Array.isArray(post?.categories) ? post.categories[0] : null;
  const categoryName = typeof category === 'string'
    ? category
    : String(category?.name || category?.title || category?.slug || '').trim();
  const categorySlug = typeof category === 'string'
    ? category
    : String(category?.slug || category?.name || category?.title || '').trim();

  const breadcrumbItems = [
    { name: 'Home', item: new URL('/', origin).toString() },
  ];
  if (categoryName && categorySlug) {
    breadcrumbItems.push({
      name: categoryName,
      item: new URL(`/category/${encodeURIComponent(categorySlug)}`, origin).toString(),
    });
  }
  breadcrumbItems.push({ name: String(post?.title || '').trim(), item: articleUrl });

  const graph = [
    {
      '@type': 'NewsArticle',
      headline: String(post?.title || '').trim(),
      mainEntityOfPage: { '@type': 'WebPage', '@id': articleUrl },
      url: articleUrl,
      ...(categoryName ? { articleSection: categoryName } : {}),
      ...(description ? { description } : {}),
      ...(sizedImages.length ? { image: sizedImages } : (image ? { image: [image] } : {})),
      ...(publishedAt ? { datePublished: publishedAt } : {}),
      ...(modifiedAt ? { dateModified: modifiedAt } : {}),
      ...(authors.length > 0 ? { author: authors } : {}),
      publisher,
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbItems.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.name,
        item: item.item,
      })),
    },
  ];

  const jsonLd = jsonLdString({ '@context': 'https://schema.org', '@graph': graph });

  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />;
}
