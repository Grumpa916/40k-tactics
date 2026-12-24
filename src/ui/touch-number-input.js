// A compact number control for touch entry. The hidden input keeps the existing
// form contract and distinguishes an untouched field from an entered zero.
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[c]));
const buttonStyle = 'min-width:44px;min-height:44px;border:1px solid #829498;border-radius:8px;background:#283c43;color:#f4f5ef;font-size:20px;font-weight:700;touch-action:manipulation';

export function renderTouchNumberInput(label, attributes) {
  const initial = attributes.match(/(?:^|\s)value="([^"]*)"/)?.[1] ?? '';
  const title = escapeHtml(label);
  return '<div data-touch-number data-number-label="'+title+'" style="display:grid;gap:4px;min-width:0">' +
    '<span>'+title+'</span><input type="hidden" data-touch-number-value '+attributes+'>' +
    '<div style="display:flex;gap:6px;align-items:stretch;max-width:320px">' +
    '<button type="button" data-touch-number-action="minus" aria-label="Decrease '+title+'" style="'+buttonStyle+'">−</button>' +
    '<button type="button" data-touch-number-action="edit" aria-label="Enter '+title+'" style="'+buttonStyle+';flex:1;min-width:64px;background:#e9d29b;color:#19242a">' +
    '<span data-touch-number-display>'+escapeHtml(initial || 'Choose')+'</span></button>' +
    '<button type="button" data-touch-number-action="plus" aria-label="Increase '+title+'" style="'+buttonStyle+'">+</button></div></div>';
}

function bounds(input) {
  const min = input.getAttribute('min'), max = input.getAttribute('max');
  return { min: min === null || min === '' ? 0 : Number(min), max: max === null || max === '' ? Infinity : Number(max) };
}
function writeValue(control, value) {
  const input = control.querySelector('[data-touch-number-value]');
  const {min,max} = bounds(input);
  if (value !== '' && (!Number.isInteger(value) || value < min || value > max)) return false;
  input.value = String(value);
  control.querySelector('[data-touch-number-display]').textContent = value === '' ? 'Choose' : String(value);
  input.dispatchEvent(new Event('input', {bubbles:true}));
  input.dispatchEvent(new Event('change', {bubbles:true}));
  return true;
}

function openNumberPad(control, opener) {
  const doc = control.ownerDocument;
  const input = control.querySelector('[data-touch-number-value]');
  const {min,max} = bounds(input);
  const dialog = doc.createElement('dialog');
  dialog.setAttribute('aria-label', control.getAttribute('data-number-label')+' number entry');
  dialog.style.cssText = 'position:fixed;inset:0;margin:auto;width:min(340px,90vw);max-height:90vh;overflow:auto;background:#1c2c32;color:#f4f5ef;border:2px solid #c4a268;border-radius:14px;padding:16px;z-index:10000';
  const digits = ['1','2','3','4','5','6','7','8','9','Clear','0','⌫'];
  dialog.innerHTML = '<h2 style="margin:0 0 8px;font-size:20px">'+escapeHtml(control.getAttribute('data-number-label'))+'</h2>' +
    '<output data-pad-display style="display:block;background:#111c21;color:#fff;padding:10px;border-radius:8px;text-align:center;font-size:28px;min-height:40px"></output>' +
    '<p data-pad-range style="margin:6px 0;font-size:14px"></p>' +
    '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px">' +
    digits.map(d=>'<button type="button" data-pad-key="'+d+'" style="'+buttonStyle+'">'+d+'</button>').join('')+'</div>' +
    '<div style="display:flex;gap:8px;margin-top:10px"><button type="button" data-pad-clear style="'+buttonStyle+';flex:1;font-size:16px">Clear value</button>' +
    '<button type="button" data-pad-cancel style="'+buttonStyle+';flex:1;font-size:16px">Cancel</button>' +
    '<button type="button" data-pad-done style="'+buttonStyle+';flex:1;background:#c4e99b;color:#17212b">Done</button></div>';
  let draft = input.value;
  const display = dialog.querySelector('[data-pad-display]');
  const range = dialog.querySelector('[data-pad-range]');
  const done = dialog.querySelector('[data-pad-done]');
  const refresh = () => {
    display.textContent = draft || '—';
    const value = Number(draft);
    const valid = draft !== '' && Number.isInteger(value) && value >= min && value <= max;
    done.disabled = !valid;
    range.textContent = 'Range '+min+(Number.isFinite(max) ? '–'+max : '+');
  };
  const close = () => { if(dialog.open && dialog.close) dialog.close(); else dialog.remove(); };
  dialog.addEventListener('close',()=>{dialog.remove();opener.focus();},{once:true});
  dialog.addEventListener('cancel',()=>{dialog.remove();opener.focus();},{once:true});
  dialog.addEventListener('click',event=>{
    event.stopPropagation();
    const key = event.target.closest('[data-pad-key]');
    if(key){
      const value = key.getAttribute('data-pad-key');
      if(value==='Clear')draft='';
      else if(value==='⌫')draft=draft.slice(0,-1);
      else if(draft.length<8)draft=String(Number(draft+value));
      refresh();
    } else if(event.target.closest('[data-pad-clear]') && writeValue(control,''))close();
    else if(event.target.closest('[data-pad-cancel]'))close();
    else if(event.target.closest('[data-pad-done]') && writeValue(control,Number(draft)))close();
  });
  doc.body.appendChild(dialog);
  refresh();
  if(dialog.showModal)dialog.showModal(); else dialog.setAttribute('open','');
}

export function handleTouchNumberInput(event, container) {
  const button = event.target?.closest?.('[data-touch-number-action]');
  if(!button || !container.contains(button))return false;
  const control = button.closest('[data-touch-number]');
  if(!control)return false;
  event.preventDefault?.();
  event.stopImmediatePropagation?.();
  const action = button.getAttribute('data-touch-number-action');
  if(action==='edit'){openNumberPad(control,button);return true;}
  const input = control.querySelector('[data-touch-number-value]');
  const {min,max} = bounds(input);
  const current = input.value === '' ? min : Number(input.value);
  writeValue(control,Math.max(min,Math.min(max,current+(action==='plus'?1:-1))));
  return true;
}
