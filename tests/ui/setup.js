import { afterEach, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { mountPortfolio } from '../../src/lib/portfolio.js';

const html = readFileSync('dist/index.html', 'utf8');
let dispose;
export function mount() {
  dispose = mountPortfolio();
  return { unmount: () => { dispose?.(); dispose = undefined; } };
}

let reduced=false;
const listeners=new Set();
const media={get matches(){return reduced;},media:'(prefers-reduced-motion: reduce)',addEventListener:(_,f)=>listeners.add(f),removeEventListener:(_,f)=>listeners.delete(f)};
window.matchMedia=vi.fn(()=>media);
export function setReducedMotion(value){reduced=value;for(const listener of listeners)listener({matches:value});}
HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
HTMLDialogElement.prototype.close=function(){if(!this.open)return;this.removeAttribute('open');this.dispatchEvent(new Event('close'));};
beforeEach(()=>{
  const page = new DOMParser().parseFromString(html, 'text/html');
  document.head.replaceChildren(...page.head.childNodes);
  document.body.replaceChildren(...page.body.childNodes);
  delete document.body.dataset.chapter;
  reduced=false;window.history.replaceState({},'', '/?view=lite');localStorage.clear();document.documentElement.dataset.theme='day';});
afterEach(()=>{dispose?.();dispose=undefined;vi.restoreAllMocks();});
