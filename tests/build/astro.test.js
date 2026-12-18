import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { chapters, profile, projects } from '../../src/lib/content.js';

const html = await readFile(new URL('../../dist/index.html', import.meta.url), 'utf8');
const document = new JSDOM(html).window.document;

test('Astro generates a readable trail, illustration and page links before scripts run', () => {
  assert.equal(document.title, 'The Web Ascent — An interactive portfolio');
  const brand = document.querySelector('header .brand');
  assert.equal(brand.getAttribute('aria-label'), 'The Web Ascent home');
  assert.equal(brand.textContent.trim(), 'THE WEB ASCENT');
  assert.ok(document.querySelector('header .brand'));
  assert.equal(document.querySelector('astro-island'), null);
  assert.equal(document.querySelectorAll('main h1').length, 1);
  assert.ok(document.querySelector('main .fallback-landscape:not([hidden])')?.alt);
  for (const chapter of chapters) {
    const story = document.getElementById(chapter.id);
    assert.ok(story && !story.hidden, chapter.label);
    assert.ok(story.textContent.includes(chapter.body));
    assert.ok(story.querySelector('a[href]'));
  }
  for (const path of ['/about/', '/projects/', '/contact/']) {
    assert.ok(document.querySelector(`nav a[href="${path}"]`));
  }
});

test('the scene, trail controls and all detail panels are present in the HTML', () => {
  const entry = document.querySelector('script[type="module"][src]');
  assert.ok(entry, 'the homepage needs its interactive module');
  assert.ok(html.indexOf(entry.getAttribute('src')) < html.indexOf('</body>'), 'the module belongs inside the page');
  assert.ok(document.querySelector('canvas[aria-label]'));
  assert.equal(document.querySelectorAll('#chapter-nav button').length, chapters.length);
  assert.equal(document.querySelectorAll('#hotspots button').length, chapters.length);
  assert.ok(document.querySelector('input[type=range]'));
  const dialog = document.querySelector('dialog');
  assert.ok(dialog && !dialog.open);
  for (const text of [profile.about, profile.contactIntro, 'Follow the trail', ...profile.interests]) {
    assert.ok(dialog.textContent.includes(text));
  }
  for (const project of projects) {
    assert.ok(dialog.textContent.includes(project.detail));
    assert.ok(dialog.querySelector(`a[href="/projects/${project.id}/"]`));
  }
});
