function nicknameOf(unit) {
  return String(unit?.nickname ?? unit?.metadata?.nickname ?? '').trim();
}
function peerKey(unit) {
  return String(unit?.datasheetId ?? unit?.metadata?.datasheetId ?? unit?.name ?? '').trim();
}
function modelCountOf(unit) {
  const count = Number(unit?.modelCount ?? unit?.metadata?.modelCount);
  return Number.isInteger(count) && count > 0 ? count : 1;
}
function pointsText(unit) {
  const points = unit?.points ?? unit?.metadata?.points;
  return points == null || points === '' ? 'points unknown' : points + ' pts';
}

/**
 * Label for choosing or listing a unit. A nickname is enough when it is unique.
 * Duplicate datasheets otherwise get a roster ordinal, model count, and points.
 */
export function unitChoiceLabel(unit, units = []) {
  const list = Array.isArray(units) ? units : [];
  const base = String(unit?.name || unit?.instanceLabel || 'Unit');
  const key = peerKey(unit);
  const peers = key ? list.filter(item => peerKey(item) === key) : [unit];
  const models = modelCountOf(unit);
  const stats = models + (models === 1 ? ' model' : ' models') + ' · ' + pointsText(unit);
  const nickname = nicknameOf(unit);
  if (nickname) {
    const titled = nickname + ' · ' + base;
    const sameNick = list.filter(item => (unit.ownerId==null || item.ownerId===unit.ownerId) && nicknameOf(item).toLowerCase() === nickname.toLowerCase());
    if (sameNick.length < 2) return titled;
    const ordinal = sameNick.findIndex(item => item?.id === unit?.id) + 1;
    return titled + ' #' + (ordinal || 1) + ' · ' + stats;
  }
  if (peers.length < 2) return base;
  const ordinal = peers.findIndex(item => item?.id === unit?.id) + 1;
  return base + ' #' + (ordinal || 1) + ' · ' + stats;
}
