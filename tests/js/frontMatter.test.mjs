import test from 'node:test';
import assert from 'node:assert/strict';
import fixes from '../../plugins/content-fixes/index.js';

const {cleanKeywords, parseFrontMatter} = fixes;

test('empty or unusable keywords are dropped', () => {
  for (const keywords of [[], null, undefined, '', [''], ['  ', null]]) {
    assert.deepEqual(cleanKeywords({title: 'T', keywords}), {title: 'T'});
  }
});

test('usable keywords are kept, blanks removed', () => {
  assert.deepEqual(cleanKeywords({keywords: ['a', '', 'b']}), {keywords: ['a', 'b']});
});

test('front matter without keywords is unchanged', () => {
  const fm = {title: 'T', tags: []};
  assert.equal(cleanKeywords(fm), fm);
});

test('parseFrontMatter cleans the default parse result', async () => {
  const defaultParseFrontMatter = async () => ({frontMatter: {title: 'T', keywords: []}, content: 'body'});
  assert.deepEqual(await parseFrontMatter({defaultParseFrontMatter}), {frontMatter: {title: 'T'}, content: 'body'});
});
