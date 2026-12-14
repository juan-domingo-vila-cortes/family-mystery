'use strict';
const { SUPABASE_URL: URL_, SUPABASE_ANON_KEY: KEY } = window.FM_CONFIG;
const $ = (s) => document.querySelector(s);
const S = { team: null, pass: null, left: 2, code: null, op: null };
const MSG = {
  bad_credentials: 'Contraseña incorrecta. Verifiquen la clave de su equipo.',
  too_many_attempts: 'Demasiados intentos fallidos. Esperen un minuto e inténtenlo de nuevo.',
  invalid_code: 'Ese código no corresponde a ningún personaje.',
  network: 'No hay conexión con el servidor. Revisen su internet e inténtenlo de nuevo.',
  server: 'El servidor no respondió correctamente. Inténtenlo de nuevo en unos segundos.',
  not_configured: 'La partida aún no está lista. Avisen al organizador.',
  invalid_operation: 'Operación no válida. Recarguen la página.'
};
async function rpc(fn, args) {
  try {
    const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST',
      headers: { apikey: KEY, ...(KEY.startsWith('eyJ') ? { Authorization: `Bearer ${KEY}` } : {}), 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    return r.ok ? await r.json() : { ok: false, error: 'server' };
  } catch { return { ok: false, error: 'network' }; }
}
const creds = () => ({ p_team: S.team, p_pass: S.pass });

function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  const el = $(id); el.classList.add('active');
  document.body.dataset.theme = el.dataset.theme;
  const d = $('.drip'); d.classList.remove('run'); void d.offsetWidth;
  if (id === '#s-welcome' || id === '#s-accuse') d.classList.add('run');
  el.querySelector('h1,h2')?.focus({ preventScroll: true });
}
function avatar(el, name, url) {
  el.replaceChildren();
  const initials = () => { el.textContent = name.split(' ').filter((w) => !/^(Dr|Dra)\.$/.test(w)).map((w) => w[0]).slice(0, 2).join(''); };
  if (!url) return initials();
  const img = new Image(); img.alt = name; img.onerror = () => { img.remove(); initials(); }; img.src = url; el.append(img);
}
function setLeft(n) {
  S.left = n;
  const p = $('#pips'); p.replaceChildren(...[0, 1].map((i) => Object.assign(document.createElement('i'), { className: i < n ? '' : 'off' })));
  p.dataset.label = `${n} ${n === 1 ? 'intento restante' : 'intentos restantes'}`; p.setAttribute('aria-label', p.dataset.label);
}
function closed(title, msg) { $('#h-closed').textContent = title; $('#closedMsg').textContent = msg; show('#s-closed'); }
function routeByState(r) {   // el servidor decide; el cliente solo muestra
  if (r.status === 'won') return closed('Este caso ya fue resuelto', 'Su equipo descubrió al culpable. No pueden presentar más declaraciones.');
  if (r.status === 'locked' || r.attempts_left <= 0) return closed('Han agotado sus oportunidades', 'Su equipo usó sus dos acusaciones. La participación está cerrada.');
  setLeft(r.attempts_left); $('#teamBadge').textContent = S.team === 'azul' ? 'Equipo Azul' : 'Equipo Naranja';
  $('#code').value = ''; show('#s-accuse');
}
function busy(btn, on) { btn.disabled = on; }

