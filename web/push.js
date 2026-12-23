'use strict';

window.LittleLuggagePush = (() => {
  const deviceKey = 'little-luggage-notification-device';
  const phoneInstallRequired = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const supported = () => 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;
  const installed = () => window.LittleLuggagePwa.installed();
  function localDevice() {
    try { return JSON.parse(localStorage.getItem(deviceKey)); }
    catch { return null; }
  }
  let busy = false;

  function controls() {
    if (!membership) return '';
    if (phoneInstallRequired && !installed()) {
      return '<p class="task-notifications muted">To get trip and task notifications on this device, add Little Luggage to your Home Screen and open it there.</p>';
    }
    if (!supported()) return '';
    const saved = localDevice();
    const enabled = saved?.account === cloud.user() && saved.enabled;
    const text = enabled
      ? 'Trip and task notifications are on for this device.'
      : 'Get an alert on this device when you’re added to a trip or assigned a task.';
    const permissionBlocked = Notification.permission === 'denied';
    return `<div class="task-notifications"><small>${permissionBlocked ? 'Allow notifications in your browser or phone settings.' : text}</small>
      ${!enabled && permissionBlocked ? '' : `<button type="button" class="button" id="task-notifications-button" data-action="task-notifications" ${busy ? 'disabled' : ''}>
      ${enabled ? 'Turn off notifications' : 'Enable notifications'}</button>`}</div>`;
  }

  async function disable() {
    const saved = localDevice();
    if (saved?.account !== cloud.user() || !saved) return;
    // If the server is offline, also try to invalidate the browser's endpoint.
    const attempts = await Promise.allSettled([
      cloud.disablePush(saved.id),
      navigator.serviceWorker.getRegistration().then(async registration => {
        const subscription = await registration?.pushManager?.getSubscription();
        if (subscription) await subscription.unsubscribe();
      }),
    ]);
    if (attempts.every(result => result.status === 'rejected')) throw attempts[0].reason;
    localStorage.removeItem(deviceKey);
  }

  async function toggle(button) {
    const account = cloud.user();
    if (!account || busy) return;
    busy = true;
    button.disabled = true;
    try {
      const saved = localDevice();
      if (saved?.account === account && saved.enabled) {
        await disable();
        notify('Trip and task notifications turned off on this device.');
        return;
      }
      // Mobile browsers require the permission request inside the tap handler.
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        notify('You can allow trip and task notifications in your phone or browser settings.');
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration?.active) throw new Error('Little Luggage is still setting up. Reload and try again.');
      const publicKey = await cloud.pushKey();
      const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='), char => char.charCodeAt(0));
      let subscription = await registration.pushManager.getSubscription();
      if (subscription && saved && saved.account !== account) {
        await subscription.unsubscribe();
        subscription = null;
      }
      subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const device = saved?.account === account ? saved.id : id();
      if (account !== cloud.user() || !membership) {
        await subscription.unsubscribe();
        return;
      }
      localStorage.setItem(deviceKey, JSON.stringify({ account, id: device, enabled: false }));
      await cloud.enablePush(device, subscription.toJSON());
      if (account === cloud.user()) {
        localStorage.setItem(deviceKey, JSON.stringify({ account, id: device, enabled: true }));
        notify('Trip and task notifications are on for this device.');
      } else {
        await subscription.unsubscribe();
      }
    } catch (error) {
      notify(error.message || 'Couldn’t change trip and task notifications. Try again.');
    } finally {
      busy = false;
      if (page === 'tasks' || page === 'account') render('task-notifications-button');
    }
  }

  return { controls, toggle, disable };
})();
