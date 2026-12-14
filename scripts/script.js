'use strict';

/*
  Скрипт подключён с defer: выполняется после разбора HTML.
  Каждый блок сначала проверяет, что нужные элементы найдены,
  и только потом назначает обработчики.
*/
/* Overlay входа / регистрации */

const authOverlay = document.querySelector('#auth-overlay');
const openAuthButton = document.querySelector('#open-auth');
const loginSection = document.querySelector('#login-section');
const registerSection = document.querySelector('#register-section');

if (authOverlay && openAuthButton && loginSection && registerSection) {
  const authSections = [loginSection, registerSection];
  let lastFocused = null;

  const showSection = (target) => {
    authSections.forEach((section) => {
      section.hidden = section !== target;
    });

    const firstField = target.querySelector('input:not([type="checkbox"])');
    (firstField ?? target.querySelector('button, a'))?.focus();
  };

  const openOverlay = () => {
    lastFocused = document.activeElement;
    authOverlay.hidden = false;
    document.body.classList.add('body--locked');
    openAuthButton.setAttribute('aria-expanded', 'true');
    showSection(loginSection);
  };

  const closeOverlay = () => {
    authOverlay.hidden = true;
    authSections.forEach((section) => {
      section.hidden = true;
    });
    document.body.classList.remove('body--locked');
    openAuthButton.setAttribute('aria-expanded', 'false');

    if (lastFocused instanceof HTMLElement) lastFocused.focus();
  };

  openAuthButton.addEventListener('click', openOverlay);

  authOverlay.addEventListener('click', (event) => {
    // Закрытие: клик по затемнению или по крестику
    if (event.target === authOverlay || event.target.closest('.auth-form__close')) {
      closeOverlay();
      return;
    }

    // Переключение между формами по ссылкам внизу
    const link = event.target.closest('.auth-form__switch a');
    if (!link) return;

    event.preventDefault();
    const target = document.querySelector(link.getAttribute('href'));
    if (target && authSections.includes(target)) showSection(target);
  });

  document.addEventListener('keydown', (event) => {
    if (authOverlay.hidden) return;

    if (event.key === 'Escape') {
      closeOverlay();
      return;
    }

    // Ловушка фокуса: Tab не уходит за пределы открытой формы
    if (event.key === 'Tab') {
      const active = authSections.find((section) => !section.hidden);
      const focusable = active ? active.querySelectorAll('a[href], button, input') : [];
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
}