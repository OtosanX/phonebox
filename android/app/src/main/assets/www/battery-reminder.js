const SnoozeMs = 15 * 60_000;
const AutoDismissMs = 3000;
const StorageKey = 'batteryReminder';

export function batteryReminder({ store, t }) {
  let state = store.get(StorageKey, {}) || {};
  let card = null;
  let dismissTimer = null;
  const save = (patch) => {
    state = { ...state, ...patch };
    store.set(StorageKey, state);
  };
  const cancelDismiss = () => {
    if (dismissTimer !== null) clearTimeout(dismissTimer);
    dismissTimer = null;
  };
  const hide = () => {
    cancelDismiss();
    if (card) card.remove();
    card = null;
  };

  return (charge, route, battery) => {
    if (charge?.reminders !== true) {
      if (Object.keys(state).length) {
        state = {};
        store.set(StorageKey, state);
      }
      hide();
      return;
    }
    if (state.muted || !battery || typeof battery.plugged !== 'boolean' ||
        !Number.isFinite(battery.level) || battery.level < 0 || battery.level > 100) {
      hide();
      return;
    }

    if (battery.plugged) {
      if (route === 'usb' && (!state.usb || state.unplugged)) save({ usb: true, unplugged: false });
      // Recharging outside USB after an unplug ends the session, even offline.
      if (route !== 'usb' && state.usb && state.unplugged)
        save({ usb: false, unplugged: false });
    } else if (state.usb && !state.unplugged) {
      save({ unplugged: true });
    }
    const action = !state.usb ? null : battery.plugged ? route === 'usb' ? 'unplug' : null : 'plug';
    const reached = action === 'unplug' ? battery.level >= charge.max : battery.level <= charge.min;
    const now = Date.now();
    const limitsChanged = state.min !== charge.min || state.max !== charge.max;
    const snoozeEnded = state.snoozeUntil > 0 && now >= state.snoozeUntil;
    // Keep the prompt stable if the reading fluctuates while the cable is in the same state.
    const sameEvent = action !== null && state.kind === action && !limitsChanged && !snoozeEnded;
    const kind = reached || sameEvent ? action : null;
    if (kind !== (state.kind ?? null) || limitsChanged) {
      save({ kind, min: charge.min, max: charge.max, snoozeUntil: 0, dismissed: false });
      hide();
    } else if (snoozeEnded) {
      save({ snoozeUntil: 0 });
    }
    if (!kind || state.dismissed || now < (state.snoozeUntil || 0)) return;

    if (!card) {
      card = document.createElement('section');
      card.className = 'battery-reminder';
      card.setAttribute('aria-label', t('s.battery.title'));
      const title = document.createElement('strong');
      title.setAttribute('role', 'status');
      card.append(title);
      const actions = document.createElement('div');
      const button = (key, action) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.dataset.label = key;
        el.onclick = action;
        actions.append(el);
      };
      button('battery.reminder.snooze', () => { save({ snoozeUntil: Date.now() + SnoozeMs }); hide(); });
      button('battery.reminder.mute', () => { save({ muted: true }); hide(); });
      card.append(actions);
      document.body.append(card);
    }
    if (charge.reminderAutoDismiss !== true) {
      cancelDismiss();
    } else if (dismissTimer === null) {
      const shown = card;
      dismissTimer = setTimeout(() => {
        if (card !== shown) return;
        save({ dismissed: true });
        hide();
      }, AutoDismissMs);
    }
    const title = card.querySelector('strong');
    const message = t('battery.reminder.' + kind) + ' · ' + battery.level + '%';
    if (title.textContent !== message) title.textContent = message;
    for (const button of card.querySelectorAll('button')) {
      const label = t(button.dataset.label);
      if (button.textContent !== label) button.textContent = label;
    }
  };
}
