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

  // Другие части страницы (форма отзыва, регистрация, вход) управляют окном через события
  document.addEventListener('auth:open', openOverlay);
  document.addEventListener('auth:close', closeOverlay);
  document.addEventListener('auth:show-login', () => showSection(loginSection));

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

/* Состояние входа и запросы к API */

const SESSION_URL = 'api/session.php';
const LOGIN_URL = 'api/login.php';
const REGISTER_URL = 'api/register.php';
const LOGOUT_URL = 'api/logout.php';

// Единственное место, где страница помнит о входе. В localStorage ничего не лежит:
// после обновления состояние запрашивается у сервера (api/session.php).
// Права проверяет сервер на каждом запросе; эти данные нужны только для вида интерфейса.
const auth = { user: null, csrfToken: '', failed: false };

const headerUser = document.querySelector('#header-user');
const logoutButton = document.querySelector('#logout-button');
const authNotice = document.querySelector('#auth-notice');
const reviewSessionStatus = document.querySelector('#review-session-status');
const reviewGuest = document.querySelector('#review-guest');
const reviewAs = document.querySelector('#review-as');

const showAuthNotice = (text) => {
  if (!authNotice) return;
  authNotice.textContent = text;
  authNotice.hidden = text === '';
};

// Запрос к API. Все изменяющие запросы несут CSRF-токен текущей сессии в заголовке.
// Возвращает { status, payload }; payload — null, если ответ не JSON. Сбой сети — исключение.
const apiRequest = async (url, { method = 'GET', body } = {}) => {
  const headers = {};
  if (method !== 'GET') headers['X-CSRF-Token'] = auth.csrfToken;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  });
  const payload = await response.json().catch(() => null);

  return { status: response.status, payload };
};

const refreshSession = async () => {
  try {
    const { status, payload } = await apiRequest(SESSION_URL);

    if (status !== 200 || !payload || typeof payload.csrfToken !== 'string') {
      throw new Error(`Не удалось узнать состояние входа: HTTP ${status}`);
    }

    auth.user = payload.authenticated ? payload.user : null;
    auth.csrfToken = payload.csrfToken;
    auth.failed = false;
  } catch (error) {
    console.error(error);
    auth.user = null;
    auth.csrfToken = '';
    auth.failed = true;
  }

  document.dispatchEvent(new CustomEvent('auth:changed'));
};

// Один обработчик перерисовывает всё, что зависит от входа
document.addEventListener('auth:changed', () => {
  const isLoggedIn = auth.user !== null;
  const reviewFormElement = document.querySelector('#review-form');

  if (headerUser) {
    headerUser.textContent = isLoggedIn ? auth.user.name : ''; // имя пользователя — только textContent
    headerUser.hidden = !isLoggedIn;
  }
  if (openAuthButton) openAuthButton.hidden = isLoggedIn;
  if (logoutButton) logoutButton.hidden = !isLoggedIn;
  if (isLoggedIn) showAuthNotice('');

  if (reviewSessionStatus) {
    reviewSessionStatus.hidden = !auth.failed;
    reviewSessionStatus.textContent = auth.failed ? 'Не удалось проверить вход. Обновите страницу.' : '';
    reviewSessionStatus.classList.toggle('auth-form__status--error', auth.failed);
  }
  if (reviewGuest) reviewGuest.hidden = isLoggedIn || auth.failed;
  if (reviewFormElement) reviewFormElement.hidden = !isLoggedIn;
  if (reviewAs) reviewAs.textContent = isLoggedIn ? `Отзыв будет опубликован от имени «${auth.user.name}».` : '';
});

document.querySelector('#review-login')?.addEventListener('click', () => {
  document.dispatchEvent(new CustomEvent('auth:open'));
});

if (logoutButton) {
  logoutButton.addEventListener('click', async () => {
    if (logoutButton.disabled) return;
    logoutButton.disabled = true;

    try {
      const { status } = await apiRequest(LOGOUT_URL, { method: 'POST' });

      if (status !== 200 && status !== 403) {
        throw new Error(`Выход не выполнен: HTTP ${status}`);
      }
      // Не доверяем собственному ответу: состояние всегда запрашиваем у сервера
      await refreshSession();

      if (auth.user === null) {
        document.dispatchEvent(new CustomEvent('auth:logout')); // формы чужих данных не хранят
        showAuthNotice('');
        openAuthButton?.focus();
      } else {
        showAuthNotice('Не удалось выйти. Повторите попытку.');
      }
    } catch (error) {
      console.error(error);
      showAuthNotice('Не удалось выйти: нет связи с сервером. Повторите попытку.');
    } finally {
      logoutButton.disabled = false;
    }
  });
}

