// Repairs the picture boxes (<figure>) in article HTML before it is shown.
//
// The editor could save broken boxes: pressing Enter at the end of a picture
// caption opened a second <figure> with an empty caption, and the next
// paragraph was typed inside it. On the site every figure is a rounded,
// shadowed box with overflow hidden and the caption laid over its bottom edge,
// so that text ended up in a box, under an empty caption bar that hid its
// last line. Old posts keep that HTML, so it is fixed here, on every page.
//
// - An empty caption is removed.
// - A figure with no picture, video, embed or table is unwrapped; loose text in it
//   becomes a paragraph.
// - A figure that only wraps other figures (plus text) is unwrapped too.
// - In a picture's figure, anything after its caption that is not part of the
//   picture (paragraphs, text) is moved out, after the figure.

const MEDIA = /<(img|picture|video|iframe|svg|embed|object|audio|table)\b/i;
const BLOCK_START = /^<(p|div|h[1-6]|ul|ol|blockquote|table|figure|section|pre|hr|aside|details)\b/i;
const EMPTY_CAPTION = /<figcaption\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/figcaption>/gi;

// Loose text or inline markup becomes a paragraph; blocks stay as they are.
const asBlocks = (html) => {
  const out = [];
  let inline = '';
  const flush = () => {
    const t = inline.trim();
    if (t && t.replace(/&nbsp;|&#160;|<br\s*\/?>/gi, '').trim()) out.push(`<p>${t}</p>`);
    inline = '';
  };
  // Split at top-level block elements. Content here comes from a figure, so it
  // is short; a simple scan with a depth count is enough.
  const re = /<(\/?)([a-z][a-z0-9]*)\b[^>]*?(\/?)>/gi;
  let pos = 0;
  let depth = 0;
  let blockStart = -1;
  let blockTag = '';
  let m;
  while ((m = re.exec(html))) {
    const [tag, closing, nameRaw, selfClose] = m;
    const name = nameRaw.toLowerCase();
    if (depth === 0 && !closing && BLOCK_START.test(tag)) {
      inline += html.slice(pos, m.index);
      flush();
      if (selfClose || name === 'hr') { out.push(tag); pos = m.index + tag.length; continue; }
      blockStart = m.index; blockTag = name; depth = 1; pos = m.index + tag.length;
      continue;
    }
    if (depth > 0 && name === blockTag) {
      if (closing) depth -= 1; else if (!selfClose) depth += 1;
      if (depth === 0) {
        out.push(html.slice(blockStart, m.index + tag.length));
        pos = m.index + tag.length;
      }
    }
  }
  if (depth > 0) out.push(html.slice(blockStart));
  else inline += html.slice(pos);
  flush();
  return out.join('\n');
};

// One figure, its inner HTML already repaired.
const fixFigure = (open, inner) => {
  const body = inner.replace(EMPTY_CAPTION, '');
  const hasNestedFigure = /<figure\b/i.test(body);
  if (!MEDIA.test(body) || hasNestedFigure) return asBlocks(body);

  // A picture: keep everything up to the end of its caption (or, with no
  // caption, up to the last media element) and move the rest out.
  const capEnd = body.search(/<\/figcaption>/i);
  let cut;
  if (capEnd >= 0) {
    cut = capEnd + '</figcaption>'.length;
  } else {
    const closers = [...body.matchAll(/<img\b[^>]*>|<\/(picture|video|iframe|svg|object|audio|table|a)>|<embed\b[^>]*>/gi)];
    const last = closers[closers.length - 1];
    cut = last ? last.index + last[0].length : body.length;
  }
  const keep = body.slice(0, cut);
  const rest = body.slice(cut);
  const restBlocks = asBlocks(rest);
  return `${open}${keep}</figure>${restBlocks ? `\n${restBlocks}` : ''}`;
};

export default function repairFigures(html) {
  const src = String(html || '');
  if (!/<figure\b/i.test(src)) return src;

  // Walk the <figure> tags with a stack so nested figures are fixed from the
  // inside out.
  const re = /<figure\b[^>]*>|<\/figure>/gi;
  const stack = []; // { open, start, parts }
  let out = '';
  let pos = 0;
  const append = (s) => {
    if (stack.length) stack[stack.length - 1].parts.push(s);
    else out += s;
  };
  let m;
  while ((m = re.exec(src))) {
    append(src.slice(pos, m.index));
    pos = m.index + m[0].length;
    if (m[0][1] !== '/') {
      stack.push({ open: m[0], parts: [] });
    } else if (stack.length) {
      const fig = stack.pop();
      append(fixFigure(fig.open, fig.parts.join('')));
    }
    // A stray </figure> with no opener is dropped.
  }
  append(src.slice(pos));
  // Unclosed figures: close them where the content ends.
  while (stack.length) {
    const fig = stack.pop();
    append(fixFigure(fig.open, fig.parts.join('')));
  }
  return out;
}
