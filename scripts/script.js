'use strict';

/*
  Скрипт подключён с defer: выполняется после разбора HTML.
  Каждый блок сначала проверяет, что нужные элементы найдены,
  и только потом назначает обработчики.
*/

/* Показ / скрытие пароля */

const passwordToggles = document.querySelectorAll('[data-password-toggle]');

const setPasswordVisible = (toggle, isVisible) => {
  const input = document.getElementById(toggle.getAttribute('aria-controls'));
  if (!input) return;

  input.type = isVisible ? 'text' : 'password';
  toggle.setAttribute('aria-pressed', String(isVisible));
  toggle.setAttribute('aria-label', isVisible ? 'Скрыть пароль' : 'Показать пароль');
};

passwordToggles.forEach((toggle) => {
  toggle.addEventListener('click', () => {
    setPasswordVisible(toggle, toggle.getAttribute('aria-pressed') !== 'true');
  });
});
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

    const firstField = target.querySelector('form:not([hidden]) input:not([type="checkbox"])');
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
    passwordToggles.forEach((toggle) => setPasswordVisible(toggle, false))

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
      const focusable = active
        ? [...active.querySelectorAll('a[href], button, input, select, textarea')]
            .filter((element) => !element.disabled && !element.closest('[hidden]'))
        : [];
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
/* Header: тень после прокрутки, скрытие при прокрутке вниз */

const header = document.querySelector('.site-header');

if (header) {
  let lastScrollY = window.scrollY;

  const updateHeader = () => {
    const currentScrollY = window.scrollY;
    const isScrollingDown = currentScrollY > lastScrollY;

    header.classList.toggle('site-header--scroll', currentScrollY > header.offsetHeight);
    header.classList.toggle('site-header--hidden', isScrollingDown && currentScrollY > header.offsetHeight);
    lastScrollY = currentScrollY;
  };

  window.addEventListener('scroll', updateHeader, { passive: true });
  updateHeader(); // страница может открыться уже прокрученной
}

/* Анимация цифр (годы в хронологии) при наведении */

const timelineCards = document.querySelectorAll('.timeline-card');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (timelineCards.length > 0 && !prefersReducedMotion) {
  const DURATION = 700;

  timelineCards.forEach((card) => {
    const yearElement = card.querySelector('.timeline-card__year');
    if (!yearElement) return;

    const finalText = yearElement.textContent.trim();
    const target = Number.parseInt(finalText, 10);
    if (Number.isNaN(target)) return;

    // CSS-анимация обводки берёт длительность отсюда
    card.style.setProperty('--count-duration', `${DURATION}ms`);

    let frameId = null;

    const stop = () => {
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
        frameId = null;
      }
    };

    const start = () => {
      stop();
      card.classList.add('timeline-card--counting');
      const startTime = performance.now();

      const step = (now) => {
        const progress = Math.min((now - startTime) / DURATION, 1);
        const eased = 1 - (1 - progress) ** 3;
        yearElement.textContent = String(Math.round(target * eased));

        if (progress < 1) {
          frameId = requestAnimationFrame(step);
        } else {
          frameId = null;
          card.classList.remove('timeline-card--counting'); // счёт закончился
        }
      };

      frameId = requestAnimationFrame(step);
    };

    card.addEventListener('mouseenter', start);
    card.addEventListener('mouseleave', () => {
      stop();
      card.classList.remove('timeline-card--counting');
      yearElement.textContent = finalText; // всегда возвращаем исходный год
    });
  });
}
/* Загрузка марок из data/cars.json */

const brandsList = document.querySelector('#brands-list');
const brandsStatus = document.querySelector('#brands-status');
const brandsRetry = document.querySelector('#brands-retry');
const brandsEmpty = document.querySelector('#brands-empty');
const brandTemplate = document.querySelector('#brand-card-template');

let carsData = []; // единый источник данных: позже пригодится для <select> в форме

if (brandsList && brandsStatus && brandsRetry && brandsEmpty && brandTemplate) {
  const setStatus = (text, { isError = false, canRetry = false } = {}) => {
    brandsStatus.textContent = text;
    brandsStatus.hidden = text === '';
    brandsStatus.classList.toggle('brands__status--error', isError);
    brandsRetry.hidden = !canRetry;
  };

  const renderBrands = (brands) => {
    brandsList.replaceChildren(); // очищаем список: повторная загрузка не дублирует карточки

    brands.forEach((brand) => {
      const card = brandTemplate.content.cloneNode(true);
      const icon = card.querySelector('.brand-card__icon');

      icon.src = brand.icon;
      card.querySelector('.brand-card__title').textContent = brand.brand;
      card.querySelector('.brand-card__meta').textContent = `EST. ${brand.founded}`;

      brandsList.append(card);
    });
  };

  const loadBrands = async () => {
    brandsEmpty.hidden = true; // сбрасываем при каждой попытке
    setStatus('Загрузка марок…');

    try {
      const response = await fetch('data/cars.json');

      // fetch не бросает ошибку на 404/500 — статус проверяем сами
      if (!response.ok) {
        throw new Error(`Ошибка загрузки: HTTP ${response.status}`);
      }

      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new Error('Неверный формат данных: ожидался массив');
      }

      carsData = data;
      renderBrands(carsData);
      setStatus('');
      brandsEmpty.hidden = carsData.length > 0; // пустой массив — отдельная надпись
    } catch (error) {
      console.error(error);
      carsData = [];
      renderBrands([]);
      setStatus('Не удалось загрузить марки. Проверьте соединение и попробуйте снова.', {
        isError: true,
        canRetry: true,
      });
    } finally {
      // Сообщаем остальной странице (например, select в форме), что carsData обновился
      document.dispatchEvent(new CustomEvent('cars:updated'));
    }
  };

  brandsRetry.addEventListener('click', loadBrands);
  loadBrands();
}

/* Список марок для select в форме регистрации */

// Один источник данных: марки берём из carsData (cars.json)
const registerBrandSelect = document.querySelector('#register-brand');

if (registerBrandSelect) {
  document.addEventListener('cars:updated', () => {
    [...registerBrandSelect.options].slice(1).forEach((option) => option.remove()); // оставляем «Не выбрано»
    carsData.forEach((car) => registerBrandSelect.append(new Option(car.brand, String(car.id))));
  });
}