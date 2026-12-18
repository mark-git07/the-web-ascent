import { clampProgress, nearestStop, readTheme, stepProgress } from './core.js';
import { bindPageLifecycle } from './controls.js';
import { bindDialog } from './dialog.js';
import { mountMountain } from './mountain.js';

export function mountPortfolio() {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const liteRequested = new URL(window.location.href).searchParams.get('view') === 'lite';
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const chapters = [...document.querySelectorAll('#chapter-nav button')].map(button => ({
    button,
    id: button.dataset.chapter,
    story: document.getElementById(button.dataset.chapter),
    label: button.textContent.trim(),
    progress: Number(button.dataset.progress),
  }));
  const stops = chapters.map(chapter => chapter.progress);
  const slider = document.querySelector('#trail-slider');
  const fill = document.querySelector('#trail-fill');
  const previous = document.querySelector('#previous-stop');
  const next = document.querySelector('#next-stop');
  const theme = document.querySelector('#theme-toggle');
  const motion = document.querySelector('#motion-toggle');
  const dialog = bindDialog({ signal, liteRequested });
  const state = { progress: 0, chapter: -1, night: false, nightLevel: 0, reduced: preference.matches, paused: preference.matches };
  let mountain, manualPaused = false;

  function navigate(value, { walk = false, announce = false } = {}) {
    const progress = clampProgress(value);
    const index = nearestStop(progress, stops);
    const current = chapters[index];
    if (index !== state.chapter) {
      const moveFocus = chapters[state.chapter]?.story.contains(document.activeElement);
      state.chapter = index;
      document.body.dataset.chapter = current.id;
      for (const chapter of chapters) {
        chapter.story.hidden = chapter !== current;
        if (chapter === current) chapter.button.setAttribute('aria-current', 'step');
        else chapter.button.removeAttribute('aria-current');
      }
      document.querySelector('#chapter-current').textContent = current.label;
      if (announce) document.querySelector('#announcement').textContent = current.label;
      if (moveFocus) current.story.querySelector('button').focus({ preventScroll: true });
    }
    state.progress = progress;
    slider.value = String(Math.round(progress * 1000));
    slider.setAttribute('aria-valuetext', `${current.label}, ${Math.round(progress * 100)} percent along the trail`);
    fill.style.width = `${progress * 100}%`;
    previous.disabled = progress <= .002;
    next.disabled = progress >= .998;
    mountain?.world?.setProgress(progress, { walk });
  }

  function select(index, open = false) {
    navigate(stops[index], { announce: true });
    if (open) dialog.open(chapters[index].id);
  }

  function step(direction) {
    navigate(stepProgress(state.progress, direction, stops), { announce: true });
  }

  // Keep the linear phase so reversing direction retraces the same two-second fade.
  const themeDuration = 2000;
  let phase = 0, themeFrame, weatherNight;
  function renderTheme(value) {
    phase = value;
    const level = value * value * (3 - 2 * value);
    state.nightLevel = level;
    const night = level >= .5;
    if (night !== weatherNight) {
      weatherNight = night;
      document.querySelector('.weather-icon').textContent = night ? '☾' : '☀';
      document.querySelector('#world-time').textContent = night ? 'A little wonder after dark' : 'A good day to explore';
    }
    document.documentElement.style.setProperty('--night', String(level));
    mountain?.world?.setNightLevel(level);
  }

  function transitionTheme() {
    cancelAnimationFrame(themeFrame);
    const target = Number(state.night);
    if (!mountain || state.paused || target === phase) return renderTheme(target);
    const from = phase, start = performance.now();
    const direction = state.night ? 1 : -1;
    const end = start + Math.abs(target - from) * themeDuration;
    function tick(now) {
      if (now >= end) return renderTheme(target);
      const elapsed = Math.max(0, now - start);
      renderTheme(from + direction * elapsed / themeDuration);
      themeFrame = requestAnimationFrame(tick);
    }
    themeFrame = requestAnimationFrame(tick);
  }

  function applyTheme(night) {
    state.night = night;
    document.documentElement.dataset.theme = night ? 'night' : 'day';
    document.querySelector('meta[name="theme-color"]').content = night ? '#132e3d' : '#e9f1e9';
    theme.setAttribute('aria-label', night ? 'Switch to day' : 'Switch to night');
    theme.setAttribute('aria-pressed', String(night));
    theme.querySelector('use').setAttribute('href', night ? '#i-sun' : '#i-moon');
    transitionTheme();
  }

  function applyMotion() {
    state.reduced = preference.matches;
    state.paused = manualPaused || state.reduced;
    if (state.paused && phase !== Number(state.night)) transitionTheme();
    motion.disabled = state.reduced;
    motion.setAttribute('aria-pressed', String(state.paused));
    motion.setAttribute('aria-label', state.reduced ? 'Reduced motion is enabled' :
      state.paused ? 'Resume ambient motion' : 'Pause ambient motion');
    motion.querySelector('use').setAttribute('href', state.paused ? '#i-play' : '#i-pause');
    mountain?.world?.setReducedMotion(state.reduced);
    mountain?.world?.setPaused(state.paused);
  }

  for (const [index, chapter] of chapters.entries()) {
    // Only one story is exposed at a time in the interactive view.
    chapter.story.querySelector('h2')?.setAttribute('aria-level', '1');
    chapter.button.addEventListener('click', () => select(index), { signal });
    chapter.story.querySelector('button').addEventListener('click', () => {
      if (index === 0) select(1);
      else dialog.open(chapter.id);
    }, { signal });
  }
  for (const button of document.querySelectorAll('[data-open]')) {
    const index = chapters.findIndex(chapter => chapter.id === button.dataset.open);
    button.addEventListener('click', () => select(index, true), { signal });
  }
  document.querySelector('#help-toggle').addEventListener('click', () => dialog.open('help'), { signal });
  previous.addEventListener('click', () => step(-1), { signal });
  next.addEventListener('click', () => step(1), { signal });
  slider.addEventListener('input', () => navigate(slider.valueAsNumber / 1000, { walk: true }), { signal });
  document.addEventListener('keydown', event => {
    if (dialog.isOpen || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      step(event.key === 'ArrowRight' ? 1 : -1);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      navigate(event.key === 'Home' ? 0 : 1, { announce: true });
    }
  }, { signal });

  theme.addEventListener('click', () => {
    applyTheme(!state.night);
    try { localStorage.setItem('ascent-theme', document.documentElement.dataset.theme); } catch {}
  }, { signal });
  motion.addEventListener('click', () => {
    manualPaused = !manualPaused;
    applyMotion();
  }, { signal });
  preference.addEventListener('change', applyMotion);
  let storedTheme = 'day';
  try { storedTheme = readTheme(window.localStorage); } catch {}
  applyTheme(storedTheme === 'night');
  applyMotion();
  navigate(chapters.find(chapter => '#' + chapter.id === window.location.hash)?.progress ?? 0);
  mountain = mountMountain({ state, chapters, navigate, select, dialog, signal, liteRequested });

  const unbindLifecycle = bindPageLifecycle(window, {
    dispose,
    resize: () => mountain.world?.resize(),
    restore: () => mountain.world?.setProgress(state.progress),
  });
  function dispose() {
    cancelAnimationFrame(themeFrame);
    document.documentElement.style.removeProperty('--night');
    lifetime.abort();
    unbindLifecycle();
    preference.removeEventListener('change', applyMotion);
  }
  return dispose;
}
