// Removes page-layout markup that came into article HTML by copy and paste.
//
// Text copied from a chat app (ChatGPT and similar) or another website brings
// its wrapper <div>s along, with that site's Tailwind classes: "prose",
// "flex", "w-full", "max-w-full", "items-end" and so on. Our site is built
// with the same Tailwind classes, so on our page they take effect. The worst
// is "prose": a second "prose" box inside the article resets the text to a
// smaller size and a 65-character width, so the paragraphs after the paste
// turn narrow and small partway down the article.
//
// Old posts keep that HTML, so it is cleaned here, on every page. The rule:
// a class name that is one of Tailwind's layout or typography utilities is
// dropped from any tag, and chat-app attributes (data-message-*, the
// conversation-turn markers) are dropped too. Classes our own editor and
// embeds use (twitter-tweet, instagram-media, table wrappers, alignment
// classes and so on) are not Tailwind utilities, so they stay.

// Tailwind utilities that change size, layout or type, by prefix.
const UTILITY = new RegExp(
  '^(?:' + [
    'prose', 'not-prose', 'markdown', 'container',
    'flex', 'inline-flex', 'grid', 'inline-grid', 'block', 'inline-block', 'hidden', 'contents',
    'flex-[a-z0-9-]+', 'grid-[a-z0-9-]+', 'col-[a-z0-9-]+', 'row-[a-z0-9-]+', 'order-[a-z0-9-]+',
    'grow(?:-0)?', 'shrink(?:-0)?', 'basis-.+',
    'items-[a-z]+', 'justify-[a-z-]+', 'content-[a-z-]+', 'self-[a-z]+', 'place-[a-z-]+',
    'gap(?:-[xy])?-.+', 'space-[xy]-.+',
    '-?[mp][trblxyse]?-.+',
    '(?:min-|max-)?[wh]-.+', 'size-.+',
    'text-.+', 'font-.+', 'leading-.+', 'tracking-.+', 'whitespace-.+', 'break-.+',
    'truncate', 'line-clamp-.+', 'italic', 'not-italic', 'underline', 'no-underline',
    'uppercase', 'lowercase', 'capitalize', 'antialiased',
    'bg-.+', 'border(?:-.+)?', 'rounded(?:-.+)?', 'shadow(?:-.+)?', 'ring(?:-.+)?', 'outline-.+',
    'overflow-.+', 'relative', 'absolute', 'fixed', 'sticky', 'static',
    '-?(?:inset|top|right|bottom|left)-.+', 'z-.+', 'opacity-.+',
    'empty', 'group(?:/.+)?', 'peer(?:/.+)?', 'light', 'dark',
    'agent-turn', 'text-message', 'conversation-turn',
  ].join('|') + ')$'
);

// A token with a variant ("md:gap-3", "dark:prose-invert", "first:pt-[3px]")
// or an arbitrary value ("[.text-message+&]:mt-5") is always Tailwind.
const isUtility = (cls) => /[:[\]]/.test(cls) || UTILITY.test(cls);

const ATTR_CLASS = /\sclass\s*=\s*(["'])(.*?)\1/i;
const ATTR_CHAT = /\s(?:data-message-[a-z-]+|data-testid|data-turn[a-z-]*|data-start|data-end|data-is-[a-z-]+)\s*=\s*(["']).*?\1/gi;

const cleanTag = (tag) => {
  let out = tag.replace(ATTR_CHAT, '');
  const m = out.match(ATTR_CLASS);
  if (m) {
    const kept = m[2].split(/\s+/).filter((c) => c && !isUtility(c));
    out = out.replace(ATTR_CLASS, kept.length ? ` class="${kept.join(' ')}"` : '');
  }
  return out;
};

export default function cleanPastedHtml(html) {
  const s = String(html || '');
  if (!/\sclass\s*=|data-message-/i.test(s)) return s;
  // Opening tags only; closing tags carry no attributes.
  return s.replace(/<[a-z][a-z0-9]*\b[^>]*>/gi, (tag) =>
    (/\sclass\s*=|\sdata-/i.test(tag) ? cleanTag(tag) : tag));
}
