/* global API, Gala */
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const lines = v => String(v || '').split('\n').map(s => s.trim()).filter(Boolean);
const num = (n, d = 1) => Number(n).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });

const TEAMS = [{ id: 'entrante', name: 'Entrante' }, { id: 'segundo', name: 'Segundo' }, { id: 'postre', name: 'Postre' }];
const VERDICTS = [
  { id: 'repito', emoji: '🤤', name: 'Repito', hint: 'y rebaño el plato' },
  { id: 'rico', emoji: '😋', name: 'Muy rico', hint: 'pero con uno me basta' },
  { id: 'educacion', emoji: '😬', name: 'Por educación', hint: 'me lo acabo y sonrío' },
  { id: 'perro', emoji: '🐶', name: 'Para el perro', hint: 'y a ver si lo quiere' }
];
const PUBLIC = [
  { id: 'presentacion', name: 'Mejor presentación' },
  { id: 'nombre', name: 'Mejor nombre de plato' },
  { id: 'excusa', name: 'Mejor excusa' }
];
const DANGER = ['Ninguno', 'Alguna quemadura', 'Extintor a mano', 'Vecinos avisados', 'Bomberos en la puerta'];
const HARD = ['Abrir una bolsa', 'Seguir la receta', 'Con delantal', 'Hubo lágrimas', 'Nivel concurso de la tele'];

const NOTES = ['Que venga un inspector', 'He sobrevivido', 'Con mucha agua', 'Casi, casi', 'Aprobado raspado', 'Se deja comer', 'Bien rico', 'Muy rico', 'Una barbaridad', 'Me caso con el chef'];
// Cinco estrellas con medias equivalen a la nota del 1 al 10 que guarda la base de datos.
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l3.1 6.5 7.1.9-5.2 4.9 1.3 7.1L12 17.7l-6.3 3.5L7 14.1 1.8 9.2l7.1-.9z"/></svg>';
const starRow = n => `<span class="capa">${STAR.repeat(5)}</span><span class="capa llena" style="clip-path:inset(0 ${100 - n * 10}% 0 0)">${STAR.repeat(5)}</span>`;
const stars = n => `<span class="estrellitas" role="img" aria-label="${num(n / 2)} de 5 estrellas">${starRow(n)}</span>`;
const starText = n => n ? `<b>${num(n / 2, n % 2)}</b> ${n === 2 ? 'estrella' : 'estrellas'}, un ${n} de 10<small>${NOTES[n - 1]}</small>` : 'Toca o desliza<small>También valen las medias</small>';

let S = null;         // estado que devuelve el servidor
let results = null;   // resultados ya publicados
let busy = false;

const team = id => TEAMS.find(t => t.id === id);
const dish = id => S.dishes.find(d => d.team_id === id);
const player = id => S.players.find(p => p.id === id);
const me = () => player(S.me);
const members = id => S.players.filter(p => p.team_id === id).map(p => p.name);
const names = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1];
const photosOf = id => S.photos.filter(f => f.team_id === id);
const cover = id => photosOf(id).slice().sort((a, b) => b.likes - a.likes)[0];
const dishName = id => dish(id).name || team(id).name + ' secreto';
const votable = () => TEAMS.filter(t => t.id !== me().team_id);
const myVote = id => S.my_votes.find(v => v.team_id === id);

// ───────────── Adornos ─────────────
// Una bombilla por invitado: se enciende al entrar y, con la votación abierta, al terminar de votar.
function garland(list, lit) {
  const bulbs = TEAMS.map((t, i) => list.filter(p => p.team_id === t.id).map((p, j, a) => {
    const u = (j + 1) / (a.length + 1);
    return `<i class="t-${t.id} ${lit(p) ? 'luz' : ''}" style="left:${(i + u) * 100 / 3}%;top:${6 + 120 * u * (1 - u)}px;--d:${(i * 3 + j) * .37}s"></i>`;
  }).join('')).join('');
  return `<div class="guirnalda" aria-hidden="true"><svg viewBox="0 0 300 40" preserveAspectRatio="none"><path d="M0 6Q50 66 100 6Q150 66 200 6Q250 66 300 6"/></svg>${bulbs}</div>`;
}
const isLit = p => S.status === 'preparando' ? p.has_pin : S.status === 'votacion' ? p.voted >= 2 : true;
const FORK = '<svg class="cubierto" viewBox="0 0 24 100" aria-hidden="true"><path d="M5 4v24q0 9 7 9t7-9V4M12 4v92"/></svg>';
const KNIFE = '<svg class="cubierto" viewBox="0 0 24 100" aria-hidden="true"><path class="hoja" d="M9 96V4q11 10 10 30 0 16-10 18"/></svg>';
const plate = id => { const c = cover(id); return `<span class="mesa">${FORK}<span class="ventana">${c ? photoImg(c) : '<span class="vacio">Aún sin fotos</span>'}</span>${KNIFE}</span>`; };
const heroPhoto = id => { const c = cover(id); return c ? photoImg(c, 'fondo') : ''; };
const icon = d => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONS = {
  carta: 'M7 3v7a2.5 2.5 0 0 0 5 0V3M9.500 3v18M17 21V3c-3 2-3.500 7-3 10h3',
  editar: 'M7 14v6h10v-6M7 14a4 4 0 1 1 1-7.900 4 4 0 0 1 8 0A4 4 0 1 1 17 14M7 17h10',
  votar: 'M12 3l2.700 5.600 6.200.9-4.500 4.300 1.100 6.200L12 17.100 6.500 20l1.100-6.200L3.100 9.500l6.200-.9z',
  premios: 'M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.500 5M17 6h3c0 3-1 5-3.500 5M12 15v5M8 20h8',
  jefe: 'M4 17h16M5.500 17a6.500 6.500 0 0 1 13 0M12 10.500V8M10.500 7.500h3M3 20h18'
};

