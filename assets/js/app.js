/**
 * MonSecteur — comportements partagés par toutes les pages.
 */

import { icons } from './ui.js';
import { SITE } from './config.js';
import { initScrollReveal } from './scroll-reveal.js';

function initMobileNav() {
  const toggle = document.querySelector('.nav--mobile-toggle');
  const menu = document.querySelector('.nav--mobile');
  if (!toggle || !menu) return;
  toggle.innerHTML = icons.menu;
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'menu-mobile');
  menu.id = 'menu-mobile';
  toggle.addEventListener('click', () => {
    const open = menu.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
}

function initCurrentYear() {
  const year = String(new Date().getFullYear());
  document.querySelectorAll('[data-current-year]').forEach((node) => {
    node.textContent = year;
  });
}

function initScrollAnimations() {
  try {
    initScrollReveal();
  } catch {
    /* sans révélation, la page reste simplement statique */
  }
}

function initAppVersion() {
  document.querySelectorAll('[data-app-version]').forEach((node) => {
    node.textContent = SITE.version;
  });
}

function initExternalLinks() {
  document.querySelectorAll('a[target="_blank"]').forEach((link) => {
    if (!link.rel.includes('noopener')) link.rel = 'noopener noreferrer';
  });
}

function initFooterBrand() {
  // Le pied de page contient le logo inversé ; on l'injecte s'il est absent.
  const slot = document.querySelector('[data-footer-logo]');
  if (!slot) return;
  slot.innerHTML =
    '<img src="assets/img/logo-tricolore-dark.svg" alt="MonSecteur — votre adresse, vos établissements" width="320" height="64" loading="lazy">';
}

document.addEventListener('DOMContentLoaded', () => {
  initMobileNav();
  initCurrentYear();
  initAppVersion();
  initScrollAnimations();
  initExternalLinks();
  initFooterBrand();
});
