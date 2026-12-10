// December 9, 2026 official Update Log, Deathwatch Support (p26).
// The one-Kill-Team / one-Character exception applies to Space Marine chapter allies only.
import {getRosterDetachmentNames} from './roster-detachment-selection.js';
export const ALLIED_DETACHMENT_RULES = Object.freeze({
  deathwatch: Object.freeze({
    id: 'deathwatch',
    name: 'Deathwatch',
    confirmation: 'confirmed',
    pointsCap: null,
    detachmentCost: 1,
    sourceUrl:'https://40k-rules.warhammer-community.com/en/update-log',
    detachment:'Deathwatch Support',
    killTeamCap:1,
    characterCap:1,
    warlordAllowed: false
  })
});

export function alliedRuleForTag(tag, rules = ALLIED_DETACHMENT_RULES) {
  const key = String(tag ?? '').trim().toLowerCase();
  if (!key) return null;
  return Object.values(rules).find(rule => rule.name.toLowerCase() === key) ?? null;
}

/**
 * A Deathwatch tag on a matched parent-catalog unit outside ALLIED UNITS stays the
 * chapter tag used by Space Marine imports. Unmatched units, and units pasted under
 * ALLIED UNITS, become allied units.
 */
export function classifyImportedAlliedUnit(unit, rosterFaction, rules = ALLIED_DETACHMENT_RULES) {
  const tag = String(unit?.factionTag ?? unit?.dataSource?.factionTag ?? '').trim();
  const rule = alliedRuleForTag(tag, rules);
  if (!rule) return unit;
  if (tag.toLowerCase() === String(rosterFaction ?? '').trim().toLowerCase()) return unit;
  if (unit?.datasheetId && !unit.importedFromAlliedSection) return unit;
  return {
    ...unit,
    alliedFaction: rule.name,
    dataSource: unit.dataSource ? { ...unit.dataSource, alliedFaction: rule.name } : unit.dataSource
  };
}

export function assessAlliedDetachments(roster, rules = ALLIED_DETACHMENT_RULES) {
  const groups = new Map();
  const issues = [];
  for (const unit of roster?.units ?? []) {
    const rule = alliedRuleForTag(unit?.alliedFaction, rules);
    if (!rule) continue;
    if (!groups.has(rule.name)) groups.set(rule.name, { rule, units: [], points: 0, warlords: [] });
    const group = groups.get(rule.name);
    group.units.push(unit);
    if (Number.isFinite(unit.points)) group.points += unit.points;
    if (unit.isWarlord === true || unit.warlord === true) group.warlords.push(unit);
  }
  for (const group of groups.values()) {
    const rule = group.rule;
    if (rule.warlordAllowed === false && group.warlords.length) {
      issues.push({
        code: 'allied-warlord',
        severity: 'error',
        message: rule.name + ' allied units cannot be the army Warlord.'
      });
    }
    if (rule.pointsCap != null && group.points > rule.pointsCap) {
      issues.push({
        code: 'allied-points-cap',
        severity: 'error',
        message: rule.name + ' allies total ' + group.points + ' points, above the ' + rule.pointsCap + ' point cap.'
      });
    }
    if(rule.detachment){
      const selected=getRosterDetachmentNames(roster);
      if(String(roster?.faction??'').toLowerCase()!=='space marines'||!selected.includes(rule.detachment)){
        issues.push({code:'allied-detachment-required',severity:'error',message:'Deathwatch chapter allies require the Space Marines Deathwatch Support detachment.'});
      }
      let killTeams=0,characters=0;
      for(const unit of group.units){
        const keys=new Set([...(unit.datasheet?.keywords??[]),...(unit.keywords??[])].map(k=>String(k).toLowerCase()));
        const id=String(unit.datasheetId??'');
        const killTeam=keys.has('kill team')||id==='space-marines:deathwatch-terminator-squad'||/^space-marines:(decimus|fortis|indomitor|spectrus|talonstrike)-kill-team$/.test(id);
        const character=keys.has('character')||['space-marines:watch-master','space-marines:watch-captain-artemis'].includes(id);
        if(killTeam)killTeams++;
        if(character)characters++;
        if(!killTeam&&!character)issues.push({code:'allied-role-unverified',severity:'warning',message:(unit.name??'Deathwatch unit')+': confirm Deathwatch Kill Team or Character keyword eligibility; other units are not permitted by this exception.'});
        for(const upgrade of unit.unitUpgrades??[]){
          if(typeof upgrade==='object'&&upgrade.detachment&&upgrade.detachment!==rule.detachment)
            issues.push({code:'allied-enhancement-detachment',severity:'error',message:(unit.name??'Deathwatch unit')+': enhancements must come from Deathwatch Support.'});
          else if(typeof upgrade==='string'||!upgrade?.detachment)
            issues.push({code:'allied-enhancement-unverified',severity:'warning',message:(unit.name??'Deathwatch unit')+': confirm the enhancement belongs to Deathwatch Support.'});
        }
      }
      if(killTeams>rule.killTeamCap)issues.push({code:'allied-kill-team-cap',severity:'error',message:'Deathwatch Support permits only one allied Deathwatch Kill Team unit.'});
      if(characters>rule.characterCap)issues.push({code:'allied-character-cap',severity:'error',message:'Deathwatch Support permits only one allied Deathwatch Character unit.'});
    }
    if (rule.confirmation !== 'confirmed' && (rule.pointsCap == null || rule.detachmentCost == null)) {
      issues.push({
        code: 'allied-rules-unconfirmed',
        severity: 'warning',
        message: rule.name + ' ally points cap and detachment cost are not confirmed from a rules source in this app, so those limits are not enforced.'
      });
    }
  }
  return {
    detachments: [...groups.values()].map(group => ({
      faction: group.rule.name,
      unitIds: group.units.map(unit => unit.id),
      points: group.points,
      pointsCap: group.rule.pointsCap,
      detachmentCost: group.rule.detachmentCost,
      rulesConfirmed: group.rule.confirmation === 'confirmed'
    })),
    issues
  };
}
