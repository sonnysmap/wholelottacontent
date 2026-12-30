// Face ID on iPhone, Touch ID / Windows Hello / passkey on a laptop. Local only: it gates opening the app on this device.
(() => {
const KEY = 'wlc-lock-id', AWAY = 5 * 60 * 1000;
const ok = !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rand = n => crypto.getRandomValues(new Uint8Array(n));
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isMac = !isIOS && /Mac/.test(navigator.platform);
const NAME = isIOS ? 'Face ID' : isMac ? 'Touch ID or your passkey' : 'your passkey';

const el = document.createElement('div'); el.id = 'wlclock'; el.hidden = true;
el.innerHTML = `<div class="wall" aria-hidden="true"></div><div class="lbox"><div class="wlc big" role="img" aria-label="wholelottacontent"></div>
<button class="btn hot wide go" type="button">Unlock with ${NAME}</button>
<p class="err" role="status"></p>
<button class="link alt" type="button">Use my password instead</button></div>`;
document.body.appendChild(el);
const err = el.querySelector('.err');

let busy = false, hiddenAt = 0;
async function verify() {
  const id = localStorage.getItem(KEY); if (!id) return true;
  return !!(await navigator.credentials.get({publicKey: {challenge: rand(32), allowCredentials: [{type: 'public-key', id: unb64(id)}], userVerification: 'required', timeout: 60000}}));
}
async function unlock(auto) {
  if (busy) return; busy = true; err.textContent = '';
  try { if (await verify()) { hiddenAt = 0; el.classList.add('on'); setTimeout(() => { el.hidden = true; el.classList.remove('on'); }, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 650); } }
  catch (e) { if (auto !== true) err.textContent = e && e.name === 'NotAllowedError' ? 'Didn\'t work. Tap to try again.' : 'Couldn\'t unlock: ' + (e && e.name || e); }
  finally { busy = false; }
}
function lock() { if (!localStorage.getItem(KEY)) return; el.hidden = false; err.textContent = ''; }
el.querySelector('.go').addEventListener('click', () => unlock());
el.querySelector('.alt').addEventListener('click', () => {
  // turn the lock off and sign out, so the password is needed instead
  localStorage.removeItem(KEY);
  if (window.PBFB) window.PBFB.signOut().finally(() => location.reload()); else location.reload();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (el.hidden) hiddenAt = Date.now(); }
  else if (hiddenAt && Date.now() - hiddenAt > AWAY) lock();
});

window.WLC_LOCK = {
  name: isIOS ? 'Face ID' : 'passkey',
  isOn: () => !!localStorage.getItem(KEY),
  available: async () => { if (!ok) return false; try { return (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()) || isIOS; } catch (e) { return isIOS; } },
  enable: async () => {
    const c = await navigator.credentials.create({publicKey: {challenge: rand(32), rp: {name: 'wholelottacontent'},
      user: {id: rand(16), name: 'wholelottacontent on this device', displayName: 'wholelottacontent'},
      pubKeyCredParams: [{type: 'public-key', alg: -7}, {type: 'public-key', alg: -257}],
      authenticatorSelection: {authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged'},
      timeout: 60000, attestation: 'none'}});
    if (c) localStorage.setItem(KEY, b64(c.rawId));
    return !!c;
  },
  disable: async () => { if (await verify()) { localStorage.removeItem(KEY); return true; } return false; },
};

// locked at start
if (localStorage.getItem(KEY) && ok) { lock(); unlock(true); }
})();