$('#go').onclick = () => show('#s-team');
document.querySelectorAll('.team').forEach((b) => b.onclick = () => {
  document.querySelectorAll('.team').forEach((x) => x.setAttribute('aria-checked', x === b));
  S.team = b.dataset.team; document.body.dataset.team = S.team;
  $('#login').hidden = false; $('#pass').focus(); $('#loginErr').textContent = '';
});
$('#login').onsubmit = async (e) => {
  e.preventDefault(); const b = $('#loginBtn'), err = $('#loginErr'); err.textContent = ''; busy(b, true);
  S.pass = $('#pass').value;
  const r = await rpc('fm_status', creds()); busy(b, false);
  if (!r.ok) { $('#pass').classList.add('bad'); setTimeout(() => $('#pass').classList.remove('bad'), 500); err.textContent = MSG[r.error] || MSG.server; return; }
  $('#pass').value = ''; routeByState(r);
};
$('#code').oninput = (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); $('#codeErr').textContent = ''; };
$('#accuse').onsubmit = async (e) => {
  e.preventDefault(); const code = $('#code').value, err = $('#codeErr');
  if (!/^\d{4}$/.test(code)) { err.textContent = 'El código debe tener exactamente cuatro dígitos.'; $('#code').classList.add('bad'); setTimeout(() => $('#code').classList.remove('bad'), 500); return; }
  busy($('#accuseBtn'), true);
  const r = await rpc('fm_lookup', { ...creds(), p_code: code }); busy($('#accuseBtn'), false);
  if (!r.ok) {
    if (r.error === 'closed') return routeByState({ status: 'locked', attempts_left: 0 });
    err.textContent = MSG[r.error] || MSG.server; $('#code').classList.add('bad'); setTimeout(() => $('#code').classList.remove('bad'), 500); return;
  }
  S.code = r.code; S.op = crypto.randomUUID();      // un op_id por confirmación: reintentos no duplican
  avatar($('#cAvatar'), r.name, r.photo); $('#cName').textContent = r.name; $('#cCode').textContent = `Código ${r.code}`;
  $('#cAsk').textContent = `¿Están seguros de que ${r.name} es el culpable definitivo del homicidio?`;
  $('#cErr').textContent = ''; $('#yes').disabled = false; $('#confirm').showModal();
};
$('#no').onclick = () => { $('#confirm').close(); $('#code').focus(); };      // no consume intento
$('#confirm').addEventListener('cancel', () => $('#code').focus());
$('#yes').onclick = async () => {
  const yes = $('#yes'); busy(yes, true); $('#no').disabled = true; $('#cErr').textContent = '';
  const r = await rpc('fm_accuse', { ...creds(), p_code: S.code, p_op: S.op });
  $('#no').disabled = false;
  if (!r.ok) {
    if (r.error === 'network' || r.error === 'server') { $('#cErr').textContent = MSG[r.error] + ' Pueden reintentar: no se contará dos veces.'; busy(yes, false); return; }
    $('#confirm').close(); if (r.error === 'closed') return routeByState({ status: 'locked', attempts_left: 0 });
    $('#codeErr').textContent = MSG[r.error] || MSG.server; return;
  }
  $('#confirm').close(); S.op = null; S.left = r.attempts_left;
  if (r.correct) return win(r);
  if (r.attempts_left > 0) {
    $('#loseLeft').textContent = `Les queda ${r.attempts_left} intento`; setLeft(r.attempts_left);
    const h = $('#loseHint'); h.hidden = r.hint !== 'accomplice';
    h.textContent = r.hint === 'accomplice' ? `Pista: ${r.accused_name} sí tuvo que ver con el crimen, pero solo como cómplice. El verdadero culpable es otra persona.` : '';
    show('#s-lose');
  } else closed('Han agotado sus oportunidades', 'Su equipo usó sus dos acusaciones. La participación está cerrada.');
};
$('#again').onclick = () => { $('#code').value = ''; show('#s-accuse'); $('#code').focus(); };

function win(r) {
  avatar($('#winAvatar'), r.accused_name, r.accused_photo); $('#winName').textContent = r.accused_name;
  $('#winTeam').textContent = `${S.team === 'azul' ? 'Equipo Azul' : 'Equipo Naranja'}: los mejores investigadores de la familia.`;
  const a = $('#winAcc'); a.hidden = !r.accomplice_name; a.textContent = r.accomplice_name ? `Su cómplice era ${r.accomplice_name}.` : '';
  show('#s-win'); confetti();
}
function confetti() {
  const c = $('#confetti'), x = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#F1552B', '#2F62EA', '#FFFFFF', '#FDF8ED'];
  const P = Array.from({ length: 160 }, () => ({ x: Math.random() * c.width, y: -Math.random() * c.height, w: 8 + Math.random() * 10, h: 6 + Math.random() * 8,
    v: 2 + Math.random() * 4, r: Math.random() * 6, s: (Math.random() - .5) * .2, d: (Math.random() - .5) * 2, c: cols[Math.floor(Math.random() * 4)], round: Math.random() < .35 }));
  let t = 0;
  (function f() {
    x.clearRect(0, 0, c.width, c.height);
    P.forEach((p) => { p.y += p.v; p.x += p.d; p.r += p.s; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c;
      p.round ? (x.beginPath(), x.arc(0, 0, p.h / 2, 0, 7), x.fill()) : x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore();
      if (p.y > c.height) { p.y = -20; p.x = Math.random() * c.width; } });
    if (++t < 480) requestAnimationFrame(f); else x.clearRect(0, 0, c.width, c.height);
  })();
}
document.querySelector('.drip').classList.add('run');
