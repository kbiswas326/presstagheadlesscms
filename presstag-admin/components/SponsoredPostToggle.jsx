"use client";

// Paid guest posts. When "Sponsored post" is on, the site shows a "Sponsored"
// label, keeps the post out of the homepage, Trending, the feed and the
// sitemap, and (by default) marks its outbound links rel="sponsored".
// "Normal links" is the manual switch for a client who asks for plain links.
export default function SponsoredPostToggle({
  sponsored,
  onSponsoredChange,
  linkRel = "sponsored",
  onLinkRelChange,
  isDark = false,
}) {
  return (
    <div
      className={`rounded-lg border p-3 ${
        isDark ? "border-gray-600 bg-gray-700/50 text-gray-200" : "border-gray-200 bg-gray-50 text-gray-800"
      }`}
    >
      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={sponsored}
          onChange={(event) => onSponsoredChange(event.target.checked)}
          className="mt-1 h-4 w-4 rounded"
        />
        <span>
          <span className="block text-sm font-medium">Sponsored post</span>
          <span className={`mt-1 block text-xs ${isDark ? "text-gray-400" : "text-gray-500"}`}>
            Paid or guest post. Shows a &ldquo;Sponsored&rdquo; label and stays out of the homepage, Trending, the feed and the sitemap.
          </span>
        </span>
      </label>
      {sponsored && (
        <div className="mt-3 pl-7">
          <label
            htmlFor="sponsored-link-rel"
            className={`block text-xs font-medium mb-1 ${isDark ? "text-gray-300" : "text-gray-700"}`}
          >
            Outbound links
          </label>
          <select
            id="sponsored-link-rel"
            value={linkRel === "none" ? "none" : "sponsored"}
            onChange={(event) => onLinkRelChange(event.target.value)}
            className={`w-full rounded-md border px-2 py-2 text-sm ${
              isDark ? "border-gray-600 bg-gray-800 text-gray-100" : "border-gray-300 bg-white text-gray-900"
            }`}
          >
            <option value="sponsored">rel=&quot;sponsored&quot; (recommended)</option>
            <option value="none">Normal links</option>
          </select>
        </div>
      )}
    </div>
  );
}
