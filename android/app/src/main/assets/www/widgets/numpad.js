import { I18n, PREVIEW, api, h, haptic, online, t, toast } from '../main.js';
import { W } from '../registry.js';

// The three extending keys keep their physical keypad positions in every widget size.
const KEYS = [
  ['numlock', 'Num Lock', 'lock'], ['numpaddivide', '/'], ['numpadmultiply', '×'], ['numpadsubtract', '−'],
  ['numpad7', '7'], ['numpad8', '8'], ['numpad9', '9'], ['numpadadd', '+', 'plus'],
  ['numpad4', '4'], ['numpad5', '5'], ['numpad6', '6'],
  ['numpad1', '1'], ['numpad2', '2'], ['numpad3', '3'], ['numpadenter', 'Enter', 'enter'],
  ['numpad0', '0', 'zero'], ['numpaddecimal', '.'],
];

W.numpad = {
  create(box, { page, w, o }) {
    const grid = h('div', 'np-grid');
    const status = h('div', 'np-status', o.control === true ? '' : t('w.console.controlOff'));
    status.setAttribute('role', 'status');
    status.hidden = o.control === true;
    const base = `/widget/${encodeURIComponent(page.id)}/${encodeURIComponent(w.id)}/numpad/`;
    const pending = [];
    let sending = false;
    let alive = true;

    async function press(key) {
      if (PREVIEW) return;
      if (online === false) { toast(t('w.offline'), 'err'); return; }
      if (pending.length >= 16) return;
      haptic();
      pending.push(key);
      if (sending) return;
      sending = true;
      try {
        while (alive && pending.length) await api(base + pending.shift(), 'POST');
      } catch (_) {
        pending.length = 0;
        if (alive) toast(online === false ? t('w.offline') : I18n.tc('Could not send the key'), 'err');
      } finally {
        sending = false;
      }
    }

    for (const [key, cap, shape] of KEYS) {
      const button = h('button', shape ? `np-key np-${shape}` : 'np-key', I18n.tc(cap));
      button.type = 'button';
      button.disabled = o.control !== true;
      button.addEventListener('click', () => press(key));
      grid.appendChild(button);
    }
    box.append(grid, status);
    return { destroy() { alive = false; pending.length = 0; } };
  },
};
