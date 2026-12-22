import { createElement } from '../utils/dom.js';
import { authService } from '../services/authService.js';
import { navigate } from '../router/router.js';
import { evaluatePasswordStrength } from '../utils/passwordStrength.js';

export function HomeView() {
  const currentUser = authService.getCurrentUser();
  if (currentUser) {
    return createAuthenticatedHome(currentUser);
  }

  return createAuthHome();
}

function createAuthenticatedHome(currentUser) {
  return createElement(
    'section',
    { className: 'not-found-view' },
    createElement('h1', {}, `Hola de nuevo, ${currentUser.username}`),
    createElement('p', {}, 'Tus notas te están esperando.'),
    createElement('a', { href: '/notes', className: 'button-link' }, 'Ir a mis notas'),
  );
}

function createAuthHome() {
  let mode = 'login';
  const section = createElement('section', { className: 'welcome-view' });
  const formPanel = createElement('div', { className: 'welcome-panel' });
  const form = createElement('form', { className: 'auth-form' });
  const modeButton = createElement('button', { type: 'button', className: 'auth-switch' });
  const status = createElement('p', {
    className: 'auth-status',
    role: 'status',
    'aria-live': 'polite',
  });
  let submitting = false;

  function renderForm() {
    const isLogin = mode === 'login';
    const passwordInput = createElement('input', {
      name: 'password',
      type: 'password',
      autocomplete: isLogin ? 'current-password' : 'new-password',
      required: 'true',
      minlength: '8',
      maxlength: '72',
      placeholder: '••••••••',
      ...(isLogin ? {} : { 'aria-describedby': 'register-password-strength' }),
    });
    const submitButton = createElement(
      'button',
      { type: 'submit', className: 'auth-submit' },
      isLogin ? 'Entrar a mis notas' : 'Crear mi cuenta',
    );

    const fields = [
      createElement('p', { className: 'eyebrow' }, 'Tu escritorio personal'),
      createElement('h1', {}, isLogin ? 'Qué bueno verte.' : 'Empieza tu colección.'),
      createElement(
        'p',
        { className: 'form-intro' },
        isLogin
          ? 'Entra y vuelve a tus ideas favoritas.'
          : 'Crea un rincón para guardar todo lo que te inspira.',
      ),
      createElement(
        'label',
        { className: 'form-field' },
        'Nombre de usuario',
        createElement('input', {
          name: 'username',
          type: 'text',
          autocomplete: 'username',
          required: 'true',
          minlength: '3',
          maxlength: '30',
          placeholder: 'Ej. ana.garcia',
        }),
      ),
      createElement('label', { className: 'form-field' }, 'Contraseña', passwordInput),
    ];

    if (!isLogin) {
      const strengthMeter = createElement('progress', {
        className: 'password-strength__meter',
        max: '4',
        value: '0',
        'aria-label': 'Fuerza de la contraseña',
      });
      const strengthLabel = createElement(
        'span',
        {
          id: 'register-password-strength',
          className: 'password-strength__label',
          'aria-live': 'polite',
        },
        'Mínimo 8 caracteres.',
      );
      const strengthWrapper = createElement(
        'div',
        { className: 'password-strength password-strength--empty' },
        strengthMeter,
        strengthLabel,
      );
      const confirmInput = createElement('input', {
        name: 'confirmPassword',
        type: 'password',
        autocomplete: 'new-password',
        required: 'true',
        minlength: '8',
        maxlength: '72',
        placeholder: 'Repite tu contraseña',
      });

      const syncConfirmValidity = () => {
        if (confirmInput.value && confirmInput.value !== passwordInput.value) {
          confirmInput.setCustomValidity('Las contraseñas no coinciden.');
        } else {
          confirmInput.setCustomValidity('');
        }
      };

      passwordInput.addEventListener('input', () => {
        const result = evaluatePasswordStrength(passwordInput.value);
        strengthMeter.value = String(result.score);
        strengthWrapper.className = `password-strength password-strength--${result.level}`;
        strengthLabel.textContent = result.feedback;
        syncConfirmValidity();
      });
      confirmInput.addEventListener('input', syncConfirmValidity);

      fields.push(
        strengthWrapper,
        createElement('label', { className: 'form-field' }, 'Confirmar contraseña', confirmInput),
      );
    }

    fields.push(submitButton, status);
    form.replaceChildren(...fields);
    modeButton.textContent = isLogin
      ? '¿Todavía no tienes cuenta? Regístrate'
      : 'Ya tengo una cuenta';
  }

  modeButton.addEventListener('click', () => {
    if (submitting) return;
    mode = mode === 'login' ? 'register' : 'login';
    status.textContent = '';
    renderForm();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submitting) return;

    const formData = new FormData(form);
    const credentials = Object.fromEntries(formData.entries());
    status.textContent = '';

    if (mode === 'register' && credentials.password !== credentials.confirmPassword) {
      status.textContent = 'Las contraseñas no coinciden.';
      form.elements.confirmPassword?.focus();
      return;
    }

    const submitButton = form.querySelector('.auth-submit');
    submitting = true;
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = mode === 'login' ? 'Entrando…' : 'Creando cuenta…';
    }

    try {
      if (mode === 'login') {
        await authService.login(credentials);
      } else {
        await authService.register(credentials);
      }
      navigate('/notes', { replace: true });
    } catch (error) {
      status.textContent = error.message;
    } finally {
      submitting = false;
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = mode === 'login' ? 'Entrar a mis notas' : 'Crear mi cuenta';
      }
    }
  });

  renderForm();
  formPanel.append(form, modeButton);
  section.append(
    createElement(
      'div',
      { className: 'welcome-copy' },
      createElement('span', { className: 'brand-mark' }, 'heyNotes'),
      createElement('p', { className: 'welcome-kicker' }, 'Notas para días con ideas'),
      createElement('h2', {}, 'Escribe lo que no quieres olvidar.'),
      createElement(
        'p',
        {},
        'Un espacio tranquilo, hecho para tus pensamientos, listas y pequeños descubrimientos.',
      ),
    ),
    formPanel,
  );
  return section;
}
