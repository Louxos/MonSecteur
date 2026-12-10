/**
 * MonSecteur — page « Favoris et historique ».
 */

import {
  getFavoris,
  getHistorique,
  removeFavori,
  removeHistorique,
  clearFavoris,
  clearHistorique,
  storageAvailable,
} from './storage.js';
import { el, escapeHtml, toast, emptyState, icons, relativeDate } from './ui.js';

document.addEventListener('DOMContentLoaded', () => {
  const tabFavoris = document.getElementById('tab-favoris');
  const tabHistorique = document.getElementById('tab-historique');
  const panelFavoris = document.getElementById('panel-favoris');
  const panelHistorique = document.getElementById('panel-historique');
  const listFavoris = document.getElementById('favoris-list');
  const listHistorique = document.getElementById('historique-list');

  if (!storageAvailable()) {
    listFavoris.replaceChildren(
      el('div', { class: 'notice notice--warn' }, [
        el('span', { html: icons.alert, 'aria-hidden': 'true' }),
        el('div', {}, [
          el('strong', { text: 'Stockage local indisponible' }),
          el('p', {
            text:
              "Votre navigateur refuse l'enregistrement local (navigation privée ou blocage des cookies). Les favoris et l'historique ne peuvent pas être conservés sur cet appareil.",
          }),
        ]),
      ]),
    );
    return;
  }

  function activate(tab) {
    const isFavoris = tab === 'favoris';
    tabFavoris.setAttribute('aria-selected', isFavoris ? 'true' : 'false');
    tabHistorique.setAttribute('aria-selected', isFavoris ? 'false' : 'true');
    panelFavoris.hidden = !isFavoris;
    panelHistorique.hidden = isFavoris;
  }

  tabFavoris.addEventListener('click', () => activate('favoris'));
  tabHistorique.addEventListener('click', () => activate('historique'));

  function renderFavoris() {
    const favoris = getFavoris();
    document.getElementById('favoris-count').textContent = String(favoris.length);
    listFavoris.replaceChildren();

    if (!favoris.length) {
      listFavoris.append(
        emptyState({
          title: 'Aucun favori',
          message:
            "Enregistrez une adresse ou un établissement pour le retrouver ici. Vos favoris restent sur cet appareil.",
          icon: icons.star,
          action: el('a', {
            class: 'btn btn--primary',
            href: 'recherche-adresse.html',
            text: 'Rechercher une adresse',
          }),
        }),
      );
      return;
    }

    const bar = el('div', {
      style: 'display:flex;justify-content:space-between;align-items:center;gap:1rem;margin-bottom:1rem;flex-wrap:wrap',
    });
    bar.append(el('p', { class: 'small muted', text: `${favoris.length} favori(s) enregistré(s).` }));
    bar.append(
      el('button', {
        class: 'btn btn--secondary btn--sm',
        type: 'button',
        html: `${icons.trash}<span>Tout effacer</span>`,
        onclick: () => {
          if (!confirm('Supprimer tous vos favoris ? Cette action est définitive.')) return;
          clearFavoris();
          renderFavoris();
          toast('Favoris supprimés.', { type: 'success' });
        },
      }),
    );
    listFavoris.append(bar);

    favoris.forEach((item) => {
      const row = el('div', { class: 'list-item' }, [
        el('div', { class: 'list-item__body' }, [
          el('p', { class: 'list-item__title' }, [
            item.url
              ? el('a', { href: item.url, text: item.label })
              : document.createTextNode(item.label),
          ]),
          el('p', {
            class: 'list-item__meta',
            text: [
              item.type === 'adresse' ? 'Adresse' : 'Établissement',
              item.subtitle,
              relativeDate(item.createdAt),
            ]
              .filter(Boolean)
              .join(' · '),
          }),
        ]),
        el('div', { class: 'list-item__actions' }, [
          el('button', {
            class: 'icon-btn icon-btn--danger',
            type: 'button',
            title: 'Supprimer ce favori',
            'aria-label': `Supprimer le favori ${item.label}`,
            html: icons.trash,
            onclick: () => {
              removeFavori(item.id);
              renderFavoris();
              toast('Favori supprimé.', { type: 'success' });
            },
          }),
        ]),
      ]);
      listFavoris.append(row);
    });
  }

  function renderHistorique() {
    const historique = getHistorique();
    document.getElementById('historique-count').textContent = String(historique.length);
    listHistorique.replaceChildren();

    if (!historique.length) {
      listHistorique.append(
        emptyState({
          title: 'Aucun historique',
          message: 'Vos dernières recherches apparaîtront ici.',
          icon: icons.history,
        }),
      );
      return;
    }

    const bar = el('div', {
      style: 'display:flex;justify-content:space-between;align-items:center;gap:1rem;margin-bottom:1rem;flex-wrap:wrap',
    });
    bar.append(el('p', { class: 'small muted', text: 'Les 30 dernières recherches.' }));
    bar.append(
      el('button', {
        class: 'btn btn--secondary btn--sm',
        type: 'button',
        html: `${icons.trash}<span>Effacer l’historique</span>`,
        onclick: () => {
          if (!confirm('Effacer tout l’historique de recherche ?')) return;
          clearHistorique();
          renderHistorique();
          toast('Historique effacé.', { type: 'success' });
        },
      }),
    );
    listHistorique.append(bar);

    historique.forEach((item) => {
      listHistorique.append(
        el('div', { class: 'list-item' }, [
          el('div', { class: 'list-item__body' }, [
            el('p', { class: 'list-item__title' }, [
              item.url
                ? el('a', { href: item.url, text: item.label })
                : document.createTextNode(item.label),
            ]),
            el('p', {
              class: 'list-item__meta',
              text: [item.type === 'adresse' ? 'Adresse' : 'Établissement', item.subtitle, relativeDate(item.timestamp)]
                .filter(Boolean)
                .join(' · '),
            }),
          ]),
          el('div', { class: 'list-item__actions' }, [
            el('button', {
              class: 'icon-btn icon-btn--danger',
              type: 'button',
              title: 'Supprimer cette recherche',
              'aria-label': `Supprimer ${item.label}`,
              html: icons.trash,
              onclick: () => {
                removeHistorique(item.id);
                renderHistorique();
              },
            }),
          ]),
        ]),
      );
    });
  }

  renderFavoris();
  renderHistorique();
});