// ───────────── Borradores: lo escrito no se pierde aunque se cierre la app ─────────────
const draftKey = k => `epic-borrador-${API.demo ? 'demo-' : ''}${S.me}-${k}`;
const getDraft = k => { try { return JSON.parse(localStorage.getItem(draftKey(k))) || {}; } catch { return {}; } };
const setDraft = (k, o) => localStorage.setItem(draftKey(k), JSON.stringify(o));
const clearDraft = k => localStorage.removeItem(draftKey(k));

// ───────────── Avisos ─────────────
let toastTimer;
function toast(msg, bad) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'on' + (bad ? ' bad' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, bad ? 5000 : 2600);
}
async function run(fn, ok) {
  if (busy) return false;
  busy = true; document.body.classList.add('busy');
  try { await fn(); if (ok) toast(ok); return true; }
  catch (e) {
    if (e.message === 'SESION') { API.setToken(null); S = null; await start(); toast('Vuelve a entrar con tu PIN', true); }
    else toast(e.message, true);
    return false;
  } finally { busy = false; document.body.classList.remove('busy'); document.querySelectorAll('.cargando').forEach(b => b.classList.remove('cargando')); }
}

// ───────────── Navegación ─────────────
const route = () => { const [a, b] = location.hash.slice(1).split('/'); return { page: a || 'carta', arg: b }; };
const go = h => { if (location.hash === '#' + h) render(); else location.hash = h; };
let lastHash = null;
window.addEventListener('hashchange', () => render());

async function refresh() {
  const next = await API.call('get_state');
  const changed = JSON.stringify(next) !== JSON.stringify(S);
  S = next;
  if (S.status !== 'publicada') results = null;
  else if (!results) results = await API.call('get_results');
  return changed;
}

async function start() {
  if (!API.token()) return renderLogin();
  try { await refresh(); render(); }
  catch (e) {
    if (e.message === 'SESION') { API.setToken(null); return renderLogin(); }
    app.innerHTML = `<main class="fallo"><h1>No se ha podido cargar</h1><p>${esc(e.message)}</p><button class="btn" data-do="retry">Reintentar</button></main>`;
  }
}

// Refresco automático. No toca la pantalla mientras alguien escribe o corre la gala.
async function poll() {
  if (document.hidden || busy || !S || !API.token()) return;
  const r = route();
  if (r.page === 'gala') return;
  try {
    const changed = await refresh();
    const now = route();
    if (changed && !['editar', 'votar', 'gala'].includes(now.page) && !$('dialog[open]')) render();
  } catch (e) { if (e.message === 'SESION') { API.setToken(null); S = null; renderLogin(); } }
}
setInterval(poll, 12000);
document.addEventListener('visibilitychange', poll);

