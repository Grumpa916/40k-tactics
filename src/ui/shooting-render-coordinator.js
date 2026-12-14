// Keep command dispatch synchronous; only defer the phase redraw until the
// local UI state and all synchronous session notifications have settled.
export function createShootingRenderCoordinator(draw) {
  let depth=0, pending=false, closed=false, last;
  function request() {
    if(closed)return last;
    if(depth){pending=true;return last;}
    pending=false;
    last=draw();
    return last;
  }
  function batch(action) {
    depth++;
    try{return action();}
    finally{
      depth--;
      if(!depth&&pending&&!closed)request();
    }
  }
  return {request,batch,destroy(){closed=true;pending=false;}};
}
