export const clampProgress = value => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
export function nearestStop(progress, stops) {
  const p=clampProgress(progress);
  return stops.reduce((best,s,i)=>Math.abs(s-p)<Math.abs(stops[best]-p)?i:best,0);
}
export function stepProgress(progress, direction, stops) {
  const p=clampProgress(progress), tolerance=.002;
  if(direction>0)return stops.find(s=>s>p+tolerance)??stops.at(-1);
  return [...stops].reverse().find(s=>s<p-tolerance)??stops[0];
}
export function heightAt(x,z) {
  const r=Math.hypot(x+.5,(z+1)/.86),mass=Math.max(0,1-r/10);
  const shoulder=1.8*Math.exp(-((x-4.5)**2+(z+3.7)**2)/9);
  return .22+5.7*mass**1.55+shoulder+.10*mass*Math.sin(x*2.3+z*1.4);
}
export function sampleTrail(progress) {
  const t=clampProgress(progress),r=8.7*(1-t)+.35,a=2.1-t*Math.PI*1.75;
  const x=-.5+Math.cos(a)*r,z=-1+Math.sin(a)*r*.86;
  return {x,y:heightAt(x,z)+.11,z};
}
export function safeExternalUrl(value) {
  if(!value)return null;
  try {const url=new URL(value);return ['http:','https:'].includes(url.protocol)?url.href:null;}catch{return null;}
}
export function readTheme(storage) {
  try{return storage?.getItem('ascent-theme')==='night'?'night':'day';}catch{return 'day';}
}
