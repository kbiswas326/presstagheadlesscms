// A "Read Also" box inside an article: one or more links to other posts on the
// site, each with its picture, title and summary. Every template uses it; the
// accent follows the site's brand colour.
import Link from 'next/link';
import Image from 'next/image';
import { getImageUrl } from '@/lib/imageHelper';

export default function ReadAlso({ items }) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return null;
  return (
    <aside className="not-prose my-8 border-y border-gray-200 py-4" aria-label="Read also">
      <p className="mb-3 text-[12px] font-extrabold uppercase tracking-[0.12em]" style={{ color: 'var(--primary-color)' }}>Read Also</p>
      <ul className="divide-y divide-gray-100">
        {list.map((item, i) => {
          const src = getImageUrl(item.image);
          return (
            <li key={`${item.href}-${i}`} className="py-3 first:pt-0 last:pb-0">
              <Link href={item.href} className="group flex items-start gap-4">
                {src ? (
                  <span className="relative block w-28 sm:w-36 flex-none overflow-hidden rounded-md bg-gray-100" style={{ aspectRatio: '16/9' }}>
                    <Image src={src} alt="" fill sizes="144px" className="object-cover" loading="lazy" />
                  </span>
                ) : null}
                <span className="min-w-0">
                  <span className="block text-[16px] sm:text-[17px] font-bold leading-snug text-gray-900 group-hover:underline decoration-2 underline-offset-2" style={{ textDecorationColor: 'var(--primary-color)' }}>{item.title}</span>
                  {item.excerpt ? <span className="mt-1 hidden sm:block"><span className="text-[14px] leading-relaxed text-gray-600 line-clamp-2">{item.excerpt}</span></span> : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
