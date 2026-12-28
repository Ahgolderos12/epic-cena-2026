// Dos backends con la misma interfaz: Supabase (real) y demo (solo este navegador).
(() => {
  const cfg = window.EPIC_CONFIG || {};
  const demo = new URLSearchParams(location.search).has('demo') || !cfg.supabaseUrl || !cfg.supabaseKey;
  const TK = demo ? 'epic-demo-token' : 'epic-token';
  const token = () => localStorage.getItem(TK);

  // ───────────── Supabase ─────────────
  const base = (cfg.supabaseUrl || '').replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
  const headers = { apikey: cfg.supabaseKey, Authorization: 'Bearer ' + cfg.supabaseKey };

  async function request(url, opts) {
    let res;
    try { res = await fetch(url, opts); }
    catch { throw new Error('No hay conexión. Prueba otra vez en un momento.'); }
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { /* respuesta sin JSON */ }
    if (!res.ok) throw new Error((body && body.message) || 'El servidor no responde bien (' + res.status + ').');
    return body;
  }

  const remote = {
    call: (fn, args) => request(`${base}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(args)
    }),
    async upload(team, blob) {
      const path = uuid() + '.jpg';
      await request(`${base}/storage/v1/object/fotos/${path}`, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'image/jpeg' }, body: blob
      });
      await this.call('add_photo', { p_token: token(), p_team: team, p_path: path });
    },
    photoUrl: path => `${base}/storage/v1/object/public/fotos/${path}`
  };

  // crypto.randomUUID solo existe en https; esto funciona siempre.
  function uuid() {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  // ───────────── Demo ─────────────
  const KEY = 'epic-demo-db';
  const pic = (emoji, a, b) => 'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><rect width="800" height="600" fill="${a}"/><circle cx="400" cy="310" r="215" fill="#fff"/><circle cx="400" cy="310" r="165" fill="${b}"/><text x="400" y="380" font-size="190" text-anchor="middle">${emoji}</text></svg>`);

  function seed() {
    const P = [['paula', 'Paula', 'entrante'], ['joel', 'Joel', 'entrante'], ['claudia', 'Claudia', 'entrante'],
      ['maria', 'María', 'segundo'], ['damaso', 'Dámaso', 'segundo'], ['lucia', 'Lucía', 'segundo'],
      ['claudiap', 'Claudia P', 'postre'], ['alfonso', 'Alfonso', 'postre'], ['nacho', 'Nacho', 'postre']];
    const good = {
      entrante: ['El hojaldre crujía de verdad', 'Me habría comido la bandeja entera', 'El punto de miel, un acierto'],
      segundo: ['La carne se deshacía sola', 'La salsa es para embotellarla', 'Mojé pan hasta quedarme sin pan'],
      postre: ['Dulce sin empachar', 'El chocolate estaba en su punto', 'Entró aunque ya no cabía nada']
    };
    const bad = {
      entrante: ['Tocábamos a uno y medio', 'Me quemé la lengua', 'Pedía un poco más de queso'],
      segundo: ['Llegó a la mesa a las once y media', 'La guarnición iba de relleno', 'Le faltaba una pizca de sal'],
      postre: ['Lo sacaste del molde con una pala', 'Se notaba que era la segunda versión', 'Poca cantidad para tanto bombo']
    };
    const scores = [8, 7, 9, 9, 10, 6, 8, 5, 7, 9, 8, 6, 7, 9, 10, 4];
    const verd = s => s >= 9 ? 'repito' : s >= 7 ? 'rico' : s >= 5 ? 'educacion' : 'perro';
    const votes = [], awards = [];
    let i = 0;
    const seen = {};
    P.filter(p => p[0] !== 'alfonso').forEach((p, pi) => {
      ['entrante', 'segundo', 'postre'].filter(t => t !== p[2]).forEach(t => {
        const n = seen[t] = (seen[t] || 0) + 1, s = scores[i++ % scores.length];
        votes.push({ player_id: p[0], team_id: t, score: s, verdict: verd(s), positive: good[t][n % 3], negative: bad[t][(n + 1) % 3], anonymous: i % 3 === 0 });
      });
      ['presentacion', 'nombre', 'excusa'].forEach((a, ai) => {
        const o = ['entrante', 'segundo', 'postre'].filter(t => t !== p[2]);
        awards.push({ player_id: p[0], award: a, team_id: o[(pi + ai) % 2] });
      });
    });
    return {
      status: 'votacion', pins: {},
      players: P.map(([id, name, team_id]) => ({ id, name, team_id, is_admin: id === 'alfonso' })),
      dishes: [
        { team_id: 'entrante', name: 'Volcanes de queso y miel', description: 'Hojaldre relleno de queso de cabra que promete no explotar.', ingredients: 'Hojaldre\nQueso de cabra\nMiel\nNueces', recipe: 'Cortar el hojaldre.\nRellenar sin pasarse.\nHorno a 200 grados hasta que dore.', danger: 3, difficulty: 2, excuse: 'El horno de Joel calienta solo por un lado.', help_pct: 20, help_who: 'un vídeo de YouTube' },
        { team_id: 'segundo', name: 'Carrilleras con mucha paciencia', description: 'Cuatro horas de fuego lento y tres personas mirando la olla.', ingredients: 'Carrilleras\nVino tinto\nCebolla\nZanahoria', recipe: 'Dorar la carne.\nAñadir el vino.\nEsperar. Seguir esperando.', danger: 4, difficulty: 5, excuse: 'El vino era para la salsa, pero hubo que probarlo.', help_pct: 65, help_who: 'la madre de Dámaso' },
        { team_id: 'postre', name: 'Tronco del bosque encantado', description: 'Bizcocho enrollado con chocolate. Parece un tronco a propósito.', ingredients: 'Huevos\nHarina\nChocolate negro\nNata', recipe: 'Hacer el bizcocho.\nEnrollarlo en caliente.\nCubrir y disimular las grietas.', danger: 2, difficulty: 4, excuse: 'Las grietas son la corteza.', help_pct: 40, help_who: 'la suegra de Nacho' }
      ],
      photos: [
        { id: 'f1', team_id: 'entrante', player_id: 'paula', path: pic('🧀', '#0E9F6E', '#FFE9A8'), likes: ['maria', 'nacho', 'lucia'] },
        { id: 'f2', team_id: 'segundo', player_id: 'damaso', path: pic('🍖', '#E5304A', '#FFD3B5'), likes: ['paula', 'joel'] },
        { id: 'f3', team_id: 'postre', player_id: 'nacho', path: pic('🍫', '#FFC53D', '#FFD9EC'), likes: ['paula', 'maria', 'joel', 'claudia', 'damaso'] },
        { id: 'f4', team_id: 'postre', player_id: 'paula', path: pic('🍰', '#F27BB4', '#FFF3C9'), likes: ['lucia'] }
      ],
      votes, awards
    };
  }

  let db = null;
  const load = () => {
    if (!db) { try { db = JSON.parse(localStorage.getItem(KEY)); } catch { /* demo dañada: se rehace */ } }
    return db || (db = seed());
  };
  const store = () => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch { db = null; throw new Error('La demo no admite más fotos. En la app real caben de sobra.'); }
  };

  const fns = {
    roster: d => d.players.map(p => ({ ...p, has_pin: !!d.pins[p.id] })),
    login(d, a) {
      if (!/^\d{4}$/.test(a.p_pin)) return { error: 'El PIN son 4 números' };
      if (d.pins[a.p_player] && d.pins[a.p_player] !== a.p_pin) return { error: 'Ese PIN no es. Si no te acuerdas, pídele al jefe de sala que lo borre.' };
      d.pins[a.p_player] = a.p_pin;
      return { token: a.p_player };
    },
    get_state: (d, a, m) => ({
      me: m.id, status: d.status, dishes: d.dishes,
      players: d.players.map(p => ({ ...p, has_pin: !!d.pins[p.id], voted: d.votes.filter(v => v.player_id === p.id).length })),
      photos: d.photos.map(f => ({ ...f, likes: f.likes.length, liked: f.likes.includes(m.id) })),
      my_votes: d.votes.filter(v => v.player_id === m.id),
      my_awards: Object.fromEntries(d.awards.filter(v => v.player_id === m.id).map(v => [v.award, v.team_id]))
    }),
    get_results(d, a, m) {
      if (d.status !== 'publicada' && !(m.is_admin && d.status === 'cerrada')) throw new Error('Los resultados siguen bajo llave');
      const crit = {}, aw = {};
      d.votes.forEach(v => (crit[v.player_id] = crit[v.player_id] || []).push(v.score));
      d.awards.forEach(v => { const k = v.award + '|' + v.team_id; aw[k] = (aw[k] || 0) + 1; });
      return {
        votes: d.votes.map(v => ({ team_id: v.team_id, score: v.score, verdict: v.verdict, positive: v.positive, negative: v.negative, author: v.anonymous ? null : d.players.find(p => p.id === v.player_id).name })),
        critics: Object.entries(crit).map(([player_id, s]) => ({ player_id, avg: s.reduce((x, y) => x + y) / s.length, n: s.length })),
        awards: Object.entries(aw).map(([k, n]) => ({ award: k.split('|')[0], team_id: k.split('|')[1], n }))
      };
    },
    save_dish(d, a, m) { Object.assign(d.dishes.find(x => x.team_id === m.team_id), a.p_patch); },
    delete_photo(d, a) { d.photos = d.photos.filter(f => f.id !== a.p_photo); },
    like_photo(d, a, m) {
      const f = d.photos.find(x => x.id === a.p_photo);
      if (f.player_id === m.id) throw new Error('Darte un corazón a ti mismo no vale');
      if (['cerrada', 'publicada'].includes(d.status)) throw new Error('La votación está cerrada');
      f.likes = f.likes.filter(x => x !== m.id);
      if (a.p_on) f.likes.push(m.id);
    },
    save_vote(d, a, m) {
      if (d.status !== 'votacion') throw new Error('La votación no está abierta');
      d.votes = d.votes.filter(v => !(v.player_id === m.id && v.team_id === a.p_team));
      d.votes.push({ player_id: m.id, team_id: a.p_team, score: a.p_score, verdict: a.p_verdict, positive: a.p_positive, negative: a.p_negative, anonymous: a.p_anonymous });
    },
    save_award(d, a, m) {
      if (d.status !== 'votacion') throw new Error('La votación no está abierta');
      d.awards = d.awards.filter(v => !(v.player_id === m.id && v.award === a.p_award));
      d.awards.push({ player_id: m.id, award: a.p_award, team_id: a.p_team });
    },
    set_status(d, a) { d.status = a.p_status; },
    reset_pin(d, a) { delete d.pins[a.p_player]; }
  };

  const local = {
    async call(fn, args) {
      const d = load(), open = fn === 'roster' || fn === 'login';
      const me = open ? null : d.players.find(p => p.id === args.p_token);
      if (!open && !me) throw new Error('SESION');
      const out = fns[fn](d, args, me);
      if (!['roster', 'get_state', 'get_results'].includes(fn)) store();
      return out === undefined ? null : JSON.parse(JSON.stringify(out));
    },
    async upload(team, blob) {
      const path = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
      load().photos.push({ id: uuid(), team_id: team, player_id: token(), path, likes: [] });
      store();
    },
    photoUrl: path => path
  };

  const impl = demo ? local : remote;
  window.API = {
    demo, token,
    setToken: t => t ? localStorage.setItem(TK, t) : localStorage.removeItem(TK),
    open: (fn, args = {}) => impl.call(fn, args),
    call: (fn, args = {}) => impl.call(fn, { p_token: token(), ...args }),
    upload: (team, blob) => impl.upload(team, blob),
    photoUrl: impl.photoUrl,
    photoSize: demo ? 640 : 1600,
    resetDemo() { localStorage.removeItem(KEY); localStorage.removeItem(TK); db = null; }
  };
})();
