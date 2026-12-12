// Small "Sponsored" pill for post lists. Renders nothing for normal posts.
export default function SponsoredBadge({ post, className = "" }) {
  if (post?.sponsored !== true) return null;
  const plainLinks = post?.sponsoredLinkRel === "none";
  return (
    <span
      title={plainLinks ? "Sponsored post, outbound links left as normal links" : "Sponsored post, outbound links marked rel=\"sponsored\""}
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold align-middle bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 ${className}`}
    >
      Sponsored{plainLinks ? " · normal links" : ""}
    </span>
  );
}
