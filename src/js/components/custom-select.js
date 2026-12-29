/**
 * Dropdown select custom (D-052) – menggantikan tampilan dropdown bawaan browser.
 *
 * Struktur (dirender oleh form.js → select()):
 *   <div data-custom-select>
 *     <select data-native-select class="sr-only" …>   ← sumber nilai (name, value, event change)
 *     <button data-select-trigger …>                  ← tombol yang terlihat
 *   </div>
 *
 * - <select> asli tetap menjadi sumber kebenaran: halaman membaca `select.value`, mendengar
 *   event `change`, dan test dapat memakai selectOption() seperti biasa.
 * - Panel opsi dirender ke <body> dengan position: fixed agar tidak terpotong container
 *   ber-overflow (tabel, modal, panel filter).
 * - Pola aksesibilitas "select-only combobox": fokus tetap di tombol, opsi aktif lewat
 *   aria-activedescendant. Keyboard: ↑ ↓ Home End Enter Spasi Esc Tab, serta ketik huruf.
 */
import { escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';

const VALUE_DESC = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
const INDEX_DESC = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');

let open = null; // { wrapper, native, trigger, panel, active }
let uid = 0;

/* ---------- sinkronisasi label ---------- */

export function syncSelect(wrapper) {
  const native = wrapper.querySelector('[data-native-select]');
  const trigger = wrapper.querySelector('[data-select-trigger]');
  if (!native || !trigger) return;
  const opt = native.options[native.selectedIndex];
  const label = trigger.querySelector('[data-select-label]');
  label.textContent = opt ? opt.text : '';
  label.classList.toggle('text-slate-500', !native.value);
  label.classList.toggle('text-slate-800', Boolean(native.value));
  trigger.disabled = native.disabled;
}

/** Pasang penyadap setter value/selectedIndex agar label ikut berubah saat nilai diubah lewat kode. */
function enhance(wrapper) {
  if (wrapper.dataset.enhanced) return;
  wrapper.dataset.enhanced = 'true';
  const native = wrapper.querySelector('[data-native-select]');
  if (!native) return;
  Object.defineProperty(native, 'value', {
    configurable: true,
    get() {
      return VALUE_DESC.get.call(this);
    },
    set(v) {
      VALUE_DESC.set.call(this, v);
      syncSelect(wrapper);
    },
  });
  Object.defineProperty(native, 'selectedIndex', {
    configurable: true,
    get() {
      return INDEX_DESC.get.call(this);
    },
    set(v) {
      INDEX_DESC.set.call(this, v);
      syncSelect(wrapper);
    },
  });
  syncSelect(wrapper);
}

function enhanceAll(root) {
  if (root instanceof Element && root.matches('[data-custom-select]')) enhance(root);
  root.querySelectorAll?.('[data-custom-select]:not([data-enhanced])').forEach(enhance);
}

/* ---------- panel ---------- */

function enabledIndexes(native) {
  return Array.from(native.options).map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
}

function renderPanel(state) {
  const { native, panel, active } = state;
  panel.innerHTML = Array.from(native.options)
    .map((o, i) => {
      const selected = i === native.selectedIndex;
      return `<li role="option" id="${panel.id}-o${i}" data-index="${i}" aria-selected="${selected}"${o.disabled ? ' aria-disabled="true"' : ''}
        class="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${
          o.disabled ? 'cursor-not-allowed text-slate-400' : selected ? 'font-semibold text-primary-600' : 'text-slate-700'
        } ${i === active ? 'bg-primary-50' : ''}">
        <span class="truncate">${escapeHtml(o.text)}</span>
        ${selected ? `<span class="shrink-0 text-primary-500">${icon('check', { size: 'sm', strokeWidth: 2.5 })}</span>` : ''}
      </li>`;
    })
    .join('');
  state.trigger.setAttribute('aria-activedescendant', active >= 0 ? `${panel.id}-o${active}` : '');
  panel.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
}

function position(state) {
  const { trigger, panel } = state;
  const r = trigger.getBoundingClientRect();
  const gap = 6;
  const vh = window.innerHeight;
  panel.style.minWidth = `${r.width}px`;
  panel.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, panel.offsetWidth) - 8))}px`;
  const below = vh - r.bottom - gap - 8;
  const above = r.top - gap - 8;
  const maxH = Math.min(256, Math.max(below, above));
  panel.style.maxHeight = `${maxH}px`;
  const h = Math.min(panel.scrollHeight, maxH);
  panel.style.top = below >= h || below >= above ? `${r.bottom + gap}px` : `${r.top - gap - h}px`;
}

function openPanel(wrapper) {
  closePanel();
  const native = wrapper.querySelector('[data-native-select]');
  const trigger = wrapper.querySelector('[data-select-trigger]');
  if (!native || trigger.disabled) return;
  uid += 1;
  const panel = document.createElement('ul');
  panel.id = `select-panel-${uid}`;
  panel.setAttribute('role', 'listbox');
  panel.setAttribute('aria-label', trigger.getAttribute('aria-label') || 'Pilihan');
  panel.className = 'fixed z-[75] animate-fade-in overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-(--shadow-overlay)';
  document.body.appendChild(panel);
  open = { wrapper, native, trigger, panel, active: native.selectedIndex >= 0 ? native.selectedIndex : enabledIndexes(native)[0] ?? -1 };
  trigger.setAttribute('aria-expanded', 'true');
  trigger.setAttribute('aria-controls', panel.id);
  renderPanel(open);
  position(open);
  window.addEventListener('keydown', onKeyCapture, true);
}

export function closePanel({ focus = false } = {}) {
  if (!open) return;
  const { trigger, panel } = open;
  panel.remove();
  trigger.setAttribute('aria-expanded', 'false');
  trigger.removeAttribute('aria-activedescendant');
  trigger.removeAttribute('aria-controls');
  window.removeEventListener('keydown', onKeyCapture, true);
  open = null;
  if (focus) trigger.focus();
}

function choose(index) {
  if (!open) return;
  const { native } = open;
  const opt = native.options[index];
  if (!opt || opt.disabled) return;
  const changed = native.selectedIndex !== index;
  native.selectedIndex = index;
  closePanel({ focus: true });
  if (changed) {
    native.dispatchEvent(new Event('input', { bubbles: true }));
    native.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

function move(delta) {
  const list = enabledIndexes(open.native);
  if (!list.length) return;
  const pos = list.indexOf(open.active);
  const next = pos < 0 ? list[0] : list[Math.min(list.length - 1, Math.max(0, pos + delta))];
  open.active = next;
  renderPanel(open);
}

let typed = '';
let typedTimer;
function typeahead(char) {
  typed += char.toLowerCase();
  clearTimeout(typedTimer);
  typedTimer = setTimeout(() => (typed = ''), 600);
  const opts = Array.from(open.native.options);
  const start = open.active + (typed.length === 1 ? 1 : 0);
  const order = [...opts.slice(start), ...opts.slice(0, start)];
  const hit = order.find((o) => !o.disabled && o.text.toLowerCase().startsWith(typed));
  if (hit) {
    open.active = hit.index;
    renderPanel(open);
  }
}

/** Keydown saat panel terbuka – capture di window agar Esc tidak ikut menutup modal/drawer. */
function onKeyCapture(e) {
  if (!open || document.activeElement !== open.trigger) return;
  const handled = () => {
    e.preventDefault();
    e.stopPropagation();
  };
  switch (e.key) {
    case 'ArrowDown':
      handled();
      move(1);
      break;
    case 'ArrowUp':
      handled();
      move(-1);
      break;
    case 'Home':
      handled();
      move(-Infinity);
      break;
    case 'End':
      handled();
      move(Infinity);
      break;
    case 'Enter':
    case ' ':
      handled();
      choose(open.active);
      break;
    case 'Escape':
      handled();
      closePanel({ focus: true });
      break;
    case 'Tab':
      closePanel();
      break;
    default:
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        handled();
        typeahead(e.key);
      }
  }
}

/* ---------- inisialisasi global ---------- */

export function initCustomSelects(root = document) {
  enhanceAll(document.body);
  new MutationObserver((mutations) => {
    mutations.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && enhanceAll(n)));
    // Tombol pemicu hilang (mis. pindah halaman) → tutup panel yang tertinggal.
    if (open && !document.body.contains(open.trigger)) closePanel();
  }).observe(document.body, { childList: true, subtree: true });

  root.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    const trigger = target.closest('[data-select-trigger]');
    if (trigger) {
      const wrapper = trigger.closest('[data-custom-select]');
      if (open?.wrapper === wrapper) closePanel({ focus: true });
      else openPanel(wrapper);
      return;
    }
    const option = open && target.closest(`#${open.panel.id} [role="option"]`);
    if (option) {
      choose(Number(option.dataset.index));
      return;
    }
    // Klik label → fokus ke tombol (bukan <select> tersembunyi)
    const label = target.closest('label[for]');
    if (label) {
      const native = document.getElementById(label.htmlFor);
      if (native?.matches('[data-native-select]')) {
        e.preventDefault();
        native.closest('[data-custom-select]')?.querySelector('[data-select-trigger]')?.focus();
      }
    }
    if (open && !target.closest(`#${open.panel.id}`)) closePanel();
  });

  // Jaga fokus di tombol saat memilih dengan mouse/sentuh
  root.addEventListener('pointerdown', (e) => {
    if (open && e.target instanceof Element && e.target.closest(`#${open.panel.id}`)) e.preventDefault();
  });

  root.addEventListener('pointermove', (e) => {
    const option = open && e.target instanceof Element ? e.target.closest(`#${open.panel.id} [role="option"]:not([aria-disabled])`) : null;
    if (option && Number(option.dataset.index) !== open.active) {
      open.active = Number(option.dataset.index);
      renderPanel(open);
    }
  });

  // Buka dengan keyboard saat tombol fokus dan panel tertutup
  root.addEventListener('keydown', (e) => {
    const trigger = e.target instanceof Element ? e.target.closest('[data-select-trigger]') : null;
    if (!trigger || open) return;
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      openPanel(trigger.closest('[data-custom-select]'));
    }
  });

  // Nilai diubah dari luar (mis. selectOption pada test, form reset) → perbarui label
  root.addEventListener('change', (e) => {
    const wrapper = e.target instanceof Element ? e.target.closest('[data-custom-select]') : null;
    if (wrapper) syncSelect(wrapper);
  });
  root.addEventListener('reset', (e) => {
    setTimeout(() => e.target.querySelectorAll?.('[data-custom-select]').forEach(syncSelect));
  });

  window.addEventListener('resize', () => closePanel());
  window.addEventListener(
    'scroll',
    (e) => {
      if (!open || (e.target instanceof Element && e.target.closest(`#${open.panel.id}`))) return;
      if (!document.body.contains(open.trigger)) closePanel();
      else position(open);
    },
    true,
  );
}
