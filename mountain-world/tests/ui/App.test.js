import { fireEvent, screen, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { setReducedMotion } from './setup.js';

import { mount } from './setup.js';
describe('Astro portfolio interactions',()=>{
  test('enhancement reuses the generated story and preserves focus when moving from camp', async () => {
    const user = userEvent.setup();
    const heading = document.querySelector('h1');
    mount();
    expect(screen.getByRole('heading')).toBe(heading);
    await user.click(screen.getByRole('button', { name: 'Start exploring' }));
    expect(screen.getByRole('heading').textContent).toBe('Curiosity is a good compass.');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More about me' }));
    await user.click(document.activeElement);
    expect(screen.getByRole('dialog').getAttribute('aria-labelledby')).toBe('dialog-about');
    fireEvent.keyDown(document, { key: 'End' });
    expect(screen.getByRole('slider').value).toBe('230');
  });
  test('previous, next and slider navigation reach all five stories', () => {
    mount();
    const previous = screen.getByRole('button', { name: 'Previous chapter' });
    const next = screen.getByRole('button', { name: 'Next chapter' });
    expect(previous.disabled).toBe(true);
    for (const value of ['230', '480', '730', '1000']) {
      fireEvent.click(next);
      expect(screen.getByRole('slider').value).toBe(value);
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    }
    expect(next.disabled).toBe(true);
    fireEvent.click(previous);
    fireEvent.click(screen.getByRole('button', { name: 'Off the beaten path' }));
    expect(screen.getByRole('dialog', { name: 'A little room to wander.' })).toBeTruthy();
  });
  test.each(['About', 'Contact'])('%s opens on the trail and links to its reading page',async label=>{
    const user=userEvent.setup();mount();
    const opener=screen.getByRole('button',{name:label,exact:true});
    await user.click(opener);
    expect(screen.getByRole('dialog').open).toBe(true);
    expect(screen.getByRole('link',{name:`Open ${label} page`}).getAttribute('href')).toBe(`/${label.toLowerCase()}/`);
    await user.click(screen.getByRole('button',{name:'Close details'}));
    expect(document.activeElement).toBe(opener);
  });
  test('the project list and details link to the generated reading pages',async()=>{
    const user=userEvent.setup();mount();
    await user.click(screen.getByRole('button',{name:'Projects',exact:true}));
    expect(screen.getByRole('link',{name:'Read all case studies'}).getAttribute('href')).toBe('/projects/');
    await user.click(screen.getByRole('button',{name:'View Orbit, sample project'}));
    expect(screen.getByRole('link',{name:'Read case study',exact:true}).getAttribute('href')).toBe('/projects/orbit/');
  });
  test('the Base camp landmark opens the field guide with its view control',()=>{
    mount();
    fireEvent.click(document.querySelector('#hotspots button'));
    expect(screen.getByRole('dialog').open).toBe(true);
    expect(screen.getByText('Follow the trail')).toBeTruthy();
    expect(screen.getByRole('button',{name:'Try the 3D world'})).toBeTruthy();
  });
  test('chapter navigation updates the story, trail position, and accessible selection',async()=>{
    const user=userEvent.setup();mount();
    await user.click(screen.getByRole('button',{name:'Explore The work',exact:true}));
    expect(screen.getByRole('heading',{name:'Built with a little intention.'}).textContent).toBe('Built with a little intention.');
    expect(screen.getByRole('slider').value).toBe('480');
    expect(screen.getByRole('button',{name:'Explore The work',exact:true}).getAttribute('aria-current')).toBe('step');
    expect(screen.getByAltText('A green mountain landscape with a winding trail and a hiker').hidden).toBe(false);
  });
  test('The Astro homepage keeps keyboard navigation single and respects input focus',()=>{
    mount();fireEvent.keyDown(document,{key:'ArrowRight'});expect(screen.getByRole('slider').value).toBe('230');
    fireEvent.keyDown(document,{key:'End'});expect(screen.getByRole('slider').value).toBe('1000');
    fireEvent.keyDown(screen.getByRole('slider'),{key:'ArrowLeft'});expect(screen.getByRole('slider').value).toBe('1000');
    fireEvent.input(screen.getByRole('slider'),{target:{value:'480'}});expect(screen.getByRole('heading',{name:'Built with a little intention.'}).textContent).toBe('Built with a little intention.');
  });
  test('project dialogs support project/back navigation, cancel, and focus restoration',async()=>{
    const user=userEvent.setup();mount();const opener=screen.getByRole('button',{name:'Projects',exact:true});await user.click(opener);
    await user.click(screen.getByRole('button',{name:'View Orbit, sample project'}));
    expect(within(screen.getByRole('dialog')).getByRole('heading').textContent).toBe('Orbit');
    expect(screen.queryByRole('link',{name:'Visit project'})).toBe(null);
    await user.click(screen.getByRole('button',{name:'Back to all projects'}));expect(screen.getAllByRole('button',{name:/^View .*sample project/}).length).toBe(3);
    fireEvent(document.querySelector('dialog'),new Event('cancel',{cancelable:true}));expect(document.querySelector('dialog').open).toBe(false);expect(document.activeElement).toBe(opener);
  });
  test('theme changes persist through chapter navigation when storage is available',async()=>{
    const user=userEvent.setup();mount();await user.click(screen.getByRole('button',{name:'Switch to night'}));
    expect(document.documentElement.dataset.theme).toBe('night');expect(localStorage.getItem('ascent-theme')).toBe('night');
    await user.click(screen.getByRole('button',{name:'Explore Beyond work'}));expect(screen.getByRole('button',{name:'Switch to day'}).getAttribute('aria-pressed')).toBe('true');
  });
  test('motion preference changes disable animation controls and restore the manual choice',async()=>{
    const user=userEvent.setup();mount();await user.click(screen.getByRole('button',{name:'Pause ambient motion'}));
    expect(screen.getByRole('button',{name:'Resume ambient motion'}).getAttribute('aria-pressed')).toBe('true');
    setReducedMotion(true);expect(screen.getByRole('button',{name:'Reduced motion is enabled'}).disabled).toBe(true);
    setReducedMotion(false);expect(screen.getByRole('button',{name:'Resume ambient motion'}).disabled).toBe(false);
    await user.click(screen.getByRole('button',{name:'Resume ambient motion'}));expect(screen.getByRole('button',{name:'Pause ambient motion'}).getAttribute('aria-pressed')).toBe('false');
  });
  test('contact stays usable with no email and a blocked clipboard',async()=>{
    const user=userEvent.setup();mount();await user.click(screen.getByRole('button',{name:'Contact',exact:true}));
    expect(screen.getByText('Contact details haven’t been added to this portfolio concept yet.')).toBeTruthy();
    vi.spyOn(navigator.clipboard,'writeText').mockRejectedValue(new Error('blocked'));await user.click(screen.getByRole('button',{name:'Copy portfolio link'}));
    expect(screen.getByText(`Copy this link: ${window.location.href}`)).toBeTruthy();
  });
  test('blocked preference storage does not break theme controls',async()=>{
    vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw new Error('blocked');});vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('blocked');});
    const user=userEvent.setup();mount();await user.click(screen.getByRole('button',{name:'Switch to night'}));expect(document.documentElement.dataset.theme).toBe('night');
  });
});
