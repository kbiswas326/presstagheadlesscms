// Wraps each top-level <table> in article HTML in a box that scrolls sideways,
// so a table wider than a phone screen can be swiped instead of having its
// right-hand columns cut off. A table inside another table, or one already in
// such a box, is left as it is.
const WRAP_OPEN = '<div class="table-scroll">';

export default function wrapTables(html) {
  const src = String(html || '');
  if (!/<table\b/i.test(src)) return src;
  const re = /<table\b[^>]*>|<\/table>/gi;
  let out = '';
  let pos = 0;
  let depth = 0;
  let wrapped = false; // whether the current top-level table got a box
  let m;
  while ((m = re.exec(src))) {
    out += src.slice(pos, m.index);
    pos = m.index + m[0].length;
    if (m[0][1] !== '/') {
      if (depth === 0) {
        wrapped = !/<div class="table-scroll">\s*$/i.test(out);
        if (wrapped) out += WRAP_OPEN;
      }
      depth += 1;
      out += m[0];
    } else if (depth > 0) {
      depth -= 1;
      out += m[0];
      if (depth === 0 && wrapped) out += '</div>';
    } else {
      out += m[0]; // stray </table>: keep as it was
    }
  }
  out += src.slice(pos);
  if (depth > 0 && wrapped) out += '</div>'; // unclosed table: close the box at the end
  return out;
}
