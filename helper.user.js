// ==UserScript==
// @name         Stash Autofill
// @description  Types your gift card details into the store's balance page, then hands the balance back to Stash. Only works when you start a check from Stash.
// @version      3.0.0
// @match        https://*/*
// @grant        GM.setValue
// @grant        GM.getValue
// @grant        GM.deleteValue
// @grant        GM.xmlHttpRequest
// @run-at       document-end
// @updateURL    https://conorbeast14-ux.github.io/Stash/helper.user.js
// @downloadURL  https://conorbeast14-ux.github.io/Stash/helper.user.js
// ==/UserScript==
/* This small part is all that gets installed. The part that does the work (post.js and fill.js) comes from your own Stash each time you
   start a check, so it always matches the app and never needs installing again. On every other page this does nothing. */
(async () => {
  'use strict';
  const HOME = 'https://conorbeast14-ux.github.io/Stash/check.html', run = code => new Function('GM', 'HOME', code)(GM, HOME);
  if (window === window.top && location.origin + location.pathname === HOME) {
    document.documentElement.dataset.stashv = '3';
    for (let i = 0; i < 200; i++) { const code = document.getElementById('core')?.textContent; if (code) { await GM.setValue('core', code); return run(code); } await new Promise(r => setTimeout(r, 60)); }
    return;
  }
  const job = await GM.getValue('job', null); if (!job) return;
  if (JSON.parse(job).until < Date.now()) return GM.deleteValue('job');
  const code = await GM.getValue('core', null); if (code) run(code);
})();
