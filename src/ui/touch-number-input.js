// Touch entry keeps the form's existing values and avoids the device keyboard.
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[c]));
const buttonStyle = 'min-width:44px;min-height:44px;border:1px solid #829498;border-radius:8px;background:#283c43;color:#f4f5ef;font-size:20px;font-weight:700;touch-action:manipulation';
const padKeys = ['1','2','3','4','5','6','7','8','9','0'];

function numberPad(expanded) {
  return '<div data-touch-number-pad'+(expanded ? '' : ' hidden')+'>' +
    '<div style="display:grid;grid-template-columns:repeat(5,minmax(44px,1fr));gap:6px;max-width:360px">' +
    padKeys.map(key=>'<button type="button" data-touch-number-action="digit" data-touch-digit="'+key+'" style="'+buttonStyle+'">'+key+'</button>').join('') +
    '</div><div style="display:flex;gap:6px;margin-top:6px;max-width:360px">' +
    '<button type="button" data-touch-number-action="backspace" aria-label="Backspace" style="'+buttonStyle+'">⌫</button>' +
    '<button type="button" data-touch-number-action="clear" style="'+buttonStyle+';font-size:16px">Clear</button>' +
    '<button type="button" data-touch-number-action="done" style="'+buttonStyle+';font-size:16px;flex:1;background:#c4e99b;color:#17212b">Done</button></div>' +
    '<span data-touch-number-status role="status" style="font-size:14px"></span></div>';
}

export function renderTouchNumberInput(label, attributes, {stepperOnly = false} = {}) {
  const initial = attributes.match(/(?:^|\s)value="([^"]*)"/)?.[1] ?? '';
  const title = escapeHtml(label);
  const value=escapeHtml(initial || 'Choose');
  const center=stepperOnly
    ? '<output data-touch-number-display aria-live="polite" style="display:grid;place-items:center;min-width:48px;min-height:44px;border-radius:8px;background:#e9d29b;color:#19242a;font-size:20px;font-weight:700">'+value+'</output>'
    : '<button type="button" data-touch-number-action="edit" aria-label="Number pad for '+title+'" aria-expanded="false" style="'+buttonStyle+';flex:1;min-width:64px;background:#e9d29b;color:#19242a"><span data-touch-number-display>'+value+'</span> <small>Keypad</small></button>';
  return '<div data-touch-number data-number-label="'+title+'" data-touch-number-default="'+escapeHtml(initial)+'" data-touch-number-fresh style="display:grid;gap:4px;min-width:0">' +
    '<span>'+title+'</span><input type="hidden" data-touch-number-value '+attributes+'>' +
    '<div style="display:flex;gap:6px;align-items:stretch;max-width:320px">' +
    '<button type="button" data-touch-number-action="minus" aria-label="Decrease '+title+'" style="'+buttonStyle+'">−</button>' +
    center +
    '<button type="button" data-touch-number-action="plus" aria-label="Increase '+title+'" style="'+buttonStyle+'">+</button></div>' +
    (stepperOnly?'':numberPad(false))+'</div>';
}

function bounds(input) {
  const min = input.getAttribute('min'), max = input.getAttribute('max');
  return {min:min === null || min === '' ? 0 : Number(min), max:max === null || max === '' ? Infinity : Number(max)};
}

function writeValue(control, value) {
  const input = control.querySelector('[data-touch-number-value]');
  const {min,max} = bounds(input);
  if (value !== '' && (!Number.isInteger(value) || value < min || value > max)) return false;
  input.value = String(value);
  control.querySelector('[data-touch-number-display]').textContent = value === '' ? 'Choose' : String(value);
  const status=control.querySelector('[data-touch-number-status]');
  if(status) status.textContent = '';
  input.dispatchEvent(new Event('input', {bubbles:true}));
  input.dispatchEvent(new Event('change', {bubbles:true}));
  return true;
}

function setExpanded(control, expanded) {
  const pad=control.querySelector('[data-touch-number-pad]');
  const edit=control.querySelector('[data-touch-number-action="edit"]');
  if(!pad||!edit) return;
  pad.hidden = !expanded;
  edit.setAttribute('aria-expanded', String(expanded));
  control.style.gridColumn = expanded ? '1 / -1' : '';
  if (expanded) control.setAttribute('data-touch-number-fresh', '');
}

export function handleTouchNumberInput(event, container) {
  const button = event.target?.closest?.('[data-touch-number-action]');
  if (!button || !container.contains(button)) return false;
  const control = button.closest('[data-touch-number]');
  if (!control) return false;
  event.preventDefault?.();
  event.stopImmediatePropagation?.();
  const action = button.getAttribute('data-touch-number-action');
  const input = control.querySelector('[data-touch-number-value]');
  const {min,max} = bounds(input);
  if (action === 'edit') {
    const open = button.getAttribute('aria-expanded') !== 'true';
    if (open) container.querySelectorAll('[data-touch-number]').forEach(other=>setExpanded(other, false));
    setExpanded(control, open);
  } else if (action === 'done') {
    const initial = control.getAttribute('data-touch-number-default');
    if (input.value === '' && initial !== '') writeValue(control, Number(initial));
    setExpanded(control, false);
  } else if (action === 'minus' || action === 'plus') {
    const current = input.value === '' ? min : Number(input.value);
    writeValue(control, Math.max(min, Math.min(max, current + (action === 'plus' ? 1 : -1))));
    control.setAttribute('data-touch-number-fresh', '');
  } else if (action === 'clear') {
    const initial = control.getAttribute('data-touch-number-default');
    writeValue(control, initial === '' ? '' : Number(initial));
    control.setAttribute('data-touch-number-fresh', '');
  } else if (action === 'backspace') {
    const shortened = input.value.slice(0, -1);
    const initial = control.getAttribute('data-touch-number-default');
    writeValue(control, shortened === '' ? (initial === '' ? '' : Number(initial)) : Number(shortened));
    if (shortened === '') control.setAttribute('data-touch-number-fresh', '');
    else control.removeAttribute('data-touch-number-fresh');
  } else if (action === 'digit') {
    const digit = button.getAttribute('data-touch-digit');
    const fresh = control.hasAttribute('data-touch-number-fresh');
    const value = Number((fresh ? '' : input.value) + digit);
    if (writeValue(control, value)) control.removeAttribute('data-touch-number-fresh');
    else control.querySelector('[data-touch-number-status]').textContent =
      'Enter a number from '+min+(Number.isFinite(max) ? ' to '+max : ' or more')+'.';
  }
  return true;
}
