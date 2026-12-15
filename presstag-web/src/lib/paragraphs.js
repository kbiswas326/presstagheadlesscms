// The article's paragraphs as the editor counts them, for "after paragraph n"
// spots (Read Also links, paragraph ads, the middle ad). Only paragraphs of
// the article's own text count: a <p> inside a table cell, a list, a quote or
// embed (<blockquote>) or a picture box (<figure>) is not one, and neither is
// an empty one. The admin's "This article has n paragraphs" uses the same rule
// (presstag-admin/lib/linkTools.js), so the two always agree.
const CONTAINERS = ['table', 'ul', 'ol', 'blockquote', 'figure'];
const TAG = /<(\/?)(p|table|ul|ol|blockquote|figure)\b[^>]*>/gi;

const hasContent = (inner) => /<(img|iframe|video|embed|object|svg)\b/i.test(inner)
  || inner.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;| /gi, '').trim() !== '';

// Positions in html just after the closing </p> of each counted paragraph.
export function paragraphEnds(html) {
  const src = String(html || '');
  const ends = [];
  const depth = {};
  let openAt = -1; // where the current top-level <p> opened
  let m;
  TAG.lastIndex = 0;
  while ((m = TAG.exec(src))) {
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    if (tag === 'p') {
      const inside = CONTAINERS.some((t) => depth[t] > 0);
      if (inside) continue;
      if (!closing) openAt = m.index + m[0].length;
      else if (openAt >= 0) {
        if (hasContent(src.slice(openAt, m.index))) ends.push(m.index + m[0].length);
        openAt = -1;
      }
    } else {
      depth[tag] = Math.max(0, (depth[tag] || 0) + (closing ? -1 : 1));
    }
  }
  return ends;
}

export function paragraphCount(html) {
  return paragraphEnds(html).length;
}
