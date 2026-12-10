/**
 * MonSecteur — menu déroulant de suggestions d'établissements.
 *
 * Comportement synchronisé avec la combobox d'adresses (autocomplete.js) :
 * mêmes classes CSS, mêmes raccourcis clavier, rôles ARIA équivalents.
 */

import { searchSchools } from './api.js';
import { LEVELS } from './config.js';
import { escapeHtml, icons } from './ui.js';

const DEBOUNCE_MS = 300;
const MIN_CHARS = 2;

/**
 * @param {HTMLInputElement} input  champ de saisie du nom
 * @param {object} options
 * @param {() => string} options.getFilter   condition ODSQL du niveau choisi
 * @param {(school: object) => void} options.onSelect  sélection d'une suggestion
 */
export function attachSchoolSuggestions(input, { getFilter, onSelect } = {}) {
  const wrapper = input.closest('.search-field') || input.parentElement;
  const list = document.createElement('ul');
  list.className = 'suggestions';
  list.setAttribute('role', 'listbox');
  list.id = `${input.id || 'school'}-suggestions`;
  wrapper.append(list);

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', list.id);
  input.setAttribute('aria-autocomplete', 'list');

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

  function highlight(index) {
    activeIndex = index;
    [...list.children].forEach((li, i) => {
      li.classList.toggle('is-active', i === index);
      li.setAttribute('aria-selected', i === index ? 'true' : 'false');
    });
    if (list.children[index]) {
      input.setAttribute('aria-activedescendant', list.children[index].id);
    }
  }

  function render(schools) {
    items = schools;
    activeIndex = -1;
    list.replaceChildren();
    schools.forEach((school, index) => {
      const li = document.createElement('li');
      li.className = 'suggestions__item';
      li.setAttribute('role', 'option');
      li.id = `${list.id}-${index}`;
      li.setAttribute('aria-selected', 'false');
      const level = LEVELS[school.level]?.label || 'Établissement';
      li.innerHTML = `<span class="suggestions__icon">${icons.school}</span><span>` +
        `<span class="suggestions__main">${escapeHtml(school.nom)}</span><br>` +
        `<span class="suggestions__meta">${escapeHtml(
          [level, school.commune, school.codePostal].filter(Boolean).join(' · '),
        )}</span></span>`;
      li.addEventListener('mousedown', (event) => {
        event.preventDefault(); // évite le blur avant le clic
        if (onSelect) onSelect(school);
      });
      list.append(li);
    });
    if (schools.length) {
      list.classList.add('is-open');
      input.setAttribute('aria-expanded', 'true');
    } else {
      close();
    }
  }

  async function run(query) {
    if (controller) controller.abort();
    controller = new AbortController();
    try {
      const schools = await searchSchools(query, {
        filter: getFilter ? getFilter() : '',
        limit: 8,
        signal: controller.signal,
      });
      render(schools.filter((s) => s.uai));
    } catch (error) {
      if (error.kind === 'abort') return;
      close(); // les suggestions sont un confort : jamais bloquant
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const query = input.value.trim();
    if (query.length < MIN_CHARS) {
      clearTimeout(timer);
      close();
      return;
    }
    timer = setTimeout(() => run(query), DEBOUNCE_MS);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!items.length) return;
      highlight((activeIndex + 1) % items.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!items.length) return;
      highlight(activeIndex <= 0 ? items.length - 1 : activeIndex - 1);
    } else if (event.key === 'Enter') {
      if (activeIndex >= 0 && items[activeIndex]) {
        event.preventDefault();
        if (onSelect) onSelect(items[activeIndex]);
      }
      // sinon : comportement normal du formulaire (recherche complète)
    } else if (event.key === 'Escape') {
      close();
    } else if (event.key === 'Tab') {
      close();
    }
  });

  input.addEventListener('blur', () => {
    setTimeout(() => close(), 150);
  });

  return { close };
}
