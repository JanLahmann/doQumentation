import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fixes from '../../plugins/content-fixes/index.js';

const {cleanKeywords, parseFrontMatter} = fixes;

test('empty, null or all-blank keywords are dropped', () => {
  for (const keywords of [[], null, [''], ['  ', null]]) {
    assert.deepEqual(cleanKeywords({title: 'T', keywords}), {title: 'T'});
  }
});

test('blank entries are removed, the rest kept as they are', () => {
  const date = new Date('2019-01-01');
  assert.deepEqual(cleanKeywords({keywords: ['a', '', 2024, date]}), {keywords: ['a', 2024, date]});
});

test('valid or non-list keywords are returned untouched', () => {
  for (const fm of [{title: 'T'}, {keywords: ['a', 2024]}, {keywords: 'a, b'}]) {
    assert.equal(cleanKeywords(fm), fm);
  }
});

test('parseFrontMatter cleans the default parse result', async () => {
  const defaultParseFrontMatter = async () => ({frontMatter: {title: 'T', keywords: []}, content: 'body'});
  assert.deepEqual(await parseFrontMatter({defaultParseFrontMatter}), {frontMatter: {title: 'T'}, content: 'body'});
});

// Needs node_modules (runs in typecheck-and-build; skipped where there is no npm install).
let validateDocFrontMatter;
try {
  ({validateDocFrontMatter} = createRequire(import.meta.url)('@docusaurus/plugin-content-docs/lib/frontMatter.js'));
} catch {}

test('Docusaurus accepts the cleaned front matter', {skip: !validateDocFrontMatter && 'no node_modules'}, () => {
  assert.throws(() => validateDocFrontMatter({title: 'T', keywords: []}));
  for (const keywords of [[], null, ['', 'a']]) {
    validateDocFrontMatter(cleanKeywords({title: 'T', keywords}));
  }
});
