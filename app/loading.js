'use strict';

(() => {
  const splash = document.querySelector('#welcome');
  const hint = document.querySelector('#pull-hint');
  const picture = splash.querySelector('img');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    splash.classList.add('leaving');
    setTimeout(() => splash.remove(), reduced ? 0 : 200);
  }

  // Start the lid and stars together once the artwork is available.
  const sceneReady = new Promise(resolve => {
    const play = () => {
      if (!reduced) splash.classList.add('unpacking');
      setTimeout(resolve, reduced ? 0 : 1550);
    };
    if (!picture || picture.complete) play();
    else {
      picture.addEventListener('load', play, {once:true});
      picture.addEventListener('error', resolve, {once:true});
    }
  });
  window.finishWelcome = () => sceneReady.then(close);
  setTimeout(close, 4900);

  // Standalone installations and Android WebViews may lack browser pull-to-refresh.
  const dirty = new WeakSet();
  document.addEventListener('input', event => {
    const form = event.target.closest('form');
    if (form) dirty.add(form);
  });
  function canPull() {
    return closed && window.scrollY <= 0 && !document.querySelector('dialog[open]') &&
      !Array.from(document.forms).some(form => dirty.has(form));
  }
  let origin, armed = false;
  function reset() {
    origin = null;
    armed = false;
    hint.hidden = true;
  }
  document.documentElement.classList.add('pull-enabled');
  document.addEventListener('touchstart', event => {
    reset();
    if (event.touches.length !== 1 || !canPull() ||
        event.target.closest('input,textarea,select,[contenteditable],form,.nav,#app-update')) return;
    for (let el=event.target; el && el!==document.body; el=el.parentElement) {
      if (el.scrollHeight>el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return;
    }
    origin = event.touches[0];
  }, {passive:true});
  document.addEventListener('touchmove', event => {
    if (!origin) return;
    if (event.touches.length!==1 || window.scrollY>0) return reset();
    const dy = event.touches[0].clientY - origin.clientY;
    const dx = Math.abs(event.touches[0].clientX - origin.clientX);
    if (dy < -4 || dx > Math.max(10,dy)) return reset();
    if (dy < 12) { armed=false; hint.hidden=true; return; }
    if (event.cancelable) event.preventDefault();
    armed = dy >= 84;
    hint.textContent = armed ? 'Release to refresh' : 'Pull to refresh';
    hint.hidden = false;
  }, {passive:false});
  document.addEventListener('touchcancel', reset);
  document.addEventListener('touchend', () => {
    const refresh = armed && canPull();
    reset();
    if (refresh) location.reload();
  }, {passive:true});
})();
