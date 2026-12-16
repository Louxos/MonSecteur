/**
 * MonSecteur — révélation au défilement.
 *
 * Les blocs de contenu (cartes de résultats, encadrés, sections, fiches)
 * apparaissent en glissé doux lorsqu'ils entrent dans le viewport.
 *
 * Principe :
 * - le masquage n'est actif que si JavaScript a démarré la révélation
 *   (classe `reveal-ready` sur <html>) : sans JS, tout reste visible ;
 * - un MutationObserver capture aussi les contenus ajoutés dynamiquement
 *   (résultats de recherche, « Voir les N autres »…) ;
 * - `prefers-reduced-motion` et l'absence d'IntersectionObserver désactivent
 *   totalement l'effet.
 */

/* Blocs à révéler, statiques ou générés par les pages. */
const SELECTOR = [
  '.results-section',
  '.result-group',
  '.result-group > *',
  '.school-card',
  '.confidence',
  '.notice',
  '.local-data',
  '.list-item',
  '.address-summary',
  '.fiche__header',
  '.fiche__col',
  '.stack > *',
].join(', ');

const MAX_STAGGER = 4; // décalage appliqué aux 4 premiers blocs d'un lot

let observer = null;

function prepare(node, index) {
  if (node.classList.contains('reveal') || node.classList.contains('rise')) return;
  node.classList.add('reveal');
  if (index > 0) {
    node.style.transitionDelay = `${Math.min(index * 35, MAX_STAGGER * 35)}ms`;
  }
  observer.observe(node);
}

function scan(root) {
  if (!observer || !root || root.nodeType !== 1) return;
  if (root.matches(SELECTOR)) prepare(root, 0);
  root.querySelectorAll(SELECTOR).forEach((node, index) => prepare(node, index));
}

export function initScrollReveal() {
  const reduce =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || typeof window.IntersectionObserver === 'undefined') return;

  document.documentElement.classList.add('reveal-ready');
  observer = new window.IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    },
    // Déclenchement dès l'approche : la zone de détection s'étend 25 %
    // sous le bas de l'écran, seuil quasi nul — l'apparition accompagne
    // le défilement au lieu de le suivre avec du retard.
    { threshold: 0.01, rootMargin: '0px 0px 25% 0px' },
  );

  scan(document.body);

  /* Contenus ajoutés après coup (rendus async, boutons « Voir les N autres »). */
  const pending = new Set();
  let scheduled = false;
  const flush = () => {
    scheduled = false;
    pending.forEach((node) => scan(node));
    pending.clear();
  };
  new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType === 1 && !node.classList.contains('leaflet-container')) {
          pending.add(node);
        }
      });
    });
    if (pending.size && !scheduled) {
      scheduled = true;
      setTimeout(flush, 90);
    }
  }).observe(document.body, { childList: true, subtree: true });
}
