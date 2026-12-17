import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { profile } from '../../src/lib/content.js';

async function page(route) {
  const file = new URL(`../../dist${route}index.html`, import.meta.url);
  return new JSDOM(await readFile(file, 'utf8')).window.document;
}

test('About and Contact are reachable without loading the mountain', async () => {
  for (const route of ['/', '/projects/', '/projects/orbit/', '/about/', '/contact/']) {
    const doc = await page(route);
    for (const to of ['/about/', '/contact/']) {
      const link = doc.querySelector(`nav a[href="${to}"]`);
      assert.ok(link && !link.closest('astro-island, noscript'), `${route} needs a static link to ${to}`);
    }
  }
});

for (const label of ['About', 'Contact']) {
  test(`${label} has a standalone HTML page with the profile content`, async () => {
    const route = `/${label.toLowerCase()}/`;
    const doc = await page(route);
    assert.equal(doc.querySelector('script, astro-island, canvas'), null);
    assert.ok(doc.title.includes(label));
    assert.ok(doc.querySelector('meta[name="description"]').content);
    assert.equal(doc.querySelector('nav [aria-current="page"]').getAttribute('href'), route);
    assert.ok(doc.querySelector('a[href="/"]'));
    const main = doc.querySelector('main');
    assert.ok(main.querySelector('h1').textContent.trim());
    if (label === 'About') {
      assert.ok(main.textContent.includes(profile.about));
      for (const interest of profile.interests) assert.ok(main.textContent.includes(interest));
    } else {
      assert.ok(main.textContent.includes(profile.contactIntro));
      const email = main.querySelector('a[href^="mailto:"]');
      if (profile.email) {
        assert.equal(decodeURIComponent(email.href), `mailto:${profile.email}`);
      } else {
        assert.equal(email, null);
        assert.match(main.textContent, /Contact details haven’t been added/);
      }
    }
  });
}