refreshSession();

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
    tooShort: 'Пароль слишком короткий: минимум 12 символов.',
  },
  password_confirm: {
    valueMissing: 'Повторите пароль.',
    tooShort: 'Пароль слишком короткий: минимум 12 символов.',
  },
  interest: {
    valueMissing: 'Выберите один из вариантов.',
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

// 422: ошибки сервера показываем у тех же полей, где показываем ошибки браузера.
// Возвращает true, если хотя бы одну ошибку удалось привязать к полю формы.
const showServerErrors = (form, errors) => {
  const names = Object.keys(errors).filter((name) => form.querySelector(`[name="${name}"]`));

  names.forEach((name) => setFieldError(form, name, String(errors[name])));
  // querySelector, а не form.elements[name]: у группы радиокнопок elements вернет список без focus()
  if (names.length > 0) form.querySelector(`[name="${names[0]}"]`).focus();

  return names.length > 0;
};

/*
  Отправка формы как JSON (вход, регистрация, отзыв). Повторная отправка блокируется
  на время запроса; при 403/500/сбое сети введенные данные остаются в форме.
  onSuccess вызывается при 200/201. onUnauthorized — при 401 (по умолчанию показывает ответ сервера).
*/
const sendJsonForm = async (form, { url, submitButton, setStatus, body, onSuccess, onUnauthorized, failText }) => {
  if (form.dataset.sending === 'true') return;
  form.dataset.sending = 'true';
  submitButton.disabled = true;
  setStatus('Отправка…');

  try {
    const { status, payload } = await apiRequest(url, { method: 'POST', body });

    if ((status === 200 || status === 201) && payload) {
      await onSuccess(payload);
      return;
    }

    if (status === 422 && payload?.errors && showServerErrors(form, payload.errors)) {
      setStatus('Сервер не принял данные. Исправьте поля, отмеченные ошибкой.', 'error');
      return;
    }

    if (status === 401) {
      if (onUnauthorized) await onUnauthorized();
      else setStatus(payload?.error ?? 'Требуется вход.', 'error');
      return;
    }

    if (status === 403) {
      // Токен устарел (например, сессия истекла): берем новый, данные формы остаются
      await refreshSession();
      setStatus('Сессия устарела. Данные сохранены — отправьте форму ещё раз.', 'error');
      return;
    }

    throw new Error(`Ошибка сервера: HTTP ${status}`);
  } catch (error) {
    // 500 или обрыв сети: введённые данные остаются в форме, можно отправить ещё раз
    console.error(error);
    setStatus(failText, 'error');
  } finally {
    form.dataset.sending = 'false';
    submitButton.disabled = false;
  }
};

const makeStatusSetter = (element) => (text, kind = '') => {
  element.textContent = text;
  element.hidden = text === '';
  element.classList.toggle('auth-form__status--error', kind === 'error');
  element.classList.toggle('auth-form__status--success', kind === 'success');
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
const loginSubmit = document.querySelector('#login-submit');
const registerForm = document.querySelector('#register-form');
const registerStatus = document.querySelector('#register-status');
const registerSubmit = document.querySelector('#register-submit');

if (loginForm && loginStatus && loginSubmit && registerForm && registerStatus && registerSubmit) {
  const setLoginStatus = makeStatusSetter(loginStatus);
  const setRegisterStatus = makeStatusSetter(registerStatus);

  /* Вход */
  const resetLogin = setupForm(loginForm, {
    onValid: (form) => sendJsonForm(form, {
      url: LOGIN_URL,
      submitButton: loginSubmit,
      setStatus: setLoginStatus,
      // Пароль берем как есть: trim() изменил бы пароль
      body: { email: form.elements.email.value.trim(), password: form.elements.password.value },
      onSuccess: (payload) => {
        auth.user = payload.user;
        auth.csrfToken = payload.csrfToken; // после входа токен новый
        auth.failed = false;
        resetLogin();
        setLoginStatus('');
        document.dispatchEvent(new CustomEvent('auth:changed'));
        document.dispatchEvent(new CustomEvent('auth:close'));
        logoutButton?.focus();
      },
      failText: 'Не удалось выполнить вход. Введённые данные сохранены — попробуйте ещё раз.',
    }),
  });
  loginForm.addEventListener('input', () => {
    if (loginForm.dataset.sending !== 'true') setLoginStatus('');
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

  // Данные формы -> объект с приведением типов. Пароли не обрезаются.
  const collectRegisterData = (form) => {
    const formData = new FormData(form);

    return {
      name: formData.get('name').trim(),
      email: formData.get('email').trim(),
      brand_id: Number(formData.get('brand_id')) || null, // '' -> null
      interest: formData.get('interest'),
      password: formData.get('password'),
      password_confirm: formData.get('password_confirm'),
      agreement: formData.has('agreement'), // чекбокс -> boolean
    };
  };

  const resetRegister = setupForm(registerForm, {
    applyCustomRules: applyRegisterRules,
    onValid: (form) => sendJsonForm(form, {
      url: REGISTER_URL,
      submitButton: registerSubmit,
      setStatus: setRegisterStatus,
      body: collectRegisterData(form),
      onSuccess: (payload) => {
        const email = payload.email;

        resetRegister();
        setRegisterStatus('');
        // Аккаунт создан, но вход не выполнен: переходим к форме входа с подсказкой
        document.dispatchEvent(new CustomEvent('auth:show-login'));
        loginForm.elements.email.value = email;
        setLoginStatus(`Аккаунт создан, ${payload.name}. Теперь войдите.`, 'success');
        loginForm.elements.password.focus();
      },
      failText: 'Не удалось зарегистрироваться. Введённые данные сохранены — попробуйте ещё раз.',
    }),
  });
  registerForm.addEventListener('input', () => {
    if (registerForm.dataset.sending !== 'true') setRegisterStatus('');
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
  const setReviewStatus = (text, kind = '') => {
    reviewStatus.textContent = text;
    reviewStatus.hidden = text === '';
    reviewStatus.classList.toggle('auth-form__status--error', kind === 'error');
    reviewStatus.classList.toggle('auth-form__status--success', kind === 'success');
  };

  // Правило, которое нельзя выразить атрибутом: отзыв из одних пробелов не считается заполненным.
  const applyReviewRules = (form) => {
    const { text } = form.elements;

    text.setCustomValidity(text.value !== '' && text.value.trim().length < 10
      ? 'Отзыв должен содержать не менее 10 символов, не считая пробелов.' : '');
  };

  // Автора и user_id клиент не отправляет: сервер берет автора из сессии
  const collectReviewData = (form) => {
    const formData = new FormData(form);

    return {
      brand_id: Number(formData.get('brand_id')) || null,
      rating: Number(formData.get('rating')) || null,
      text: formData.get('text').trim(),
    };
  };

  const sendReview = (form) => sendJsonForm(form, {
    url: REVIEWS_URL,
    submitButton: reviewSubmit,
    setStatus: setReviewStatus,
    body: collectReviewData(form),
    onSuccess: (payload) => {
      // Успех: показываем сохранённую запись первой, форму очищаем
      reviewsList?.prepend(createReviewCard(payload));
      if (reviewsEmpty) reviewsEmpty.hidden = true;
      resetReview();
      setReviewStatus(`Спасибо, ${payload.author}! Отзыв о марке ${payload.brand} сохранён.`, 'success');
    },
    // 401: вход закончился (например, выход в другой вкладке). Форма скроется, текст в ней останется.
    onUnauthorized: async () => {
      await refreshSession();
      setReviewStatus('');
      showAuthNotice('Вход закончился. Войдите снова — текст отзыва сохранён в форме.');
    },
    failText: 'Не удалось отправить отзыв. Введённые данные сохранены — попробуйте ещё раз.',
  });

  const resetReview = setupForm(reviewForm, {
    applyCustomRules: applyReviewRules,
    onValid: sendReview,
  });

  reviewForm.addEventListener('input', () => {
    if (reviewForm.dataset.sending !== 'true') setReviewStatus('');
  });

  // Явный выход: введённое одним пользователем не должно остаться в форме для следующего
  document.addEventListener('auth:logout', () => {
    resetReview();
    setReviewStatus('');
  });
}
