import test from 'node:test';
import assert from 'node:assert/strict';
import { paragraphCount, paragraphEnds } from './paragraphs.js';
import { readFileSync } from 'node:fs';

// The admin's copy lives in a browser-only module; take just its counting code.
const adminSrc = readFileSync(new URL('../../../presstag-admin/lib/linkTools.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const adminCode = adminSrc.slice(adminSrc.indexOf('const PARA_CONTAINERS'), adminSrc.indexOf('return count;\n}') + 16)
  .replace('export function', 'function');
const adminCount = new Function(`${adminCode}; return paragraphCount;`)();

const cells = (n) => Array.from({ length: n }, (_, i) => `<td><p>c${i}</p></td>`).join('');
const article = [
  '<p>one</p><p>two</p><p>three</p>',
  `<table><tbody><tr>${cells(40)}</tr></tbody></table>`,
  '<h2>Heading</h2><p>four</p>',
  '<ul><li><p>item</p></li></ul>',
  '<blockquote class="twitter-tweet"><p>tweet</p></blockquote>',
  '<figure><img src="a.jpg"><figcaption><p>cap</p></figcaption></figure>',
  '<p></p><p>&nbsp;</p><p><br></p>',
  '<p><img src="b.jpg"></p>',
  '<p class="x">six</p>',
].join('');

test('table cells, lists, quotes, captions and empty paragraphs are not counted', () => {
  assert.equal(paragraphCount(article), 6);
});

test('paragraph 4 ends right after the text under the table', () => {
  const at = paragraphEnds(article)[3];
  assert.equal(article.slice(at - '<p>four</p>'.length, at), '<p>four</p>');
});

test('admin count matches the website count', () => {
  for (const html of [article, '', '<p>a</p>', `<table>${cells(5)}</table><p>x</p>`]) {
    assert.equal(adminCount(html), paragraphCount(html));
  }
});
