// A live blog's opening text (the part above the updates) with the editor's
// "Read Also" boxes after the paragraph chosen for each, counted the same way
// as in articles (src/lib/paragraphs.js). A box set after a paragraph the text
// does not have goes at the end of the text. No ads are added here: the
// updates area keeps its own ad spots.
import React from 'react';
import ReadAlso from './ReadAlso';
import { paragraphEnds } from '@/lib/paragraphs';

export default function LiveIntro({ html = '', readAlso = [], className = '', style }) {
  const src = String(html || '');
  const items = Array.isArray(readAlso) ? readAlso : [];
  if (!src && !items.length) return null;

  const ends = paragraphEnds(src);
  const groups = new Map(); // cut position -> items
  items.forEach((item) => {
    const n = Math.min(Number(item?.afterParagraph) || 0, ends.length);
    const at = n > 0 ? ends[n - 1] : src.length;
    if (!groups.has(at)) groups.set(at, []);
    groups.get(at).push(item);
  });

  const pieces = [];
  let from = 0;
  [...groups.keys()].sort((a, b) => a - b).forEach((at) => {
    pieces.push({ html: src.slice(from, at).trim(), items: groups.get(at) });
    from = at;
  });
  pieces.push({ html: src.slice(from).trim(), items: [] });

  return (
    <div className="mb-12">
      {pieces.map((piece, i) => (
        <React.Fragment key={i}>
          {piece.html ? <div className={className} style={style} dangerouslySetInnerHTML={{ __html: piece.html }} /> : null}
          {piece.items.length ? <ReadAlso items={piece.items} /> : null}
        </React.Fragment>
      ))}
    </div>
  );
}
