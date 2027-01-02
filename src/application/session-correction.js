const LABELS = {
  'rules.record_reminder_use': 'rule reminder use',
  'custodes.record_venatari_ability_use': 'rule reminder use',
  'custodes.record_guardians_stratagem_use': 'rule reminder use',
  'custodes.record_detachment_stratagem_use': 'rule reminder use',
  'unit.embark': 'embarkation',
  'unit.transfer_map_reserve': 'reserve transfer',
  'unit.resolve_emergency_disembark': 'Emergency Disembark',
  'unit.resolve_combat_disembark': 'Combat Disembark',
  'custodes.record_katah_use': 'rule reminder use',
  'unit.set_battle_note': 'unit note',
  'combat.resolve_attack': 'attack',
  'unit.record_casualty': 'casualty',
  'unit.refine_movement_action': 'movement refinement',
  'core.record_command_reroll': 'Command Re-roll',
  'space_marines.record_doctrine': 'Combat Doctrine',
  'space_marines.record_stratagem_use': 'rule reminder use',
  'fight.record_counteroffensive': 'Counteroffensive',
  'overwatch.record_use': 'Overwatch',
  'fight.record_pile_in': 'Pile In',
  'fight.record_consolidate': 'Consolidate',
  'battle_shock.record_test': 'Battle-shock test',
  'fight.record_heroic_intervention': 'Heroic Intervention',
  'charge.record_outcome': 'charge result', 'charge.decline': 'charge choice',
  'unit.normal_move': 'normal move', 'unit.advance': 'advance', 'unit.record_stationary': 'stationary choice',
  'unit.record_fall_back': 'fall back', 'battlefield_map.adjust_live_position': 'map move',
  'unit.adjust_wounds': 'wound adjustment', 'unit.confirm_vitals': 'target status correction', 'unit.clear_engagement': 'engagement correction', 'battle_shock.set_status': 'Battle-shock adjustment',
  'victory_points.record_award': 'VP award', 'victory_points.adjust': 'VP adjustment',
  'secondary_mission.record_score': 'secondary score',
  'objective.record_control': 'objective control', 'command_points.record_change': 'CP adjustment'
};
export function describeSessionCorrection(command, state) {
  const label = LABELS[command.type];
  if (!label) return null;
  const p = command.payload ?? {};
  const unit = id => state.units?.find(u => u.id === id)?.name ?? id;
  let detail = command.type === 'combat.resolve_attack'
    ? [unit(p.attackerId), '→', unit(p.allocationTargetId ?? p.targetId), '·', p.weapon?.name ?? 'weapon', '·', p.actualDamage ?? p.totalDamage ?? 0, 'damage'].join(' ')
    : label;
  if(command.type==='unit.embark')return {label,detail:unit(p.unitId)+' → '+unit(p.transportId)};
  if (['unit.resolve_emergency_disembark','unit.resolve_combat_disembark'].includes(command.type)) {
    detail = unit(p.unitId) + ' · ' + label;
  } else if (p.unitId && ['unit.record_casualty','unit.refine_movement_action','core.record_command_reroll','unit.normal_move','unit.advance','unit.record_stationary','unit.record_fall_back','battlefield_map.adjust_live_position'].includes(command.type)) {
    detail = unit(p.unitId) + ' · ' + label;
  } else if (command.type === 'charge.record_outcome') {
    detail = unit(p.unitId) + ' · Charge ' + (p.succeeded ? 'successful' : 'failed');
  } else if (command.type === 'charge.decline') {
    detail = unit(p.unitId) + ' · Did not charge';
  }
  return { label, detail };
}