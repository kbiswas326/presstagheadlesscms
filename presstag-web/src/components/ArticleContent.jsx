'use client';

import React, { useEffect } from 'react';
import AdSpot from './AdSpot';
import ReadAlso from './ReadAlso';
import repairFigures from '../lib/repairFigures';
import cleanPastedHtml from '../lib/cleanPastedHtml';
import wrapTables from '../lib/wrapTables';
import { paragraphEnds } from '../lib/paragraphs';
import { useAds } from '../context/AdContext';

// Block tags that must be closed before an ad can go between two pieces of the
// article, so each piece is valid HTML on its own.
const BLOCK_TAGS = ['blockquote', 'ul', 'ol', 'table', 'div', 'figure', 'section', 'aside', 'pre', 'details'];
const isBalanced = (html) => BLOCK_TAGS.every((t) => {
  const open = (html.match(new RegExp(`<${t}[\\s>]`, 'gi')) || []).length;
  const close = (html.match(new RegExp(`</${t}>`, 'gi')) || []).length;
  return open <= close;
});

// End of the nth match of re in html (1-based), or -1.
const nthEnd = (html, re, n) => {
  const g = new RegExp(re.source, 'gi');
  let m; let i = 0;
  while ((m = g.exec(html))) { i += 1; if (i === n) return m.index + m[0].length; }
  return -1;
};

// Where an ad "after picture n" goes: after the picture's caption box
// (<figure>) or its paragraph, else straight after the <img>.
const afterImage = (html, n) => {
  const end = nthEnd(html, /<img\b[^>]*>/, n);
  if (end < 0) return -1;
  const before = html.slice(0, end);
  const lastFigOpen = before.toLowerCase().lastIndexOf('<figure');
  const lastFigClose = before.toLowerCase().lastIndexOf('</figure>');
  if (lastFigOpen > lastFigClose) {
    const close = html.toLowerCase().indexOf('</figure>', end);
    if (close >= 0) return close + 9;
  }
  const lastPOpen = Math.max(before.toLowerCase().lastIndexOf('<p>'), before.toLowerCase().lastIndexOf('<p '));
  const lastPClose = before.toLowerCase().lastIndexOf('</p>');
  if (lastPOpen > lastPClose) {
    const close = html.toLowerCase().indexOf('</p>', end);
    if (close >= 0) return close + 4;
  }
  return end;
};

// Move a cut forward to the first point where every block tag is closed, so an
// ad never lands inside a list, quote or table.
const settle = (html, pos) => {
  if (pos < 0) return -1;
  let p = pos;
  while (p >= 0 && p < html.length && !isBalanced(html.slice(0, p))) {
    const closeTag = html.indexOf('</', p);
    const next = closeTag < 0 ? -1 : html.indexOf('>', closeTag);
    if (next < 0) return html.length;
    p = next + 1;
  }
  return p;
};

// The numbers set on the live "after paragraph" / "after image" ads.
const insertionNumbers = (ads, position) => [...new Set((Array.isArray(ads) ? ads : [])
  .filter((ad) => ad?.position === position && ad?.isActive)
  .map((ad) => parseInt(ad?.displayConditions?.insertionParameter, 10))
  .filter((n) => Number.isFinite(n) && n > 0))];

const inferImageDimensions = (src) => {
  const url = String(src || '');
  const fitIn = url.match(/fit-in\/(\d+)x(\d+)/i);
  if (fitIn) return { width: fitIn[1], height: fitIn[2] };

  const whQuery = url.match(/[?&](?:w|width)=(\d+).*?[?&](?:h|height)=(\d+)/i);
  if (whQuery) return { width: whQuery[1], height: whQuery[2] };

  const hwQuery = url.match(/[?&](?:h|height)=(\d+).*?[?&](?:w|width)=(\d+)/i);
  if (hwQuery) return { width: hwQuery[2], height: hwQuery[1] };

  const dimInPath = url.match(/\/(\d{2,5})x(\d{2,5})\b/i);
  if (dimInPath) return { width: dimInPath[1], height: dimInPath[2] };

  return null;
};

