let deferredPrompt = null;
let initialized = false;
const listeners = new Set();

function notify() {
  const available = canInstallApp();
  listeners.forEach((listener) => listener(available));
}

export function isStandaloneApp() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator?.standalone === true
  );
}

export function canInstallApp() {
  return Boolean(deferredPrompt) && !isStandaloneApp();
}

export function initInstallPrompt() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
}

export async function promptInstallApp() {
  if (!deferredPrompt) return false;
  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  notify();

  promptEvent.prompt();
  const choice = await promptEvent.userChoice;
  return choice?.outcome === 'accepted';
}

export function onInstallAvailabilityChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
