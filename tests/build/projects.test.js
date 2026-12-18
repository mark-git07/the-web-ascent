import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { projects } from '../../src/lib/content.js';

async function builtPage(path) {
  const file = new URL(`../../dist/${path}`, import.meta.url);
  assert.ok(existsSync(file), `the build must generate ${path}`);
  return new JSDOM(await readFile(file, 'utf8')).window.document;
}

test('the mountain page links to readable projects without JavaScript', async () => {
  const document = await builtPage('index.html');
  const link = document.querySelector('nav a[href="/projects/"]');
  assert.ok(link, 'a project reading link must be included in the generated homepage');
  assert.equal(link.closest('astro-island, noscript, template, script'), null);
  assert.match(link.textContent, /case studies/i);
});

test('the generated project index includes every description and case-study link without JavaScript', async () => {
  const document = await builtPage('projects/index.html');
  const main = document.querySelector('main');
  assert.ok(main);
  assert.equal(main.closest('astro-island, noscript, template, script'), null);
  for (const project of projects) {
    const link = main.querySelector(`a[href="/projects/${project.id}/"]`);
    assert.ok(link, `${project.name} must link to its case study`);
    assert.match(link.textContent, new RegExp(project.name));
    const card = link.closest('article');
    assert.ok(card.textContent.includes(project.description));
    if (project.sample) assert.match(card.textContent, /sample project/i);
  }
  assert.ok(document.querySelector('a[href="/"]'), 'readers can return to the mountain');
});

for (const project of projects) {
  test(`${project.name}'s case study is generated with its content and metadata`, async () => {
    const document = await builtPage(`projects/${project.id}/index.html`);
    const article = document.querySelector('main article');
    assert.ok(article);
    assert.equal(article.closest('astro-island, noscript, template, script'), null);
    assert.equal(article.querySelector('h1').textContent, project.name);
    assert.ok(article.textContent.includes(project.description));
    assert.ok(article.textContent.includes(project.detail));
    for (const skill of project.stack) assert.ok(article.textContent.includes(skill));
    if (project.sample) assert.match(article.textContent, /sample project/i);
    assert.equal(document.title, `${project.name} — Case study | The Web Ascent`);
    assert.equal(document.querySelector('meta[name="description"]').content, project.description);
    assert.ok(document.querySelector('nav a[href="/projects/"]'));
    assert.ok(document.querySelector('a[href="/"]'));
  });
}
