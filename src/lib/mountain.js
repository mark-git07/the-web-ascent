import { bindTrailPointer, wheelProgressDelta } from './controls.js';

export function mountMountain({ state, chapters, navigate, select, dialog, signal, liteRequested }) {
  const viewport = document.querySelector('#world-viewport');
  const canvas = viewport.querySelector('canvas');
  const landscape = viewport.querySelector('.fallback-landscape');
  const hotspots = viewport.querySelectorAll('.hotspot');
  const compass = document.querySelector('#compass-needle');
  const loading = document.querySelector('#loading-status');
  const hint = document.querySelector('#world-hint');
  let world, observer, unbindPointer;

  function dispose() {
    unbindPointer?.();
    observer?.disconnect();
    canvas.removeEventListener('wheel', wheel);
    canvas.removeEventListener('webglcontextlost', lost);
    world?.dispose();
    world = null;
  }

  function showLandscape(message) {
    dispose();
    for (const button of hotspots) button.hidden = true;
    viewport.classList.add('lite');
    canvas.tabIndex = -1;
    landscape.hidden = false;
    loading.hidden = true;
    hint.querySelector('use').setAttribute('href', '#i-pin');
    hint.querySelector('span').textContent = 'Choose a chapter to explore';
    if (message) document.querySelector('#announcement').textContent = message;
  }

  function wheel(event) {
    if (!world || dialog.isOpen) return;
    event.preventDefault();
    navigate(state.progress + wheelProgressDelta(event, window.innerHeight), { walk: true });
  }

  function lost(event) {
    event.preventDefault();
    showLandscape('The 3D view stopped. All portfolio chapters remain available.');
  }

  function updateMarkers(markers, angle) {
    const view = viewport.getBoundingClientRect();
    const story = chapters[state.chapter].story.getBoundingClientRect();
    function inView(marker) {
      const x = view.left + marker.x, y = view.top + marker.y;
      const overlaps = x > story.left - 65 && x < story.right + 65 &&
        y > story.top - 20 && y < story.bottom + 30;
      return marker.visible && Math.abs(marker.index - state.chapter) <= 1 && !overlaps &&
        x > 65 && x < window.innerWidth - 65 && y > 120 && y < window.innerHeight - 145;
    }
    // Reserve a label-sized gap around the active stop without measuring DOM on every frame.
    const active = markers.find(marker => marker.index === state.chapter && inView(marker));
    for (const marker of markers) {
      const button = hotspots[marker.index];
      if (!button) continue;
      const coversActive = active && marker !== active &&
        Math.abs(marker.x - active.x) < 140 && Math.abs(marker.y - active.y) < 40;
      const visible = inView(marker) && !coversActive;
      button.hidden = !visible;
      if (visible) button.style.transform = `translate(${marker.x}px,${marker.y}px) translate(-50%,-100%)`;
      if (marker.index === state.chapter) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    }
    compass.style.transform = `rotate(${angle}rad)`;
  }

  async function initialize() {
    if (liteRequested) return showLandscape();
    loading.hidden = false;
    try {
      const { createWorld } = await import('../scene/world.js');
      if (signal.aborted) return;
      viewport.classList.remove('lite');
      world = createWorld(canvas, { chapters, reducedMotion: state.reduced, onMarkers: updateMarkers });
      world.setNightLevel(state.nightLevel);
      world.setPaused(state.paused);
      world.setProgress(state.progress);
      unbindPointer = bindTrailPointer(canvas, {
        onDelta(delta) {
          if (!dialog.isOpen) navigate(state.progress + delta, { walk: true });
        },
        onTap(x, y) {
          if (dialog.isOpen) return;
          const index = world.pick(x, y);
          if (index != null) select(index, true);
        },
      });
      canvas.addEventListener('wheel', wheel, { passive: false });
      canvas.addEventListener('webglcontextlost', lost);
      observer = new ResizeObserver(() => world?.resize());
      observer.observe(viewport);
      canvas.tabIndex = 0;
      landscape.hidden = true;
      loading.hidden = true;
    } catch (error) {
      if (signal.aborted) return;
      console.warn('Using the accessible landscape view:', error.message);
      showLandscape('The 3D view is unavailable. All portfolio chapters remain available.');
    }
  }

  signal.addEventListener('abort', dispose, { once: true });
  initialize();
  return { get world() { return world; } };
}
