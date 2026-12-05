import { getEligibleBodyguards } from "../state/leader-bodyguard-attachments.js";
import { escapeHtml } from "./army-builder-html.js";
import { unitChoiceLabel } from "./army-unit-choice-label.js";
function choiceLabel(unit, roster) {
  return escapeHtml(unitChoiceLabel(unit, roster?.units ?? []));
}
export function renderAttachmentControls(unit, current, busy) {
    const attachedBodyguard = unit.attachedToBodyguardId
      ? current?.units.find((candidate) => candidate.id === unit.attachedToBodyguardId)
      : null;
    const attachedLeaders = (unit.attachedLeaderIds ?? [])
      .map((id) => current?.units.find((candidate) => candidate.id === id))
      .filter(Boolean);
    const isLeader = unit.datasheet?.leader?.isLeader === true;
    const role = unit.datasheet?.leader?.support === true ? 'Support' : 'Leader';
    const isBodyguard = unit.datasheet?.bodyguard?.canReceiveLeader !== undefined ||
      unit.datasheet?.bodyguard?.maxAttachedLeaders !== undefined;
    if (!isLeader && !isBodyguard && !attachedBodyguard && attachedLeaders.length === 0) return "";
    let html = '<section class="army-roster-panel__attachments" aria-label="Leader and Bodyguard attachments"><strong>Leader / Bodyguard</strong>';
    if (attachedBodyguard) {
      html += '<p>Attached to: ' + choiceLabel(attachedBodyguard, current) + '</p>' +
        '<button type="button" data-detach-leader="' + escapeHtml(unit.id) + '" ' + (busy ? "disabled" : "") + '>Detach ' + role + '</button>';
    } else if (isLeader) {
      let eligible = [];
      try { eligible = getEligibleBodyguards(current, unit.id); } catch { eligible = []; }
      if (eligible.length) {
        html += '<label>Attach to Bodyguard<select data-bodyguard-choice="' + escapeHtml(unit.id) + '" ' + (busy ? "disabled" : "") + '><option value="">Choose verified Bodyguard…</option>' +
          eligible.map((bodyguard) => '<option value="' + escapeHtml(bodyguard.id) + '">' + choiceLabel(bodyguard, current) + '</option>').join("") +
          '</select></label><button type="button" data-attach-leader="' + escapeHtml(unit.id) + '" ' + (busy ? "disabled" : "") + '>Attach ' + role + '</button>';
      } else {
        html += '<p>No verified eligible Bodyguard is available. Pairings remain disabled until reviewed datasheet compatibility is recorded.</p>';
      }
    }
    if (isBodyguard) {
      html += '<p>' + (attachedLeaders.length
        ? 'Attached ' + (attachedLeaders.length === 1 ? (attachedLeaders[0].datasheet?.leader?.support ? 'Support: ' : 'Leader: ') : 'characters: ') + attachedLeaders.map((leader) => choiceLabel(leader, current)).join(", ")
        : 'No Leader attached') + '</p>';
    }
    html += '</section>';
    return html;
  }

/** Compact attach/detach control for a leader row. Bodyguard rows stay quiet. */
export function renderCompactLeaderAttach(unit, roster) {
  const isLeader = unit?.datasheet?.leader?.isLeader === true || Boolean(unit?.attachedToBodyguardId);
  if (!isLeader) return '';
  if (unit.attachedToBodyguardId) {
    const bodyguard = roster?.units?.find((candidate) => candidate.id === unit.attachedToBodyguardId);
    return '<div class="ab-leader-attach"><button type="button" data-detach-leader="' + escapeHtml(unit.id) + '"' +
      (bodyguard ? ' aria-label="Detach from ' + choiceLabel(bodyguard, roster) + '"' : '') + '>Detach</button></div>';
  }
  let eligible = [];
  try { eligible = getEligibleBodyguards(roster, unit.id); } catch { eligible = []; }
  if (!eligible.length) return '';
  return '<div class="ab-leader-attach"><label>Attach<select data-bodyguard-choice="' + escapeHtml(unit.id) + '" aria-label="Attach ' + escapeHtml(unit.name) + ' to a bodyguard"><option value="">Bodyguard…</option>' +
    eligible.map((bodyguard) => '<option value="' + escapeHtml(bodyguard.id) + '">' + choiceLabel(bodyguard, roster) + '</option>').join('') +
    '</select></label><button type="button" data-attach-leader="' + escapeHtml(unit.id) + '">Attach</button></div>';
}

