// Calculations are valid only for the exact immutable game-state snapshot.
// Limit retained entries so weapon browsing does not accumulate distributions.
export function createStateScopedComputationCache(compute, maxEntries=8) {
  let priorState;
  const entries=new Map();
  const limit=Math.max(1,Math.floor(maxEntries)||1);
  return (state,options)=>{
    if(state!==priorState){entries.clear();priorState=state;}
    const key=JSON.stringify(options);
    if(entries.has(key)){
      const value=entries.get(key);
      entries.delete(key);entries.set(key,value);
      return value;
    }
    const value=compute(state,options);
    entries.set(key,value);
    if(entries.size>limit)entries.delete(entries.keys().next().value);
    return value;
  };
}
