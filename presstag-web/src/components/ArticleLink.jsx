// A normal Next.js link that does NOT pre-load the page when it scrolls into view.
// Pages full of article cards used to fire ~50 background page loads per visit,
// none of which the edge cache can serve. The page still pre-loads when a
// visitor hovers or presses the link, so clicks stay fast.
// Pass prefetch={true} to opt back in for a single link.
import Link from 'next/link';

export default function ArticleLink({ prefetch = false, ...props }) {
  return <Link prefetch={prefetch} {...props} />;
}
