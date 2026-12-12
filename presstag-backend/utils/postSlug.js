// URL rules for posts that are (or were) live.
//
// A live post keeps its slug when only the title changes. The admin editors
// used to regenerate the slug from the title, so a slug that equals
// slugFromTitle(title) and was not marked slugManuallyEdited is treated as
// generated and dropped. A deliberate change is kept, and the old slug goes
// into previousSlugs, which the website turns into a permanent redirect.

function slugFromTitle(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// The slug to store. liveSlug is the slug of the live post this edit belongs
// to (null when the post has never been live).
function resolveLiveSlug({ liveSlug, incomingSlug, title, manual }) {
  if (!liveSlug || incomingSlug === undefined || incomingSlug === null) return incomingSlug;
  const next = String(incomingSlug).trim();
  if (!next) return liveSlug; // never blank out a live URL
  if (next === liveSlug) return next;
  if (manual === true) return next;
  if (next === slugFromTitle(title)) return liveSlug; // regenerated from the title
  return next;
}

// previousSlugs after moving from oldSlug to newSlug: the old one is added and
// the new one removed, so a post never redirects to itself (A->B->A).
function nextPreviousSlugs(previousSlugs, oldSlug, newSlug) {
  const list = Array.isArray(previousSlugs) ? previousSlugs.filter(Boolean) : [];
  if (oldSlug && oldSlug !== newSlug && !list.includes(oldSlug)) list.push(oldSlug);
  return list.filter((s) => s !== newSlug);
}

module.exports = { slugFromTitle, resolveLiveSlug, nextPreviousSlugs };
