export function wheelProgressDelta({deltaX=0,deltaY=0,deltaMode=0},pageHeight=800){
  const unit=deltaMode===1?16:deltaMode===2?pageHeight:1,pixels=(deltaX+deltaY)*unit;
  return Number.isFinite(pixels)?Math.max(-240,Math.min(240,pixels))/5400:0;
}
export function bindTrailPointer(canvas,{onDelta,onTap}) {
  let drag=null;
  function down(event){if(drag||event.button!==0||!event.isPrimary)return;drag={pointerId:event.pointerId,lastX:event.clientX,lastY:event.clientY,movement:0};canvas.setPointerCapture(event.pointerId);canvas.classList.add('dragging');}
  function move(event){if(!drag||event.pointerId!==drag.pointerId)return;const dx=event.clientX-drag.lastX,dy=event.clientY-drag.lastY;drag.movement+=Math.abs(dx)+Math.abs(dy);drag.lastX=event.clientX;drag.lastY=event.clientY;if(drag.movement>4)onDelta(-(dx*.36+dy*.20)/Math.max(500,canvas.clientWidth));}
  function cancel(event){if(event&&event.pointerId!==drag?.pointerId)return;drag=null;canvas.classList.remove('dragging');}
  function up(event){if(!drag||event.pointerId!==drag.pointerId)return;const finished=drag;cancel();if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);if(finished.movement<5)onTap(event.clientX,event.clientY);}
  const events={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,lostpointercapture:cancel};
  for(const [name,handler] of Object.entries(events))canvas.addEventListener(name,handler);
  return ()=>{for(const [name,handler] of Object.entries(events))canvas.removeEventListener(name,handler);cancel();};
}
export function bindPageLifecycle(target,{dispose,resize,restore=()=>{}}) {
  const hide=event=>{if(!event.persisted)dispose();};
  const show=event=>{restore();if(event.persisted)resize();};
  target.addEventListener('pagehide',hide);target.addEventListener('pageshow',show);
  return ()=>{target.removeEventListener('pagehide',hide);target.removeEventListener('pageshow',show);};
}
