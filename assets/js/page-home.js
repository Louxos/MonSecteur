/**
 * MonSecteur — page d'accueil : recherche rapide d'adresse.
 */

import { searchAddresses } from './api.js';
import { createAddressAutocomplete } from './autocomplete.js';
import { toast } from './ui.js';

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('home-search-form');
  const input = document.getElementById('home-address-input');
  if (!form || !input) return;

  const go = (address) => {
    const params = new URLSearchParams();
    params.set('q', address.label);
    if (address.citycode) params.set('citycode', address.citycode);
    window.location.href = `recherche-adresse.html?${params.toString()}`;
  };

  createAddressAutocomplete(input, {
    onSelect: go,
    onError: () =>
      toast("Le service d'adresses est momentanément indisponible.", { type: 'error' }),
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = input.value.trim();
    if (query.length < 3) {
      toast('Saisissez une adresse complète (au moins 3 caractères).', { type: 'error' });
      input.focus();
      return;
    }
    searchAddresses(query, { limit: 8 })
      .then((results) => {
        if (!results.length) {
          toast("Aucune adresse trouvée pour cette saisie.", { type: 'error' });
          return;
        }
        go(results[0]);
      })
      .catch(() => {
        toast("Le service d'adresses est momentanément indisponible.", { type: 'error' });
      });
  });
});
