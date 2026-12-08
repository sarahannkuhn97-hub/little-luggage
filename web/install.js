'use strict';

const installedDisplay = window.matchMedia('(display-mode: standalone)');
window.LittleLuggagePwa = { installed: () => installedDisplay.matches || navigator.standalone === true };

let installPrompt;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  const help = document.querySelector('[data-install-help]');
  if (help) {
    help.hidden = false;
    help.textContent = 'Little Luggage has been added to your device.';
  }
});

document.addEventListener('click', async event => {
  if (!event.target.closest('[data-pwa-install]')) return;
  const help = document.querySelector('[data-install-help]');
  if (!help) return;
  help.hidden = false;
  if (installPrompt) {
    const prompt = installPrompt;
    installPrompt = null;
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === 'accepted') {
        help.textContent = 'Little Luggage has been added to your device.';
        return;
      }
    } catch {
      // Browsers may withhold the prompt. Show the manual path instead.
    }
  }
  help.textContent = /iPhone|iPad|iPod/.test(navigator.userAgent)
    ? 'In Safari, tap Share, then Add to Home Screen.'
    : 'Open this page in Chrome on your phone, then tap ⋮ and choose Install app or Add to Home screen.';
});

if ('serviceWorker' in navigator) {
  const notice = document.getElementById('app-update');
  const reload = notice.querySelector('button');
  const message = notice.querySelector('[role=status]');
  const dirtyForms = new WeakSet();
  let registration;
  let reloading = false;
  let reloadAvailable = false;
  let hadController = Boolean(navigator.serviceWorker.controller);
  let watchedWorker;

  function showUpdate() {
    message.textContent = 'A Little Luggage update is ready.';
    notice.hidden = false;
  }

  function watchInstall() {
    if (registration.waiting && hadController) showUpdate();
    const worker = registration.installing;
    if (!worker || worker === watchedWorker) return;
    watchedWorker = worker;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && hadController) showUpdate();
    });
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) {
      location.reload();
    } else if (hadController) {
      reloadAvailable = true;
      showUpdate();
    }
    hadController = Boolean(navigator.serviceWorker.controller);
  });

  document.addEventListener('input', event => {
    const form = event.target.closest('form');
    if (form) dirtyForms.add(form);
  });

  reload.addEventListener('click', () => {
    if (document.querySelector('dialog[open]') || Array.from(document.forms).some(form => dirtyForms.has(form))) {
      message.textContent = 'Finish or cancel your open form before reloading.';
      return;
    }
    if (registration.waiting) {
      reloading = true;
      reload.disabled = true;
      registration.waiting.postMessage('LITTLE_LUGGAGE_RELOAD');
    } else if (reloadAvailable) {
      location.reload();
    }
  });

  function checkUpdates() {
    if (!navigator.onLine || document.hidden || !registration) return;
    registration.update().then(watchInstall).catch(() => {});
  }

  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(result => {
    registration = result;
    registration.addEventListener('updatefound', watchInstall);
    watchInstall();
    window.addEventListener('online', checkUpdates);
    document.addEventListener('visibilitychange', checkUpdates);
    setInterval(checkUpdates, 60000);
  }).catch(() => {});
}
