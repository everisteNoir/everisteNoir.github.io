/* Backward-compatible asset path. New integrations should load dot-swarm-engine.js. */
(() => {
  'use strict';
  if (window.DotSwarmEngine || window.EveristeNoirSwarm) return;
  const current = document.currentScript;
  const source = current?.src
    ? new URL('dot-swarm-engine.js', current.src).href
    : new URL('js/dot-swarm-engine.js', document.baseURI).href;
  const script = document.createElement('script');
  script.src = source;
  script.async = false;
  if (current?.parentNode) current.after(script);
  else document.head.append(script);
})();