const optimizeInlineImages = (html) => {
  const raw = String(html || '');
  if (!raw.includes('<img')) return raw;

  return raw.replace(/<img\b([^>]*)>/gi, (full, attrs) => {
    const hasLoading = /\bloading\s*=\s*["'][^"']*["']/i.test(attrs);
    const hasDecoding = /\bdecoding\s*=\s*["'][^"']*["']/i.test(attrs);
    const hasFetchPriority = /\bfetchpriority\s*=\s*["'][^"']*["']/i.test(attrs);
    const hasWidth = /\bwidth\s*=\s*["']?\d+["']?/i.test(attrs);
    const hasHeight = /\bheight\s*=\s*["']?\d+["']?/i.test(attrs);

    let nextAttrs = attrs;

    if (!hasLoading) nextAttrs += ' loading="lazy"';
    if (!hasDecoding) nextAttrs += ' decoding="async"';
    if (!hasFetchPriority) nextAttrs += ' fetchpriority="low"';

    if (!hasWidth || !hasHeight) {
      const srcMatch = nextAttrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
      const dims = inferImageDimensions(srcMatch?.[1]);
      const width = dims?.width || '1200';
      const height = dims?.height || '675';
      if (!hasWidth) nextAttrs += ` width="${width}"`;
      if (!hasHeight) nextAttrs += ` height="${height}"`;
    }

    if (!/\bstyle\s*=\s*["'][^"']*["']/i.test(nextAttrs)) {
      nextAttrs += ' style="height:auto;max-width:100%"';
    }

        if (!/\bonerror\s*=/i.test(nextAttrs)) {
      nextAttrs += ` onerror="this.onerror=null;var e=this.closest('figure')||this;e.style.display='none';"`;
    }

    return `<img${nextAttrs}>`;
  });
};

export default function ArticleContent({ content, readAlso = [] }) {
  const safeContent = content || '';
  const ads = useAds();

  // Fix image URLs: replace port 5000 with 5001 (for backward compatibility)
  // repairFigures fixes picture boxes the editor saved broken (text typed
  // inside an empty caption box), which hid the paragraph's last line.
  // cleanPastedHtml drops layout classes pasted in from chat apps and other
  // sites (a nested "prose" made the rest of the article narrow and small).
  // wrapTables puts each table in a box that scrolls sideways on phones.
  const fixedContent = wrapTables(optimizeInlineImages(repairFigures(cleanPastedHtml(
    safeContent.replace(/http:\/\/localhost:5000/g, 'http://localhost:5001')
  ))));

  useEffect(() => {
    if (!safeContent) return;
    const hasTwitter = safeContent.includes('twitter-tweet') || safeContent.includes('pbs.twimg.com');
    const hasInstagram = safeContent.includes('instagram-media') || safeContent.includes('instagram.com');
    if (!hasTwitter && !hasInstagram) return;

    const processEmbeds = () => {
      if (hasTwitter && window.twttr?.widgets?.load) {
        try {
          window.twttr.widgets.load();
        } catch {}
      }
      if (hasInstagram && window.instgrm?.Embeds?.process) {
        try {
          window.instgrm.Embeds.process();
        } catch {}
      }
    };

    const schedule =
      typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback
        : (cb) => setTimeout(cb, 1500);

    const handle = schedule(processEmbeds);
    const t1 = setTimeout(processEmbeds, 2500);
    const t2 = setTimeout(processEmbeds, 5000);

    return () => {
      if (typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
        try { window.cancelIdleCallback(handle); } catch {}
      }
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [safeContent]);
  
  if (!safeContent) return null;
  
  // Prose classes
  const proseClasses = `prose prose-lg prose-green max-w-none prose-headings:text-gray-900 prose-headings:mb-2 prose-headings:mt-6 prose-p:text-gray-700 prose-p:leading-relaxed prose-p:my-3
    prose-h1:font-black prose-h2:font-black prose-h3:font-semibold prose-h4:font-semibold prose-h5:font-semibold prose-h6:font-semibold
    prose-a:underline prose-a:underline-offset-2
    prose-img:rounded-xl prose-img:shadow-md
    prose-blockquote:border-l-4 prose-blockquote:py-2 prose-blockquote:px-4 prose-blockquote:rounded-r-lg prose-blockquote:italic
    prose-blockquote:bg-gray-50`;
  
  const proseStyle = {
    '--tw-prose-links': 'var(--primary-color)',
    '--tw-prose-quote-borders': 'var(--primary-color)',
  };

  // Cut the article where ads go: after the paragraph and picture numbers set
  // in Ad Inserter, and the middle ad after the 6th paragraph (or at the end
  // of a shorter article). Each ad's page and device rules still apply in AdSpot.
  const cuts = new Map(); // position in the HTML -> ad spots placed there
  const addCut = (pos, spot) => {
    const at = settle(fixedContent, pos);
    if (at < 0) return;
    if (!cuts.has(at)) cuts.set(at, []);
    cuts.get(at).push(spot);
  };
  // Paragraphs counted as the editor sees them: a <p> inside a table cell,
  // list, quote or picture box is not one (a table whose cells are <p>s put
  // every Read Also link set after paragraph 6, 12 and 17 under the table).
  const paraEnds = paragraphEnds(fixedContent);
  const paraCount = paraEnds.length;
  const afterPara = (n) => paraEnds[n - 1] ?? -1;
  insertionNumbers(ads, 'article_paragraph').forEach((n) => {
    if (n <= paraCount) addCut(afterPara(n), { position: 'article_paragraph', index: n, order: 1 });
  });
  insertionNumbers(ads, 'article_image').forEach((n) => {
    addCut(afterImage(fixedContent, n), { position: 'article_image', index: n, order: 0 });
  });
  // Read Also boxes go after the paragraph the editor chose (at the end of a
  // shorter article), ahead of any ad at the same point. Links for the same
  // paragraph sit together in one box.
  const readAlsoGroups = new Map();
  (Array.isArray(readAlso) ? readAlso : []).forEach((item) => {
    const n = Math.min(item.afterParagraph, paraCount);
    if (!readAlsoGroups.has(n)) readAlsoGroups.set(n, []);
    readAlsoGroups.get(n).push(item);
  });
  readAlsoGroups.forEach((items, n) => {
    addCut(n > 0 ? afterPara(n) : fixedContent.length, { position: 'read_also', index: n, order: -1, items });
  });
  addCut(paraCount >= 6 ? afterPara(6) : fixedContent.length, { position: 'article_middle', order: 2 });

  const points = [...cuts.keys()].sort((a, b) => a - b);
  const pieces = [];
  let from = 0;
  points.forEach((at) => {
    pieces.push({ html: fixedContent.slice(from, at).trim(), spots: cuts.get(at).sort((a, b) => a.order - b.order) });
    from = at;
  });
  pieces.push({ html: fixedContent.slice(from).trim(), spots: [] });

  return (
    <div className="article-content" style={{ contentVisibility: 'auto', containIntrinsicSize: '1200px' }}>
      {pieces.map((piece, i) => (
        <React.Fragment key={i}>
          {piece.html ? <div className={proseClasses} style={proseStyle} dangerouslySetInnerHTML={{ __html: piece.html }} /> : null}
          {piece.spots.map((spot) => (spot.position === 'read_also'
            ? <ReadAlso key={`read-also-${spot.index}`} items={spot.items} />
            : <AdSpot key={`${spot.position}-${spot.index || 0}`} position={spot.position} index={spot.index} />))}
        </React.Fragment>
      ))}
    </div>
  );
}
