/* global API, S, TEAMS, VERDICTS, compute, esc, names, members, cover, dishName, photoImg, num, run, refresh, go, toast, app */
// Presentación para la tele. Clic, espacio o flecha derecha avanzan; flecha izquierda vuelve; F pantalla completa.
const Gala = (() => {
  let el = null, slides = [], pos = 0, step = 0, idle, raf, loading = false;

  // Cada diapositiva: { steps: pasos extra de revelado, html(paso), confetti: paso en el que estalla }
  function build(R) {
    const out = [];
    out.push({ html: () => '<div class="slide portada"><h1>Epic<br>Cena</h1><p>Gala de premios 2026</p></div>' });
    out.push({ html: () => `<div class="slide"><h1>Lo que hemos cenado</h1><div class="menu">${TEAMS.map(t => {
      const c = cover(t.id);
      return `<div class="envoltorio t-${t.id}"><span class="curso">${t.name}</span><span class="ventana">${c ? photoImg(c) : ''}</span><strong>${esc(dishName(t.id))}</strong><span class="equipo">${esc(names(members(t.id)))}</span></div>`;
    }).join('')}</div></div>` });
    const s = R.stats, cifras = [[s.votes, 'votos'], [num(s.avg), 'nota media de la noche'], [s.tens, 'dieces'], [s.fails, 'suspensos'], [s.photos, 'fotos'], [s.anon, 'críticas en anónimo']];
    out.push({ html: () => `<div class="slide"><h1>La noche en números</h1><div class="cifras">${cifras.map(([n, l]) => `<p><b>${n}</b><span>${l}</span></p>`).join('')}</div></div>` });
    R.awards.forEach(a => out.push({
      steps: 1, confetti: 1,
      html: p => {
        const hid = p ? 'entra' : 'tapado';
        const body = `<h1>${a.title}</h1><p class="porque">${a.why}</p><p class="ganador ${hid}">${esc(names(a.winners))}</p><p class="detalle ${hid}">${esc(a.detail)}</p>`;
        return a.photo ? `<div class="slide premio con-foto"><div>${body}</div><div class="${hid}">${photoImg(a.photo)}</div></div>`
          : `<div class="slide premio"><span class="emoji" aria-hidden="true">${a.emoji}</span>${body}</div>`;
      }
    }));
    TEAMS.forEach(t => {
      const r = R.ranking.find(x => x.id === t.id);
      if (!r.n) return;
      const who = v => `<small>${v.author ? esc(v.author) : 'Anónimo'}</small>`;
      out.push({ html: () => `<div class="slide opiniones t-${t.id}"><h1>${esc(dishName(t.id))}</h1>
        <div class="barra">${VERDICTS.map((v, i) => { const n = r.votes.filter(x => x.verdict === v.id).length; return n ? `<span class="v${i}" style="flex:${n}">${v.emoji} ${v.name}: ${n}</span>` : ''; }).join('')}</div>
        <div class="cols"><div><h2>Lo mejor</h2><ul>${r.votes.map(v => `<li>${esc(v.positive)}${who(v)}</li>`).join('')}</ul></div>
        <div><h2>Lo peor</h2><ul>${r.votes.slice().reverse().map(v => `<li>${esc(v.negative)}${who(v)}</li>`).join('')}</ul></div></div></div>` });
    });
    // El podio se destapa del tercero al primero.
    out.push({
      steps: 3, confetti: 3,
      html: p => `<div class="slide"><h1>${p < 3 ? 'Y la Estrella de la Epic Cena es para…' : R.ranking.filter(r => r.place === 1).length > 1 ? '¡Empate en lo más alto!' : '¡Tenemos ganadores!'}</h1>
        <div class="cajones">${R.ranking.map((r, i) => {
          const at = 3 - i;
          const tie = r.n && R.ranking.some(o => o !== r && o.avg === r.avg && o.place !== r.place);
          return `<div class="cajon p${i + 1} t-${r.id} ${p < at ? 'tapado' : p === at ? 'entra' : ''}"><b>${r.place}.º</b><strong class="${dishName(r.id).length > 34 ? 'largo' : ''}">${esc(dishName(r.id))}</strong><em>${r.n ? num(r.avg) : 'Sin votos'}</em>${tie ? `<small>Desempate: ${r.repito} ${r.repito === 1 ? 'repetiría' : 'repetirían'}</small>` : ''}<small>${esc(names(members(r.id)))}</small></div>`;
        }).join('')}</div></div>`
    });
    out.push({ html: () => `<div class="slide"><h1>Clasificación final</h1><table><thead><tr><th scope="col">Plato</th><th scope="col">Media</th><th scope="col">Mejor nota</th><th scope="col">Peor nota</th><th scope="col">Repetirían</th></tr></thead>
      <tbody>${R.ranking.map(r => `<tr><th scope="row">${r.place}.º ${esc(dishName(r.id))}</th><td>${num(r.avg)}</td><td>${r.max}</td><td>${r.min}</td><td>${r.repito} de ${r.n}</td></tr>`).join('')}</tbody></table>
      ${S.status === 'publicada' ? '<p>Ya lo tenéis todo en el móvil, en Premios.</p>' : '<button class="btn" data-g="publish">Enviar los resultados a los móviles</button>'}</div>` });
    return out;
  }

  function paint() {
    const s = slides[pos];
    $('.lienzo', el).innerHTML = s.html(step);
    fit();
    if (s.confetti && step === s.confetti) confetti(pos === slides.length - 2 ? 260 : 90); else stopConfetti();
  }
  // Si los textos son muy largos, encoge la diapositiva hasta que quepa.
  function fit() {
    const d = $('.slide', el);
    d.style.removeProperty('--u');
    for (let k = .95; k > .4 && (d.scrollHeight > d.clientHeight + 1 || d.scrollWidth > d.clientWidth + 1); k -= .05) {
      d.style.setProperty('--u', `calc(min(1vw, 1.7778vh) * ${k.toFixed(2)})`);
    }
  }
  window.addEventListener('resize', () => el && slides.length && fit());
  function next() {
    if (step < (slides[pos].steps || 0)) step++;
    else if (pos < slides.length - 1) { pos++; step = 0; } else return;
    paint();
  }
  function prev() {
    if (step > 0) step--;
    else if (pos > 0) { pos--; step = slides[pos].steps || 0; } else return;
    paint();
  }
  function full() {
    const d = document, on = d.fullscreenElement || d.webkitFullscreenElement;
    if (on) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else { const f = el.requestFullscreen || el.webkitRequestFullscreen; if (f) f.call(el); }
  }
  function wake() {
    if (!el) return;
    el.classList.add('activo'); clearTimeout(idle);
    idle = setTimeout(() => el && el.classList.remove('activo'), 2500);
  }

  async function open() {
    if (el || loading) return;
    if (!['cerrada', 'publicada'].includes(S.status)) { toast('Primero cierra la votación', true); return go('jefe'); }
    loading = true;
    let res = null;
    await run(async () => { await refresh(); res = await API.call('get_results'); });
    loading = false;
    if (!res) return go('jefe');
    if (location.hash !== '#gala') return;
    slides = build(compute(res, S)); pos = 0; step = 0;
    app.innerHTML = '';
    el = document.createElement('div');
    el.id = 'gala';
    el.innerHTML = `<div class="lienzo"></div><canvas></canvas>
      <div class="mandos"><button data-g="prev">Atrás</button><button data-g="next">Siguiente</button><button data-g="full">Pantalla completa (F)</button><button data-g="exit">Salir</button></div>`;
    document.body.append(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-g]');
      if (!b) return next();
      b.blur();
      ({ prev, next, full, exit: () => go('jefe'), publish })[b.dataset.g]();
    });
    el.addEventListener('mousemove', wake);
    wake(); paint();
  }
  const publish = () => run(async () => { await API.call('set_status', { p_status: 'publicada' }); await refresh(); paint(); });
  function close() {
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    stopConfetti(); el.remove(); el = null;
  }

  document.addEventListener('keydown', e => {
    if (!el || e.metaKey || e.ctrlKey || e.altKey) return;
    if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) {
      if (e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) return;
      e.preventDefault(); next();
    } else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); prev(); }
    else if (e.key.toLowerCase() === 'f') full();
  });

  function stopConfetti() {
    cancelAnimationFrame(raf);
    const c = el && $('canvas', el);
    if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height);
  }
  function confetti(n) {
    stopConfetti();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = $('canvas', el), g = c.getContext('2d'), W = c.width = innerWidth, H = c.height = innerHeight;
    const col = ['#FFC53D', '#E5304A', '#17B37F', '#F27BB4', '#FFFFFF'];
    const bits = Array.from({ length: n }, (_, i) => ({ x: Math.random() * W, y: -Math.random() * H * .7, w: W * (.006 + Math.random() * .006), v: H * (.25 + Math.random() * .3), d: (Math.random() - .5) * W * .08, a: Math.random() * 6, s: (Math.random() - .5) * 9, c: col[i % 5] }));
    let last = performance.now();
    const tick = t => {
      const dt = Math.min(.05, (t - last) / 1000); last = t;
      g.clearRect(0, 0, W, H);
      let alive = false;
      for (const b of bits) {
        b.y += b.v * dt; b.x += b.d * dt; b.a += b.s * dt;
        if (b.y > H + 30) continue;
        alive = true;
        g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.fillStyle = b.c; g.fillRect(-b.w, -b.w / 2, b.w * 2, b.w); g.restore();
      }
      if (alive) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  return { open, close };
})();