// ───────────── Entrada ─────────────
let roster = null, chosen = null;
async function renderLogin() {
  document.body.className = 'noche';
  try { roster = await API.open('roster'); }
  catch (e) {
    app.innerHTML = `<main class="fallo"><h1>No se ha podido cargar</h1><p>${esc(e.message)}</p><button class="btn" data-do="retry">Reintentar</button></main>`;
    return;
  }
  paintLogin();
}
function paintLogin() {
  const p = chosen && roster.find(x => x.id === chosen);
  app.innerHTML = `${garland(roster, () => true)}<main class="login">
    <h1 class="logo">Epic<br>Cena</h1>
    ${p ? `<form id="pin" class="t-${p.team_id}">
        <h2>Hola, ${esc(p.name)}</h2>
        <p>${p.has_pin ? 'Escribe tu PIN.' : 'Es tu primera vez. Invéntate un PIN de 4 números y no lo olvides.'}</p>
        <label class="sr" for="pinbox">PIN</label>
        <input id="pinbox" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required placeholder="0000">
        <button class="btn">${p.has_pin ? 'Entrar' : 'Crear PIN y entrar'}</button>
        <button type="button" class="link" data-do="unchoose">No soy ${esc(p.name)}</button>
      </form>`
    : `<p class="sub">¿Quién eres?</p>${TEAMS.map(t => `<section class="quien t-${t.id}"><h2>${t.name}</h2>
        <div>${roster.filter(x => x.team_id === t.id).map(x => `<button data-do="choose" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div></section>`).join('')}`}
    ${API.demo ? '<p class="nota">Modo demo: todo se queda en este dispositivo.</p>' : ''}
  </main>`;
  if (p) $('#pinbox').focus();
}

// ───────────── Piezas ─────────────
const photoImg = (f, cls = '') => `<img class="${cls}" src="${esc(API.photoUrl(f.path))}" alt="Foto de ${esc(dishName(f.team_id))}" loading="lazy">`;
const meter = (n, labels) => n ? `<span class="meter" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span><b>${n} de 5</b><small>${labels[n - 1]}</small>` : '<small>Sin confesar</small>';

function shell(inner) {
  const r = route().page, pend = S.status === 'votacion' ? votable().filter(t => !myVote(t.id)).length : 0;
  const tab = (h, label, on, n) => `<a href="#${h}" class="${on ? 'on' : ''}" ${on ? 'aria-current="page"' : ''}>${on ? '<i class="ficha"></i>' : ''}${icon(ICONS[h])}<span>${label}</span>${n ? `<em>${n}</em>` : ''}</a>`;
  const old = $('nav .ficha'), from = old && old.getBoundingClientRect();
  document.body.className = busy ? 'busy' : '';
  app.innerHTML = `${API.demo ? '<p class="demo">Modo demo: lo que hagas no lo ven los demás</p>' : ''}
    ${['plato', 'editar'].includes(r) || (r === 'votar' && inner.startsWith('<form')) ? '' : garland(S.players, isLit)}
    <main class="pagina">${inner}</main>
    <nav aria-label="Principal">
      ${tab('carta', 'La carta', r === 'carta' || r === 'plato')}
      ${tab('editar', 'Mi plato', r === 'editar')}
      ${tab('votar', 'Votar', r === 'votar', pend)}
      ${tab('premios', 'Premios', r === 'premios')}
      ${me().is_admin ? tab('jefe', 'Jefe', r === 'jefe') : ''}
    </nav>`;
  // La ficha amarilla se desliza desde la pestaña anterior.
  const now = $('nav .ficha');
  if (from && now && !calm()) {
    const to = now.getBoundingClientRect();
    if (Math.abs(from.left - to.left) > 1) now.animate([{ transform: `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.3, 1.35, .5, 1)' });
  }
}

