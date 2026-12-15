import test from 'node:test';
import assert from 'node:assert/strict';
import { pickNewsPosts } from './src/lib/newsSitemap.mjs';

const NOW = Date.parse('2026-12-15T10:00:00Z');
const at = (h) => new Date(NOW - h * 3600 * 1000).toISOString();

test('lists the articles of the last 48 hours, newest first', () => {
  const out = pickNewsPosts([
    { title: 'old', publishedAt: at(60) },
    { title: 'a', publishedAt: at(5) },
    { title: 'b', publishedAt: at(1) },
  ], NOW);
  assert.deepEqual(out.map((p) => p.title), ['b', 'a']);
});

test('never empty: falls back to the newest eligible article', () => {
  const out = pickNewsPosts([
    { title: 'older', publishedAt: at(100) },
    { title: 'newest', publishedAt: at(72) },
    { title: 'sponsored', publishedAt: at(50), sponsored: true },
  ], NOW);
  assert.deepEqual(out.map((p) => p.title), ['newest']);
});

test('sponsored posts, web stories, pages and future posts stay out', () => {
  const out = pickNewsPosts([
    { title: 'ok', publishedAt: at(2) },
    { title: 's', publishedAt: at(1), sponsored: true },
    { title: 'w', publishedAt: at(1), type: 'web-story' },
    { title: 'p', publishedAt: at(1), type: 'CustomPage' },
    { title: 'f', publishedAt: at(-2) },
    { title: '', publishedAt: at(1) },
  ], NOW);
  assert.deepEqual(out.map((p) => p.title), ['ok']);
});

test('nothing eligible at all gives an empty list', () => {
  assert.deepEqual(pickNewsPosts([], NOW), []);
});
