import { getBattlefieldCheckpoints } from '../rules/battlefield-checkpoint.js';

const esc = v => String(v ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
const W=900, scale=13, left=60, top=94, boardW=60*scale, boardH=44*scale;
const valid = p => Number.isFinite(p?.x) && Number.isFinite(p?.y) && p.x>=0 && p.x<=60 && p.y>=0 && p.y<=44;
const point = p => [left+p.x*scale,top+(44-p.y)*scale];
const txt = (x,y,value,size=15,extra='') => '<text x="'+x+'" y="'+y+'" font-size="'+size+'" '+extra+'>'+esc(value)+'</text>';
const colorFor = (players,id) => ['#58aaff','#ff827a'][players.findIndex(p=>p.id===id)] ?? '#d2d6de';
const playerName = (players,id) => players.find(p=>p.id===id)?.name ?? 'Unknown player';
const num = n => Number.isFinite(n) ? String(n) : '—';
const wrap = (s,max=50) => {
  const parts = Array.from(String(s ?? ''));
  const lines=[];
  while(parts.length) {
    let n=Math.min(parts.length,max);
    if(parts.length>max) {
      const space=parts.slice(0,max).lastIndexOf(' ');
      if(space>max/2) n=space+1;
    }
    lines.push(parts.splice(0,n).join('').trim());
  }
  return lines.length?lines:[''];
};
function polygon(points,fill,stroke) {
  if(!Array.isArray(points) || points.length<3 || !points.every(valid)) return '';
  return '<polygon points="'+points.map(p=>point(p).join(',')).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="1.5"/>';
}
function objectiveControl(o,players) {
  const c=o.control;
  if(c?.controlState==='controlled' && c.controllerId) return playerName(players,c.controllerId)+(o.securedByPlayerId===c.controllerId?' (secured)':'');
  if(c?.controlState==='contested') return 'Contested';
  if(c?.controlState==='uncontrolled') return 'Uncontrolled';
  return 'Control not recorded';
}
function unitStatus(u) {
  return (u.status ?? 'unknown')+(u.status==='deployed'&&!valid(u.position)?' · position not recorded':'')+
    ' · '+num(u.models)+' models · '+num(u.wounds)+' wounds'+(u.battleShocked?' · Battle-shocked':'');
}

// All geometry and strings come from the historic record, never the current board.
// Positive battlefield y is up, matching the live landscape battlefield.
export function buildBattlefieldMapPanel(checkpoint) {
  const s=checkpoint.snapshot;
  if(!s) return null;
  const players=s.players;
  const shapes=[
    '<rect x="'+left+'" y="'+top+'" width="'+boardW+'" height="'+boardH+'" rx="3" fill="#263746" stroke="#9ba9b7" stroke-width="2"/>',
    ...(s.layout?.zones ?? []).map(p=>polygon(p,'#30495a','#67839b')),
    ...(s.layout?.terrain ?? []).map(p=>polygon(p,'#58636b','#a2abb0'))
  ];
  for(let x=10;x<60;x+=10) shapes.push('<path d="M'+(left+x*scale)+' '+top+'v'+boardH+'" stroke="#b6c4d0" stroke-opacity=".15"/>');
  for(let y=10;y<44;y+=10) shapes.push('<path d="M'+left+' '+(top+(44-y)*scale)+'h'+boardW+'" stroke="#b6c4d0" stroke-opacity=".15"/>');
  // Objective diamonds and indexed unit circles keep the board readable.
  s.objectives.forEach((o,i)=>{
    if(!valid(o.position)) return;
    const [x,y]=point(o.position);
    const c=o.control?.controllerId ? colorFor(players,o.control.controllerId) : '#efe2a4';
    shapes.push('<g><title>'+esc(o.name+' · '+objectiveControl(o,players))+'</title><path d="M'+x+' '+(y-11)+'l11 11 -11 11 -11 -11Z" fill="'+c+'" stroke="#101923" stroke-width="2"/>'+txt(x,y+4,'O'+(i+1),10,'text-anchor="middle" fill="#07121c" font-weight="bold"')+'</g>');
  });
  // Offset labels for overlapping unit centroids, without changing recorded positions.
  const labels=[];
  s.units.forEach((u,i)=>{
    if(u.status!=='deployed'||!valid(u.position)) return;
    const [x,y]=point(u.position);
    let lx=x,ly=y;
    const offsets=[[0,0],[24,0],[-24,0],[0,24],[0,-24],[25,25],[-25,25],[25,-25],[-25,-25],[48,0],[-48,0],[0,48],[0,-48]];
    for(const [dx,dy] of offsets) {
      const cx=Math.max(left+12,Math.min(left+boardW-12,x+dx));
      const cy=Math.max(top+12,Math.min(top+boardH-12,y+dy));
      lx=cx;ly=cy;
      if(labels.every(p=>Math.hypot(p[0]-cx,p[1]-cy)>=23)) break;
    }
    labels.push([lx,ly]);
    const col=colorFor(players,u.ownerId);
    shapes.push('<g><title>'+esc(u.name+' · '+unitStatus(u))+'</title><circle cx="'+x+'" cy="'+y+'" r="3" fill="'+col+'"/>'+
      '<path d="M'+x+' '+y+'L'+lx+' '+ly+'" stroke="'+col+'" stroke-width="1.5"/>'+
      '<circle cx="'+lx+'" cy="'+ly+'" r="11" fill="'+col+'" stroke="#111b25" stroke-width="2"/>'+
      txt(lx,ly+4,i+1,12,'text-anchor="middle" font-weight="bold" fill="#07121c"')+'</g>');
  });
  let y=top+boardH+27;
  const rows=[];
  rows.push(txt(left,y,'Objectives',18,'font-weight="bold"')); y+=23;
  if(!s.objectives.length){rows.push(txt(left,y,'No objectives recorded'));y+=20;}
  s.objectives.forEach((o,i)=>{
    for(const line of wrap('O'+(i+1)+' · '+o.name+' — '+objectiveControl(o,players)+(valid(o.position)?'':' · Position not recorded'),95)) {
      rows.push(txt(left,y,line,14));y+=18;
    }
  });
  y+=12;
  const groups=players.map(p=>({id:p.id,name:p.name}));
  if(s.units.some(u=>!players.some(p=>p.id===u.ownerId))) groups.push({id:null,name:'Unknown owner'});
  for(const group of groups) {
    const units=s.units.map((u,i)=>({u,i})).filter(({u})=>group.id===null?!players.some(p=>p.id===u.ownerId):u.ownerId===group.id);
    rows.push(txt(left,y,group.name,18,'font-weight="bold" fill="'+colorFor(players,group.id)+'"'));y+=22;
    if(!units.length){rows.push(txt(left,y,'No units recorded'));y+=19;}
    for(const {u,i} of units) {
      for(const line of wrap((i+1)+'. '+u.name+' — '+unitStatus(u),95)) {
        rows.push(txt(left,y,line,14));y+=18;
      }
    }
    y+=9;
  }
  const heading=txt(left,34,checkpoint.label,25,'font-weight="bold"');
  const timing=txt(left,56,'Round '+num(s.round)+' · Turn '+num(s.turn)+' · '+(s.phase ?? 'unknown phase')+
    (s.activePlayerId?' · '+playerName(players,s.activePlayerId):'')+' · '+(s.capturedAt ?? ''),11);
  const resources=players.map(p=>p.name+': '+num(p.cp)+' CP · '+num(p.vp)+' recorded VP').join(' | ');
  const details=txt(left,73,resources,12);
  const footer=txt(left,top+boardH+13,'60 × 44 in · approximate recorded unit centers · '+(s.layout?'Layout '+s.layout.name+' · verified terrain':'No verified terrain layout captured'),11);
  return {height:y+12,body:'<rect width="'+W+'" height="'+(y+12)+'" fill="#15222d"/><g font-family="Arial, sans-serif" fill="#eef4fa">'+heading+timing+details+shapes.join('')+footer+rows.join('')+'</g>'};
}
const svg = (body,height) => '<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+height+'" viewBox="0 0 '+W+' '+height+'" role="img" aria-label="Recorded battlefield checkpoints">'+body+'</svg>';

export function renderBattlefieldCheckpointGallery(state) {
  const checkpoints=getBattlefieldCheckpoints(state);
  const saved=checkpoints.filter(c=>c.snapshot);
  return '<section aria-label="Battlefield checkpoints"><h3>Automatic battlefield maps</h3>'+
    '<p>Saved at deployment, phase and round ends, and game completion. Older records may lack phase maps. Unit markers represent approximate recorded centers; missing positions are listed, not invented. Recorded VP may be incomplete when using Warmind.</p>'+
    (saved.length?'<button type="button" data-export-battlefield-maps>Export battlefield maps (SVG)</button>'+
      '<button type="button" data-share-battlefield-maps>Save/Share maps (SVG)</button>'+
      '<p>On iPad, if the download is missing, use Save/Share maps and choose Save to Files.</p>':'<p>No automatic maps captured yet.</p>')+
    checkpoints.map(c=>{
      if(!c.snapshot) return '<p>'+esc(c.label)+': '+(c.failed?'Capture failed; play continued.':'No checkpoint saved in this battle record.')+'</p>';
      return '<details data-map-checkpoint="'+esc(c.key)+'"><summary style="padding:12px 0;min-height:44px;box-sizing:border-box">'+
        esc(c.label)+'</summary><div data-checkpoint-body style="max-width:100%;overflow:auto"></div></details>';
    }).join('')+'</section>';
}

// Native details toggle events are captured by Game Review. Discard closed SVGs.
export function updateCheckpointPanel(details,state) {
  const key=details?.getAttribute?.('data-map-checkpoint');
  if (!key) return;
  const body=details.querySelector('[data-checkpoint-body]');
  if (!body) return;
  if (!details.open) { body.replaceChildren(); return; }
  const checkpoint=getBattlefieldCheckpoints(state).find(c=>c.key===key);
  if (!checkpoint?.snapshot) { body.textContent='Map unavailable.'; return; }
  const panel=buildBattlefieldMapPanel(checkpoint);
  body.innerHTML='<button type="button" data-share-battlefield-maps data-single-map="'+esc(key)+'">Save/Share this map</button>'+
    svg(panel.body,panel.height).replace('<svg ','<svg style="display:block;width:100%;height:auto" ');
}

export function createBattlefieldMapsExport(state,key=null) {
  const checkpoints=getBattlefieldCheckpoints(state).filter(c=>key===null||c.key===key);
  if(!checkpoints.some(c=>c.snapshot)) throw new Error('No battlefield checkpoints saved.');
  let y=0;
  const panels=checkpoints.map(c=>{
    const panel=buildBattlefieldMapPanel(c) ?? {height:76,body:'<rect width="'+W+'" height="76" fill="#15222d"/><g fill="#eef4fa" font-family="Arial, sans-serif">'+txt(left,30,c.label,21)+txt(left,56,c.failed?'Capture failed; play continued.':'No checkpoint saved.',15)+'</g>'};
    const g='<g transform="translate(0 '+y+')">'+panel.body+'</g>';
    y+=panel.height+8;
    return g;
  }).join('');
  const id=String(state.battle?.id ?? 'battle').replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,64)||'battle';
  const suffix=key===null?'battlefield-maps':String(key).replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,96);
  return {filename:'40k-tactics-'+id+'-'+suffix+'.svg',svg:svg(panels,y)};
}