const pages = {
  carta() {
    const msg = {
      preparando: 'Cocinas en marcha. La votación se abre en la mesa.',
      votacion: 'Votación abierta. Prueba, puntúa y no te cortes.',
      cerrada: 'Votación cerrada. Todos a mirar la tele.',
      publicada: 'Ya hay ganadores. Míralos en Premios.'
    }[S.status];
    return `<header class="cab"><h1>La carta</h1><p>${msg}</p></header>
      <div class="carta">${TEAMS.map(t => {
        const d = dish(t.id);
        return `<a class="envoltorio t-${t.id}" href="#plato/${t.id}">
          <span class="curso">${t.name}</span>
          ${plate(t.id)}
          <strong>${esc(dishName(t.id))}</strong>
          <span class="equipo">${esc(names(members(t.id)))}${t.id === me().team_id ? ' · tu equipo' : ''}</span>
          ${d.description ? `<span class="desc">${esc(d.description)}</span>` : ''}
        </a>`;
      }).join('')}</div>
      <button class="link salir" data-do="logout">Salir de ${esc(me().name)}</button>`;
  },

  plato(id) {
    if (!team(id)) return pages.carta();
    const d = dish(id), mine = me().team_id === id;
    const ing = lines(d.ingredients), rec = lines(d.recipe);
    return `<article class="t-${id}">
      <header class="cab franja">${heroPhoto(id)}<p class="curso">${team(id).name}</p><h1>${esc(dishName(id))}</h1><p>${esc(names(members(id)))}</p></header>
      ${d.description ? `<p class="entradilla">${esc(d.description)}</p>` : `<p class="entradilla">${mine ? 'Todavía no has contado nada de tu plato.' : 'El equipo aún no ha soltado prenda.'}</p>`}
      ${mine ? '<a class="btn" href="#editar">Editar mi plato</a>' : S.status === 'votacion' ? `<a class="btn" href="#votar/${id}">${myVote(id) ? 'Cambiar mi voto' : 'Votar este plato'}</a>` : ''}
      <section><h2>Fotos</h2><div id="fotos">${photoBlock(id)}</div></section>
      <section class="datos"><h2>Informe de cocina</h2><dl>
        <div><dt>Peligro</dt><dd>${meter(d.danger, DANGER)}</dd></div>
        <div><dt>Dificultad</dt><dd>${meter(d.difficulty, HARD)}</dd></div>
        <div><dt>Ayuda real</dt><dd>${d.help_pct == null ? '<small>Sin confesar</small>' : `<b>${d.help_pct} %</b><small>${d.help_who ? 'gracias a ' + esc(d.help_who) : ''}</small>`}</dd></div>
      </dl>
      ${d.excuse ? `<blockquote><small>Excusa preparada</small>${esc(d.excuse)}</blockquote>` : ''}</section>
      ${ing.length ? `<section><h2>Ingredientes</h2><ul class="ing">${ing.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
      ${rec.length ? `<section><h2>Receta</h2><ol class="rec">${rec.map(x => `<li>${esc(x)}</li>`).join('')}</ol></section>` : ''}
    </article>`;
  },

  editar() {
    const id = me().team_id, d = { ...dish(id), ...getDraft('plato') };
    const scale = (name, labels) => `<div class="escala">${labels.map((l, i) => `<label><input type="radio" name="${name}" value="${i + 1}" ${d[name] === i + 1 ? 'checked' : ''}><span>${i + 1}</span></label>`).join('')}</div><p class="pista" id="p-${name}">${d[name] ? labels[d[name] - 1] : 'Del 1 al 5'}</p>`;
    return `<form id="f-plato" class="t-${id}">
      <header class="cab franja">${heroPhoto(id)}<p class="curso">${team(id).name}</p><h1>Mi plato</h1><p>Con ${esc(names(members(id).filter(n => n !== me().name)))}. Lo podéis editar los tres.</p></header>
      <section><h2>Fotos</h2><div id="fotos">${photoBlock(id)}</div></section>
      <section>
        <label class="campo">Nombre del plato<input name="name" maxlength="80" value="${esc(d.name)}" placeholder="Cuanto más pomposo, mejor"></label>
        <label class="campo">Descripción<textarea name="description" rows="3" maxlength="1000" placeholder="Véndelo como en un restaurante caro">${esc(d.description)}</textarea></label>
      </section>
      <section><h2>Informe de cocina</h2>
        <fieldset><legend>Peligro al cocinarlo</legend>${scale('danger', DANGER)}</fieldset>
        <fieldset><legend>Dificultad</legend>${scale('difficulty', HARD)}</fieldset>
        <label class="campo">Porcentaje real de ayuda: <output id="o-help">${d.help_pct == null ? 'sin confesar' : d.help_pct + ' %'}</output>
          <input type="range" name="help_pct" min="0" max="100" step="5" value="${d.help_pct ?? 0}"></label>
        <label class="campo">¿Quién ayudó?<input name="help_who" maxlength="60" value="${esc(d.help_who)}" placeholder="mi suegra, YouTube, el súper…"></label>
        <label class="campo">Excusa preparada por si sale mal<textarea name="excuse" rows="2" maxlength="200" placeholder="El horno no es el mío">${esc(d.excuse)}</textarea></label>
      </section>
      <section><h2>Si os apetece</h2>
        <label class="campo">Ingredientes, uno por línea<textarea name="ingredients" rows="5" maxlength="4000">${esc(d.ingredients)}</textarea></label>
        <label class="campo">Receta, un paso por línea<textarea name="recipe" rows="6" maxlength="8000">${esc(d.recipe)}</textarea></label>
      </section>
      <div class="guardar"><button class="btn">Guardar plato</button></div>
    </form>`;
  },

  votar(id) {
    if (S.status !== 'votacion') {
      return `<header class="cab"><h1>Votar</h1><p>${S.status === 'preparando' ? 'Aún no se puede: primero hay que comer. El jefe de sala abrirá la votación en la mesa.' : 'La votación ya está cerrada.'}</p></header>`;
    }
    if (id && team(id) && id !== me().team_id) return voteForm(id);
    const mine = S.my_awards;
    return `<header class="cab"><h1>Votar</h1><p>Dos platos y tres premios. El tuyo no cuenta.</p></header>
      <div class="lista">${votable().map(t => {
        const v = myVote(t.id);
        return `<a class="fila t-${t.id}" href="#votar/${t.id}"><span><small>${t.name}</small><strong>${esc(dishName(t.id))}</strong></span><b class="${v ? 'nota' : 'falta'}">${v ? stars(v.score) : 'Votar'}</b></a>`;
      }).join('')}</div>
      <section><h2>Premios del público</h2><p>Toca uno en cada premio. Se guarda solo.</p>
      ${PUBLIC.map(a => `<fieldset class="publico"><legend>${a.name}</legend>${votable().map(t => {
        const text = a.id === 'excusa' ? (dish(t.id).excuse || 'Sin excusa preparada') : dishName(t.id);
        return `<label class="t-${t.id}"><input type="radio" name="aw-${a.id}" value="${t.id}" ${mine[a.id] === t.id ? 'checked' : ''}><span><small>${t.name}</small>${esc(text)}</span></label>`;
      }).join('')}</fieldset>`).join('')}</section>`;
  },

  premios() {
    if (S.status !== 'publicada' || !results) {
      return `<header class="cab"><h1>Premios</h1><p>Aquí saldrán las notas, los premios y los comentarios cuando termine la gala.</p></header>
        <div class="sobre" aria-hidden="true"><i></i></div>`;
    }
    const R = compute(results, S);
    return `<header class="cab"><h1>Premios</h1><p>Epic Cena 2026</p></header>
      <ol class="podio">${R.ranking.map(r => `<li class="t-${r.id}"><b>${r.place}</b><span><strong>${esc(dishName(r.id))}</strong><small>${esc(names(members(r.id)))}</small></span><em>${r.n ? num(r.avg) : '–'}</em></li>`).join('')}</ol>
      <section><h2>Palmarés</h2><div class="palmares">${R.awards.map(a => `<div><span aria-hidden="true">${a.emoji}</span><p><small>${a.title}</small><strong>${esc(names(a.winners))}</strong>${esc(a.detail)}</p></div>`).join('')}</div></section>
      ${R.ranking.map(r => `<section class="t-${r.id}"><h2>Sobre ${esc(dishName(r.id))}</h2>${r.votes.map(v => `<div class="opinion"><p class="bien">${esc(v.positive)}</p><p class="mal">${esc(v.negative)}</p><small>${stars(v.score)} ${v.author ? esc(v.author) : 'Anónimo'}</small></div>`).join('') || '<p>Nadie dijo nada.</p>'}</section>`).join('')}`;
  },

  jefe() {
    if (!me().is_admin) return pages.carta();
    const steps = [['preparando', 'Cocinando'], ['votacion', 'Votando'], ['cerrada', 'Gala'], ['publicada', 'Publicado']];
    const left = S.players.filter(p => p.voted < 2);
    const act = {
      preparando: '<p>Cuando estéis probando los platos, abre la votación.</p><button class="btn" data-do="status" data-s="votacion">Abrir la votación</button>',
      votacion: `<p>${left.length ? 'Faltan por votar: ' + esc(names(left.map(p => p.name))) + '.' : 'Han votado todos. Cuando quieras.'}</p><button class="btn" data-do="status" data-s="cerrada" data-ask="${left.length ? 'Todavía falta gente por votar. ¿Cerrar la votación?' : '¿Cerrar la votación? Nadie podrá cambiar su voto.'}">Cerrar la votación</button>`,
      cerrada: '<p>Abre esta página en el ordenador conectado a la tele y empieza la gala. Los móviles no verán nada hasta el final.</p><a class="btn" href="#gala">Empezar la gala</a><button class="btn claro" data-do="status" data-s="votacion">Reabrir la votación</button>',
      publicada: '<p>Todos pueden ver los resultados en su móvil.</p><a class="btn" href="#gala">Repetir la gala</a><button class="btn claro" data-do="status" data-s="cerrada">Ocultar los resultados</button>'
    }[S.status];
    return `<header class="cab"><h1>Jefe de sala</h1><p>Solo lo ves tú.</p></header>
      <ol class="fases">${steps.map(([k, l]) => `<li class="${k === S.status ? 'on' : ''}">${l}</li>`).join('')}</ol>
      <section class="accion">${act}</section>
      <section><h2>Invitados</h2><ul class="invitados">${S.players.map(p => `<li><span><strong>${esc(p.name)}</strong><small>${p.has_pin ? `Ha votado ${Math.min(p.voted, 2)} de 2 platos` : 'Aún no ha entrado'}</small></span>${p.has_pin && p.id !== S.me ? `<button class="link" data-do="resetpin" data-id="${p.id}">Borrar PIN</button>` : ''}</li>`).join('')}</ul></section>
      ${API.demo ? '<button class="btn claro" data-do="resetdemo">Reiniciar la demo</button>' : ''}`;
  }
};

function photoBlock(id) {
  const fs = photosOf(id), canLike = ['preparando', 'votacion'].includes(S.status);
  return `<div class="fotos">${fs.map(f => `<figure><button type="button" class="abrir" data-do="zoom" data-id="${f.id}">${photoImg(f)}</button>
      <figcaption>${esc(player(f.player_id).name)}
      ${f.player_id === S.me || me().is_admin ? `<button type="button" class="link" data-do="delphoto" data-id="${f.id}">Borrar</button>` : ''}
      <button type="button" class="cora ${f.liked ? 'on' : ''}" data-do="like" data-id="${f.id}" aria-pressed="${f.liked}" aria-label="Me gusta esta foto" ${f.player_id === S.me || !canLike ? 'disabled' : ''}>♥ ${f.likes}</button></figcaption></figure>`).join('')}
    <label class="subir">Añadir fotos<input type="file" accept="image/*" multiple data-team="${id}"></label></div>`;
}

function voteForm(id) {
  const v = { ...(myVote(id) || {}), ...getDraft('voto-' + id) };
  return `<form id="f-voto" data-team="${id}" class="t-${id}">
    <header class="cab franja">${heroPhoto(id)}<p class="curso">${team(id).name}</p><h1>${esc(dishName(id))}</h1><p>${esc(names(members(id)))}</p></header>
    <div class="tunota"><p id="l-nota">Tu nota</p>
      <div class="estrellas" id="estrellas" role="slider" tabindex="0" aria-labelledby="l-nota" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${(v.score || 0) / 2}" aria-valuetext="${v.score ? num(v.score / 2) + ' estrellas' : 'Sin nota'}">${starRow(v.score || 0)}</div>
      <input type="hidden" name="score" value="${v.score || ''}"><p class="lectura" id="lectura">${starText(v.score)}</p></div>
    <fieldset><legend>Veredicto rápido</legend><div class="veredictos">${VERDICTS.map(x => `<label><input type="radio" name="verdict" value="${x.id}" ${v.verdict === x.id ? 'checked' : ''}><span><i aria-hidden="true">${x.emoji}</i><strong>${x.name}</strong><small>${x.hint}</small></span></label>`).join('')}</div></fieldset>
    <label class="campo">Lo mejor<textarea name="positive" rows="2" maxlength="140" placeholder="Algo bueno tendrá">${esc(v.positive)}</textarea></label>
    <label class="campo">Lo peor<textarea name="negative" rows="2" maxlength="140" placeholder="Sin piedad, pero con cariño">${esc(v.negative)}</textarea></label>
    <label class="interruptor"><input type="checkbox" name="anonymous" ${v.anonymous ? 'checked' : ''}><span><strong>Comentar en anónimo</strong><small>Tu nombre no saldrá en este comentario. Tu nota media sí cuenta para el Crítico Más Cruel.</small></span></label>
    <button class="btn">${myVote(id) ? 'Guardar cambios' : 'Enviar voto'}</button>
    <a class="link" href="#votar">Volver</a>
  </form>`;
}

function render() {
  if (!S) return;
  const r = route();
  if (r.page === 'gala' && me().is_admin) { Gala.open(); return; }
  Gala.close();
  shell((Object.hasOwn(pages, r.page) ? pages[r.page] : pages.carta)(r.arg));
  if (lastHash !== location.hash) { window.scrollTo(0, 0); $('.pagina').classList.add('llega'); }
  lastHash = location.hash;
}
const paintPhotos = id => { const b = $('#fotos'); if (b) b.innerHTML = photoBlock(id); };

// ───────────── Resultados y premios (los usan el móvil y la gala) ─────────────
function compute(res, st) {
  const nm = id => st.players.find(p => p.id === id).name;
  const dn = id => dishName(id);
  const sum = a => a.reduce((x, y) => x + y, 0);
  const ranking = TEAMS.map(t => {
    const vs = res.votes.filter(v => v.team_id === t.id), sc = vs.map(v => v.score);
    return { id: t.id, votes: vs, n: vs.length, avg: vs.length ? sum(sc) / vs.length : 0, max: Math.max(0, ...sc), min: sc.length ? Math.min(...sc) : 0,
      repito: vs.filter(v => v.verdict === 'repito').length };
  });
  // Desempate: más "Repito". Si siguen igual, comparten puesto.
  const better = (a, b) => (b.avg - a.avg) || (b.repito - a.repito);
  ranking.sort(better);
  ranking.forEach(r => { r.place = 1 + ranking.filter(o => better(o, r) < 0).length; });

  // Devuelve todos los empatados en cabeza.
  const top = (list, val) => {
    const ok = list.filter(x => val(x) != null);
    if (!ok.length) return null;
    const m = Math.max(...ok.map(val));
    return { m, win: ok.filter(x => val(x) === m) };
  };
  const awards = [];
  const add = (emoji, title, why, r, name, detail) => { if (r && r.win.length) awards.push({ emoji, title, why, winners: [...new Set(r.win.map(name))], detail: detail(r) }); };
  const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  const danger = top(st.dishes, d => d.danger || d.difficulty ? (d.danger || 0) + (d.difficulty || 0) : null);
  add('🧯', 'Deporte de Riesgo', 'Al plato que más vidas puso en juego', danger, d => dn(d.team_id), r => `${r.m} de 10 sumando peligro y dificultad`);
  const help = top(st.dishes, d => d.help_pct > 0 ? d.help_pct : null);
  add('🧑‍🍳', 'Chef de Mentira', 'Al equipo que cocinó con manos ajenas', help, d => dn(d.team_id), r => `${r.m} % de ayuda confesada${r.win.length === 1 && r.win[0].help_who ? ', gracias a ' + r.win[0].help_who : ''}`);
  const papar = top(st.players.map(p => ({ id: p.id, n: st.photos.filter(f => f.player_id === p.id).length })), p => p.n || null);
  add('📸', 'Paparazzi de la Mesa', 'A quien dejó enfriar la cena por una foto', papar, p => p.id && nm(p.id), r => pl(r.m, 'foto subida', 'fotos subidas'));
  const photo = top(st.photos, f => f.likes || null);
  add('🖼️', 'Mejor Postureo', 'A la foto con más corazones', photo, f => nm(f.player_id), r => pl(r.m, 'corazón', 'corazones'));
  if (photo) awards[awards.length - 1].photo = photo.win[0];
  const pub = { presentacion: ['✨', 'Mejor Presentación', 'Al plato que daba pena romper'], nombre: ['📜', 'Mejor Nombre', 'Al plato que sonaba más caro de lo que era'], excusa: ['🤥', 'Mejor Excusa', 'Por si acaso, venían preparados'] };
  Object.entries(pub).forEach(([k, [e, t, w]]) => {
    const r = top(res.awards.filter(a => a.award === k), a => a.n);
    add(e, t, w, r, a => dn(a.team_id), x => k === 'excusa' && x.win.length === 1 && st.dishes.find(d => d.team_id === x.win[0].team_id).excuse
      ? `“${st.dishes.find(d => d.team_id === x.win[0].team_id).excuse}”` : `${pl(x.m, 'voto', 'votos')} del público`);
  });
  const rep = top(ranking, r => r.repito || null);
  add('🤤', 'Plato Rebañado', 'Al plato que más gente repetiría', rep, r => dn(r.id), r => pl(r.m, 'persona repite', 'personas repiten'));
  const pol = top(ranking, r => r.n > 1 && r.max > r.min ? r.max - r.min : null);
  add('🥊', 'El Más Polémico', 'Al plato que dividió la mesa', pol, r => dn(r.id), r => r.win.length === 1 ? `Notas desde ${r.win[0].min} hasta ${r.win[0].max}` : `${r.m} puntos entre la mejor y la peor nota`);
  if (res.critics.length > 1 && new Set(res.critics.map(c => c.avg)).size > 1) {
    add('😇', 'Paladar Agradecido', 'A quien todo le pareció buenísimo', top(res.critics, c => c.avg), c => nm(c.player_id), r => `Nota media de ${num(r.m)}`);
    add('🔪', 'Crítico Más Cruel', 'A quien no perdonó ni una', top(res.critics, c => -c.avg), c => nm(c.player_id), r => `Nota media de ${num(-r.m)}`);
  }
  const all = res.votes.map(v => v.score);
  return { ranking, awards, stats: { votes: all.length, avg: all.length ? sum(all) / all.length : 0, tens: all.filter(s => s === 10).length, fails: all.filter(s => s < 5).length, photos: st.photos.length, likes: sum(st.photos.map(f => f.likes)), anon: res.votes.filter(v => !v.author).length } };
}

// ───────────── Fotos: se reducen en el móvil antes de subir ─────────────
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('No puedo leer esa foto. Prueba con otra.')); img.src = url; });
    const k = Math.min(1, API.photoSize / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.8));
    if (!blob) throw new Error('No puedo procesar esa foto. Prueba con otra.');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

// ───────────── Acciones ─────────────
const actions = {
  retry: () => start(),
  choose: b => { chosen = b.dataset.id; paintLogin(); },
  unchoose: () => { chosen = null; paintLogin(); },
  logout: () => { API.setToken(null); S = null; results = null; chosen = null; history.replaceState(null, '', location.pathname + location.search); renderLogin(); },
  like: b => run(async () => {
    const f = S.photos.find(x => x.id === b.dataset.id);
    await API.call('like_photo', { p_photo: f.id, p_on: !f.liked });
    await refresh(); paintPhotos(f.team_id);
    const h = $(`.cora[data-id="${f.id}"]`);
    if (h && !f.liked && !calm()) h.animate([{ scale: 1 }, { scale: 1.55, rotate: '-10deg' }, { scale: .9 }, { scale: 1 }], { duration: 420, easing: 'ease-out' });
  }),
  delphoto: b => {
    const f = S.photos.find(x => x.id === b.dataset.id);
    if (confirm('¿Borrar esta foto?')) run(async () => { await API.call('delete_photo', { p_photo: f.id }); await refresh(); paintPhotos(f.team_id); }, 'Foto borrada');
  },
  zoom: b => {
    const f = S.photos.find(x => x.id === b.dataset.id), d = document.createElement('dialog');
    d.className = 'visor';
    d.innerHTML = `${photoImg(f)}<button class="btn claro" autofocus>Cerrar</button>`;
    d.addEventListener('click', () => d.close());
    d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal();
  },
  status: b => { if (!b.dataset.ask || confirm(b.dataset.ask)) run(async () => { await API.call('set_status', { p_status: b.dataset.s }); await refresh(); render(); }); },
  resetpin: b => {
    const p = player(b.dataset.id);
    if (confirm(`¿Borrar el PIN de ${p.name}? Podrá crear uno nuevo al entrar.`)) run(async () => { await API.call('reset_pin', { p_player: p.id }); await refresh(); render(); }, 'PIN borrado');
  },
  resetdemo: () => { if (confirm('¿Volver a los datos de ejemplo?')) { API.resetDemo(); location.hash = ''; location.reload(); } }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do]');
  if (b && actions[b.dataset.do]) actions[b.dataset.do](b);
});

// ───────────── Estrellas: tocar, deslizar o flechas del teclado ─────────────
let drag = null;
const starScore = () => Number($('[name=score]').value) || 0;
function showStars(n) {
  const el = $('#estrellas');
  if (Number(el.dataset.n || starScore()) !== n) {
    const st = $('.llena', el).children[Math.ceil(n / 2) - 1];
    if (st && !calm()) st.animate([{ scale: 1 }, { scale: 1.3, rotate: '-8deg' }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
    if (n && navigator.vibrate) navigator.vibrate(8);
  }
  el.dataset.n = n;
  $('.llena', el).style.clipPath = `inset(-20% ${n >= 10 ? -5 : 100 - n * 10}% -20% -5%)`;
  el.setAttribute('aria-valuenow', n / 2);
  el.setAttribute('aria-valuetext', n ? num(n / 2) + ' estrellas' : 'Sin nota');
  $('#lectura').innerHTML = starText(n);
}
function commitStars(n) {
  showStars(n);
  const i = $('[name=score]');
  i.value = n || ''; if (n) i.dispatchEvent(new Event('input', { bubbles: true }));
}
const starAt = e => { const q = $('#estrellas').getBoundingClientRect(); return Math.max(1, Math.min(10, Math.ceil((e.clientX - q.left) / q.width * 10))); };
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('#estrellas');
  if (!el || e.button) return;
  drag = e.pointerId; el.setPointerCapture(e.pointerId); el.classList.add('tocando'); showStars(starAt(e));
});
document.addEventListener('pointermove', e => { if (drag === e.pointerId && $('#estrellas')) showStars(starAt(e)); });
document.addEventListener('pointerup', e => {
  if (drag !== e.pointerId) return;
  drag = null;
  if ($('#estrellas')) { $('#estrellas').classList.remove('tocando'); commitStars(starAt(e)); }
});
// Si el gesto era para bajar por la página, la nota vuelve a como estaba.
document.addEventListener('pointercancel', e => {
  if (drag !== e.pointerId) return;
  drag = null;
  if ($('#estrellas')) { $('#estrellas').classList.remove('tocando'); showStars(starScore()); }
});
document.addEventListener('keydown', e => {
  if (!e.target.closest('#estrellas')) return;
  const n = starScore(), to = { ArrowRight: n + 1, ArrowUp: n + 1, ArrowLeft: n - 1, ArrowDown: n - 1, Home: 1, End: 10 }[e.key];
  if (to === undefined) return;
  e.preventDefault(); commitStars(Math.max(1, Math.min(10, to)));
});

const formKey = f => f.id === 'f-plato' ? 'plato' : f.id === 'f-voto' ? 'voto-' + f.dataset.team : null;
document.addEventListener('input', e => {
  const el = e.target, key = el.form && el.name && formKey(el.form);
  if (!key) return;
  const n = ['danger', 'difficulty', 'help_pct', 'score'].includes(el.name);
  setDraft(key, { ...getDraft(key), [el.name]: el.type === 'checkbox' ? el.checked : n ? Number(el.value) : el.value });
  if (el.name === 'help_pct') $('#o-help').textContent = el.value + ' %';
  if (el.name === 'danger') $('#p-danger').textContent = DANGER[el.value - 1];
  if (el.name === 'difficulty') $('#p-difficulty').textContent = HARD[el.value - 1];
});

document.addEventListener('change', e => {
  const el = e.target;
  if (el.type === 'file') {
    const files = [...el.files], id = el.dataset.team;
    el.value = '';
    if (files.length) run(async () => {
      try {
        for (let i = 0; i < files.length; i++) {
          toast(files.length > 1 ? `Subiendo foto ${i + 1} de ${files.length}…` : 'Subiendo foto…');
          await API.upload(id, await shrink(files[i]));
        }
      } finally { await refresh(); paintPhotos(id); }
    }, files.length > 1 ? 'Fotos subidas' : 'Foto subida');
  } else if (el.name && el.name.startsWith('aw-')) {
    const award = el.name.slice(3);
    run(async () => { await API.call('save_award', { p_award: award, p_team: el.value }); S.my_awards[award] = el.value; }, 'Guardado')
      .then(ok => { if (!ok && S) render(); });
  }
});

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (!busy && e.submitter) { e.submitter.classList.add('cargando'); setTimeout(() => { if (!busy) e.submitter.classList.remove('cargando'); }); }
  if (f.id === 'pin') {
    run(async () => {
      const r = await API.open('login', { p_player: chosen, p_pin: $('#pinbox').value });
      if (r.error) throw new Error(r.error);
      API.setToken(r.token); chosen = null;
      await refresh(); render();
    });
  } else if (f.id === 'f-plato') {
    const patch = getDraft('plato');
    if (!Object.keys(patch).length) return toast('No hay cambios que guardar');
    run(async () => { await API.call('save_dish', { p_patch: patch }); clearDraft('plato'); await refresh(); go('plato/' + me().team_id); }, 'Plato guardado');
  } else if (f.id === 'f-voto') {
    const id = f.dataset.team, v = { ...(myVote(id) || {}), ...getDraft('voto-' + id) };
    if (!v.score) return toast('Te falta poner la nota', true);
    if (!v.verdict) return toast('Te falta el veredicto rápido', true);
    if (!(v.positive || '').trim()) return toast('Te falta decir algo bueno', true);
    if (!(v.negative || '').trim()) return toast('Te falta decir algo malo', true);
    run(async () => {
      await API.call('save_vote', { p_team: id, p_score: v.score, p_verdict: v.verdict, p_positive: v.positive.trim(), p_negative: v.negative.trim(), p_anonymous: !!v.anonymous });
      clearDraft('voto-' + id); await refresh(); go('votar');
    }, 'Voto guardado');
  }
});

window.addEventListener('DOMContentLoaded', start);
