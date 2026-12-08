import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal DOM/Storage shims so client/src/lib/markdown.ts can be unit-tested in Node
const store = new Map<string, string>();
(globalThis as unknown as Record<string, unknown>).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => store.set(k, v),
  removeItem: (k: string) => store.delete(k),
};
(globalThis as unknown as Record<string, unknown>).window = {
  location: { href: 'http://localhost:3456/' },
};
(globalThis as unknown as Record<string, unknown>).document = {
  querySelector: () => null,
};

const mdMod = await import('../src/lib/markdown.ts');
const { renderObsidianMarkdown, extractEmbeddedFragment, parseFrontmatter } = mdMod;

const sampleNotes = [
  {
    path: 'Target.md',
    name: 'Target.md',
    title: 'Target',
    ext: '.md',
    folder: '',
    mtime: 1,
    size: 100,
    wordCount: 10,
    tags: ['demo'],
    aliases: [],
    properties: {},
    headings: [{ level: 2, text: 'Section A', line: 3 }],
    links: [],
    embeds: [],
    blocks: [{ id: 'blk-1', line: 5 }],
  },
];

test('Phase 2 markdown pipeline: wikilinks, tags, and math render inside > [!callout] blocks', () => {
  const input = [
    '> [!tip] Callout Title',
    '> See [[Target|Alias]], tag #demo and math $x^2$.',
  ].join('\n');

  const html = renderObsidianMarkdown(input, {
    vaultId: 'main-vault',
    notes: sampleNotes,
  });

  assert.match(html, /class="obsidian-callout"/);
  assert.match(html, /data-callout="tip"/);
  assert.match(html, /class="wikilink[^"]*"[^>]*data-wikilink="Target\.md"/);
  assert.match(html, />Alias<\/a>/);
  assert.match(html, /data-tag="demo"/);
  assert.match(html, /katex/);
});

test('Phase 2 markdown pipeline: footnotes, image width ![[img.png|320]], and heading/block fragment extraction', () => {
  const input = [
    'Text with footnote[^1] and resized image ![[photo.png|320]].',
    '',
    '[^1]: Footnote explanation here.',
  ].join('\n');

  const html = renderObsidianMarkdown(input, {
    vaultId: 'main-vault',
    notes: sampleNotes,
  });

  assert.match(html, /footnote-link/);
  assert.match(html, /Footnote explanation here\./);
  assert.match(html, /<img[^>]*width="320"/);

  const noteBody = [
    '# Intro',
    'Lead paragraph',
    '## Section A',
    'Inside section A',
    'Key line ^blk-1',
    '## Section B',
    'Outside section A',
  ].join('\n');

  const sec = extractEmbeddedFragment(noteBody, 'Section A');
  assert.match(sec, /Inside section A/);
  assert.doesNotMatch(sec, /Outside section A/);

  const blk = extractEmbeddedFragment(noteBody, '^blk-1');
  assert.match(blk, /Key line/);
  assert.doesNotMatch(blk, /\^blk-1/);

  // BOM handling in parseFrontmatter
  const parsed = parseFrontmatter('\uFEFF---\ntitle: Test\n---\nHello');
  assert.equal(parsed.properties.title, 'Test');
  assert.equal(parsed.body, 'Hello');
});
