// "Sponsored" marker for paid guest posts: a small label above the headline,
// and "Sponsored content" text for the byline. Both render nothing for normal
// posts. Server components, so the text is in the HTML crawlers get.
export const isSponsoredPost = (post) => post?.sponsored === true;

export default function SponsoredLabel({ post, className = '' }) {
  if (!isSponsoredPost(post)) return null;
  return (
    <p className={`mb-3 ${className}`}>
      <span className="inline-block rounded-sm bg-amber-100 px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-900">
        Sponsored
      </span>
    </p>
  );
}

export function SponsoredBylineNote({ post }) {
  if (!isSponsoredPost(post)) return null;
  return <> • <span className="font-semibold text-amber-800">Sponsored content</span></>;
}
