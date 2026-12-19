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
/* Загрузка марок из API (api/brands.php, данные хранятся в MySQL) */

const BRANDS_URL = 'api/brands.php';
const REVIEWS_URL = 'api/reviews.php';

const brandsList = document.querySelector('#brands-list');
const brandsStatus = document.querySelector('#brands-status');
const brandsRetry = document.querySelector('#brands-retry');
const brandsEmpty = document.querySelector('#brands-empty');
const brandTemplate = document.querySelector('#brand-card-template');

let carsData = []; // единый источник данных: <select> в формах регистрации и отзыва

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
      card.querySelector('.brand-card__reviews').textContent = `Отзывов: ${brand.reviewsCount}`;

      brandsList.append(card);
    });
  };

  const loadBrands = async () => {
    brandsEmpty.hidden = true; // сбрасываем при каждой попытке
    setStatus('Загрузка марок…');

    try {
      const response = await fetch(BRANDS_URL);

      // fetch не бросает ошибку на 404/500 — статус проверяем сами.
      // При сбое сервера API тоже отвечает JSON, но нам важен только код статуса.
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

// Один источник данных: марки берём из carsData (ответ api/brands.php)
const brandSelects = document.querySelectorAll('#register-brand, #review-brand');

document.addEventListener('cars:updated', () => {
  brandSelects.forEach((select) => {
    const selected = select.value; // не сбрасываем выбор пользователя при повторной загрузке

    [...select.options].slice(1).forEach((option) => option.remove()); // оставляем первый пункт-подсказку
    carsData.forEach((car) => select.append(new Option(car.brand, String(car.id))));
    select.value = selected;
  });
});

/* Формы: проверка в браузере и обработка отправки */

const FIELD_MESSAGES = {
  name: {
    valueMissing: 'Введите имя.',
    tooShort: 'Имя слишком короткое: минимум 2 символа.',
  },
  email: {
    valueMissing: 'Введите адрес электронной почты.',
    typeMismatch: 'Адрес должен быть вида name@example.com.',
  },
  password: {
    valueMissing: 'Введите пароль.',
    tooShort: 'Пароль слишком короткий: минимум 8 символов.',
    patternMismatch: 'Пароль должен содержать и буквы, и цифры.',
  },
  password_confirm: {
    valueMissing: 'Повторите пароль.',
    tooShort: 'Пароль слишком короткий: минимум 8 символов.',
  },
  interest: {
    valueMissing: 'Выберите один из вариантов.',
  },
  author: {
    valueMissing: 'Введите имя.',
    tooShort: 'Имя слишком короткое: минимум 2 символа.',
  },
  brand_id: {
    valueMissing: 'Выберите марку из списка.',
  },
  rating: {
    valueMissing: 'Выберите оценку.',
  },
  text: {
    valueMissing: 'Напишите отзыв.',
    tooShort: 'Отзыв слишком короткий: минимум 10 символов.',
  },
  agreement: {
    valueMissing: 'Чтобы продолжить, примите условия использования.',
  },
};

// Текст ошибки по field.validity; порядок ключей в FIELD_MESSAGES — это приоритет
const getErrorMessage = (field) => {
  const messages = FIELD_MESSAGES[field.name] ?? {};
  const failedRule = Object.keys(messages).find((rule) => field.validity[rule]);

  // customError (setCustomValidity) и непредусмотренные случаи — текст браузера/нашего правила
  return failedRule ? messages[failedRule] : field.validationMessage;
};

// Показывает или убирает ошибку и связывает её с полем (для радиогруппы — со всеми кнопками)
const setFieldError = (form, name, message) => {
  const controls = form.querySelectorAll(`[name="${name}"]`);
  const errorElement = form.querySelector(`[data-error-for="${name}"]`);
  if (!errorElement) return;

  controls.forEach((control) => {
    const baseDescribedBy = control.dataset.describedby ?? '';

    if (message) {
      control.setAttribute('aria-invalid', 'true');
      control.setAttribute('aria-describedby', [baseDescribedBy, errorElement.id].filter(Boolean).join(' '));
    } else {
      control.removeAttribute('aria-invalid');
      if (baseDescribedBy) {
        control.setAttribute('aria-describedby', baseDescribedBy);
      } else {
        control.removeAttribute('aria-describedby');
      }
    }
  });

  errorElement.textContent = message;
  errorElement.hidden = message === '';
};

const validateField = (form, name) => {
  const field = form.querySelector(`[name="${name}"]`);
  const message = field.validity.valid ? '' : getErrorMessage(field);

  setFieldError(form, name, message);
  return message === '' ? null : field;
};

/*
  Общая настройка формы: novalidate-проверка, ошибки после первой попытки отправки,
  обновление при вводе, фокус на первое ошибочное поле.
  Возвращает функцию сброса формы.
*/
const setupForm = (form, { applyCustomRules, onValid }) => {
  const names = [...new Set(
    [...form.elements].filter((element) => element.willValidate && element.name).map((element) => element.name),
  )];
  let attempted = false;

  // Запоминаем «родные» aria-describedby (например, подсказку к паролю)
  form.querySelectorAll('input, select').forEach((control) => {
    control.dataset.describedby = control.getAttribute('aria-describedby') ?? '';
  });

  const validateAll = () => {
    applyCustomRules?.(form);
    const invalidFields = names.map((name) => validateField(form, name)).filter(Boolean);
    return invalidFields[0] ?? null; // первое ошибочное поле в порядке разметки
  };

  form.addEventListener('input', () => {
    applyCustomRules?.(form);
    if (attempted) validateAll();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    attempted = true;

    const firstInvalid = validateAll();
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    onValid(form);
  });

  return () => {
    form.reset();
    attempted = false;
    applyCustomRules?.(form);
    names.forEach((name) => setFieldError(form, name, ''));
  };
};

const loginForm = document.querySelector('#login-form');
const loginStatus = document.querySelector('#login-status');
const registerForm = document.querySelector('#register-form');
const registerResult = document.querySelector('#register-result');
const registerSummary = document.querySelector('#register-summary');
const registerJson = document.querySelector('#register-json');
const registerAgain = document.querySelector('#register-again');

if (loginForm && loginStatus && registerForm && registerResult && registerSummary && registerJson && registerAgain) {
  /* Вход: серверной части пока нет, поэтому только проверка полей */
  setupForm(loginForm, {
    onValid: () => {
      loginStatus.textContent = 'Поля заполнены верно. Вход заработает, когда появится серверная часть: данные никуда не отправлены.';
      loginStatus.hidden = false;
    },
  });
  loginForm.addEventListener('input', () => {
    loginStatus.hidden = true;
  });

  /* Регистрация */

  // Правило, которое нельзя выразить атрибутом: пароли должны совпадать
  const checkPasswordMatch = (form) => {
    const { password, password_confirm: confirm } = form.elements;
    const mismatch = confirm.value !== '' && confirm.value !== password.value;

    confirm.setCustomValidity(mismatch ? 'Пароли не совпадают.' : '');
  };

  // Правило, которое нельзя выразить атрибутом: имя из пробелов не считается именем.
  // minlength считает пробелы, поэтому «  » проходит атрибут, но не проходит trim().
  const checkNameNotBlank = (form) => {
    const { name } = form.elements;
    const tooShort = name.value !== '' && name.value.trim().length < 2;

    name.setCustomValidity(tooShort ? 'Имя должно содержать не менее 2 символов, не считая пробелов.' : '');
  };

  const applyRegisterRules = (form) => {
    checkNameNotBlank(form);
    checkPasswordMatch(form);
  };

  // Данные формы -> объект с приведением типов. Пароль намеренно не читаем.
  const collectRegisterData = (form) => {
    const formData = new FormData(form);
    const brandId = Number(formData.get('brand')); // '' -> 0

    return {
      name: formData.get('name').trim(),
      email: formData.get('email').trim(),
      brandId: brandId || null,
      brand: carsData.find((car) => car.id === brandId)?.brand ?? null,
      interest: formData.get('interest'),
      agreement: formData.has('agreement'), // чекбокс -> boolean
    };
  };

  const resetRegister = setupForm(registerForm, {
    applyCustomRules: applyRegisterRules,
    onValid: (form) => {
      const data = collectRegisterData(form);

      registerSummary.textContent = `Спасибо, ${data.name}! Аккаунт появится, когда будет готова серверная часть.`;
      registerJson.textContent = JSON.stringify(data, null, 2);
      registerForm.hidden = true;
      registerResult.hidden = false;
      registerResult.focus();
    },
  });

  registerAgain.addEventListener('click', () => {
    resetRegister();
    registerResult.hidden = true;
    registerForm.hidden = false;
    registerForm.querySelector('[name="name"]').focus();
  });
}

/* Отзывы: загрузка списка из api/reviews.php */

const reviewsList = document.querySelector('#reviews-list');
const reviewsLoadStatus = document.querySelector('#reviews-load-status');
const reviewsRetry = document.querySelector('#reviews-retry');
const reviewsEmpty = document.querySelector('#reviews-empty');
const reviewTemplate = document.querySelector('#review-card-template');

// Карточка отзыва. Любой текст из базы — только через textContent, не innerHTML:
// отзыв с <script> покажется как обычный текст, а не выполнится.
const createReviewCard = (review) => {
  const card = reviewTemplate.content.cloneNode(true);
  const date = new Date(review.createdAt.replace(' ', 'T'));
  const dateText = Number.isNaN(date.getTime()) ? '' : ` · ${date.toLocaleDateString('ru-RU')}`;

  card.querySelector('.review-card__text').textContent = review.text;
  card.querySelector('.review-card__author').textContent = review.author;
  card.querySelector('.review-card__meta').textContent = `${review.brand} · оценка ${review.rating}/5${dateText}`;

  return card;
};

if (reviewsList && reviewsLoadStatus && reviewsRetry && reviewsEmpty && reviewTemplate) {
  const setReviewsStatus = (text, { isError = false, canRetry = false } = {}) => {
    reviewsLoadStatus.textContent = text;
    reviewsLoadStatus.hidden = text === '';
    reviewsLoadStatus.classList.toggle('brands__status--error', isError);
    reviewsRetry.hidden = !canRetry;
  };

  const loadReviews = async () => {
    reviewsEmpty.hidden = true;
    setReviewsStatus('Загрузка отзывов…');

    try {
      const response = await fetch(REVIEWS_URL);

      if (!response.ok) {
        throw new Error(`Ошибка загрузки: HTTP ${response.status}`);
      }

      const reviews = await response.json();

      if (!Array.isArray(reviews)) {
        throw new Error('Неверный формат данных: ожидался массив');
      }

      reviewsList.replaceChildren(...reviews.map(createReviewCard));
      setReviewsStatus('');
      reviewsEmpty.hidden = reviews.length > 0;
    } catch (error) {
      console.error(error);
      reviewsList.replaceChildren();
      setReviewsStatus('Не удалось загрузить отзывы. Проверьте соединение и попробуйте снова.', {
        isError: true,
        canRetry: true,
      });
    }
  };

  reviewsRetry.addEventListener('click', loadReviews);
  loadReviews();
}

/* Форма отзыва: проверка в браузере и отправка на сервер (POST api/reviews.php) */

const reviewForm = document.querySelector('#review-form');
const reviewSubmit = document.querySelector('#review-submit');
const reviewStatus = document.querySelector('#review-status');

if (reviewForm && reviewSubmit && reviewStatus) {
  let isSending = false; // пока запрос идёт, повторная отправка запрещена

  const setReviewStatus = (text, kind = '') => {
    reviewStatus.textContent = text;
    reviewStatus.hidden = text === '';
    reviewStatus.classList.toggle('auth-form__status--error', kind === 'error');
    reviewStatus.classList.toggle('auth-form__status--success', kind === 'success');
  };

  // Правило, которое нельзя выразить атрибутом: имя или отзыв из одних пробелов не считаются заполненными.
  const applyReviewRules = (form) => {
    const { author, text } = form.elements;

    author.setCustomValidity(author.value !== '' && author.value.trim().length < 2
      ? 'Имя должно содержать не менее 2 символов, не считая пробелов.' : '');
    text.setCustomValidity(text.value !== '' && text.value.trim().length < 10
      ? 'Отзыв должен содержать не менее 10 символов, не считая пробелов.' : '');
  };

  const collectReviewData = (form) => {
    const formData = new FormData(form);

    return {
      author: formData.get('author').trim(),
      brand_id: Number(formData.get('brand_id')) || null,
      rating: Number(formData.get('rating')) || null,
      text: formData.get('text').trim(),
    };
  };

  // 422: ошибки сервера показываем у тех же полей, где показываем ошибки браузера
  const showServerErrors = (form, errors) => {
    const names = Object.keys(errors).filter((name) => form.elements[name]);

    names.forEach((name) => setFieldError(form, name, String(errors[name])));
    if (names.length > 0) form.elements[names[0]].focus();

    return names.length > 0;
  };

  const sendReview = async (form) => {
    if (isSending) return; // второй клик во время отправки ничего не создаёт
    isSending = true;
    reviewSubmit.disabled = true;
    setReviewStatus('Отправка…');

    try {
      const response = await fetch(REVIEWS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(collectReviewData(form)),
      });

      // Тело ответа может оказаться не JSON (например, страница ошибки прокси)
      const payload = await response.json().catch(() => null);

      if (response.status === 201 && payload) {
        // Успех: показываем сохранённую запись первой, форму очищаем
        reviewsList?.prepend(createReviewCard(payload));
        if (reviewsEmpty) reviewsEmpty.hidden = true;
        resetReview();
        setReviewStatus(`Спасибо, ${payload.author}! Отзыв о марке ${payload.brand} сохранён.`, 'success');
        return;
      }

      if (response.status === 422 && payload?.errors && showServerErrors(form, payload.errors)) {
        setReviewStatus('Сервер не принял данные. Исправьте поля, отмеченные ошибкой.', 'error');
        return;
      }

      throw new Error(`Ошибка сервера: HTTP ${response.status}`);
    } catch (error) {
      // 500 или обрыв сети: введённые данные остаются в форме, можно отправить ещё раз
      console.error(error);
      setReviewStatus('Не удалось отправить отзыв. Введённые данные сохранены — попробуйте ещё раз.', 'error');
    } finally {
      isSending = false;
      reviewSubmit.disabled = false;
    }
  };

  const resetReview = setupForm(reviewForm, {
    applyCustomRules: applyReviewRules,
    onValid: sendReview,
  });

  reviewForm.addEventListener('input', () => {
    if (!isSending) setReviewStatus('');
  });
}
