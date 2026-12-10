/**
 * MonSecteur — champ d'autocomplétion d'adresses.
 *
 * Implémente le motif ARIA « combobox » : listbox synchronisée avec le
 * champ, navigation au clavier, annonces pour les lecteurs d'écran.
 */

import { searchAddresses } from './api.js';
import { icons } from './ui.js';

const DEBOUNCE_MS = 320;
const MIN_CHARS = 3;

/**
 * @param {HTMLInputElement} input
 * @param {object} options
 * @param {(address: object) => void} options.onSelect
 */
export function createAddressAutocomplete(input, { onSelect, onError, hint } = {}) {
  const wrapper = input.closest('.search-field') || input.parentElement;
  const list = document.createElement('ul');
  list.className = 'suggestions';
  list.setAttribute('role', 'listbox');
  list.id = `${input.id || 'address'}-suggestions`;
  wrapper.append(list);

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', list.id);
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('autocomplete', 'street-address');
  input.setAttribute('aria-describedby', hint ? hint.id : '');

  let items = [];
  let activeIndex = -1;
  let timer = null;
  let controller = null;

  function close() {
    list.classList.remove('is-open');
    list.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    items = [];
    activeIndex = -1;
  }

  function renderStatus(text) {
    list.replaceChildren();
    const li = document.createElement('li');
    li.className = 'suggestions__status';
    li.textContent = text;
    list.append(li);
    list.classList.add('is-open');
    input.setAttribute('aria-expanded', 'true');
  }

  function renderResults(results) {
    items = results;
    activeIndex = -1;
    list.replaceChildren();
    results.forEach((address, index) => {
      const li = document.createElement('li');
      li.className = 'suggestions__item';
      li.setAttribute('role', 'option');
      li.id = `${list.id}-${index}`;
      li.setAttribute('aria-selected', 'false');
      li.innerHTML = `<span class="suggestions__icon">${icons.pin}</span><span><span class="suggestions__main">${
        address.label
      }</span><br><span class="suggestions__meta">${address.context || address.postcode || ''}</span></span>`;
      li.addEventListener('mousedown', (event) => {
        event.preventDefault();
        select(index);
      });
      list.append(li);
    });
    if (!results.length) {
      renderStatus("Aucune adresse trouvée. Vérifiez l'orthographe ou saisissez un code postal.");
      return;
    }
    list.classList.add('is-open');
    input.setAttribute('aria-expanded', 'true');
  }

  function highlight(index) {
    const options = list.querySelectorAll('.suggestions__item');
    options.forEach((option, i) => {
      const isActive = i === index;
      option.classList.toggle('is-active', isActive);
      option.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
    if (index >= 0 && options[index]) {
      input.setAttribute('aria-activedescendant', options[index].id);
      options[index].scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function select(index) {
    const address = items[index];
    if (!address) return;
    input.value = address.label;
    close();
    if (onSelect) onSelect(address);
  }

  async function run(query) {
    if (query.length < MIN_CHARS) {
      close();
      return;
    }
    if (controller) controller.abort();
    controller = new AbortController();
    renderStatus('Recherche en cours…');
    try {
      const results = await searchAddresses(query, { limit: 8, signal: controller.signal });
      renderResults(results);
    } catch (error) {
      if (error.kind === 'abort') return;
      renderStatus("Le service d'adresses est momentanément indisponible.");
      if (onError) onError(error);
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const query = input.value.trim();
    if (query.length < MIN_CHARS) {
      close();
      return;
    }
    timer = setTimeout(() => run(query), DEBOUNCE_MS);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!items.length) return;
      activeIndex = (activeIndex + 1) % items.length;
      highlight(activeIndex);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!items.length) return;
      activeIndex = activeIndex <= 0 ? items.length - 1 : activeIndex - 1;
      highlight(activeIndex);
    } else if (event.key === 'Enter') {
      if (activeIndex >= 0) {
        event.preventDefault();
        select(activeIndex);
      }
    } else if (event.key === 'Escape') {
      close();
    } else if (event.key === 'Tab') {
      close();
    }
  });

  input.addEventListener('blur', () => {
    setTimeout(() => close(), 150);
  });

  return {
    clear() {
      input.value = '';
      close();
    },
    focus() {
      input.focus();
    },
  };
}