export function downloadBattlefieldMaps(file,documentRef=globalThis.document) {
  if(!documentRef?.body||!globalThis.URL?.createObjectURL) throw new Error('Browser download is unavailable.');
  const url=URL.createObjectURL(new Blob([file.svg],{type:'image/svg+xml'}));
  const link=documentRef.createElement('a');
  try {link.href=url;link.download=file.filename;documentRef.body.appendChild(link);link.click();}
  finally {link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
}

/**
 * Safari may preview a generated SVG instead of placing it in Downloads.
 * Sharing a File through a direct tap offers the native Save to Files path.
 * No game state or network service is involved.
 */
export function shareBattlefieldMaps(file, navigatorRef = globalThis.navigator, FileCtor = globalThis.File) {
  if (typeof FileCtor !== 'function' || typeof navigatorRef?.share !== 'function')
    throw new Error('File sharing is unavailable in this browser. Use the SVG download button.');
  const attachment = new FileCtor([file.svg],file.filename,{type:'image/svg+xml'});
  const files = [attachment];
  if (typeof navigatorRef.canShare === 'function' && !navigatorRef.canShare({files}))
    throw new Error('Safari cannot share this SVG file. Use the download button or inspect the maps in Game Review.');
  // Must be invoked synchronously from the click handler, before user
  // activation expires. It returns the browser share-sheet promise.
  return navigatorRef.share({files,title:'40K Tactics battlefield maps'});
}
