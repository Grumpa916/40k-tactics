import { PHASES } from '../state/turn.js';
import { getBattlePrimaryMissions, getEventCompanionMapLayout } from './event-companion-map-catalog.js';
import { getLiveUnitPosition } from './spatial-context.js';

export function battlefieldCheckpointKind(eventType, payload = {}) {
  if (eventType === 'turn.phase_changed' && PHASES.includes(payload.previousPhase)) return 'phase';
  if (eventType === 'battle.round_started' && payload.round === 1) return 'deployment';
  if (eventType === 'battle.round_ended') return 'round';
  if (eventType === 'battle.completed') return 'final';
  return null;
}

const pos = p => Number.isFinite(p?.x) && Number.isFinite(p?.y) &&
  p.x >= 0 && p.x <= 60 && p.y >= 0 && p.y <= 44 ? {x:p.x,y:p.y} : null;
const count = n => Number.isFinite(n) ? n : null;
const balance = n => count(n) ?? count(n?.current);

function polygons(shapes) {
  return Object.values(shapes ?? {}).map(s => (s.points ?? []).map(pos))
    .filter(points => points.length >= 3 && points.every(Boolean));
}

// Checkpoints use the same unit centroids and verified layout as the live map.
// No images, DOM access, storage calls or forecast calculations in the engine.
export function captureBattlefieldCheckpoint(state, kind, nowMs = Date.now(), review = null) {
  const setup = state.battlefieldMap?.missionSetup;
  const missions = setup && getBattlePrimaryMissions(setup.myDisposition, setup.opponentDisposition);
  const geometry = missions && setup.layout &&
    getEventCompanionMapLayout(missions.myMission, missions.opponentMission, setup.layout);
  const snapshot = structuredClone({
    version:1, kind, capturedAt:new Date(nowMs).toISOString(),
    round:state.battle?.round ?? null, turn:state.turn ?? null,
    phase:state.phase ?? null, activePlayerId:state.activePlayer ?? state.battle?.activePlayerId ?? null,
    players:(state.players ?? []).map(p => ({
      id:p.id,name:p.name ?? p.id, cp:balance(state.commandPoints?.[p.id]), vp:balance(state.victoryPoints?.[p.id])
    })),
    layout:geometry?.verified ? {name:setup.layout,page:geometry.page ?? null,
      zones:polygons(geometry.deploymentZones),terrain:polygons(geometry.terrainGeometry)} : null,
    objectives:(state.objectives ?? []).map(o => ({
      id:o.id,name:o.name ?? o.id,position:pos(o.position),control:o.control ?? null,
      securedByPlayerId:o.securedByPlayerId ?? null
    })),
    units:(state.units ?? []).map(u => ({
      id:u.id,name:u.name ?? u.id,ownerId:u.ownerId,status:u.status ?? 'unknown',
      position:u.status === 'deployed' ? pos(getLiveUnitPosition(state,u)) : null,
      models:count(u.currentStrength),wounds:count(u.wounds),
      battleShocked:u.battleShocked ?? u.battleShock?.active ?? null
    }))
  });
  if (kind === 'phase' && review) {
    // The same event already holds the historical vitals and model identities.
    // Store just the display names and map centroids in matching unit order.
    snapshot.markers = snapshot.units.map(u => [u.name,u.position]);
    delete snapshot.units;
    const initial = state.history?.find(e=>e.payload?.battlefieldSnapshot?.kind==='deployment');
    const layout = initial?.payload.battlefieldSnapshot.layout;
    if (layout && JSON.stringify(layout) === JSON.stringify(snapshot.layout)) {
      snapshot.layoutFromDeployment = true;
      delete snapshot.layout;
    }
  }
  return snapshot;
}

function expandPhase(snapshot, review, layout) {
  if (!Array.isArray(snapshot?.markers) || snapshot.markers.some(m=>!Array.isArray(m)) || !Array.isArray(review?.units) || snapshot.markers.length !== review.units.length)
    return null;
  return {...snapshot, layout:snapshot.layoutFromDeployment ? layout : snapshot.layout,
    units:review.units.map((u,i)=>({...u,name:snapshot.markers[i][0],position:snapshot.markers[i][1]}))};
}

// Report old saves and capture failures honestly; never fill missing history with today's map.
export function getBattlefieldCheckpoints(state) {
  const seen = new Set();
  const results = [];
  let layout = null;
  for (const event of state.history ?? []) {
    const payload = event.payload ?? {};
    const kind = battlefieldCheckpointKind(event.type,payload);
    if (!kind) continue;
    // Earlier records have phase events without automatic map capture.
    if (kind === 'phase' && !payload.battlefieldSnapshot && !payload.battlefieldCaptureFailed) continue;
    const player = payload.reviewSnapshot?.activePlayerId;
    const key = kind === 'phase' ? ['phase',payload.round,payload.turn,player,payload.previousPhase].join('-') :
      kind === 'round' ? 'round-'+payload.round : kind;
    if (seen.has(key)) continue;
    seen.add(key);
    const saved = payload.battlefieldSnapshot;
    if (kind === 'deployment') layout = saved?.layout ?? null;
    const snapshot = kind === 'phase' && saved?.markers ? expandPhase(saved,payload.reviewSnapshot,layout) : saved;
    const name = snapshot?.players?.find?.(p=>p.id===player)?.name ?? player ?? 'Unknown';
    const label = kind === 'phase' ? 'Round '+payload.round+' · '+name+' · End of '+payload.previousPhase :
      kind === 'deployment' ? 'After deployment' :
      kind === 'round' ? 'End of round '+payload.round : 'Final battlefield';
    results.push({key,label,snapshot:snapshot?.version === 1 && snapshot.kind === kind &&
      Array.isArray(snapshot.units) && Array.isArray(snapshot.players) && Array.isArray(snapshot.objectives) ? snapshot : null,
      failed:payload.battlefieldCaptureFailed === true});
  }
  return results;
}
