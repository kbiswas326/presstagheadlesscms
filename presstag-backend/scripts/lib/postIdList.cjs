// Reads post ids for the archive / restore scripts: a CSV with an "id" column
// (like betting-posts-*.csv), a plain list (one id per line), or "a,b,c".
const fs = require('fs');
const { ObjectId } = require('mongodb');

function readIdList(value) {
  if (!value) return [];
  let parts;
  if (fs.existsSync(value)) {
    const lines = fs.readFileSync(value, 'utf8').split(/\r?\n/).filter((l) => l.trim());
    const header = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, '').toLowerCase());
    const col = header.indexOf('id');
    parts = col >= 0
      ? lines.slice(1).map((l) => l.split(',')[col])
      : lines;
  } else {
    parts = String(value).split(',');
  }
  const ids = [...new Set(parts.map((p) => String(p || '').trim().replace(/^"|"$/g, '')).filter(Boolean))];
  const bad = ids.filter((id) => !ObjectId.isValid(id));
  if (bad.length) throw new Error(`Not post ids: ${bad.slice(0, 5).join(', ')}`);
  return ids;
}

function argValue(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

module.exports = { readIdList, argValue };
