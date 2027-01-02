// Testes do jogo num navegador de verdade: node tests/jogo.js [nome ...]
// Precisa do Playwright (npm i --no-save playwright && npx playwright install chromium).
// --atualiza-base regrava tests/base.json: só use quando a mudança de balanceamento for intencional.
const http = require('http'), fs = require('fs'), path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) { console.error('Playwright não encontrado. Rode: npm i --no-save playwright && npx playwright install chromium'); process.exit(3); }
const raiz = path.join(__dirname, '..'), BASE = path.join(__dirname, 'base.json');
const args = process.argv.slice(2), atualiza = args.includes('--atualiza-base'), filtro = args.filter(a => !a.startsWith('--'));
const confere = (ok, texto) => { if (!ok) throw new Error(texto); };
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };

// Substitui só o transporte (servidor do PeerJS): o protocolo do coop testado é o do próprio jogo.
function peerLocal() {
  window.Peer = class {
    constructor(id) {
      this.id = id || 'p' + Math.random().toString(36).slice(2); this.ou = {}; this.cs = {}; this.bc = new BroadcastChannel('coop-teste');
      this.bc.onmessage = ({ data: m }) => {
        if (m.para !== this.id) return;
        if (m.tipo == 'pede') { const c = this.conn(m.de); this.emite('connection', c); this.manda(m.de, 'aceita'); c.abre(); }
        else if (m.tipo == 'aceita') this.cs[m.de].abre();
        else if (m.tipo == 'dado' && this.cs[m.de]) this.cs[m.de].emite('data', m.d);
        else if (m.tipo == 'fecha' && this.cs[m.de]) { this.cs[m.de].open = false; this.cs[m.de].emite('close'); }
      };
      setTimeout(() => this.emite('open', this.id), 20);
    }
    on(e, f) { (this.ou[e] = this.ou[e] || []).push(f); }
    emite(e, d) { (this.ou[e] || []).forEach(f => f(d)); }
    manda(para, tipo, d) { this.bc.postMessage({ de: this.id, para, tipo, d }); }
    conn(peer) {
      const eu = this, ou = {};
      return this.cs[peer] = { peer, open: false, on(e, f) { (ou[e] = ou[e] || []).push(f); }, emite(e, d) { (ou[e] || []).forEach(f => f(d)); },
        abre() { this.open = true; this.emite('open'); }, send(d) { eu.manda(peer, 'dado', d); }, close() { this.open = false; eu.manda(peer, 'fecha'); } };
    }
    connect(id) { const c = this.conn(id); this.manda(id, 'pede'); return c; }
    destroy() { for (const k in this.cs) this.cs[k].close(); this.bc.close(); this.destroyed = true; }
  };
}

const TESTES = {
  async abre({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => ({ menu: $('menu').innerText, tela: ren.domElement.width }));
    confere(/Jogar individual/.test(r.menu) && /Modo Coop/.test(r.menu), 'menu principal incompleto');
    confere(r.tela > 0, 'tela 3D sem tamanho');
  },

  // Fotografia dos recursos do jogo: acusa qualquer classe, habilidade, inimigo, item ou número que sumiu ou mudou
  async recursos({ pagina }) {
    const p = await pagina(), atual = await p.evaluate(() => {
      load(fresh('guerreiro'));
      const num = o => Object.fromEntries(Object.entries(o).filter(([, v]) => ['number', 'string'].includes(typeof v)));
      const mapa = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v, k)]));
      return { classes: mapa(CLASSES, num), habilidades: mapa(SK, l => l.map(h => [h[0], h[2], h[3]].join('|'))), inimigos: mapa(ENEMY, num), construcoes: mapa(BUILD, num),
        runas: Object.keys(RG), espacos: Object.keys(SL), eras: ERAS, waves: [1, 5, 10, 20, 30, 50].map(w => [w, plan(w).length, waveGold(w)].join('|')),
        loja: mapa(CLASSES, (_, k) => { load(fresh(k)); return SHOP.length; }) };
    });
    if (atualiza) return fs.writeFileSync(BASE, JSON.stringify(atual, null, 1) + '\n');
    const dif = [], compara = (a, b, onde) => {
      if (a && b && typeof a == 'object' && typeof b == 'object') for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) compara(a[k], b[k], onde + '.' + k);
      else if (a !== b) dif.push(`${onde.slice(1)}: era ${JSON.stringify(a)}, agora ${JSON.stringify(b)}`);
    };
    compara(JSON.parse(fs.readFileSync(BASE, 'utf8')), JSON.parse(JSON.stringify(atual)), '');
    confere(!dif.length, `${dif.length} diferença(s) em relação a base.json:\n    ` + dif.slice(0, 15).join('\n    '));
  },

  // Os 32 chefes: cada um surge com visual próprio, usa habilidades e não gera erro nem número inválido
  async chefes({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const ruins = [], nomes = new Set(), kits = new Set(); render3d = () => {};
      for (const k in CHEFES) {
        load(fresh('guerreiro')); S.wave = 20; S.lvl = 30; running = true; queue = ['c_' + k + '@2']; spawnT = 0;
        let golpes = 0; const antes = golpeLocal; golpeLocal = g => { golpes++; for (const c of ['x', 'z', 't', 'd']) if (!Number.isFinite(g[c] || 0)) ruins.push(k + ': golpe com ' + c + ' inválido'); antes(g); };
        try {
          update(.033); const e = enemies[0]; hero.position.set(0, 0, -46); e.m.position.set(3, 0, -55); let fechou = 0;
          for (let i = 0; i < 900; i++) { hp = maxHp(); S.core = 9e5; dead = 0; if (i == 450) e.hp = e.max * .4; update(.033); if (!Number.isFinite(e.m.position.x + e.m.position.z + e.hp)) { ruins.push(k + ': posição ou vida inválida'); break; } if (mapaDist(e.m.position.x, e.m.position.z) > 2) fechou++; }
          if (!e.boss || !e.t.n) ruins.push(k + ': sem nome'); if (!golpes) ruins.push(k + ': não atacou'); if (!e.furia) ruins.push(k + ': sem fúria'); if (fechou > 30) ruins.push(k + ': saiu do mapa');
          nomes.add(e.t.n); kits.add(JSON.stringify(e.t.hab));
        } catch (err) { ruins.push(k + ': ' + err.message); } finally { golpeLocal = antes; }
      }
      if (nomes.size != 32 || kits.size != 32) ruins.push(`repetidos: ${nomes.size} nomes, ${kits.size} conjuntos`); return ruins;
    });
    confere(!r.length, r.slice(0, 12).join('; '));
  },

  // Luta final de cada base: a escolta sai antes, o mega chefe vem depois, passa pelas três fases e marcha sobre a vila se a luta se arrasta
  async bases({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const ruins = [], kits = new Set(); render3d = () => {}; towersAI = () => {};
      const abre = r => { load(fresh('guerreiro')); S.base = 3; S.lvl = 20; S.wave = { 1: 20, 3: 40, 2: 60 }[r]; S.camp = { et: 'lid' + r, d: { 1: 1, ...(r != 1 ? { 3: 1 } : {}), ...(r == 2 ? { 2: 1 } : {}) }, evo: 0 }; ui(); };
      for (const r of [1, 3, 2]) {
        abre(r); const q = recomendado(); if (!q || !q.lider || !(q.nv > 0) || !(q.poder > 100) || $('reco').hidden || !/nível/.test($('reco').textContent)) ruins.push('base ' + r + ': sem recomendação');
        if ($('desafio').hidden || $('start').hidden) ruins.push('base ' + r + ': falta um dos botões (desafio ou wave comum)');
        const w = S.wave, mega = PROVA.MEGA[r], t = CHEFES[mega]; $('desafio').click(); const fila = [...queue].filter(k => k.startsWith('c_'));
        if (fila.length < 5 || fila.at(-1) != `c_${mega}@${r}`) ruins.push('base ' + r + ': escolta errada ' + fila.join());
        let escolta = 0, saiu = 0, golpes = new Set(), chefeT = 0; const antes = golpeLocal; golpeLocal = g => { if (!(g.t > 0) && g.k != 'anel' && g.k != 'projetil') ruins.push('golpe sem aviso: ' + g.k); for (const c of ['x', 'z', 'd']) if (!Number.isFinite(g[c])) ruins.push('golpe inválido'); golpes.add(g.k); antes(g); };
        const passo = () => { S.core = coreMax(); hp = maxHp(); dead = 0; hero.position.set(0, 0, -50); update(.033); };
        for (let i = 0; i < 2600 && !saiu; i++) { passo(); const c = enemies.filter(e => e.t.chefe && !e.t.mega); escolta = Math.max(escolta, c.length); if (enemies.some(e => e.t.mega)) saiu = i * .033; if (i > 300) for (const e of c) if (!e.dead) hit(e, 1e9); }
        if (escolta < 2) ruins.push('base ' + r + ': a escolta não veio antes'); if (!(saiu > 8)) ruins.push('base ' + r + ': mega chefe saiu em ' + saiu + ' s');
        const e = enemies.find(e => e.t.mega); if (!e) { golpeLocal = antes; continue; }
        if (!(t.s >= 3.5) || !(e.max > 0)) ruins.push('base ' + r + ': mega chefe pequeno'); kits.add(JSON.stringify(t.hab));
        for (const [v, f] of [[.6, 1], [.3, 2]]) { e.hp = e.max * v; for (let i = 0; i < 400; i++) { passo(); if (e.hp < e.max * v * .9) e.hp = e.max * v; } if (e.fv != f) ruins.push(`base ${r}: fase ${e.fv} com ${v} de vida`); }
        if (golpes.size < 3) ruins.push('base ' + r + ': poucos golpes: ' + [...golpes].join());
        // o herói cai: o rei recupera um pouco de vida e perde a paciência mais cedo
        e.hp = e.max * .5; passo(); dead = 0; update(.033); dead = 9; const h0 = e.hp; update(.033); update(.033); if (!(e.hp > h0)) ruins.push('base ' + r + ': não bebe a queda do herói');
        // acabou a paciência: larga os heróis, derruba o que estiver no caminho e chega ao núcleo, mesmo com a vila fechada
        PROVA.paciencia[r] = 1; for (let i = 0; i < 200 * 30 && !e.marcha; i++) passo(); if (!e.marcha) ruins.push('base ' + r + ': nunca marcha');
        let tocou = 0; for (let i = 0; i < 2400 && !tocou; i++) { passo(); S.core = coreMax() - 1; const c0 = S.core; update(.033); if (S.core < c0) tocou = i; } if (!tocou) ruins.push(`base ${r}: preso em ${e.m.position.x.toFixed()},${e.m.position.z.toFixed()}`);
        // perder não cobra nada além do que já cobrava e a wave comum continua lá
        S.core = 0; for (let i = 0; i < 5; i++) { update(.033); } golpeLocal = antes; if (running) ruins.push('a derrota não veio');
      }
      if (kits.size != 3) ruins.push('mega chefes com os mesmos golpes');
      abre(1); $('desafio').click(); const w = S.wave; S.core = 0; update(.033); const s = JSON.parse(JSON.stringify(saves.find(x => x.id == S.id) || S)); if (s.wave < w || !/^lid1/.test((s.camp || {}).et || '')) ruins.push(`derrota mudou a campanha: wave ${s.wave}, ${(s.camp || {}).et}`);
      return ruins;
    });
    confere(!r.length, [...new Set(r)].slice(0, 12).join('; '));
  },

  // Nomeados com dom próprio, experiência proporcional, eventos de wave e o dragão do começo ao fim
  async eventos({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const ruins = []; render3d = () => {}; towersAI = () => {};
      const novo = (w = 14) => { load(fresh('guerreiro')); S.base = 3; S.wave = w; S.lvl = 12; running = true; queue = ['orc@1']; spawnT = 1e9; update(.033); queue = ['orc@1']; for (const e of enemies) scene.remove(e.m); enemies = []; };
      const passo = (n, f) => { for (let i = 0; i < n; i++) { S.core = coreMax(); hp = maxHp(); dead = 0; spawnT = 1e9; if (f && f(i)) return true; update(.033); } };
      const poe = (k, x = 3, z = -60) => { queue.unshift(k); spawn(); const e = enemies.at(-1); e.m.position.set(x, 0, z); e.w = e.via.length - 1; return e; };
      // sorteio: nunca antes da hora, nem em wave de chefe ou desafio
      novo(); for (let w = 1; w <= 200; w++) for (let k = 0; k < 20; k++) { S.evt = { n: 9, d: 99 }; const v = sorteiaEvento(w); if (v && (w < 5 || w % 5 == 0) || v == 'dragao' && w < PROVA.dragao.de) ruins.push(`evento ${v} na wave ${w}`); }
      S.camp = { et: 'due1', d: { 1: 1 }, evo: 0 }; if (sorteiaEvento(21)) ruins.push('evento na luta final da base');
      const velho = fresh('guerreiro'); delete velho.evt; load(velho); if (!S.evt || !Number.isFinite(S.evt.n + S.evt.d)) ruins.push('save antigo sem o campo de eventos');
      // nomeados: todos diferentes, sem erro, e os dons funcionam
      const N = Object.entries(NOMEADOS); if (N.length < 12 || new Set(N.map(([, t]) => t.n)).size != N.length || new Set(N.map(([, t]) => t.dom)).size != N.length || N.some(([, t]) => !t.titulo || !t.fala)) ruins.push('nomeados repetidos ou sem título, fala ou dom');
      for (const k of [...N.map(x => x[0]), ...Object.keys(NOVATOS)]) { novo(); const e = poe(k + '@' + (/^n\d/.test(k) ? k[1] : 1)); let inv = 0; passo(420, i => { hero.position.set(0, 0, -62); if (!enemies.every(e => Number.isFinite(e.m.position.x + e.m.position.z + e.hp))) inv = 1; return inv; }); if (inv) ruins.push(k + ': conta inválida'); if (e.m.children.length < 1) ruins.push(k + ': sem visual'); }
      const de = (k, f) => { novo(); hero.position.set(0, 0, -62); const e = poe(k); update(.033); f(e); };
      de('n1a@1', e => { hit(e, 1e5); if (enemies.filter(x => x.t == ENEMY.n1a2).length != 2) ruins.push('Gruk não se dividiu'); });
      de('n1c@1', e => { e.stun = 0; e.ang = e.m.rotation.y = Math.atan2(hero.position.x - 3, hero.position.z + 60); const a = e.hp; hit(e, 10); const f = a - e.hp; e.m.rotation.y += Math.PI; hit(e, 10); const c = a - f - e.hp; if (!(c > f * 3)) ruins.push(`Boldo: frente ${f}, costas ${c}`); });
      de('n3c@3', e => { hit(e, e.hp + 1); if (e.dead) ruins.push('Osvaldo não se levantou'); passo(120); hit(e, 1e5); if (!e.dead) ruins.push('Osvaldo não morre na segunda vez'); });
      de('n2b@2', e => { e.bits = 2; e.m.position.set(0, 0, -72); const a = e.hp; hit(e, 20); if (e.hp != a) ruins.push('Rubra não refletiu'); hero.position.set(0, 0, -70); hit(e, 20); if (e.hp == a) ruins.push('Rubra não apanha de perto'); });
      de('n1b@1', e => { S.gold = 5000; passo(200, () => { hero.position.copy(e.m.position).x += 1; return e.ouro; }); if (!(S.gold < 5000)) ruins.push('Nix não roubou'); const g = S.gold; hit(e, 1e5); if (!(S.gold > g + (e.ouro || 1e9))) ruins.push('o ouro não voltou'); });
      // experiência: wave mais alta rende mais; inimigo muito abaixo do nível rende menos, mas nunca zero
      novo(10); const x = (w, l, k = 'orc@1') => { S.wave = w; S.lvl = l; return xpDe({ t: ENEMY[k.split('@')[0]] }); };
      const a = x(10, 9), b = x(20, 16), c = x(40, 30), d = x(5, 60); if (!(a < b && b < c)) ruins.push(`xp não cresce: ${a}, ${b}, ${c}`); if (!(d >= 1 && d < x(5, 5))) ruins.push('xp de wave baixa não diminui');
      if (!(x(20, 16, 'n1a') > x(20, 16) * 2 && x(20, 16, 'c_dragao') > x(20, 16, 'n1a') * 3)) ruins.push('nomeado e dragão não rendem mais'); for (let w = 1; w < 100; w++) if (!(xpWave(w) > 0)) ruins.push('xpWave ' + w);
      // corno: interrompido não traz reforço; deixado em paz, traz
      for (const cala of [1, 0]) { novo(); hero.position.set(0, 0, 0); if (!forcaEvento('corno')) ruins.push('corno não começou'); const q0 = queue.length; let tocou = 0; passo(1100, () => { const e = enemies.find(e => e.t.dom == 'corno'); hero.position.set(0, 0, -5); if (e && e.toca !== undefined) { tocou = 1; if (cala && e.toca < 6) { hit(e, 1e6); return true; } } return queue.length > q0 + 2; }); passo(5); if (!tocou || (queue.length > q0 + 2) != !cala) ruins.push(`corno ${cala ? 'calado' : 'livre'}: tocou ${tocou}, fila ${q0} para ${queue.length}`); }
      novo(); forcaEvento('chuva'); let cai = 0; { const g = golpeLocal; golpeLocal = q => { cai++; if (!(q.t >= 1)) ruins.push('brasa sem aviso'); g(q); }; passo(300, () => { hero.position.set(0, 0, -60); }); golpeLocal = g; } if (cai < 8) ruins.push('choveu pouco: ' + cai);
      novo(); forcaEvento('duende'); let D = enemies.find(e => e.t.dom == 'foge'); if (!D) ruins.push('duende não veio'); else { const g = S.gold, x = S.xp; passo(1000, () => { hero.position.set(0, 0, 0); return !eventoAtual(); }); if (enemies.includes(D) && !D.dead || S.xp != x) ruins.push('duende ficou ou pagou ao fugir'); }
      // dragão: chega pelo ar, não apanha lá em cima, pousa no campo, usa todos os golpes com aviso e paga bem
      novo(); hero.position.set(0, 0, -60); forcaEvento('dragao'); D = enemies.find(e => e.t.dragao); if (!D) return [...ruins, 'dragão não veio'];
      { const a = D.hp; hit(D, 50); if (D.hp != a) ruins.push('dragão apanha no ar'); const g = golpeLocal, vistos = new Set(); golpeLocal = q => { if (q.k != 'projetil' && !(q.t >= .35)) ruins.push('golpe do dragão sem aviso: ' + q.k + ' ' + q.t); g(q); }; let fora = 0, max = 0;
        passo(3600, i => { hero.position.set(i % 900 < 450 ? 0 : 9, 0, i % 700 < 350 ? -60 : -80); D.vida = Math.min(D.vida || 0, 40); const q = pacoteDragao(); if (!q) return true; vistos.add(q[1]); max = Math.max(max, D.alto); if (q[1] > 0 && (D.m.position.z > -24 || mapaDist(D.m.position.x, D.m.position.z) > 1)) { fora++; window.ondeFora = [q[1], D.m.position.x | 0, D.m.position.z | 0].join(); } if (i == 1800) D.hp = D.max * .4; }); golpeLocal = g;
        if (fora) ruins.push('dragão fora do campo em ' + ondeFora); if (!(max > 10)) ruins.push('dragão não voou'); for (const k of [0, 1, 2, 3, 4, 5, 6, 7, 8]) if (!vistos.has(k)) ruins.push('dragão nunca fez ' + k);
        passo(900, () => D.alto < .1); const x0 = S.xp, l0 = S.lvl; hit(D, 1e9); if (!D.dead || !(S.xp != x0 || S.lvl > l0)) ruins.push('dragão sem recompensa'); passo(150); if (eventoAtual()) ruins.push('evento do dragão não acabou'); }
      // se ninguém o vence, vai embora sem pagar e a wave pode terminar
      novo(); hero.position.set(0, 0, -60); forcaEvento('dragao'); D = enemies.find(e => e.t.dragao); { const x0 = S.xp, g0 = S.gold; D.vida = 84; passo(1500, () => D.dead); if (!D.dead || S.xp != x0 || S.gold != g0) ruins.push('dragão não foi embora ou pagou'); queue = []; passo(5); if (running) ruins.push('a wave não terminou sem o dragão'); }
      return ruins;
    });
    confere(!r.length, [...new Set(r)].slice(0, 12).join('; '));
  },

  // Coop: o convidado vê escolta, mega chefe, fases, eventos e dragão, inclusive entrando no meio; o pacote continua pequeno
  async eventoscoop({ pagina }) {
    const h = await pagina(), g = await pagina(), espera = (p, f, m, a = null, t = 25000) => p.waitForFunction(f, a, { timeout: t }).catch(() => { throw new Error(m); });
    for (const p of [h, g]) { await p.route('https://0.peerjs.com/**', r => r.fulfill({ body: 'x' })); await p.evaluate(peerLocal); await p.evaluate(() => { render3d = () => {}; towersAI = () => {}; setInterval(() => { if (playing) { hp = maxHp(); dead = 0; } }, 30); }); }
    await h.evaluate(() => { const d = coData('guerreiro'); d.wave = 14; d.lvl = 14; setInterval(() => { if (playing) S.core = 1000; }, 30); return coStart('h', 'evts', d); });
    await h.evaluate(() => { $('start').click(); queue = ['orc@1', 'n3a@3', 'n1c@1']; spawnT = 0; }); await espera(h, () => enemies.length == 3, 'a wave não começou'); await h.evaluate(() => { queue = ['orc@1']; window.para = setInterval(() => { spawnT = 1e9; }, 20); });
    // entra com o dragão já no ar
    await h.evaluate(() => { hero.position.set(0, 0, -60); forcaEvento('dragao'); }); await g.evaluate(() => coStart('g', 'evts', coData('mago'))); await espera(g, () => coAceito && enemies.some(e => e.t.dragao && e.m.userData.dragao), 'quem entrou no meio não viu o dragão');
    await espera(g, () => !$('evento').hidden && /Dragão/.test($('evento').textContent), 'a placa do evento não chegou'); await g.evaluate(() => { window.gk = 0; const a = golpeLocal; golpeLocal = x => { gk++; a(x); }; });
    await espera(g, () => { const e = enemies.find(e => e.t.dragao); return e && e.alto < .5 && e.m.position.y < .5; }, 'o dragão não pousou para o convidado'); await espera(g, () => gk > 1, 'os golpes do dragão não chegaram');
    const dif = await h.evaluate(() => pacoteDragao()), la = await g.evaluate(() => { const e = enemies.find(e => e.t.dragao); return [e.id, e.m.position.x, e.m.position.z, e.hp]; }); confere(dif && dif[0] == la[0], 'dragões diferentes');
    await g.evaluate(() => { hero.position.set(0, 0, -50); window.x0 = S.xp + S.lvl * 1e6; }); await espera(g, () => { const e = enemies.find(e => e.t.dragao); if (!e) return true; if (e.alto < 1) hit(e, 1e6); return e.dead; }, 'o dano do convidado não derrubou o dragão'); await espera(h, () => !enemies.some(e => e.t.dragao && !e.dead), 'o dragão continua vivo no host'); await espera(g, () => S.xp + S.lvl * 1e6 > x0, 'o convidado não recebeu a experiência do dragão');
    await h.evaluate(() => forcaEvento('corno')); await espera(g, () => /orno/.test($('evento').textContent) && enemies.some(e => e.t.dom == 'corno'), 'o corno não chegou ao convidado'); await espera(g, () => enemies.some(e => e.t.dom == 'corno' && e.bits & 16), 'o convidado não viu o corno soar', null, 30000); await g.evaluate(() => hit(enemies.find(e => e.t.dom == 'corno'), 1e6)); await espera(h, () => !eventoAtual(), 'o convidado não calou o corno');
    await h.evaluate(() => forcaEvento('chuva')); await espera(g, () => /brasas/.test($('evento').textContent), 'a chuva não chegou');
    // luta final: escolta, contagem, mega chefe e fases; pacote dentro do limite
    await h.evaluate(() => { clearInterval(para); queue = []; spawnT = 0; for (const e of [...enemies]) hit(e, 1e9); }); await espera(h, () => !running, 'a wave não terminou'); await h.evaluate(() => { S.camp = { et: 'lid1', d: { 1: 1 }, evo: 0 }; S.wave = 20; PROVA.atraso = 9; ui(); $('desafio').click(); window.maxP = 0; const a = coExtraPacote; coExtraPacote = m => { a(m); maxP = Math.max(maxP, JSON.stringify(m).length); }; });
    await espera(g, () => enemies.filter(e => e.t.chefe).length >= 2, 'a escolta não chegou ao convidado'); await espera(g, () => /sai em/.test($('evento').textContent), 'a contagem do mega chefe não chegou'); await espera(g, () => enemies.some(e => e.t.mega), 'o mega chefe não chegou ao convidado', null, 40000);
    await h.evaluate(() => { const e = enemies.find(e => e.t.mega); e.hp = e.max * .3; }); await espera(g, () => { const e = enemies.find(e => e.t.mega); return e && e.fv == 2; }, 'a última fase não chegou ao convidado'); const m = await h.evaluate(() => maxP); confere(m > 0 && m < 9000, 'pacote de ' + m + ' caracteres');
    // o host sai: o convidado não fica preso numa luta sem dono
    await h.evaluate(() => menu()); await espera(g, () => !playing || coRole != 'g' || enemies.length == 0 || !$('menu').hidden, 'o convidado ficou preso sem o host', null, 40000);
  },

  // Inimigos andam pela própria estrada, focam o jogador à vista e voltam ao caminho quando ele morre
  async estradas({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const ruins = []; render3d = () => {}; load(fresh('guerreiro')); S.wave = 4; towersAI = () => {}; $('start').click(); let fora = 0, passos = 0; const usadas = new Set(), chegou = new Set();
      const segm = (v, p) => { let m = 1e9; for (let i = 1; i < v.length; i++) { const [a, b] = v[i - 1], [c, d] = v[i], x = c - a, z = d - b, k = Math.max(0, Math.min(1, ((p.x - a) * x + (p.z - b) * z) / (x * x + z * z))); m = Math.min(m, Math.hypot(p.x - a - x * k, p.z - b - z * k)); } return m; };
      for (let i = 0; i < 2600; i++) { S.core = 1e5; hp = maxHp(); hero.position.set(0, 0, 12); update(.033); for (const e of enemies) { usadas.add(e.rota); if (e.m.position.z < -24 && !e.foco) { passos++; if (segm(e.via, e.m.position) > 4.5) fora++; } if (e.m.position.z > -24) chegou.add(e.rota); } }
      if (usadas.size != 3) ruins.push('não usou as três estradas'); if (chegou.size != 3) ruins.push('nem toda estrada chega à base: ' + [...chegou]); if (fora > passos * .03) ruins.push(`andou fora da estrada em ${fora} de ${passos}`);
      load(fresh('guerreiro')); running = true; queue = ['orc@1']; spawnT = 0; update(.033); const e = enemies[0]; e.m.position.set(-28, 0, -88); e.w = 2; hero.position.set(-20, 0, -86); hp = maxHp(); update(.033);
      if (!e.foco) ruins.push('não focou o jogador à vista'); dead = 99; for (let i = 0; i < 300; i++) update(.033); if (e.foco) ruins.push('não largou o jogador morto'); if (segm(e.via, e.m.position) > 3) ruins.push('não voltou para a estrada'); dead = 0;
      // muros seguram quem persegue de fora
      load(fresh('guerreiro')); running = true; queue = ['orc@2']; spawnT = 0; update(.033); const m = enemies[0]; m.m.position.set(2, 0, -17); m.w = 8; for (let i = 0; i < 60; i++) { hp = maxHp(); hero.position.set(2, 0, -6); update(.033); } if (m.m.position.z > -10) ruins.push('atravessou o muro');
      // o mapa pode ser desenhado no menu, antes de existir herói
      { const h = hero; hero = undefined; try { ren.render(scene, cam); } catch (e) { ruins.push('desenho sem herói: ' + e.message); } hero = h; }
      // bases à mesma distância da zona, e campo livre: o herói anda de qualquer ponto a qualquer ponto fora das muralhas
      const compr = [1, 2, 3].map(q => { const v = MAPA.rotas[q]; let t = 0; for (let i = 1; i < v.length; i++) t += Math.hypot(v[i][0] - v[i - 1][0], v[i][1] - v[i - 1][1]); return t; }); if (Math.max(...compr) - Math.min(...compr) > .1) ruins.push('caminhos diferentes: ' + compr);
      if (MAPA.zona.r < 30) ruins.push('zona menor que 30 m'); load(fresh('guerreiro'));
      for (const [x, z] of [[-60, -90], [60, -90], [-25, -118], [25, -118], [0, -94], [-28, -66], [28, -66], [9, -30], [-9, -30]]) { const h = hero.position; h.set(0, 0, -66); for (let i = 0; i < 400 && Math.hypot(x - h.x, z - h.z) > .5; i++) { const a = h.x, b = h.z, l = Math.hypot(x - a, z - b); h.x += (x - a) / l * .3; h.z += (z - b) / l * .3; limitaHeroi(h, a, b); } if (Math.hypot(x - h.x, z - h.z) > .6) ruins.push(`herói não chega a ${x},${z}`); }
      // portões das bases: fechados para o jogador, mesmo com a wave aberta, menos o da base que está sendo invadida
      const tenta = q => { const g = MAPA.portoes[q], h = hero.position; h.set(g.x - g.nx * 4, 0, g.z - g.nz * 4); for (let i = 0; i < 60; i++) { const a = h.x, b = h.z; h.x += g.nx * .3; h.z += g.nz * .3; limitaHeroi(h, a, b); } return (h.x - g.x) * g.nx + (h.z - g.z) * g.nz > 2; };
      for (const inv of ['', 'inv1', 'inv3', 'inv2']) { load(fresh('guerreiro')); S.camp.et = inv; for (const q of [1, 2, 3]) if (tenta(q) != (inv == 'inv' + q)) ruins.push(`portão ${q} errado na etapa "${inv}"`); }
      load(fresh('guerreiro')); for (let i = 0; i < 90; i++) update(.033); const fechado = [1, 2, 3].every(q => !portaoAberto(q) && PORTAO[q].folha.position.y == 0); $('start').click(); for (let i = 0; i < 90; i++) { hp = maxHp(); update(.033); }
      if (!fechado || ![1, 2, 3].every(q => PORTAO[q].k == 1)) ruins.push('portões não abriram com a wave'); S.camp.et = 'sup1'; if (portaoAberto(2) || portaoAberto(3) || !portaoAberto(1)) ruins.push('portões errados na super wave'); S.camp.et = '';
      // portão intacto não deixa ninguém passar, e peça reparada continua quebrável
      load(fresh('guerreiro')); S.wave = 12; towersAI = () => {}; running = true; queue = plan(12).filter(k => !k.startsWith('c_') && !/draconete/.test(k)); let furou = 0;
      const inteiro = () => structs.filter(s => Math.abs(s.d.z) <= half() && ['muro', 'portao', 'flechas', 'canhao', 'gelo'].includes(s.d.t)).length, total = inteiro();
      for (let i = 0; i < 1500 && inteiro() == total; i++) { S.core = 1e5; hp = 0; dead = 9; update(.033); for (const e of enemies) if (!e.t.fly && Math.max(Math.abs(e.m.position.x), Math.abs(e.m.position.z)) < half() - 3.5) furou++; } dead = 0;
      if (furou) ruins.push('passou pelo portão intacto');
      load(fresh('guerreiro')); const g = structs.find(s => s.d.t == 'portao' && s.d.x == 0); g.hp = maxS(g) * .5; for (let i = 0; i < 20; i++) update(.033); const novo = reforma(g, maxS(g)) || g;
      running = true; queue = ['orc@2']; spawnT = 0; update(.033); enemies[0].m.position.set(0, 0, g.d.z - 2); enemies[0].w = 8; const antes = structs.find(s => s.d.t == 'portao' && s.d.x == 0).hp; for (let i = 0; i < 300; i++) { dead = 9; update(.033); } dead = 0;
      const depoisHp = structs.find(s => s.d.t == 'portao' && s.d.x == 0); if (depoisHp && depoisHp.hp >= antes) ruins.push('portão reparado ficou invulnerável');
      return ruins;
    });
    confere(!r.length, r.join('; '));
  },

  // Campanha inteira: desafio opcional na wave 20 (base 1), 40 (base 3) e 60 (base 2), líderes, cena, menu e waves infinitas depois
  async campanha({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      render3d = () => {}; const log = []; load(fresh('mago')); S.lvl = 30; store(); const id = S.id;
      const anda = (ate, mata = true) => { for (let i = 0; i < 9000; i++) { S.core = 9e5; hp = maxHp(); dead = 0; update(.033); if (mata && i % 4 == 0) for (const e of [...enemies]) if (!e.t.base && e.v !== undefined) hit(e, 1e9); if (ate()) return true; } return false; };
      const volta = () => { const v = saves.find(x => x.id == id); load(JSON.parse(JSON.stringify(v))); };
      for (const [w, b] of [[20, 1], [40, 3], [60, 2]]) {
        S.wave = w - 1; ui(); if (!$('desafio').hidden) log.push(`desafio ${b} liberado antes da wave ${w}`); S.wave = w; ui(); if ($('desafio').hidden || $('start').hidden || !$('desafio').textContent.includes('base ' + b)) log.push(`wave ${w}: sem a opção do desafio`);
        // recusar o desafio: a wave normal segue pelas três estradas
        $('start').click(); if (S.camp.et != '' || new Set(queue.map(k => k.split('@')[1])).size != 3) log.push(`wave ${w} normal errada`); if (!anda(() => !running) || S.wave != w + 1) log.push(`wave ${w} normal não avançou`);
        // perder o desafio não derruba a wave
        ui(); $('desafio').click(); if (S.camp.et != 'sup' + b) log.push('desafio não começou'); fail(); volta(); if (S.wave != w + 1 || S.camp.et != '') log.push(`perder o desafio ${b}: wave ${S.wave}, etapa ${S.camp.et}`);
        ui(); $('desafio').click(); const ab = rotasAbertas(); if (ab.length != 1 || ab[0] != b || queue.length < 50) log.push(`super wave ${b}: estradas ${ab}, ${queue.length} inimigos`); const vistos = new Set();
        if (!anda(() => { enemies.forEach(e => { vistos.add(e.rota); if (e.t.chefe) vistos.add(e.t.chefe); }); return S.camp.et == 'inv' + b; })) { log.push(`wave ${w} não levou à invasão`); break; }
        if ([1, 2, 3].some(x => x != b && vistos.has(x))) log.push(`wave ${w}: veio inimigo por estrada fechada`); for (const k of GIGANTES[b]) if (!vistos.has(k)) log.push('faltou ' + k);
        volta(); if (S.camp.et != 'inv' + b || !enemies.some(e => e.t.base)) log.push(`base ${b} não voltou ao recarregar`); ui(); if (!$('start').hidden) log.push('botão de wave visível na invasão');
        hero.position.set(MAPA.bases[b].x, 0, MAPA.bases[b].z + 8); if (!acessoBase(b)) log.push('base trancada na invasão'); update(.033); if (!near(hero.position, 3).some(e => e.t.base)) log.push('base fora do alcance do corpo a corpo'); hit(enemies.find(e => e.t.base), 1e9);
        if (!anda(() => S.camp.et == 'lid' + b)) { log.push(`base ${b} caiu e o líder não foi liberado`); break; }
        if (Math.hypot(hero.position.x, hero.position.z) > 9) log.push('não teleportou para a vila'); volta(); ui(); if ($('desafio').hidden || !/Enfrentar/.test($('desafio').textContent)) log.push('sem botão de enfrentar');
        // com o líder liberado ainda dá para jogar waves normais
        $('start').click(); if (!anda(() => !running) || S.wave != w + 2 || S.camp.et != 'lid' + b) log.push(`wave normal antes do líder ${b}: ${S.wave} ${S.camp.et}`); ui();
        $('desafio').click(); if (S.camp.et != 'due' + b) log.push('líder não veio'); const ch = new Set(); if (!anda(() => { enemies.forEach(e => ch.add(e.t.chefe)); return b == 2 ? S.camp.et == 'fim' : S.camp.et == ''; })) { log.push(`líder ${b} não terminou`); break; }
        for (const k of LIDER[b]) if (!ch.has(k)) log.push('faltou ' + k); if (b != 2) { if (S.wave != w + 2) log.push(`depois do líder ${b}: wave ${S.wave}`); if (S.camp.evo != (b == 1 ? 1 : 2)) log.push('sem evolução');
          $('start').click(); let cac = false; for (let i = 0; i < 900; i++) { S.core = 9e5; hp = maxHp(); update(.033); cac = cac || enemies.some(e => e.rota == b && e.cac); } if (!cac) log.push(`estrada ${b} sem caçadores depois da queda`); volta(); }
      }
      for (let i = 0; i < 200 && playing; i++) update(.033); return { log, cena: !!window.cenaFinalAberta };
    });
    confere(!r.log.length, r.log.join('; ')); confere(r.cena, 'a cena final não abriu');
    for (let i = 0; i < 4 && await p.evaluate(() => window.cenaFinalAberta); i++) { await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /Pular/.test(b.textContent)).pop().click()); await p.waitForTimeout(900); }
    confere(await p.evaluate(() => !window.cenaFinalAberta && !playing && !$('menu').hidden && /Jogar individual/.test($('menu').innerText)), 'não voltou ao menu depois dos créditos');
  },

  // Waves sem limite: 6 inimigos com nome de cada base, minichefes a cada 5 e chefes a cada 10
  async waves({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const ruins = []; let tAntes = 0; render3d = () => {}; load(fresh('guerreiro'));
      for (let w = 1; w <= 300; w++) { const q = plan(w), u = q.filter(k => /^u\d/.test(k)), t = q.filter(k => k.endsWith('@t')), c = q.filter(k => k.startsWith('c_')).map(k => CHEFES[k.slice(2).split('@')[0]]);
        for (const b of [1, 2, 3]) { const l = new Set(u.filter(k => k.startsWith('u' + b) && k.endsWith('@' + b))); if (l.size != 6) ruins.push(`wave ${w}: ${l.size} da base ${b}`); } if (u.length != 18) ruins.push(`wave ${w}: ${u.length} com nome`); const nm = q.filter(k => NOMEADOS[k.split('@')[0]]); if (nm.length != (w < 4 ? 0 : w < 12 ? 1 : w < 28 ? 2 : 3) || new Set(nm).size != nm.length) ruins.push(`wave ${w}: ${nm.length} nomeados`); if (u.length + t.length + c.length + nm.length != q.length || t.length < 3 || t.some(k => !ENEMY[k.split('@')[0]]) || t.length < tAntes || [1, 2, 3].some(b => t.filter(k => k.endsWith('@' + b + '@t')).length * 3 != t.length)) ruins.push(`wave ${w}: tropa errada (${t.length})`); tAntes = t.length;
        if (c.length != (w % 5 ? 0 : 3) || c.some(x => !x)) ruins.push(`wave ${w}: ${c.length} chefes`); if (w % 5 == 0 && c.some(x => (x.s >= 1.9) != (w % 10 == 0)) && w % 50 != 45) ruins.push(`wave ${w}: chefe do tipo errado`); }
      // waves altas continuam jogáveis depois da campanha, sem base viva: os inimigos descem até a vila
      load(fresh('guerreiro')); S.camp = { et: 'fim', d: { 1: 1, 2: 1, 3: 1 }, evo: 2 }; S.wave = 61; S.lvl = 60; store(); load(JSON.parse(JSON.stringify(saves.find(x => x.id == S.id)))); ui(); if ($('start').hidden || !$('desafio').hidden || S.camp.et) ruins.push('save zerado não continua'); towersAI = () => {};
      $('start').click(); let perto = 0; for (let i = 0; i < 1500; i++) { S.core = 9e5; hp = maxHp(); dead = 0; hero.position.set(0, 0, 14); update(.033); if (enemies.some(e => e.m.position.z > -24)) perto++; } if (!perto) ruins.push('ninguém chegou à vila depois da campanha');
      for (let i = 0; i < 4000 && running; i++) { S.core = 9e5; hp = maxHp(); update(.033); for (const e of [...enemies]) hit(e, 1e12); } if (S.wave != 62) ruins.push('wave 61 não terminou'); return ruins;
    });
    confere(!r.length, r.slice(0, 12).join('; '));
  },

  // Os 18 inimigos com nome: 2 corpo a corpo, 2 mágicos e 2 atiradores por base, cada um com visual, habilidades e distância próprios
  async unicos({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const ruins = [], nomes = new Set(), kits = new Set(), conta = {}; render3d = () => {};
      for (const k in UNICOS) {
        load(fresh('guerreiro')); S.wave = 12; S.lvl = 20; running = true; queue = ['esqueleto@2', k + '@2']; spawnT = 0; const t = ENEMY[k]; nomes.add(t.n); kits.add(JSON.stringify(t.hab)); const c = k[1] + t.uni; conta[c] = (conta[c] || 0) + 1;
        const usou = new Set(), antes = golpeLocal; golpeLocal = g => { for (const c of ['x', 'z', 't', 'd']) if (!Number.isFinite(g[c] || 0)) ruins.push(k + ': golpe com ' + c + ' inválido'); if (!!g.m != !!t.mag) ruins.push(k + ': tipo de dano errado'); antes(g); };
        const velhas = {}; for (const [n] of t.hab) { velhas[n] = HAB[n]; HAB[n] = (...a) => { const v = velhas[n](...a); if (v !== false) usou.add(n); return v; }; }
        try {
          for (let i = 0; i < 40; i++) update(.033); const e = enemies.find(x => x.t == t), o = enemies.find(x => x.t != t); if (!e.m.userData.limbs || e.m.children.length < 3) ruins.push(k + ': sem visual'); hero.position.set(0, 0, -46); e.m.position.set(3, 0, -55); let fora = 0, longe = 0, passos = 0;
          for (let i = 0; i < 1500; i++) { hp = maxHp(); S.core = 9e5; dead = 0; e.hp = e.max; if (i % 500 == 0) hero.position.set(0, 0, -46); if (i % 500 == 420) hero.position.set(e.m.position.x, 0, e.m.position.z + 3); if (o && !o.dead) { o.hp = o.max * .5; o.m.position.set(e.m.position.x + 2, 0, e.m.position.z + 1); } update(.033); if (!Number.isFinite(e.m.position.x + e.m.position.z + e.hp)) { ruins.push(k + ': número inválido'); break; } if (mapaDist(e.m.position.x, e.m.position.z) > 2) fora++; if (i > 300) { passos++; longe += Math.hypot(e.m.position.x - hero.position.x, e.m.position.z - hero.position.z); } }
          const d = longe / passos; if (t.uni == 'corpo' ? d > 5 : d < 4.5) ruins.push(`${k}: luta a ${d.toFixed(1)} m`); if (usou.size != 2) ruins.push(`${k}: usou só ${[...usou]}`); if (fora > 30) ruins.push(k + ': saiu do mapa');
        } catch (err) { ruins.push(k + ': ' + err.message); } finally { golpeLocal = antes; Object.assign(HAB, velhas); }
      }
      if (nomes.size != 18 || kits.size != 18) ruins.push(`repetidos: ${nomes.size} nomes, ${kits.size} conjuntos`); for (const b of [1, 2, 3]) for (const u of ['corpo', 'magia', 'tiro']) if (conta[b + u] != 2) ruins.push(`base ${b}: ${conta[b + u]} de ${u}`); return ruins;
    });
    confere(!r.length, r.slice(0, 12).join('; '));
  },

  // Morte em combate: 10 segundos com contador, e 10 de novo na morte seguinte
  async renasce({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const ruins = []; render3d = () => {}; load(fresh('guerreiro')); towersAI = () => {}; $('start').click(); for (let v = 0; v < 2; v++) {
        S.core = 9e5; hero.position.set(0, 0, -60); hp = 0; update(.033); if (dead != 10) ruins.push('espera de ' + dead); ui(); if (!$('renasce').offsetHeight || !/10/.test($('renasce').innerText)) ruins.push('contador não apareceu'); let s = .033; hp = 0;
        for (let i = 0; i < 100; i++) { S.core = 9e5; update(.033); s += .033; } ui(); if (!/7/.test($('renasce').innerText)) ruins.push('contador parado: ' + $('renasce').innerText); while (dead > 0 && s < 20) { S.core = 9e5; update(.033); s += .033; } if (hero.position.distanceTo(core.position) > 6) ruins.push('renasceu longe da base: ' + hero.position.x + ',' + hero.position.z); if (Math.abs(s - 10) > .2) ruins.push(`voltou em ${s.toFixed(1)} s`); ui(); if (!$('renasce').hidden || !hero.visible || hp < maxHp() * .5) ruins.push('não renasceu direito'); }
      return ruins;
    });
    confere(!r.length, r.join('; '));
  },

  // Campanha no coop: golpes, invasão, teleporte, líder e final chegam ao convidado
  async campanhacoop({ pagina }) {
    const h = await pagina(), g = await pagina();
    for (const p of [h, g]) { await p.route('https://0.peerjs.com/**', r => r.fulfill({ body: 'x' })); await p.evaluate(peerLocal); await p.evaluate(() => { render3d = () => {}; setInterval(() => { if (playing && !window.morre) { hp = maxHp(); dead = 0; } }, 30); }); }
    await h.evaluate(() => { const d = coData('guerreiro'); d.wave = 20; d.lvl = 30; return coStart('h', 'camp', d); });
    await g.evaluate(() => coStart('g', 'camp', coData('mago')));
    const espera = (p, f, msg, t = 20000) => p.waitForFunction(f, null, { timeout: t }).catch(() => { throw new Error(msg); });
    await espera(g, () => coAceito && S.wave == 20 && structs.length, 'convidado não entrou');
    await h.evaluate(() => { setInterval(() => { if (playing) S.core = 1000; }, 30); towersAI = () => {}; $('desafio').click(); queue = ['c_s20@1']; }); await g.evaluate(() => { window.golpes = 0; const a = golpeLocal; golpeLocal = x => { golpes++; a(x); }; near = () => []; });
    await espera(g, () => enemies.some(e => e.boss && e.t.chefe == 's20'), 'chefe não apareceu para o convidado');
    await g.evaluate(() => setInterval(() => playing && !window.solta && hero.position.set(0, 0, -50), 20)); await h.evaluate(() => { const e = enemies.find(e => e.t.chefe); e.m.position.set(0, 0, -60); e.w = e.via.length - 3; });
    await espera(h, () => enemies.some(e => e.t.chefe && e.foco), 'chefe não focou o convidado'); await espera(g, () => golpes > 0, 'golpes do chefe não chegaram ao convidado');
    await g.evaluate(() => { const e = enemies.find(e => e.boss); hit(e, 1e9); });
    await espera(g, () => S.camp.et == 'inv1' && enemies.some(e => e.t.base), 'invasão não chegou ao convidado'); await g.evaluate(() => { solta = 1; hero.position.set(-45, 0, -97); hit(enemies.find(e => e.t.base), 1e9); });
    await espera(g, () => S.camp.et == 'lid1' && Math.hypot(hero.position.x, hero.position.z) < 9, 'convidado não foi teleportado');
    // wave normal com o líder liberado: os inimigos com nome e os golpes deles chegam, e a morte do convidado também espera 10 s
    await h.evaluate(() => { $('start').click(); queue = ['u1c@1', 'u2e@2']; }); await g.evaluate(() => { golpes = 0; solta = 0; }); await espera(g, () => running && enemies.some(e => e.t == ENEMY.u2e), 'inimigos com nome não chegaram ao convidado'); await h.evaluate(() => enemies.forEach(e => { e.m.position.set(2, 0, -58); e.w = e.via.length - 3; }));
    await espera(g, () => golpes > 0, 'golpes dos inimigos com nome não chegaram'); const morte = await g.evaluate(() => { morre = 1; dead = 0; hp = 0; update(.033); const d = dead; morre = 0; return d; }); confere(morte == 10, 'convidado renasce em ' + morte);
    await h.evaluate(() => enemies.forEach(e => hit(e, 1e9))); await espera(g, () => !running && S.camp.et == 'lid1' && S.wave == 21, 'wave normal não terminou para o convidado'); if (await g.evaluate(() => { ui(); return !$('desafio').hidden; })) throw new Error('convidado vê o botão do desafio'); await h.evaluate(() => { $('desafio').click(); queue = ['c_l1@1']; });
    await espera(g, () => enemies.some(e => e.t.chefe == 'l1'), 'líder não apareceu para o convidado'); await h.evaluate(() => enemies.forEach(e => hit(e, 1e9))); await espera(g, () => S.camp.et == '' && S.camp.evo == 1, 'convidado não recebeu a evolução');
    await h.evaluate(() => { S.wave = 61; S.camp.et = 'lid2'; S.camp.d = { 1: 1, 2: 1, 3: 1 }; $('desafio').click(); queue = ['c_final@2']; }); await espera(g, () => enemies.some(e => e.t.chefe == 'final'), 'chefe final não chegou'); await h.evaluate(() => enemies.forEach(e => hit(e, 1e9)));
    await espera(g, () => window.cenaFinalAberta, 'cena final não abriu no convidado'); await espera(h, () => window.cenaFinalAberta, 'cena final não abriu no host');
  },

  // Cada classe usa ataque, golpe forte, esquiva e as 10 habilidades contra inimigos
  async classes({ pagina }) {
    const p = await pagina(), ruins = await p.evaluate(() => {
      const ruins = [];
      for (const k in CLASSES) try {
        load(fresh(k)); S.wave = 12; S.lvl = 30; hp = maxHp(); $('start').click();
        let dano = 0; const antes = hit; hit = (e, d) => { dano += d; antes(e, d); };
        try {
          for (let i = 0; i < 260 && running; i++) {
            S.core = 9e5; hp = maxHp(); mana = 100; sta = 100; atk = true;
            if (i == 100) for (const e of enemies) e.m.position.set(hero.position.x + 1.5, 0, hero.position.z + 1);
            if (i > 100 && i % 14 == 0) { const h = (i / 14 | 0) % SK[k].length; cds[h] = 0; cast(h, hero.position.clone()); }
            if (i == 130) heavy(); if (i == 200) roll();
            update(.033);
          }
        } finally { hit = antes; atk = false; }
        if (SK[k].length != 10) ruins.push(k + ': não tem 10 habilidades');
        if (!(dano > 0)) ruins.push(k + ': não causou dano');
        if (![hp, mana, S.gold, S.xp, hero.position.x, hero.position.z].every(Number.isFinite)) ruins.push(k + ': valor inválido (NaN)');
      } catch (e) { ruins.push(k + ': ' + e.message); }
      return ruins;
    });
    confere(!ruins.length, ruins.join('; '));
  },

  // Monge: soco a média distância, Vendaval de punhos (segurar, barra verde, todas as formas de parar) e Dragão celeste (carrega, respeita muro, atordoa), também no coop
  async monge({ pagina }) {
    const toque = { hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile', viewport: { width: 844, height: 390 } }, p = await pagina(null, toque);
    const arruma = () => { window.VP = COMBATE.vendaval; window.U = window.U || update; update = () => {}; render3d = () => {};
      window.prepara = (d = 4, n = 1, tipo = 'orc') => { VP.seg.dedo = null; VP.seg.tecla = VP.seg.quer = false; load(fresh('monge')); $('menu').hidden = true; S.lvl = 30; S.core = 1e9; hp = maxHp(); mana = 90; sta = 100; cds.fill(0); running = true; queue = Array(n).fill(tipo); while (queue.length) spawn(); queue = ['orc']; hero.position.set(0, 0, -60); hero.rotation.y = Math.PI; enemies.forEach((e, i) => { e.hp = e.max = 1e9; e.cd = 1e9; e.stun = 99; e.esqT = 1e15; e.m.position.set((i - (n - 1) / 2) * 2, 0, -60 - d); }); spawnT = 1e9; };
      window.anda = (n, f) => { for (let i = 0; i < n; i++) { spawnT = 1e9; S.core = 1e9; enemies.forEach(e => e.cd = 1e9); if (f) f(i); U(.033); } }; };
    await p.evaluate(arruma);
    const r = await p.evaluate(() => { const ruins = [], diz = (ok, t) => ok || ruins.push(t), perdeu = () => 1e9 - enemies[0].hp;
      diz(CLASSES.monge.atk == 'chi' && CLASSES.monge.range >= 6 && CLASSES.monge.range <= 7, 'alcance do Monge');
      prepara(6.2); for (let k = 0; k < 5; k++) { atkCd = 0; attack(); anda(18); } diz(perdeu() > 0, 'o soco de chi não chega a 6,2 m'); prepara(9.5); for (let k = 0; k < 5; k++) { atkCd = 0; attack(); anda(18); } diz(!perdeu(), 'o soco de chi acerta a 9,5 m');
      // atordoa às vezes; chefe não fica preso
      const sorte = Math.random; prepara(4); enemies[0].stun = 0; Math.random = () => .05; atkCd = 0; attack(); anda(10); Math.random = sorte; diz(enemies[0].stun > 0, 'o soco nunca atordoa');
      // vendaval: barra verde, e não a azul
      prepara(4, 3); VP.seg.tecla = VP.seg.quer = true; skill(9); const m0 = mana; anda(30); diz(VP.ativo, 'vendaval não começou'); diz(sta < 82 && sta > 60, 'fôlego gasto em 1 s: ' + (100 - sta)); diz(mana >= m0, 'gastou energia'); diz(enemies.every(e => e.hp < 1e9), 'o leque não pega os três'); const x = sta; VP.seg.tecla = false; anda(2); diz(!VP.ativo, 'não parou ao soltar'); anda(30); diz(sta > x, 'o fôlego não volta'); diz(cds[9] >= 0 && cds[9] < 3, 'recarga');
      prepara(4); VP.seg.tecla = VP.seg.quer = true; skill(9); let n = 0; while (VP.ativo && n < 400) { anda(1); n++; } diz(n * .033 > 3.6 && n * .033 < 4.8, 'durou ' + (n * .033).toFixed(1) + ' s com a barra cheia'); diz(perdeu() / power() > 15 && perdeu() / power() < 42, 'força do vendaval ' + perdeu() / power()); VP.seg.tecla = false;
      prepara(4); sta = 12; VP.seg.tecla = VP.seg.quer = true; skill(9); anda(2); diz(!VP.ativo, 'começou sem fôlego'); VP.seg.tecla = VP.seg.quer = false;
      // tudo o que para
      const casos = { morrer: () => { hp = 0; dead = 5; }, pausar: () => { paused = true; }, mochila: () => { inv.hidden = false; }, menu: () => menu(), esquivar: () => { roll(); }, 'outra habilidade': () => { cds[0] = 0; cast(0, hero.position.clone()); }, 'perder o foco': () => dispatchEvent(new Event('blur')) };
      for (const k in casos) { prepara(4); VP.seg.tecla = VP.seg.quer = true; skill(9); anda(12); if (!VP.ativo) { ruins.push('não começou antes de ' + k); continue; } if (k == 'esquivar') sta = 60; casos[k](); if (playing && !paused) anda(1); window.pend = (window.pend || []); if (k != 'pausar' && VP.ativo) ruins.push('não parou: ' + k); if (k == 'pausar') { paused = false; VP.para(); } inv.hidden = true; paused = false; dead = 0; VP.seg.tecla = VP.seg.quer = false; if (!playing) prepara(4); anda(40); diz(!COMBATE.acoes.some(a => a.dur > 1000), 'ação presa depois de ' + k); }
      // dragão: carrega para a frente, volta ao chão, explode e atordoa; chefe só fica lento
      prepara(6, 3); const z = hero.position.z; enemies.forEach(e => e.stun = 0); cast(7); anda(10); diz(hero.position.y > 1, 'o dragão não levanta o herói'); anda(20); diz(hero.position.y == 0 && z - hero.position.z > 3, 'o dragão não levou: ' + (z - hero.position.z)); diz(enemies.every(e => e.stun > .8 && e.hp < 1e9), 'a queda não atordoou todos'); diz(!COMBATE.acoes.some(a => a.presa), 'ficou preso');
      prepara(5, 1, 'ogro'); enemies[0].boss = true; enemies[0].stun = 0; cast(7); anda(30); diz(!(enemies[0].stun > 0) && enemies[0].slow > 0, 'chefe devia só ficar lento');
      prepara(6); cast(7); anda(8); hp = 0; dead = 5; anda(5); diz(hero.position.y == 0, 'morreu no voo e ficou no ar'); prepara(6); cast(7); anda(8); menu(); prepara(6); diz(hero.position.y == 0 && !COMBATE.acoes.length, 'sair no voo deixou resto');
      // não atravessa muralha nem sai do mapa: contra cada lado, termina onde andar também terminaria
      for (const [x, zz, a] of [[20, -30, Math.PI], [-20, -30, 0], [30, -20, Math.PI / 2], [0, 20, 0], [40, -60, Math.PI / 2]]) { prepara(50); S.def = { muro: 3 }; structs.forEach(s => scene.remove(s.m)); structs = []; S.vila = 0; expandir(); hero.position.set(x, 0, zz); U(.033); const p0 = hero.position.clone(); let pulo = 0, l = p0.clone(), q = p0.clone(); hero.rotation.y = a; cast(7); anda(30, () => { pulo = Math.max(pulo, Math.hypot(hero.position.x - l.x, hero.position.z - l.z)); l.copy(hero.position); }); pulo = Math.max(pulo, Math.hypot(hero.position.x - l.x, hero.position.z - l.z));
        for (let i = 0; i < 140; i++) { const ox = q.x, oz = q.z; q.x += Math.sin(a) * .05; q.z += Math.cos(a) * .05; limitaHeroi(q, ox, oz); } diz(pulo < .9, 'dragão saltou ' + pulo.toFixed(2)); diz(Math.hypot(q.x - hero.position.x, q.z - hero.position.z) < 1.2, `dragão passou da parede em ${x},${zz}: ${hero.position.x.toFixed(1)},${hero.position.z.toFixed(1)} e andando ${q.x.toFixed(1)},${q.z.toFixed(1)}`); }
      return ruins; });
    confere(!r.length, r.join('; '));
    // dedo de verdade: segurar, escorregar para fora do botão, soltar, toque cancelado; e a tecla 0
    await p.evaluate(() => { prepara(4); update = U; enemies.forEach(e => e.cd = 1e9); changed(); });
    const c = await p.context().newCDPSession(p), b = await p.locator('#s9').boundingBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2, t = (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] }), at = () => p.evaluate(() => COMBATE.vendaval.ativo), ate = (v, m) => p.waitForFunction(v => COMBATE.vendaval.ativo == v, v, { timeout: 8000 }).catch(() => { throw new Error(m); });
    const cheia = () => p.evaluate(() => { sta = 100; cds[9] = 0; hp = maxHp(); });
    await cheia(); await t('touchStart', cx, cy); await ate(true, 'segurar o botão não começou'); await t('touchMove', cx - 120, cy - 90); await p.waitForTimeout(120); confere(await at(), 'escorregar o dedo parou a rajada'); await t('touchEnd'); await ate(false, 'soltar fora do botão não parou');
    await cheia(); await t('touchStart', cx, cy); await ate(true, 'o segundo toque não começou'); await t('touchCancel'); await ate(false, 'toque cancelado não parou');
    await cheia(); await p.keyboard.down('0'); await ate(true, 'a tecla 0 não começou'); await p.keyboard.up('0'); await ate(false, 'soltar a tecla não parou');
    await cheia(); await t('touchStart', cx, cy); await ate(true, 'não começou antes da mochila'); await p.evaluate(() => { inv.hidden = false; paused = true; }); await ate(false, 'abrir a mochila não parou'); await t('touchEnd'); await p.evaluate(() => { inv.hidden = true; paused = false; });
    await cheia(); await p.keyboard.down('0'); await ate(true, 'não começou pela última vez'); await p.waitForFunction(() => sta < 1 || !COMBATE.vendaval.ativo, null, { timeout: 20000 }); await ate(false, 'a barra vazia não parou'); await p.keyboard.up('0');
    // coop: o convidado é o Monge; o anfitrião vê começar e parar e recebe o dano
    const h = await pagina(), g = await pagina(), espera = (p, f, t) => p.waitForFunction(f, null, { timeout: 20000 }).catch(() => { throw new Error(t); });
    for (const p of [h, g]) { await p.route('https://0.peerjs.com/**', r => r.fulfill({ body: 'x' })); await p.evaluate(peerLocal); }
    await h.evaluate(() => coStart('h', 'monge', coData('guerreiro'))); await espera(h, () => playing && S.coop, 'a sala não abriu'); await g.evaluate(() => { const d = coData('monge'); d.lvl = 30; return coStart('g', 'monge', d); }); await espera(g, () => coAceito && structs.length > 0, 'o Monge não entrou');
    await h.evaluate(() => { S.core = 1e9; hero.position.set(8, 0, -58); running = true; queue = ['orc']; while (queue.length) spawn(); queue = ['orc']; spawnT = 1e9; enemies[0].stun = 1e9; enemies[0].cd = 1e9; enemies[0].hp = enemies[0].max = 1e7; enemies[0].m.position.set(0, 0, -64); setInterval(() => { spawnT = 1e9; enemies.forEach(e => { e.stun = Math.max(e.stun, 5); }); }, 50); });
    await espera(g, () => enemies.length > 0, 'o inimigo não chegou'); await g.evaluate(() => { S.lvl = 30; hero.position.set(0, 0, -60); hero.rotation.y = Math.PI; }); await espera(h, () => { const f = Object.values(coFig)[0]; return f && Math.hypot(f.m.position.x, f.m.position.z + 60) < 1; }, 'o amigo não chegou ao lugar');
    await g.evaluate(() => { sta = 100; COMBATE.vendaval.seg.tecla = COMBATE.vendaval.seg.quer = true; }); await espera(h, () => Object.values(coFig)[0].bl == 2 && Object.keys(COMBATE.vendaval.desenha).length == 1, 'o anfitrião não vê o Vendaval'); await espera(h, () => enemies[0].hp < 1e7, 'o dano do Vendaval não chegou ao anfitrião');
    await g.evaluate(() => { COMBATE.vendaval.seg.tecla = false; }); await espera(h, () => !Object.keys(COMBATE.vendaval.desenha).length && Object.values(coFig)[0].bl != 2, 'o anfitrião continua vendo o Vendaval');
    await h.evaluate(() => { enemies[0].m.position.set(0, 0, -66); window.alto = 0; const a = update; update = dt => { a(dt); const f = Object.values(coFig)[0]; if (f) alto = Math.max(alto, f.m.position.y); }; window.hp0 = enemies[0].hp; }); await g.waitForTimeout(600); await g.evaluate(() => { cds[7] = 0; mana = 999; hero.rotation.y = Math.PI; cast(7); });
    await espera(h, () => alto > 1, 'o anfitrião não vê o voo do dragão'); await espera(h, () => enemies[0].hp < hp0, 'a explosão do dragão não chegou ao anfitrião'); await espera(h, () => Object.values(coFig)[0].m.position.y == 0, 'o amigo ficou no ar');
  },

  // Vence a wave 1, ganha ouro, salva, recarrega a página e continua
  async progresso({ pagina }) {
    const p = await pagina();
    const r = await p.evaluate(() => {
      load(fresh('arqueiro')); store(); const ouro = S.gold; $('start').click();
      for (let i = 0; i < 4000 && running; i++) { S.core = 1000; hp = maxHp(); update(.033); enemies.forEach(e => e.m.position.length() < 40 && hit(e, 1e6)); }
      return { wave: S.wave, ganhou: S.gold - ouro, gold: S.gold, id: S.id };
    });
    confere(r.wave == 2 && r.ganhou > 0, 'a wave 1 não terminou com prêmio: ' + JSON.stringify(r));
    await p.reload(); await p.waitForFunction(() => typeof coRota == 'function');
    const s = await p.evaluate(id => { const v = saves.find(x => x.id == id); if (v) load(JSON.parse(JSON.stringify(v))); return v && { wave: S.wave, gold: S.gold, ok: playing }; }, r.id);
    confere(s && s.ok && s.wave == 2 && s.gold == r.gold, 'o salvamento não voltou igual: ' + JSON.stringify(s));
  },

  // Comandantes na wave 10 e derrota voltando ao começo do bloco de 10 waves
  async chefe({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      load(fresh('guerreiro')); S.wave = 10; S.lvl = 20; $('start').click(); let chefe = false;
      for (let i = 0; i < 2500 && running && !chefe; i++) { S.core = 1000; hp = maxHp(); update(.033); chefe = new Set(enemies.filter(e => e.boss).map(e => e.rota)).size == 3; if (!chefe) enemies.filter(e => !e.boss).forEach(e => hit(e, 1e6)); if (false) enemies.forEach(e => hit(e, 1e6)); }
      const nivel = S.lvl; S.core = 0; update(.033);
      return { chefe, running, wave: S.wave, manteve: S.lvl == nivel };
    });
    confere(r.chefe, 'os três comandantes não apareceram na wave 10');
    confere(!r.running && r.wave == 1 && r.manteve, 'derrota com resultado errado: ' + JSON.stringify(r));
  },

  // Salvamento da primeira versão (chave antiga, poucos campos) precisa continuar abrindo
  async saveantigo({ pagina }) {
    const p = await pagina(() => { if (!localStorage.getItem('vigilia_saves')) localStorage.setItem('vigilia1', JSON.stringify({ cls: 'mago', lvl: 7, xp: 10, gold: 555, wave: 34, core: 900, b: [{ t: 'muro', x: 4, z: 4, l: 1 }] })); });
    const r = await p.evaluate(() => { const v = saves[0]; load(JSON.parse(JSON.stringify(v))); for (let i = 0; i < 30; i++) update(.033); return { lvl: S.lvl, gold: S.gold, wave: S.wave, antiga: localStorage.getItem('vigilia1'), camp: Object.keys(S.camp.d) + '|' + S.camp.evo }; });
    confere(r.lvl == 7 && r.gold == 555 && r.wave == 34 && r.antiga === null && r.camp == '1,3|2', 'migração errada: ' + JSON.stringify(r));
    // save de Shinobi (classe aposentada) abre como Ninja, uma vez só, sem perder nada; o original fica guardado
    const velho = { cls: 'shinobi', id: 77, lvl: 34, xp: 77, gold: 4321, wave: 41, core: 900, base: 3, cab: 2, forj: 2, rar3: 1, rar4: 1, vila: 1, est7: 1, mat: { ferro: 9 }, def: { muro: 2 }, b: [{ t: 'muro', x: 4, z: 4, l: 1 }], eq: {}, up: {}, runes: {}, perks: [], rn: { fogo: 3 }, tal: { m0: 3, c0: 1, r0_0: 2, duplo: 1 }, asc: 1, ascCls: 'shinobi',
      gear: { arma: { id: 'shinobi_a03', name: 'Pergaminho de Chamas III', slot: 'arma', cls: 'shinobi', r: 2, req: 3, nv: 8, price: 1330, up: 4, col: 16734746, st: { mag: .385, fire: .9, critd: .078 }, el: 0, og: 'i|orc|7' }, amuleto: { id: 'u_fenix', uid: 'fenix', name: 'Fênix', slot: 'amuleto', cls: 'shinobi', r: 7, req: 8, nv: 20, up: 3, st: { mag: .3, int: .2 } } },
      bag: [{ id: 'shinobi_elmo4', name: 'Capuz da Vila Secreta IV', slot: 'elmo', cls: 'shinobi', r: 3, req: 4, nv: 13, price: 1570, up: 2, col: 11824127, st: { hp: .252, mag: .088, int: .048, mreg: .48 } }, { id: 'shinobi_L5luvas3', ln: 5, name: 'x', slot: 'luvas', cls: 'shinobi', r: 2, req: 3, nv: 8, price: 9, up: 3, st: { mag: .1 } }, { name: 'Pergaminho Velho', slot: 'arma', r: 1, up: 1, cls: 'shinobi', st: { mag: .1, hp: .05 } }] };
    const q = await pagina(`if (!sessionStorage.feito) { sessionStorage.feito = 1; const v = ${JSON.stringify(velho)}; localStorage.setItem('vigilia_saves', JSON.stringify([v, { ...v, id: 78, coop: 1, gold: 5 }, { cls: 'mago', id: 79, lvl: 3, xp: 0, gold: 9, wave: 2, b: [] }])); localStorage.setItem('vigilia_conv', JSON.stringify({ 'abcd:shinobi': { ...v, id: 80, gold: 11, sala: 'abcd' }, 'wxyz:shinobi': { ...v, id: 81, gold: 12, sala: 'wxyz' }, 'wxyz:ninja': { cls: 'ninja', lvl: 9, gold: 13, wave: 4, sala: 'wxyz' } })); }`);
    const le = () => q.evaluate(() => { const avisos = [], m = msg; msg = (t, ...r) => { if (/Shinobi/.test(t)) avisos.push(t); m(t, ...r); }; const ruins = [], diz = (ok, t) => ok || ruins.push(t);
      for (const t of ['Jogar individual', 'Modo Coop', 'Continuar']) { menu(); const b = [...document.querySelectorAll('#menu button')].find(b => b.textContent.includes(t)); if (b) b.click(); diz(!$('menu').innerText.includes('undefined'), t + ': menu quebrado'); }
      menu(); const v = saves.find(s => s.id == 77); load(JSON.parse(JSON.stringify(v))); for (let i = 0; i < 30; i++) update(.033);
      const a = S.gear.arma, e = S.bag.find(i => i.slot == 'elmo'), nin = ARSENAL.catalogo('ninja');
      diz(S.cls == 'ninja' && S.lvl == 34 && S.xp == 77 && S.gold == 4321 && S.wave == 41 && S.base == 3 && S.mat.ferro == 9 && S.def.muro == 2, 'progresso perdido: ' + [S.cls, S.lvl, S.xp, S.gold, S.wave, S.base, S.mat.ferro, S.def.muro]); diz(!Object.keys(S.tal).some(k => S.tal[k]) && S.asc == null, 'talentos não voltaram'); diz(JSON.stringify(S.rn) == JSON.stringify({ fogo: 3 }), 'runas mudaram: ' + JSON.stringify(S.rn));
      diz(a.id == 'ninja_a03' && a.up == 4 && a.r == 2 && a.og == 'i|orc|7' && a.cls == 'ninja' && a.name == nin.find(i => i.id == 'ninja_a03').name && a.st.fis && !a.st.mag, 'arma: ' + JSON.stringify(a)); diz(e.id == 'ninja_elmo4' && e.up == 2 && e.r == 3 && !e.st.mag, 'elmo: ' + JSON.stringify(e));
      diz(S.gear.amuleto.uid == 'fenix' && S.gear.amuleto.up == 3 && S.gear.amuleto.st.fis == .3 && S.gear.amuleto.st.forca == .2, 'Único: ' + JSON.stringify(S.gear.amuleto)); diz(S.bag.some(i => i.up == 1 && i.st.fis > 0 && !i.st.mag && i.st.hp == .05), 'item antigo perdido: ' + JSON.stringify(S.bag)); diz(S.bag.length == 3, 'mochila mudou de tamanho'); { const l = S.bag.find(i => i.slot == 'luvas'), c = nin.find(i => i.id == 'ninja_L2luvas3'); diz(l.id == c.id && l.ln == 2 && l.up == 3 && l.name == c.name, 'modelo por linha: ' + JSON.stringify(l)); };
      diz(saves.length == 3 && saves.every(s => CLASSES[s.cls]) && saves.find(s => s.id == 78).coop, 'lista de saves'); const o = lidos(); diz(o['abcd:ninja'].gold == 11 && o['wxyz:ninja'].gold == 13 && o['wxyz:ninja2'].gold == 12, 'personagens de convidado: ' + Object.keys(o));
      const g = JSON.parse(localStorage.vigilia_shinobi); diz(g.s77.cls == 'shinobi' && g.s77.tal.m0 == 3 && g.s77.gear.arma.id == 'shinobi_a03' && g['cwxyz:shinobi'].gold == 12, 'o original não foi guardado'); menu(); msg = m; return { ruins, avisos, save: JSON.stringify(saves.find(s => s.id == 77).gear) }; });
    const v1 = await le(); confere(!v1.ruins.length, 'Shinobi: ' + v1.ruins.join('; ')); await q.evaluate(() => load(JSON.parse(JSON.stringify(saves.find(s => s.id == 77))))); await q.waitForTimeout(900);
    await q.reload(); await q.waitForFunction(() => typeof coRota == 'function' && $('menu').innerText); const v2 = await le(); confere(!v2.ruins.length, 'Shinobi, segunda abertura: ' + v2.ruins.join('; ')); confere(v1.save == v2.save, 'os itens mudaram na segunda abertura');
    confere(await q.evaluate(() => !saves.some(s => s.id == 77 && s.avisoN)), 'o aviso repetiria');
  },

  // Oito raridades: save de antes do Legado mantém Mítico e Único, a Base máxima continua máxima, e nada muda na segunda abertura
  async raridades({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const it = (slot, r, vi = 0) => ({ slot, r, vi, nv: 20, up: 2, name: 'Peça ' + r, st: { [SL[slot][1]]: .3 }, cls: 'mago' });
      const velho = { cls: 'mago', lvl: 30, xp: 0, gold: 50, wave: 40, core: 3000, base: 6, forj: 5, cab: 4, def: { muro: 5, torre: 4, canhao: 3 }, rar2: 1, rar3: 1, vr2: 1, vila: 1, vilaB: 6, eq: {}, tal: {}, b: [], bag: [it('elmo', 5), it('elmo', 6), it('elmo', 4), it('elmo', 0)], gear: { botas: it('botas', 5), anel: it('anel', 6) } };
      const le = () => ({ base: S.base, forj: S.forj, cab: S.cab, muro: S.def.muro, bolsa: S.bag.map(i => i.r).join(), nomes: S.bag.map(i => RN[i.r]).join(), gear: [S.gear.botas.r, S.gear.anel.r].join(), st: S.bag.every(i => i.st.hp >= .3), vida: maxS({ d: { t: 'muro', l: S.def.muro } }), torre: structs.find(s => s.d.t == 'flechas'), n: structs.length });
      load(velho); const um = le(); um.torre = 1; store(); load(JSON.parse(JSON.stringify(saves[saves.length - 1]))); const dois = le(); dois.torre = 1;
      const top = [1, 2, 3, 4, 5, 6, 7].map(b => { S.base = b; return maxRar(); }).join();
      const c = document.createElement('canvas').getContext('2d');
      return { um, dois, top, cores: new Set(RCOL).size, simb: new Set(RSIM).size, claro: new Set(RTX).size, vazios: RSIM.filter(d => { const q = new Path2D(d); for (let x = 0; x < 24; x += .5) for (let y = 0; y < 24; y += .5) if (c.isPointInPath(q, x, y, 'evenodd')) return false; return true; }).length, rn: RN.join(), icones: new Set([0, 1, 2, 3, 4, 5, 6, 7].map(r => icon({ slot: 'elmo', r, vi: 0, st: {}, up: 0, name: 'x' }))).size };
    });
    confere(r.rn == 'Comum,Incomum,Raro,Épico,Lendário,Legado,Mítico,Único', 'lista de raridades errada: ' + r.rn);
    confere(r.um.bolsa == '6,7,4,0' && r.um.gear == '6,7', 'conversão errada: ' + JSON.stringify(r.um));
    confere(r.um.base == 7 && r.um.forj == 5 && r.um.cab == 4, 'estruturas mudaram na conversão: ' + JSON.stringify(r.um));
    confere(r.um.vida >= 450 * 6.15 - 1, 'os muros perderam vida na conversão: ' + r.um.vida);
    confere(JSON.stringify(r.um) == JSON.stringify(r.dois), 'abrir de novo mudou o save: ' + JSON.stringify([r.um, r.dois]));
    confere(r.top == '0,1,2,3,4,5,6' && r.cores == 8 && r.simb == 8 && r.claro == 8 && !r.vazios && r.icones == 8, 'limite, cor, símbolo ou ícone repetido: ' + JSON.stringify(r));
  },
  // Base, Comerciante, Ferreiro e Muralhas: 7 níveis cada, sem depender uma da outra, só em Cristais e com desconto único
  async estruturas({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const q = {}, nv = () => [S.base, S.cab, S.forj, S.def.muro].join(), ks = ['base', 'cab', 'forj', 'muro'];
      for (const [i, k] of ks.entries()) {
        load(fresh('guerreiro')); S.cri = 1e6; S.gold = 777; let gasto = 0;
        for (let n = 1; n < 7; n++) { const d = dados(k), antes = S.cri; if (!evolui(k, n)) return { erro: k + ' não evoluiu do ' + n }; if (antes - S.cri !== d.custo) return { erro: k + ' cobrou errado' }; gasto += d.custo; }
        const so = [1, 1, 1, 1]; so[i] = 7; q[k] = { nv: nv() == so.join(), gasto, teto: evolui(k, 7), ouro: S.gold };
      }
      load(fresh('guerreiro')); S.cri = 300;
      q.velho = evolui('muro', 3); q.semCobrar = S.cri; running = true; q.emWave = evolui('muro', 1); running = false; S.cri = 5; q.pobre = evolui('muro', 1); q.fim = [S.cri, S.def.muro].join();
      // os dois exemplos do pedido
      q.ex = [[7, 3, 4, 2], [7, 7, 3, 5]].map(([b, c, f, m]) => { load(fresh('mago')); S.cri = 1e6; for (const [k, n] of [['base', b], ['cab', c], ['forj', f], ['muro', m]]) while (dados(k).lv < n) evolui(k); return [nv(), RN[maxRar()], dados('cab').lv, dados('forj').lv].join('/'); });
      // prêmio por wave: uma vez só, mesmo repetindo a wave, mudando o saldo ou reabrindo o save
      load(fresh('mago')); S.cri = 0; const p1 = premioWave(1), p1b = premioWave(1), p2 = premioWave(2), sal = S.cri; store(); load(JSON.parse(JSON.stringify(saves[saves.length - 1])));
      q.premio = [p1 > 0, p1b, p2 > p1, sal == p1 + p2, premioWave(2), premioWave(1), S.cri == sal].join(); q.p = [p1, p2, premioCri(30), premioCri(60)];
      for (const k of ks) { basePanel(); } q.telas = [...inv.querySelectorAll('.est')].length; q.btn = [...inv.querySelectorAll('.gr1')].map(b => b.textContent).join(' | ');
      return q;
    });
    confere(!r.erro, r.erro);
    for (const k of ['base', 'cab', 'forj', 'muro']) confere(r[k].nv && r[k].teto === false && r[k].ouro === 777, `${k} mexeu em outra estrutura, passou do 7 ou gastou Ouro: ` + JSON.stringify(r[k]));
    confere(r.velho === false && r.semCobrar === 300 && r.emWave === false && r.pobre === false && r.fim === '5,1', 'evolução indevida: ' + JSON.stringify(r));
    confere(r.ex.join(' ') == '7,3,4,2/Mítico/3/4 7,7,3,5/Mítico/7/3', 'exemplos do pedido errados: ' + r.ex);
    confere(r.premio == 'true,0,true,true,0,0,true', 'prêmio por wave repetido: ' + r.premio);
    confere(r.telas == 4, 'painel da Base sem as quatro estruturas');
  },
  // Muralhas: dano salvo, conserto cobrado uma vez e proporcional, evolução sem consertar, nada muda de lugar nem se repete
  async muralhas({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const q = {}, onde = () => structs.map(s => s.d.t + s.d.x + ',' + s.d.z).sort().join(), refaz = () => { store(); load(JSON.parse(JSON.stringify(saves[saves.length - 1]))); };
      load(fresh('guerreiro')); S.cri = 5000; const lugar = onde(), n0 = structs.length; q.cheio = [consertar().custo, reparaTudo(), S.cri].join();
      const a = structs.find(s => s.d.t == 'muro'), b = structs.filter(s => s.d.t == 'muro')[3], t = structs.find(s => s.d.t == 'canhao'); const ax = a.d.x + ',' + a.d.z;
      a.hp *= .5; t.hp *= .25; const meio = consertar().custo; b.hp = -5; update(.03); q.caiu = structs.length == n0 - 1; const todo = consertar().custo; q.sobe = meio < todo;
      refaz(); const a2 = structs.find(s => s.d.x + ',' + s.d.z == ax); q.salvo = [Math.abs(a2.hp / maxS(a2) - .5) < .01, structs.length == n0 - 1, consertar().custo == todo].join();
      S.def.muro = 1; const k0 = a2.hp / maxS(a2); evolui('muro', 1); const a3 = structs.find(s => s.d.x + ',' + s.d.z == ax); q.evolui = [Math.abs(a3.hp / maxS(a3) - k0) < .01, maxS(a3) == 450 * 1.7, structs.every(s => s.d.l == 2), structs.length == n0 - 1].join();
      q.nivelEncarece = consertar().custo > todo;
      const c = consertar().custo; S.cri = c - 1; q.pobre = [reparaTudo(), S.cri].join(); S.cri = c + 10; running = true; q.emWave = reparaTudo(); running = false; q.conserta = [reparaTudo() == c, S.cri, reparaTudo(), S.cri].join(); q.lugar = onde() == lugar && structs.length == n0 && structs.every(s => s.hp == maxS(s));
      refaz(); q.depois = onde() == lugar && structs.every(s => s.hp == maxS(s));
      // mesmo tamanho de vila: evoluir a Base não conserta; tamanho novo constrói o anel inteiro
      structs[0].hp *= .5; S.cri = 1e6; evolui('base', 1); q.base2 = structs[0].hp < maxS(structs[0]) && onde() == lugar; evolui('base', 2); q.base3 = structs.length > n0 && new Set(structs.map(s => s.d.x + ',' + s.d.z)).size == structs.length;
      const m = structs.find(s => s.d.t == 'muro'), d = (nv, tipo) => { S.def.muro = nv; const h = m.hp = 1000; danoObra(m, 100, tipo); return Math.round(h - m.hp); }; q.res = ['fis', 'ele', 'esp'].map(t => [1, 4, 7].map(n => d(n, t)).join()).join(' ');
      S.def.muro = 1; m.hp = maxS(m) * .4; oficina(); q.tela = inv.innerText; q.mapa = inv.querySelectorAll('[data-i]').length == structs.length;
      // derrota: a vila volta inteira, de graça
      S.core = 0; const cri = S.cri; running = true; update(.03); load(JSON.parse(JSON.stringify(saves[saves.length - 1]))); q.derrota = [structs.every(s => s.hp == maxS(s)), S.cri == cri].join();
      return q;
    });
    confere(r.cheio == '0,0,5000', 'cobrou com tudo inteiro: ' + r.cheio);
    confere(r.caiu && r.sobe && r.salvo == 'true,true,true', 'dano não ficou salvo: ' + JSON.stringify(r));
    confere(r.evolui == 'true,true,true,true' && r.nivelEncarece, 'evolução das Muralhas errada: ' + JSON.stringify(r));
    confere(r.pobre.startsWith('0,') && r.emWave === 0 && r.conserta == 'true,10,0,10', 'conserto cobrado errado: ' + JSON.stringify(r));
    confere(r.lugar && r.depois && r.base2 && r.base3, 'segmentos mudaram de lugar, se repetiram ou não voltaram: ' + JSON.stringify(r));
    confere(r.res == '100,85,70 100,87,70 100,90,75', 'resistência errada: ' + r.res);
    confere(/MURALHAS/.test(r.tela) && /Integridade geral/.test(r.tela) && /Reparar tudo/.test(r.tela) && /Evoluir para/.test(r.tela) && r.mapa, 'tela MURALHAS incompleta');
    confere(r.derrota == 'true,true', 'derrota não devolveu a vila: ' + r.derrota);
  },
  // Coop: o convidado conserta e evolui com os Cristais da equipe; quem cobra é o host, uma vez, e pedido velho não vale
  async muralhascoop({ pagina }) {
    const h = await pagina(), g = await pagina(), espera = (p, f, a, t) => p.waitForFunction(f, a, { timeout: 20000 }).catch(() => { throw new Error(t); });
    for (const p of [h, g]) { await p.route('https://0.peerjs.com/**', r => r.fulfill({ body: 'x' })); await p.evaluate(peerLocal); await p.evaluate(() => { render3d = () => {}; }); }
    await h.evaluate(() => coStart('h', 'test', coData('guerreiro'))); await espera(h, () => playing && S.coop, null, 'a sala não abriu'); await h.evaluate(() => { S.cri = 1000; }); await g.evaluate(() => coStart('g', 'test', coData('mago')));
    await espera(g, () => coAceito && structs.length > 0 && S.cri == 1000, null, 'o convidado não viu o saldo da equipe');
    const custo = await h.evaluate(() => { structs.slice(0, 9).forEach(s => s.hp *= .4); structs[10].hp = 0; return new Promise(ok => setTimeout(() => ok(consertar().custo), 300)); });
    await espera(g, c => S.cr == c && structs.some(s => s.hp < maxS(s) * .5), custo, 'dano ou custo do conserto não chegou ao convidado');
    await g.evaluate(() => { oficina(); [...inv.querySelectorAll('button')].find(b => /Reparar tudo/.test(b.textContent)).click(); });
    await espera(h, c => S.cri == 1000 - c && structs.every(s => s.hp == maxS(s)), custo, 'o host não consertou pelo preço certo');
    await espera(g, c => S.cri == 1000 - c && structs.every(s => s.hp >= maxS(s) * .99), custo, 'o conserto não voltou ao convidado');
    await h.evaluate(() => new Promise(ok => setTimeout(ok, 900))); confere(await h.evaluate(c => S.cri == 1000 - c, custo), 'o conserto foi cobrado duas vezes');
    await g.evaluate(() => { oficina(); [...inv.querySelectorAll('button')].find(b => /Evoluir para Incomum/.test(b.textContent)).click(); });
    await espera(h, c => S.def.muro == 2 && S.cri == 1000 - c - 70, custo, 'a evolução pedida pelo convidado não valeu');
    await espera(g, c => S.def.muro == 2 && S.cri == 1000 - c - 70 && structs.every(s => s.d.l == 2), custo, 'a evolução não voltou ao convidado');
    // dois jogadores tocam ao mesmo tempo: o host já está no 3 quando chega o pedido de quem ainda via o 2
    await g.evaluate(() => { oficina(); const b = [...inv.querySelectorAll('button')].find(b => /Evoluir para Raro/.test(b.textContent)); window.toca = () => b.click(); }); await h.evaluate(() => { S.cri = 5000; evolui('muro', 2); }); await g.evaluate(() => toca());
    await h.evaluate(() => new Promise(ok => setTimeout(ok, 900))); const f = await h.evaluate(() => [S.def.muro, S.cri].join()); confere(f == '3,' + (5000 - 345), 'dois pedidos ao mesmo tempo cobraram duas vezes: ' + f);
  },
  // Catálogo: 734 itens por classe (244 originais e 490 das cinco linhas de modelos), completos, coerentes com o tipo de dano, e raridade menor nunca passa à frente da maior
  async catalogo({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const ruins = [], ids = new Set();
      for (const cls in CLASSES) {
        load(fresh(cls)); const l = ARSENAL.catalogo(cls), alheio = ARSENAL.tipo(cls) == 'mag' ? ['fis', 'forca'] : ['mag', 'int'];
        if (l.length != 734 || SHOP.length != 734) ruins.push(`${cls}: ${l.length} itens`);
        for (const it of l) {
          if (ids.has(it.id)) ruins.push('id repetido: ' + it.id); ids.add(it.id);
          for (const c of ['id', 'name', 'slot', 'cls', 'nv', 'price']) if (!it[c]) ruins.push(`${it.id}: sem ${c}`);
          if (!(it.r >= 0 && it.r < 7)) ruins.push(it.id + ': raridade fora do catálogo');
          for (const k in it.st) if (!SN[k] || !(it.st[k] > 0) || alheio.includes(k)) ruins.push(`${it.id}: atributo ${k} errado`);
          if (/undefined|NaN/.test(fichaItem(it))) ruins.push(it.id + ': ficha com texto quebrado');
        }
        // item caído, do Raro em diante, pode ter um bônus de até 0,5
        for (const s in SL) for (let r = 1; r < 7; r++) { const v = q => l.filter(i => i.slot == s && i.r == q).map(poderItem); if (!v(r).length || Math.min(...v(r)) <= Math.max(...v(r - 1)) + (r > 2 ? .5 : 0)) ruins.push(`${cls} ${s}: raridade ${r} não é melhor que a anterior`); }
      }
      // vestir respeita a classe e o nível
      load(fresh('guerreiro')); S.lvl = 12; const pega = (c, q) => { const it = ARSENAL.copia(ARSENAL.catalogo(c).find(i => i.slot == 'elmo' && i.r == q)); S.bag.push(it); return it; }, alto = pega('guerreiro', 3), outro = pega('mago', 0), bom = pega('guerreiro', 2);
      equip(alto); equip(outro); if (S.gear.elmo) ruins.push('vestiu item de outra classe ou de nível alto'); equip(bom); if (S.gear.elmo !== bom) ruins.push('não vestiu item permitido'); S.lvl = 13; equip(alto); if (S.gear.elmo !== alto || !S.bag.includes(bom)) ruins.push('a troca perdeu um item');
      // save de antes do catálogo: nada some, fraco sobe ao piso, Único ganha a passiva, e abrir de novo não muda nada
      const v = (slot, r, name, st) => ({ slot, r, vi: 0, nv: 9, up: 3, name, st, cls: 'mago' });
      load({ cls: 'mago', lvl: 20, xp: 0, gold: 5, wave: 12, core: 900, base: 5, def: { muro: 2 }, rar2: 1, rar3: 1, vr2: 1, vila: 1, eq: {}, tal: {}, b: [], bag: [v('elmo', 2, 'Elmo Velho', { hp: .01, spd: .02 })], gear: { amuleto: v('amuleto', 6, 'Lágrima da Fênix', { cdr: .1, hp: .3 }) } });
      const le = () => JSON.stringify([S.bag, S.gear]), um = le(), e = S.bag[0], u = S.gear.amuleto; if (e.name != 'Elmo Velho' || e.up != 3 || e.st.spd != .02 || e.st.hp < BASEV.hp * 3.3) ruins.push('item antigo convertido errado: ' + um);
      if (u.uid != 'fenix' || u.r != 7 || u.st.hp != .3 || !(u.st.regen > 0) || !ATV.has('fenix')) ruins.push('Único antigo convertido errado: ' + um); store(); load(JSON.parse(JSON.stringify(saves[saves.length - 1]))); if (le() != um) ruins.push('abrir de novo mudou os itens');
      return ruins;
    });
    confere(!r.length, r.length + ' problema(s): ' + r.slice(0, 12).join('; '));
  },

  // Modelos por classe: no mínimo 6 por espaço e raridade, com nome, foco, forma e ícone próprios, sem mudar o que já existia
  async modelos({ pagina }) {
    const p = await pagina(), r = await p.evaluate(async () => {
      render3d = () => {}; const ruins = [], diz = (ok, t) => ok || ruins.push(t), nomes = new Map(), velhos = [], unicos = [], marcas = new Set();
      const H = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };
      // só a forma: peça e lugar dela no corpo, sem cor nem material
      const forma = () => { const m = heroiSolto(), l = []; m.updateMatrixWorld(true); m.traverse(o => { if (o.isMesh && o.visible) l.push(o.geometry.uuid.slice(0, 8) + o.matrixWorld.elements.map(v => v.toFixed(2)).join()); }); return l.sort().join('|'); };
      const soma = (a, k) => a[k] = (a[k] || 0) + 1;
      for (const cls in CLASSES) {
        load(fresh(cls)); S.lvl = 40; const cat = ARSENAL.catalogo(cls); velhos.push(cat.filter(i => !i.ln)); unicos.push(Object.keys(SINGULAR).map(criaUnico)); const nos = {}; for (const i of cat) (nos[i.slot + i.r] = nos[i.slot + i.r] || []).push(i);
        for (const l of LINHAS.DE[cls]) { diz(!marcas.has(l.n), 'linha repetida: ' + l.n); marcas.add(l.n); } diz(new Set(LINHAS.DE[cls].map(l => l.f)).size == 5, cls + ': focos repetidos');
        for (const s in SL) for (let r = 0; r < 7; r++) {
          const l = nos[s + r], novos = l.filter(i => i.ln), base = l.filter(i => !i.ln).sort((a, b) => (a.el != null) - (b.el != null)), onde = `${cls} ${s} ${r}`; diz(novos.length + 1 >= 6 && new Set(novos.map(i => i.ln)).size == 5, onde + ': menos de 6 modelos');
          for (const i of novos) { diz(!nomes.has(i.name), `nome repetido: ${i.name}`); nomes.set(i.name, i.id); diz(i.price == base[0].price && i.nv == base[0].nv && i.req == base[0].req, i.id + ': preço ou nível diferente do original'); }
          // focos de verdade: atributos diferentes entre os modelos, e nenhum igual ou melhor que outro em tudo
          const um = [base[0], ...novos], junta = i => ({ ...i.st, ...(i.el != null ? { elemento: 1 } : {}) }); for (const a of um) for (const b of um) if (a !== b) { const x = junta(a), y = junta(b); if (Object.keys(y).every(k => (x[k] || 0) >= y[k] - 1e-9)) ruins.push(`${a.id} é melhor que ${b.id} em tudo`); }
          const pod = novos.map(poderItem), teto = Math.max(...base.map(poderItem)); diz(Math.max(...pod) <= teto * 1.05, onde + ': passa do orçamento da raridade');
        }
        // forma no corpo e ícone: um modelo por linha, em todos os espaços
        for (const s in SL) { const r = cls.length % 7, f = new Map(), ic = new Map(), l = nos[s + r].filter((i, n, t) => i.ln || n == t.findIndex(x => !x.ln)); S.gear = {}; const nu = forma(); for (const i of l) { S.gear = { [s]: ARSENAL.copia(i) }; const v = forma(), x = icon(i); diz(v != nu, i.id + ': não aparece no corpo'); diz(!f.has(v), `${i.id}: mesma forma de ${f.get(v)}`); f.set(v, i.id); diz(/^data:image/.test(x) && !ic.has(x), `${i.id}: ícone igual ao de ${ic.get(x)}`); ic.set(x, i.id); } }
        if (ruins.length > 40) return ruins;
      }
      diz(H(JSON.stringify(velhos)) == 'px0l1o', 'um item original mudou de ID, nome ou número'); diz(H(JSON.stringify([unicos, SINGULAR])) == 'ovdlzh', 'um Único mudou');
      // orçamento do conjunto completo: o melhor caso de dano, vida e defesa fica a no máximo 5% do que já era possível
      for (const cls of ['guerreiro', 'mago', 'assassino', 'paladino', 'monge']) for (const r of [1, 4, 6]) { load(fresh(cls)); S.lvl = 40; S.gear = {}; const cat = ARSENAL.catalogo(cls).filter(i => i.r == r), vaos = [...Object.keys(SL), 'anel2', 'brinco2'], B_ = k => B(k);
        for (const [nome, f] of [['dano', power], ['vida', maxHp], ['defesa', () => B_('def')]]) { const melhor = novo => { S.gear = {}; for (let v = 0; v < 2; v++) for (const s of vaos) { let m = -1, q; for (const i of cat) if (i.slot == s.replace('2', '') && (novo || !i.ln)) { S.gear[s] = i; const x = f(); if (x > m) { m = x; q = i; } } S.gear[s] = q; } return f(); }, a = melhor(0), b = melhor(1); diz(b <= a * 1.055 + 1e-9, `${cls} raridade ${r}: ${nome} foi de ${a} para ${b}`); } }
      // comprar, fabricar, aprimorar, vestir, salvar e abrir de novo
      load(fresh('guerreiro')); Object.assign(S, { lvl: 40, gold: 1e7, base: 7, cab: 7, forj: 7 }); for (const m in MATER) S.mat[m] = 9999; const c = compraItem('guerreiro_L3elmo5'), a = fabrica('guerreiro_L4arma6'); diz(c && c.ln == 3 && a && a.ln == 4, 'não comprou ou não fabricou'); diz(!compraItem('guerreiro_L1arma1') && !fabrica('guerreiro_L1elmo1'), 'loja errada vendeu');
      equip(c); equip(a); diz(S.gear.elmo === c && S.gear.arma === a, 'não vestiu'); diz(aprimora('arma') && a.up == 1, 'não aprimorou'); const t = fichaItem(a); diz(t.includes('Linha Aríete') && !/undefined|NaN/.test(t), 'ficha sem a linha'); store(); const antes = JSON.stringify([S.gear, S.bag]); load(JSON.parse(JSON.stringify(saves[saves.length - 1]))); diz(JSON.stringify([S.gear, S.bag]) == antes && S.gear.arma.ln == 4, 'salvar e abrir mudou o item');
      // o saque traz modelos novos e originais, sempre da classe
      let nv = 0, vl = 0; for (let i = 0; i < 400; i++) { const it = makeItem(i % 7); it.ln ? nv++ : vl++; if (it.cls != 'guerreiro' || it.r != i % 7) { ruins.push('saque errado: ' + it.id); break; } } diz(nv > 200 && vl > 60, `saque desequilibrado: ${nv} novos e ${vl} originais`);
      // lojas: um botão por linha filtra a vitrine, e a lista nunca passa de uma linha por vez
      playing = true; $('menu').hidden = true; S.bag = []; shop({ n: 'Loja' }); let b = [...inv.querySelectorAll('.lin button')]; diz(b.length == 6 && inv.querySelectorAll('.cz').length == 42, 'vitrine: ' + b.length + ' botões'); b[3].click(); b = [...inv.querySelectorAll('.lin button')]; diz(b[3].classList.contains('on') && inv.querySelectorAll('.cz').length == 42 && [...inv.querySelectorAll('.cz img')].every(i => i.alt.includes('da Sentinela')), 'o filtro não mostrou a linha'); inv.querySelector('.vai').click(); diz(S.bag.length == 1 && S.bag[0].ln == 3, 'comprar pela tela');
      shop({ n: 'Forja' }); const z = inv.querySelectorAll('.cz'); diz(z.length == 56 + 35, 'ferreiro: ' + z.length); z[90].click(); inv.querySelector('.vai').click(); diz(S.bag.length == 2 && S.bag[1].id == 'guerreiro_L5arma7', 'fabricar pela tela'); inv.hidden = true;
      // conjunto completo: poucas malhas e pacote pequeno
      for (const cls of ['guerreiro', 'mago', 'berserker', 'fuzileiro']) for (let l = 1; l < 6; l++) { load(fresh(cls)); S.lvl = 40; for (const s of [...Object.keys(SL), 'anel2', 'brinco2']) S.gear[s] = ARSENAL.copia(SHOP.find(i => i.ln == l && i.r == 6 && i.slot == s.replace('2', ''))); changed(); let n = 0; hero.traverse(o => { if (o.isMesh && o.visible && o.material.visible !== false) n++; }); diz(n < 18, `${cls} ${l}: ${n} malhas`); diz(coVisual().length < 1000, 'pacote grande: ' + coVisual().length); }
      return ruins; });
    confere(!r.length, `${r.length}: ` + r.slice(0, 10).join('; '));
    // coop: cada um vê no amigo o mesmo modelo que o dono veste
    const h = await pagina(), g = await pagina(); for (const q of [h, g]) { await q.route('https://0.peerjs.com/**', x => x.fulfill({ body: 'x' })); await q.evaluate(peerLocal); await q.evaluate(() => {
      render3d = () => {}; window.vesteL = n => { for (const s of [...Object.keys(SL), 'anel2', 'brinco2']) S.gear[s] = ARSENAL.copia(SHOP.find(i => i.ln == n && i.r == 4 && i.slot == s.replace('2', ''))); S.lvl = 20; changed(); };
      window.corpo = m => { const l = []; m.traverse(o => { if (!o.isMesh || !o.visible || o.material.visible === false) return; const a = o.geometry.attributes.position; let t = 0; for (let i = 0; i < a.array.length; i++) t += Math.abs(a.array[i]); l.push(a.count + ':' + t.toFixed(0)); }); return l.sort().join(); }; }); }
    await h.evaluate(() => { coStart('h', 'mode', coData('guerreiro')); }); await h.waitForFunction(() => playing && S && S.coop, null, { timeout: 15000 }); await h.evaluate(() => vesteL(2)); await g.evaluate(() => coStart('g', 'mode', coData('mago'))); await g.waitForFunction(() => coAceito && structs.length > 0, null, { timeout: 15000 }).catch(() => { throw new Error('o convidado não entrou'); }); await g.evaluate(() => vesteL(4));
    for (const [dono, ve, quem] of [[h, g, 'do host'], [g, h, 'do convidado']]) { const c = await dono.evaluate(() => corpo(hero)); await ve.waitForFunction(c => Object.values(coFig)[0] && corpo(Object.values(coFig)[0].m) == c, c, { timeout: 10000 }).catch(async () => { throw new Error(`o modelo ${quem} ficou diferente na tela do amigo: ${c} contra ${await ve.evaluate(() => Object.values(coFig).map(f => corpo(f.m)).join())}`); }); }
  },
  // Tabela central de drop: chances pedidas, limite da Base, todo item vem do catálogo e Único nunca sai dela
  async drop({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const ruins = [], R = Math.random; let s = 7; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647; load(fresh('mago')); S.base = 7;
      const ref = [55, 25, 12, 5, 2, .8, .2], c1 = chancesDrop('comum', 1).map(v => +(v * 100).toFixed(4)); if (c1.join() != ref.join()) ruins.push('inimigos comuns: ' + c1);
      let antes = 0; for (const c of ['comum', 'nome', 'elite', 'mini', 'chefe', 'gigante']) {
        const q = chancesDrop(c, 1), N = 40000, n = Array(8).fill(0); S.wave = 1; for (let i = 0; i < N; i++) n[rolaRar(c)]++;
        q.forEach((v, r) => { if (Math.abs(n[r] / N - v) > 4 * Math.sqrt(v * (1 - v) / N) + 1e-6) ruins.push(`${c}: ${RN[r]} saiu ${(100 * n[r] / N).toFixed(2)}% e devia ${(100 * v).toFixed(2)}%`); });
        const alto = q.slice(3).reduce((a, b) => a + b); if (alto <= antes) ruins.push(c + ' não melhora a chance de raridade alta'); antes = alto; if (chancesDrop(c, 60).slice(3).reduce((a, b) => a + b) <= alto) ruins.push(c + ': a wave não conta');
        for (let b = 1; b < 8; b++) { S.base = b; const m = chancesDrop(c, 30); if (m.some((v, r) => v && r > b - 1) || Math.abs(m.reduce((a, b) => a + b) - 1) > 1e-9) ruins.push(`${c}: passou do limite da Base ${b}`); for (let i = 0; i < 300; i++) if (rolaRar(c, 30) > b - 1) { ruins.push(`${c}: item acima da Base ${b}`); break; } } S.base = 7;
      }
      const antesCo = JSON.stringify(chancesDrop('chefe', 20)); coPeers = 5; if (JSON.stringify(chancesDrop('chefe', 20)) != antesCo) ruins.push('a chance muda com o número de jogadores'); coPeers = 0;
      // cada tipo de inimigo na sua categoria, e todo item é do catálogo, com no máximo um bônus pequeno
      const cat = (k, x = {}) => catInim({ t: ENEMY[k], ...x }), d = [cat('orc'), cat('orc', { champ: 1 }), cat('orc', { champ: 1, mini: 1 }), cat('elite'), cat('c_m5_1'), cat('c_c10_1'), cat('c_s20'), cat('c_l1'), cat('c_final'), cat('c_g1')].join(); if (d != 'comum,elite,mini,elite,mini,chefe,gigante,gigante,gigante,mini') ruins.push('categorias: ' + d);
      for (const cls of ['mago', 'berserker']) { load(fresh(cls)); S.base = 7; S.wave = 40; const ids = new Map(ARSENAL.catalogo(cls).map(i => [i.id, i])); for (const k in ENEMY) for (let i = 0; i < 12; i++) { const e = { t: ENEMY[k], rota: 1 + i % 3 }, it = itemDe(e, catInim(e)), o = ids.get(it.id); if (!o || it.r == UNI || it.name != o.name || poderItem(it) - poderItem(o) > .501 || it.st === o.st) { ruins.push(`${k}: item fora do catálogo ${it.id}`); break; } } }
      // mochila cheia: o comum vira ouro, o Lendário nunca se perde
      S.bag = Array.from({ length: 60 }, () => ({})); const ouro = S.gold, it = makeItem(0); give(it); if (S.bag.length != 60 || S.gold != ouro + sell(it)) ruins.push('mochila cheia perdeu o item'); give(makeItem(4)); if (S.bag.length != 61) ruins.push('Lendário perdido com a mochila cheia');
      Math.random = R; return ruins;
    });
    confere(!r.length, r.slice(0, 12).join('; '));
  },
  // Itens Únicos: cada um só cai do seu chefe, e a passiva faz o que o texto diz, sem somar com outra igual
  async unicoschefe({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const ruins = [], R = Math.random; render3d = () => {}; load(fresh('guerreiro')); S.base = 7; const donos = {};
      for (const k in CHEFES) { const vi = new Set(); for (let i = 0; i < 400; i++) unicosDe(k).forEach(u => vi.add(u)); for (const u of vi) (donos[u] = donos[u] || []).push(k); const q = (CHEFIA[k] || {}).uni || []; if (!CHEFIA[k]) ruins.push(k + ' sem identidade de drop'); if ([...vi].sort().join() != [...q].sort().join()) ruins.push(`${k}: soltou ${[...vi]} e devia ${q}`); }
      for (const u in SINGULAR) { const D = SINGULAR[u]; if (!donos[u] || donos[u].join() != D.de) ruins.push(`${u}: cai de ${donos[u]} e devia ${D.de}`); for (const c of ['n', 's', 'de', 'nv', 'c', 'st', 'p', 'h']) if (!D[c]) ruins.push(u + ' sem ' + c); const m = Math.max(...ARSENAL.catalogo('guerreiro').filter(i => i.slot == D.s).map(poderItem)); if (poderItem(criaUnico(u)) <= m + .5) ruins.push(u + ' é mais fraco que um Mítico'); }
      if (new Set(Object.values(SINGULAR).map(d => d.n)).size != 20 || new Set(Object.values(SINGULAR).map(d => d.h)).size != 20 || new Set(Object.values(SINGULAR).map(d => d.p[1])).size != 20) ruins.push('Único com nome, história ou passiva repetida');
      // derrota de verdade: Raknar sempre entrega as Mãos do Destino, uma vez só
      S.wave = 30; running = true; queue = ['c_l1@1']; spawnT = 0; update(.033); hit(enemies.find(e => e.t.chefe), 1e12); saque({ t: ENEMY.c_l1 }); const u = S.bag.filter(i => i.uid); if (u.length != 1 || u[0].uid != 'maos' || u[0].cls != 'guerreiro' || !/Raknar/.test(origemItem(u[0]))) ruins.push('Raknar: ' + JSON.stringify(u));
      // ---- passivas, sem crítico e com itens sem atributos, para medir só o efeito ----
      const arena = (cls, l, n = 3, d = 2) => { load(fresh(cls)); S.lvl = 60; S.wave = 5; S.core = 1e9; S.base = 7; S.gear = {}; for (const it of l) S.gear[it.slot] = it; reveste(); hp = maxHp(); mana = 999; cds = cds.map(() => 0); dodge = dodgeCd = golpes = combo = 0; buffs = {}; running = true; PSV.run = true; queue = Array(n).fill('orc'); while (queue.length) spawn(); queue = ['orc']; spawnT = 99; hero.position.set(0, 0, -50); hero.rotation.y = Math.PI; enemies.forEach((e, i) => { e.hp = e.max = 1e9; e.stun = 999; e.t = { ...e.t, res: {} }; e.m.position.set((i % 5 - 1) * 1.2, 0, -50 - d - (i / 5 | 0) * 1.2); }); };
      const anda = n => { for (let i = 0; i < n; i++) { spawnT = 99; enemies.forEach(e => { e.stun = 999; }); update(.033); } }, perda = () => enemies.reduce((s, e) => s + (e.dead ? 0 : 1e9 - e.hp), 0), igual = (n, v, q, t = .03) => { if (!(Math.abs(v - q) <= t * Math.max(1, Math.abs(q)))) ruins.push(`${n}: ${(+v).toFixed(3)} e devia ${q}`); };
      const de = (cls, p) => { load(fresh(cls)); let it; if (SINGULAR[p]) it = criaUnico(p); else for (const r in PROPR) for (const g in PROPR[r]) if (PROPR[r][g] == p) it = ARSENAL.copia(ARSENAL.catalogo(cls).find(i => i.r == r && i.slot == { A: 'arma', D: 'elmo', C: 'anel' }[g])); it.st = {}; return it; };
      const golpe = () => { const a = perda(); strike(enemies[0], 1); combo = 0; return (perda() - a) / power(); }, N = () => { Math.random = () => .999; }; N();
      arena('guerreiro', [de('guerreiro', 'coroa')]); igual('Coroa, dano', golpe(), 1.12); arena('guerreiro', [de('guerreiro', 'sussurro')]); enemies[0].max = 1e10; igual('Sussurro Final', golpe(), 2); arena('guerreiro', [de('guerreiro', 'passos')]); hero.position.set(0, 0, 5); igual('Passos do Titã', golpe(), 1.1);
      arena('guerreiro', [de('guerreiro', 'heranca')]); let v = 0; for (let i = 0; i < 9; i++) v += golpe(); igual('Herança em 9 golpes', v, 9.8); arena('guerreiro', [de('guerreiro', 'maos')]); v = 0; for (let i = 0; i < 5; i++) v += golpe(); igual('Mãos do Destino em 5 golpes', v, 6.5); arena('guerreiro', [de('guerreiro', 'pulso')]); v = []; for (let i = 0; i < 6; i++) v.push(golpe()); if (!(v[5] >= 2.1 && v[4] < 1.1)) ruins.push('Pulso do Dragão: ' + v);
      arena('guerreiro', [de('guerreiro', 'lua')]); igual('Sussurro da Lua, 1º', golpe(), 3); igual('Sussurro da Lua, 2º', golpe(), 1); arena('guerreiro', [de('guerreiro', 'serpente')]); golpe(); v = perda(); anda(122); igual('Serpente Primordial', (perda() - v) / power(), .6, .1); arena('guerreiro', [de('guerreiro', 'primeiro')]); COMBATE.daEscudo(1e9, 9); igual('Anel do Primeiro Sol', golpe(), 1.15);
      for (const [p, q] of [['furia', 3.4], ['clarao', 3.2]]) { const it = de('guerreiro', p); arena('guerreiro', [it]); Math.random = () => .01; igual(p, golpe(), q); N(); } { const it = de('guerreiro', 'eco_r'); arena('guerreiro', [it]); const sorteia = [.999, .01]; let i = 0; Math.random = () => sorteia[Math.min(i++, 1)]; v = golpe(); N(); if (!(v > 1.3)) ruins.push('Eco Rúnico: ' + v); }
      arena('guerreiro', [de('guerreiro', 'laco')]); for (let i = 0; i < 7; i++) { const m = figure(0xffffff, 1); scene.add(m); m.position.copy(hero.position); allies.push({ m, t: 999, cd: 999, p: 0, fixed: 1 }); } anda(20); v = enemies[0]; v.m.position.set(0, 0, -52); igual('Laço do Mundo', golpe(), 1.2);
      arena('guerreiro', [de('guerreiro', 'fim')], 14); for (let i = 0; i < 10; i++) { const e = enemies.find(e => !e.dead); e.hp = 1; hit(e, 9); } igual('Fim da Vigília, onda', perda() / power() / enemies.filter(e => !e.dead).length, 2.5); arena('guerreiro', [de('guerreiro', 'impeto')], 8); for (let i = 0; i < 6; i++) { const e = enemies.find(e => !e.dead); e.hp = 1; hit(e, 9); } igual('Ímpeto', PSV.imp, 5);
      const toma = (p, d, prep) => { const it = de('guerreiro', p); const f = [[], [it]].map(l => { arena('guerreiro', l); if (prep) prep(); const h = hp; hurtHero(d); return h - hp; }); return f[1] / f[0]; };
      igual('Pele Rúnica', toma('pele', 100), .97); igual('Último Fôlego', toma('folego', 20, () => { hp = maxHp() * .25; }), .85); igual('Coroa, defesa', toma('coroa', 50), .88); igual('Coração da Muralha', toma('coracao', 50, () => hero.position.set(0, 0, 5)), .8); igual('Escudo Divino', toma('divino', 200), 0);
      arena('guerreiro', [de('guerreiro', 'colosso')]); v = hp; hurtHero(maxHp() * .95); igual('Cintura do Colosso', (v - hp) / maxHp(), .25); arena('guerreiro', [de('guerreiro', 'fenix')]); hurtHero(1e9); igual('Lágrima da Fênix', hp / maxHp(), .5); hurtHero(1e9); if (hp > 0) ruins.push('Lágrima da Fênix voltou duas vezes na mesma wave');
      arena('guerreiro', [de('guerreiro', 'juramento')]); hurtHero(5); igual('Juramento', perda() / power(), 1.2); arena('guerreiro', [de('guerreiro', 'portao')]); anda(30); igual('Portão Eterno', COMBATE.escudo / maxHp(), .12); arena('guerreiro', [de('guerreiro', 'sangue')]); hp = maxHp() * .2; anda(125); v = hp; anda(61); igual('Sangue dos Antigos', (hp - v) / maxHp(), .04, .01);
      arena('guerreiro', [de('guerreiro', 'aladas')]); sta = 100; roll(); igual('Aladas da Aurora, recarga', dodgeCd, .9); igual('Aladas da Aurora, clarão', perda() / power(), 2.4); arena('mago', []); v = cost(3); arena('mago', [de('mago', 'aro')]); igual('Aro da Eternidade', cost(3) / v, .75); arena('guerreiro', [de('guerreiro', 'bencao')]); igual('Bênção Divina', forcaEl('fire'), 1.12);
      const hab = (p, n) => { const it = p && de('mago', p); arena('mago', it ? [it] : [], 1, 4); let a = 0, d; for (let k = 0; k < n; k++) { a = perda(); mana = 999; cds = cds.map(() => 0); cast(0); anda(70); d = (perda() - a) / power(); } return d; }; v = hab('', 1); igual('Concentração', hab('foco', 1) / v, 1.08); igual('Tomo, 6ª habilidade', hab('tomo', 6) / v, 1.2); igual('Eco das Estrelas', hab('ecos', 1) - v, 1.5);
      { const f = [[], [de('mago', 'canal')]].map(l => { arena('mago', l); mana = 0; anda(61); return mana; }); igual('Canal Rúnico', f[1] - f[0], 1.6, .05); } { arena('mago', [de('mago', 'algema')], 3, 4); cds = cds.map(() => 5); const e = enemies[0]; e.hp = 1; hit(e, 99); igual('Algema do Tempo', 5 - cds[0], .5); }
      // duas peças com a mesma propriedade valem uma
      { const a = de('guerreiro', 'foco'), b = { ...a, slot: 'brinco' }; arena('guerreiro', [a, b]); if (ATV.size != 1) ruins.push('propriedade repetida somou'); }
      Math.random = R; return ruins;
    });
    confere(!r.length, r.slice(0, 12).join('; '));
  },
  // Coop: cada jogador rola o próprio saque uma vez por morte, mesmo com aviso repetido, lista cortada ou reconexão
  async dropcoop({ pagina }) {
    const h = await pagina(), g = await pagina(), espera = (p, f, a, t) => p.waitForFunction(f, a, { timeout: 20000 }).catch(() => { throw new Error(t); }), dorme = ms => h.evaluate(ms => new Promise(ok => setTimeout(ok, ms)), ms);
    for (const p of [h, g]) { await p.route('https://0.peerjs.com/**', r => r.fulfill({ body: 'x' })); await p.evaluate(peerLocal); await p.evaluate(() => { render3d = () => {}; DROP.elite.item = 1; towersAI = () => {}; }); }
    await h.evaluate(() => coStart('h', 'saque', coData('guerreiro'))); await espera(h, () => playing && S.coop, null, 'a sala não abriu'); const entra = () => g.evaluate(() => coStart('g', 'saque', coData('mago'))); await entra(); await espera(g, () => coAceito && structs.length > 0, null, 'o convidado não entrou');
    const surge = n => h.evaluate(n => { S.core = 1e9; S.base = 7; running = true; queue = Array(n).fill('elite'); while (queue.length) spawn(); queue = ['orc']; spawnT = 1e9; enemies.forEach(e => { e.stun = 1e9; e.cd = 1e9; }); }, n), mochila = p => p.evaluate(() => S.bag.length);
    await surge(6); await espera(g, () => enemies.length == 6, null, 'os inimigos não chegaram'); const g0 = await mochila(g), h0 = await mochila(h);
    await h.evaluate(() => { for (const e of enemies.slice(0, 4)) hit(e, 1e9); }); await espera(g, n => S.bag.length == n + 4, g0, 'o convidado não recebeu um item por morte');
    await dorme(1500); confere(await mochila(g) == g0 + 4 && await mochila(h) == h0 + 4, 'o aviso repetido duplicou o saque'); confere(await g.evaluate(() => S.bag.every(i => i.cls == 'mago')) && await h.evaluate(() => S.bag.every(i => i.cls == 'guerreiro')), 'item de outra classe');
    // a lista de inimigos some do pacote por um instante (é o que acontece quando ele fica grande demais)
    await g.evaluate(() => { const a = coApply; window.corta = 1; coApply = m => a(window.corta ? { ...m, e: '' } : m); }); await espera(g, () => !enemies.length, null, 'a lista não foi cortada'); await g.evaluate(() => { corta = 0; }); await espera(g, () => enemies.length == 2, null, 'os inimigos não voltaram'); confere(await mochila(g) == g0 + 4, 'inimigo que só sumiu da lista deu item');
    // cai e volta: as mortes de antes não pagam de novo, as de depois pagam
    await h.evaluate(() => hit(enemies.find(e => !e.dead), 1e9)); await espera(g, n => S.bag.length == n + 5, g0, 'a quinta morte não chegou'); await g.evaluate(() => { store(); window.volta = JSON.parse(JSON.stringify(S)); menu(); }); await g.evaluate(() => coStart('g', 'saque', window.volta)); await espera(g, () => coAceito && enemies.length == 1, null, 'o convidado não voltou'); await dorme(700); confere(await mochila(g) == g0 + 5, 'a reconexão duplicou o saque');
    await h.evaluate(() => hit(enemies.find(e => !e.dead), 1e9)); await espera(g, n => S.bag.length == n + 6, g0, 'depois de voltar, o saque parou');
  },
  // Host e convidado em duas páginas: entrada, classe única, vila e inimigos sincronizados, dano do convidado
  // Comerciante: todo material serve para alguma receita, e a compra respeita a Base, o Comerciante e o Ouro
  async materiais({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const ruins = [], diz = (ok, t) => ok || ruins.push(t), ms = Object.keys(MATER);
      diz(new Set(ms.map(matIcon)).size == ms.length, 'ícone repetido'); for (const c in CATM) diz(ms.some(m => MATER[m][3] == c), 'categoria vazia: ' + c);
      for (const cls in CLASSES) { load(fresh(cls)); for (const m of ms) { const [n, rar, pr, c, d] = MATER[m]; if (!(n && d && pr > 0 && CATM[c] && rar >= 0 && rar < 7)) ruins.push('ficha incompleta: ' + m); if (!usosDe(m).length) ruins.push(`${cls}: ${m} não serve para nada`); } }
      const compra = (base, cab) => { S.base = base; S.cab = cab; return Math.max(...ms.filter(m => { S.gold = 1e6; return compraMat(m, 1); }).map(m => MATER[m][1])); }; load(fresh('guerreiro'));
      diz(compra(5, 7) == 4, 'Base 5 com Comerciante 7 passou do Lendário'); diz(compra(7, 3) == 2, 'Comerciante 3 vendeu acima do Raro'); diz(compra(1, 1) == 0, 'no começo só há Comum'); diz(compra(7, 7) == 6, 'no nível 7 falta material Mítico');
      S.gold = 100; S.mat.ferro = 3; diz(compraMat('ferro', 5) && S.gold == 50 && S.mat.ferro == 8, 'conta da compra'); for (const n of [0, -5, 1.5, NaN, '2', 6]) diz(!compraMat('ferro', n), 'comprou ' + n); diz(!compraMat('inexistente', 1) && S.gold == 50 && S.mat.ferro == 8, 'a compra recusada mexeu em algo');
      // o que cai respeita a Base, e os chefes rendem o que rendiam
      const cai = (base, cat, nome) => { S.base = base; for (const m of ms) S.mat[m] = 0; const e = { t: ENEMY[nome], rota: 'N' }; let g = {}; for (let i = 0; i < 400; i++) { const x = saqueMat(e, cat); for (const m in x) g[m] = (g[m] || 0) + x[m]; } return g; };
      for (const cat in DROPM) for (const b of [1, 2, 4, 7]) { const g = cai(b, cat, 'orc'); diz(Object.keys(g).length && Object.keys(g).every(m => MATER[m][1] < b), `${cat}: com a Base ${b} caiu material acima do limite`); diz(ms.every(m => S.mat[m] == (g[m] || 0)), cat + ': o que caiu não foi para o bolso'); }
      const g = cai(7, 'chefe', 'chefe'); diz(g.essencia / 400 >= 9 && g.pedra / 400 >= 4, 'chefe rende menos que antes'); const u = cai(7, 'gigante', 'orc'); diz(u.ancestral && u.centelha, 'nenhum gigante dá material raro');
      const velho = fresh('mago'); velho.mat = { ferro: 7, essencia: 2, pedra: 1 }; load(velho); diz(ms.every(m => Number.isFinite(S.mat[m])) && S.mat.ferro == 7, 'jogo antigo sem os materiais novos'); return ruins; });
    confere(!r.length, r.slice(0, 8).join('; '));
  },

  // Ferreiro: receitas de todas as classes, cada requisito bloqueia sozinho, desconto único, só o equipado sobe e só até +10
  async ferreiro({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      const ruins = [], diz = (ok, t) => ok || ruins.push(t), rico = () => { S.gold = 1e6; for (const m in MATER) S.mat[m] = 999; S.base = S.cab = S.forj = 7; S.bag = []; S.lvl = 50; }, foto = () => JSON.stringify([S.gold, S.mat, S.bag.length, S.gear]);
      for (const cls in CLASSES) { load(fresh(cls)); const l = SHOP.filter(i => i.slot == 'arma' || i.slot == 'secundaria'); diz(l.length == 182, cls + ': receitas'); let ant = 0; for (const it of l) { const rc = receita(it), v = valorM(Object.entries(rc)) + maoDeObra(it); if (!Object.entries(rc).every(([m, q]) => MATER[m] && q > 0 && Number.isInteger(q) && MATER[m][1] <= it.r)) ruins.push(it.id + ': receita pede o que a loja do mesmo nível não vende'); if (it.r && !rc[FRAG[it.el ?? it.fr]]) ruins.push(it.id + ': sem o fragmento do elemento'); if (it.slot == 'arma' && it.el == 0) { if (v <= ant) ruins.push(it.id + ': mais barata que a anterior'); ant = v; } } }
      load(fresh('arqueiro')); const it = SHOP.find(i => i.slot == 'arma' && i.r == 3), rc = receita(it);
      rico(); let n = fabrica(it.id); diz(n && n.id == it.id && n.og == 'f' && S.gold == 1e6 - maoDeObra(it) && Object.entries(rc).every(([m, q]) => S.mat[m] == 999 - q) && Object.keys(MATER).every(m => rc[m] || S.mat[m] == 999), 'fabricar não cobrou o certo');
      const nega = (nome, f) => { rico(); f(); const a = foto(); diz(!fabrica(it.id) && a == foto(), 'fabricou ' + nome); };
      nega('sem a Base', () => S.base = 3); nega('sem o Comerciante', () => S.cab = 3); nega('sem o Ferreiro', () => S.forj = 3); nega('sem Ouro', () => S.gold = maoDeObra(it) - 1); nega('sem um material', () => S.mat.adamante = rc.adamante - 1); nega('com a mochila cheia', () => { S.bag = Array(60).fill(it); });
      rico(); S.lvl = 1; S.gear = {}; n = fabrica(it.id); diz(n && !S.gear.arma && S.bag.length == 1, 'nível baixo fabrica e guarda, sem vestir'); rico(); S.gear = {}; fabrica(it.id); diz(S.gear.arma && !S.bag.length, 'espaço vazio deveria vestir'); const a = foto(); diz(!fabrica(SHOP.find(i => i.slot == 'elmo').id) && !fabrica('u_' + Object.keys(SINGULAR)[0]) && !fabrica('x') && a == foto(), 'fabricou o que não é arma');
      diz(compraItem(SHOP.find(i => i.slot == 'elmo' && i.r == 2).id) && !compraItem(it.id), 'o Shopping vende vestimenta, não arma');
      // material exato: o segundo toque não passa
      rico(); S.gold = maoDeObra(it) * 2; for (const m in MATER) S.mat[m] = rc[m] || 0; diz(fabrica(it.id) && !fabrica(it.id) && Object.values(S.mat).every(q => q == 0) && S.gold == maoDeObra(it), 'cobrança dobrada ou negativa');
      // aprimorar
      for (const r of [0, 1, 2, 3, 4, 5, 6, 7]) for (let k = 1; k < 11; k++) { const c = custoUp(r, k); if (!(c.ouro > 0 && Object.entries(c.rc).every(([m, q]) => MATER[m] && q > 0 && Number.isInteger(q)))) ruins.push('custo do +' + k); }
      rico(); S.gear = {}; const e = ARSENAL.copia(it); S.bag = [e]; diz(!aprimora('arma') && !e.up, 'aprimorou item da mochila'); equip(e); const antes = power(), c = pedeUp(e); S.cab = 1; diz(aprimora('arma') && e.up == 1 && S.gold == 1e6 - c.ouro && Object.entries(c.rc).every(([m, q]) => S.mat[m] == 999 - q) && power() > antes, 'aprimorar não cobrou o certo, não subiu o dano ou exigiu o Comerciante');
      for (const [nome, f] of [['sem a Base', () => S.base = 3], ['sem o Ferreiro', () => S.forj = 3], ['sem Ouro', () => S.gold = 0], ['sem material', () => S.mat.polimento = 0]]) { rico(); f(); const a = foto(); diz(!aprimora('arma') && a == foto(), 'aprimorou ' + nome); }
      rico(); while (aprimora('arma')); diz(e.up == 10, 'o limite deveria ser +10 e parou em +' + e.up); const u = criaUnico(Object.keys(SINGULAR)[0]); u.nv = 1; S.gear[u.slot] = u; rico(); S.base = 6; diz(!aprimora(u.slot), 'Único subiu com a Base 6'); S.base = 7; diz(aprimora(u.slot), 'Único não sobe com a Base 7');
      const caro = custoUp(3, 5).ouro; S.forj = 1; diz(custoUp(3, 5).ouro > caro, 'o Ferreiro não dá desconto');
      // arma sorteada
      rico(); S.base = 2; for (let i = 0; i < 40; i++) fabricaSorte(); diz(S.bag.length == 40 && S.bag.every(i => grupoDe(i.slot) == 'A' && i.r < 2) && S.gold == 1e6 - 4000 && S.mat.essencia == 599, 'arma sorteada');
      // lista de compras
      rico(); S.cab = 4; for (const m in MATER) S.mat[m] = 0; S.rcm = 'a|' + it.id; const custo = listaCompra().custo; diz(custo == valorM(Object.entries(rc)) && compraLista() && S.gold == 1e6 - custo && fabrica(it.id), 'lista de compras'); diz(!listaCompra() || !compraLista() || listaCompra().falta.length == 0, 'a lista comprou a mais'); return ruins; });
    confere(!r.length, r.slice(0, 8).join('; '));
    // toque de verdade nas telas: dois toques rápidos no botão fabricam uma arma só quando o material dá para uma
    const t = await p.evaluate(() => { load(fresh('mago')); playing = true; $('menu').hidden = true; S.gold = 1e5; S.base = S.cab = S.forj = 3; const it = SHOP.find(i => i.slot == 'arma' && i.r == 2), rc = receita(it); for (const m in MATER) S.mat[m] = rc[m] || 0; S.gear = {}; S.bag = []; S.lvl = 20; ljSel['Armas principais'] = it.id; ljAba.Forja = 0; shop(SHOPS[0]);
      const b = [...document.querySelectorAll('#inv .vai')][0], txt = $('inv').innerText; b.click(); b.click(); const n = S.bag.length + Object.keys(S.gear).length, telas = []; for (const h of SHOPS) { ljAba[h.n] = 0; shop(h); const k = [...$('inv').querySelectorAll('button')].filter(b => !/Fechar/.test(b.innerText)).length; for (let i = 0; i < 5; i++) { ljAba[h.n] = i; try { shop(h); } catch (e) { if (h.n == 'Forja' || i < (h.n == 'Loja' ? 3 : 2)) telas.push(h.n + i + ': ' + e.message); } } telas.push(k); ljAba[h.n] = 0; } return { n, telas, faltam: ['ID ', 'Dano base', 'Materiais', 'Requisitos', 'para usar: nível'].filter(x => !txt.includes(x)) }; });
    confere(t.n == 1, 'dois toques fabricaram ' + t.n); confere(!t.faltam.length, 'a ficha da receita não mostra: ' + t.faltam); confere(t.telas.every(x => typeof x == 'number' && x > 1), 'tela da loja quebrou: ' + t.telas);
  },

  // Coop: as lojas do convidado obedecem às estruturas do host, mas o Ouro, os materiais e os itens são dele
  async lojascoop({ pagina }) {
    const h = await pagina(), g = await pagina(), espera = (p, f, a, t) => p.waitForFunction(f, a, { timeout: 20000 }).catch(() => { throw new Error(t); });
    for (const p of [h, g]) { await p.route('https://0.peerjs.com/**', r => r.fulfill({ body: 'x' })); await p.evaluate(peerLocal); await p.evaluate(() => { render3d = () => {}; }); }
    await h.evaluate(() => coStart('h', 'lojas', coData('guerreiro'))); await espera(h, () => playing && S.coop, null, 'a sala não abriu'); await g.evaluate(() => coStart('g', 'lojas', coData('mago'))); await espera(g, () => coAceito && structs.length > 0, null, 'o convidado não entrou');
    await h.evaluate(() => { S.base = 4; S.cab = 4; S.forj = 3; S.gold = 777; S.mat.ferro = 5; }); await espera(g, () => S.base == 4 && S.cab == 4 && S.forj == 3, null, 'as estruturas do host não chegaram');
    const r = await g.evaluate(() => { S.gold = 1e5; for (const m in MATER) S.mat[m] = 99; S.lvl = 40; const a = r => SHOP.find(i => i.slot == 'arma' && i.r == r), n = [compraMat('adamante', 1), compraMat('estelar', 1), !!fabrica(a(2).id), !!fabrica(a(3).id)]; return { n, ouro: S.gold, itens: S.bag.length + Object.keys(S.gear).length }; });
    confere(JSON.stringify(r.n) == '[true,false,true,false]', 'limites do convidado: ' + r.n); await new Promise(ok => setTimeout(ok, 1200)); const d = await h.evaluate(() => [S.gold, S.mat.ferro, S.mat.adamante]), e = await g.evaluate(() => [S.gold, S.mat.adamante]);
    confere(d[0] == 777 && d[1] == 5 && !d[2], 'a compra do convidado mexeu no host: ' + d); confere(e[0] == r.ouro && e[1] == 100, 'o host mexeu no convidado: ' + e);
  },

  // Runas elementais: o dano soma ao da arma, cada elemento tem efeito e resistência próprios, nada prende o inimigo para sempre, e evoluir cobra certo
  async runas({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      render3d = () => {}; const ruins = [], diz = (ok, t) => ok || ruins.push(t), acaso = Math.random;
      load(fresh('guerreiro')); playing = true; $('menu').hidden = true; S.lvl = 30; S.wave = 20; S.base = S.cab = S.forj = 7; towersAI = () => {}; const cat = s => { const it = ARSENAL.copia(SHOP.find(i => i.slot == s && i.r == 3 && i.el == 5)); it.st = { fis: .3 }; return it; }; S.gear = { arma: cat('arma'), secundaria: cat('secundaria') }; changed();
      const limpa = () => { for (const e of enemies) scene.remove(e.m); enemies.length = 0; queue = []; }, alvo = (k, x = 1.5, z = 0) => { queue = [k]; spawn(); const e = enemies[enemies.length - 1]; e.m.position.set(hero.position.x + x, 0, hero.position.z + z); e.hp = e.max = 1e9; e.cd = 1e9; e.esc = 0; return e; }, poe = (re, rn) => { S.rn = rn; S.re = re; runT = -1; recR_ = {}; };
      const golpe = (k, re, rn) => { limpa(); poe(re, rn); const e = alvo(k); Math.random = () => .999; const h = e.hp; strike(e, 1, '', '#fff'); Math.random = acaso; return [h - e.hp, e]; };
      const fisico = golpe('goblin', {}, {})[0], neutro = resDe(ENEMY.goblin), eraRes = { ...neutro }; for (const k in neutro) neutro[k] = 1;
      for (const el in ELR) for (const n of [1, 2, 3, 4, 5]) { const q = golpe('goblin', { arma: el }, { [el]: n })[0] / fisico - 1, quer = RPCT[n] * (1 + bonusTal(el)) * (el == 'terra' ? 1.05 + .02 * n : 1); diz(Math.abs(q - quer) < .002, `${el} ${n}: somou ${(q * 100).toFixed(1)}% e deveria somar ${(quer * 100).toFixed(1)}%`); }
      const duas = golpe('goblin', { arma: 'fogo', secundaria: 'gelo' }, { fogo: 5, gelo: 5 })[0] / fisico - 1; diz(duas > .4 && duas < .5, 'duas runas somaram ' + duas); const guarda = S.gear.secundaria; delete S.gear.secundaria; const so = golpe('goblin', { secundaria: 'gelo' }, { gelo: 5 })[0]; diz(Math.abs(so - golpe('goblin', {}, {})[0]) < 1, 'runa em espaço sem arma funcionou'); S.gear.secundaria = guarda; Object.assign(neutro, eraRes);
      // resistência própria
      const q = (k, el) => golpe(k, { arma: el }, { [el]: 5 })[0]; diz(q('demonio', 'fogo') < q('orc', 'fogo') && q('demonio', 'luz') > q('orc', 'luz') && q('esqueleto', 'veneno') < q('orc', 'veneno') && q('esqueleto', 'luz') > q('orc', 'luz') && q('draconete', 'gelo') > q('lobo', 'gelo'), 'resistências');
      for (const k in ENEMY) for (const el in ELR) { const v = resEl({ t: ENEMY[k] }, el); if (!(v >= .2 && v <= 1.8)) ruins.push(`resistência de ${k} a ${el}: ${v}`); }
      // efeito de cada elemento
      let e = golpe('orc', { arma: 'fogo' }, { fogo: 5 })[1]; diz(e.burn > 3, 'fogo não queima'); e = golpe('orc', { arma: 'gelo' }, { gelo: 5 })[1]; diz(e.slow > 2, 'gelo não deixa lento'); e = golpe('orc', { arma: 'veneno' }, { veneno: 5 })[1]; diz(e.veneno.t > 0 && e.fraco > 0, 'veneno'); let h = e.hp; for (let i = 0; i < 20; i++) update(.05); diz(h - e.hp > e.veneno.d * .8, 'o veneno não fere com o tempo');
      e = golpe('orc', { arma: 'terra' }, { terra: 5 })[1]; h = e.hp; hit(e, 1000); diz(Math.abs(h - e.hp - 1150) < 1, 'defesa rachada: ' + (h - e.hp)); e = golpe('orc', {}, {})[1]; const forte = danoDe(e); e = golpe('orc', { arma: 'trevas' }, { trevas: 5 })[1]; diz(Math.abs(danoDe(e) / forte - .77) < .01, 'trevas não enfraquece'); for (let i = 0; i < 110; i++) update(.05); diz(danoDe(e) == forte, 'a fraqueza não passa');
      e = golpe('espectro', { arma: 'luz' }, { luz: 5 })[1]; diz(e.stun > 0, 'luz não para o espectro'); diz(!(golpe('orc', { arma: 'luz' }, { luz: 5 })[1].stun > 0), 'luz parou um orc');
      // nada de controle infinito: 20 s de golpes seguidos, e chefe nunca para
      for (const [k, quer] of [['orc', .4], ['c_m5_1', 0]]) for (const el of ['raio', 'gelo', 'luz']) { limpa(); poe({ arma: el, secundaria: 'gelo' == el ? 'raio' : 'gelo' }, { raio: 5, gelo: 5, luz: 5 }); const e = alvo(k); let par = 0; hero.position.set(0, 0, -8); e.m.position.set(1.5, 0, -8); for (let i = 0; i < 400; i++) { S.core = 1e9; hp = maxHp(); e.cd = 9; if (i % 5 == 0) strike(e, 1, '', '#fff'); if (e.stun > 0) par++; update(.05); } diz(par / 400 <= quer, `${k} ficou parado ${(par / 4).toFixed(0)}% do tempo com ${el}`); if (k == 'orc' && el != 'luz') diz(par > 0, el + ' nunca parou o orc'); }
      // do nível 3 em diante: explosão, contágio, energia, salto e tremor
      const em = (re, rn, f) => { limpa(); poe(re, rn); const a = alvo('orc', 1.2), b = alvo('orc', 2.4); runas(); const hb = b.hp; f(a, b); return [a, b, hb]; };
      let x = em({ arma: 'fogo' }, { fogo: 3 }, a => { a.burn = 2; hit(a, 1e12); }); diz(x[1].hp < x[2], 'quem cai queimando não explode'); x = em({ arma: 'fogo' }, { fogo: 2 }, a => { a.burn = 2; hit(a, 1e12); }); diz(x[1].hp == x[2], 'explodiu antes do nível 3');
      x = em({ arma: 'veneno' }, { veneno: 3 }, a => { a.veneno = { t: 2, d: 50 }; hit(a, 1e12); }); diz(x[1].veneno && x[1].veneno.t > 0, 'o veneno não passou adiante'); mana = 10; em({ arma: 'trevas' }, { trevas: 3 }, a => { a.fraco = 2; a.fracoK = .1; hit(a, 1e12); }); diz(mana >= 13, 'trevas não devolveu energia'); x = em({ arma: 'raio' }, { raio: 5 }, a => strike(a, 1, '', '#fff')); diz(x[1].hp < x[2], 'o raio não saltou');
      x = em({ arma: 'terra' }, { terra: 5 }, a => { for (let i = 0; i < 6; i++) { RT += .35; strike(a, 1, '', '#fff'); } }); diz(x[1].hp < x[2], 'o chão não tremeu');
      // habilidade do mesmo elemento rende mais
      const hab = (elv) => { limpa(); poe({ arma: 'fogo' }, { fogo: 5 }); const e = alvo('orc'); Math.random = () => .999; golpeHab = true; golpeEl = elv; const h = e.hp; strike(e, 1, '', '#fff'); golpeHab = false; Math.random = acaso; return h - e.hp; }; diz(hab('fogo') > hab('gelo') * 1.05, 'a habilidade de fogo não ressoa');
      // fabricar e evoluir
      limpa(); const zera = () => { S.rn = {}; S.re = { arma: '', secundaria: '' }; S.gold = 1e6; for (const m in MATER) S.mat[m] = 999; S.base = S.cab = S.forj = 7; }; zera();
      for (let n = 1; n < 6; n++) { const rc = receitaRn('luz', n), o0 = S.gold, m0 = { ...S.mat }; diz(Object.keys(rc).every(m => MATER[m] && MATER[m][1] <= n), 'nível ' + n + ' pede material de raridade acima'); S.base = n; diz(!forjaRuna('luz'), 'evoluiu sem a Base'); S.base = 7; S.forj = n; diz(!forjaRuna('luz'), 'evoluiu sem o Ferreiro'); S.forj = 7; S.cab = 1; diz(n > 1 || !forjaRuna('luz'), 'fabricou sem o Comerciante'); if (n < 2) S.cab = 7; diz(forjaRuna('luz') == n && S.gold == o0 - ROURO[n] && Object.entries(rc).every(([m, q]) => S.mat[m] == m0[m] - q), 'custo do nível ' + n); } const fim = JSON.stringify([S.gold, S.mat]); diz(!forjaRuna('luz') && S.rn.luz == 5 && fim == JSON.stringify([S.gold, S.mat]), 'passou do nível 5'); diz(!forjaRuna('vento') && !forjaRuna('x'), 'elemento que não existe');
      diz(S.re.arma == 'luz' && hero.userData.rnfx.length, 'a primeira runa não entrou na arma'); S.gold = 149; S.cab = 7; diz(!forjaRuna('fogo') && S.gold == 149, 'fabricou sem Ouro'); S.gold = 1e5; forjaRuna('fogo'); diz(S.re.secundaria == 'fogo', 'a segunda não foi para a secundária'); encaixa('arma', 'fogo'); diz(S.re.arma == 'fogo' && S.re.secundaria == 'luz', 'troca de espaço'); encaixa('arma', ''); encaixa('secundaria', ''); diz(!hero.userData.rnfx.length && !encaixa('arma', 'gelo'), 'tirar a runa da arma'); diz(Object.keys(MATER).every(m => usosDe(m).length), 'material sem uso');
      const s = JSON.parse(JSON.stringify(S)); s.rn = { fogo: 99, x: 3, gelo: 'a', luz: 2 }; s.re = { arma: 'x', secundaria: 'luz', elmo: 'luz' }; load(s); diz(JSON.stringify(S.rn) == '{"fogo":5,"luz":2}' && JSON.stringify(S.re) == '{"arma":"","secundaria":"luz"}', 'save estranho: ' + JSON.stringify([S.rn, S.re])); load(fresh('mago')); diz(JSON.stringify(S.rn) == '{}', 'jogo novo com runa'); return ruins; });
    confere(!r.length, r.slice(0, 8).join('; '));
  },

  // Coop: a runa aparece na arma do amigo, os efeitos do convidado chegam ao host e os do host protegem o convidado
  async runascoop({ pagina }) {
    const h = await pagina(), g = await pagina(), espera = (p, f, a, t) => p.waitForFunction(f, a, { timeout: 20000 }).catch(() => { throw new Error(t); });
    for (const p of [h, g]) { await p.route('https://0.peerjs.com/**', r => r.fulfill({ body: 'x' })); await p.evaluate(peerLocal); await p.evaluate(() => { render3d = () => {}; towersAI = () => {}; window.arma = (cls, el) => { S.gear = { arma: ARSENAL.copia(SHOP.find(i => i.slot == 'arma' && i.r == 2)) }; S.rn = { [el]: 5 }; S.re = { arma: el, secundaria: '' }; changed(); }; }); }
    await h.evaluate(() => coStart('h', 'runas', coData('guerreiro'))); await espera(h, () => playing && S.coop, null, 'a sala não abriu'); await g.evaluate(() => coStart('g', 'runas', coData('mago'))); await espera(g, () => coAceito && structs.length > 0, null, 'o convidado não entrou');
    await h.evaluate(() => arma('guerreiro', 'trevas')); await g.evaluate(() => arma('mago', 'terra'));
    await espera(h, () => Object.values(coFig).some(f => f.m.userData.rnfx && f.m.userData.rnfx.length && f.m.userData.rnCor == ELCOR.terra), null, 'o host não vê a runa na arma do convidado'); await espera(g, () => Object.values(coFig).some(f => f.m.userData.rnCor == ELCOR.trevas), null, 'o convidado não vê a runa na arma do host');
    await h.evaluate(() => { S.core = 1e9; running = true; queue = ['orc', 'orc']; while (queue.length) spawn(); queue = ['orc']; spawnT = 1e9; enemies.forEach((e, i) => { e.stun = 1e9; e.cd = 1e9; e.hp = e.max = 1e7; e.m.position.set(i * 3, 0, -20); }); }); await espera(g, () => enemies.length == 2, null, 'os inimigos não chegaram');
    const id = await g.evaluate(() => { const e = enemies[0]; window.t0 = setInterval(() => strike(e, 1, '', '#fff'), 300); return e.id; }); await espera(h, id => { const e = enemies.find(e => e.id == id); return e.queb > 0 && Math.abs(e.quebK - .15) < .011 && e.hp < e.max; }, id, 'a defesa rachada do convidado não chegou ao host'); await g.evaluate(() => clearInterval(t0));
    const id2 = await h.evaluate(() => { const e = enemies[1]; window.t0 = setInterval(() => strike(e, 1, '', '#fff'), 300); return e.id; }); await espera(g, id => { const e = enemies.find(e => e.id == id); return e.sf & 32 && Math.abs(e.fracoH - .23) < .011 && Math.abs(fraqueza(e) - .77) < .02; }, id2, 'a fraqueza aplicada pelo host não protege o convidado');
    await h.evaluate(() => clearInterval(t0)); await espera(g, id => { const e = enemies.find(e => e.id == id); return !(e.sf & 32) && !e.fracoH; }, id2, 'o sinal da fraqueza não sumiu'); confere(await h.evaluate(() => !S.rn.terra) && await g.evaluate(() => !S.rn.trevas), 'a runa de um passou para o outro');
  },

  // Cada item muda o corpo do seu jeito, o novo substitui o antigo sem deixar sobra e as peças ficam unidas
  async aparencia({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      render3d = () => {}; const ruins = [], diz = (ok, t) => ok || ruins.push(t);
      const cara = () => { const m = heroiSolto(), l = []; m.updateMatrixWorld(true); m.traverse(o => { if (o.isMesh && o.visible) l.push(o.geometry.uuid.slice(0, 6) + o.matrixWorld.elements.map(v => v.toFixed(2)).join() + (o.material.color ? o.material.color.getHex() : '')); }); return l.sort().join('|'); };
      for (const cls of ['guerreiro', 'mago', 'assassino', 'berserker', 'fuzileiro', 'monge']) { load(fresh(cls)); S.lvl = 40; const cat = ARSENAL.catalogo(cls).filter(i => !i.ln), nu = cara(), vistos = new Map(); // as linhas de modelos têm teste próprio
        for (const it of cat) { S.gear = { [it.slot]: ARSENAL.copia(it) }; const c = cara(); if (c == nu) ruins.push(`${cls}: ${it.name} não aparece`); else if (c != nu && vistos.has(c)) ruins.push(`${cls}: ${it.name} igual a ${vistos.get(c)}`); vistos.set(c, it.name); }
        for (const u in SINGULAR) { const it = criaUnico(u); S.gear = { [it.slot]: it }; const c = cara(); if (vistos.has(c) || c == nu) ruins.push(`${cls}: ${it.name} sem aparência própria`); vistos.set(c, it.name); } }
      // trocar muitas vezes dá o mesmo corpo que vestir direto
      load(fresh('guerreiro')); S.lvl = 40; const cat = ARSENAL.catalogo('guerreiro'), veste = r => { for (const s of [...Object.keys(SL), 'anel2', 'brinco2']) { const it = cat.find(i => i.slot == s.replace('2', '') && i.r == r); if (it) S.gear[s] = ARSENAL.copia(it); } }; const nu = cara();
      for (let r = 0; r < 7; r++) { veste(r); changed(); } const fim = cara(); load(fresh('guerreiro')); S.lvl = 40; veste(6); diz(cara() == fim, 'sobrou peça antiga depois de trocar'); changed();
      let n = 0; hero.traverse(o => { if (o.isMesh && o.visible && o.material.visible !== false) n++; }); diz(n < 18, n + ' malhas no herói completo'); const h = hero; changed(); diz(hero === h, 'o boneco foi remontado sem nada mudar'); S.gear = {}; changed(); diz(hero !== h && cara() == nu, 'tirar tudo não devolve o corpo original'); diz(scene.children.filter(o => o === h).length == 0, 'boneco antigo continua na cena');
      for (let i = 0; i < 8; i++) { attack && (atkCd = 0, attack()); update(.05); } diz(Number.isFinite(hero.position.x), 'animação');
      return ruins; });
    confere(!r.length, r.slice(0, 8).join('; '));
  },

  // Inventário: ficha com todos os campos, equipar, tirar, vender, materiais e runas; tocar não remonta a tela
  async inventario({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      render3d = () => {}; const ruins = [], diz = (ok, t) => ok || ruins.push(t), q = s => inv.querySelector(s), bt = t => [...inv.querySelectorAll('button')].find(b => b.textContent.startsWith(t));
      load(fresh('guerreiro')); playing = true; $('menu').hidden = true; S.lvl = 20; const cat = ARSENAL.catalogo('guerreiro'), pega = (s, r) => { const it = ARSENAL.copia(cat.find(i => i.slot == s && i.r == r)); it.og = 'i|orc|7'; it.nw = 1; S.bag.push(it); return it; }, a = pega('arma', 1), b = pega('arma', 2), c = pega('elmo', 6), d = pega('anel', 1); S.gold = 100;
      bagPanel(); diz(inv.querySelectorAll('.gr .cel').length == 4 && inv.querySelectorAll('.gr em').length == 4, 'mochila'); const toca = it => [...inv.querySelectorAll('.gr .cel')].find(x => x.querySelector('img').alt == nm(it)).click(); const grade = q('.gr').firstChild; toca(a); diz(q('.gr').firstChild === grade, 'tocar remontou a grade'); diz(!a.nw && inv.querySelectorAll('.gr em').length == 3, 'selo de novo');
      const t = q('.fic').innerText || q('.fic').textContent; for (const x of [a.name, 'Incomum', 'Nível necessário', 'Guerreiro', 'Dano', 'Defesa', 'Atributos', 'Bônus elementais', 'Elemento', 'Aprimoramento', 'Descrição', 'Origem', 'wave 7', 'Seu dano']) diz(t.includes(x), 'a ficha não mostra ' + x);
      bt('Equipar').click(); diz(S.gear.arma === a && S.bag.length == 3, 'equipar'); toca(b); bt('Equipar').click(); diz(S.gear.arma === b && S.bag.includes(a), 'trocar'); toca(c); diz(bt('Equipar').disabled && q('.fic').textContent.includes('Precisa do nível'), 'nível baixo deixou equipar'); toca(d); bt('Equipar no 2º').click(); diz(S.gear.anel2 === d, 'segundo anel'); bt('Desequipar').click(); diz(!S.gear.anel2 && S.bag.includes(d), 'desequipar');
      const o = S.gold, v = sell(d); toca(d); bt('Vender (').click(); diz(S.gold == o + v && !S.bag.includes(d), 'vender'); bt('Vender vários').click(); toca(a); bt('Vender 1 por').click(); diz(!S.bag.includes(a) && S.bag.length == 1, 'vender vários');
      S.mat.ferro = 9; S.rn = { fogo: 2 }; bagPanel(); bt('Materiais').click(); diz(q('.fic').textContent.includes('Usado em') && q('.gr .cel'), 'materiais'); bt('Runas').click(); bt('Pôr na principal').click(); diz(S.re.arma == 'fogo', 'runa pelo inventário'); bt('Tudo').click();
      talents(); const tn = inv.querySelectorAll('.tn'), arv = q('.tree'); inv.querySelector('.tn.pode').click(); diz(q('.tree') === arv && inv.querySelectorAll('.tn.on').length == 1, 'talento: tocar remontou a árvore'); const s0 = JSON.stringify(S.tal); bt('Evoluir').click(); diz(JSON.stringify(S.tal) != s0, 'evoluir talento'); COMBATE.painelHab(); const l = q('.hab .lst'); l.children[3].click(); diz(q('.hab .lst') === l && l.children[3].classList.contains('on'), 'habilidades'); bt('Fechar').click(); diz(inv.hidden && !paused, 'fechar'); return ruins; });
    confere(!r.length, r.slice(0, 8).join('; '));
  },

  // Telas do celular: fileira de heróis arrasta em pé, deitada e com o mouse; inventário sem sobreposição e com o espaço certo brilhando; lojas legíveis; nenhuma habilidade escreve o nome
  async telas({ pagina }) {
    const p = await pagina(null, { hasTouch: true, isMobile: true, colorScheme: 'dark', userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile', viewport: { width: 393, height: 672 } }), cdp = await p.context().newCDPSession(p);
    const toque = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type == 'touchEnd' ? [] : [{ x, y }] });
    // arrasta de verdade, "d" pontos ao longo da tela do jogo (x do jogo = y do aparelho quando está em pé)
    const arrasta = async (sel, dx, dy) => {
      const o = await p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, pe: innerHeight > innerWidth }; }, sel), [a, b] = o.pe ? [-dy, dx] : [dx, dy], x = o.x - a / 2, y = o.y - b / 2;
      await toque('touchStart', x, y); for (let i = 1; i <= 10; i++) { await toque('touchMove', x + a * i / 10, y + b * i / 10); await p.waitForTimeout(12); } await toque('touchEnd'); await p.waitForTimeout(250);
    };
    const visiveis = () => p.evaluate(() => { const f = document.querySelector('.fita'), l = f.scrollLeft, w = f.clientWidth; return [...f.children].filter(b => !b.hidden && b.offsetLeft >= l - 1 && b.offsetLeft + b.offsetWidth <= l + w + 1).map(b => b.textContent); });
    const fita = () => p.evaluate(() => { const f = document.querySelector('.fita'); return { l: f.scrollLeft, h: heroiM, n: [...f.children].filter(b => !b.hidden).length, seta: [...document.querySelectorAll('.seta')].map(b => !b.hidden) }; });
    for (const [w, h] of [[393, 672], [390, 844], [844, 390], [667, 375]]) {
      const onde = `${w}x${h}: `; await p.setViewportSize({ width: w, height: h }); await p.evaluate(() => { render3d = () => {}; filtroM = 'Todos'; detail('guerreiro'); }); await p.waitForTimeout(120);
      for (const aba of ['Todos', 'Físicos', 'Mágicos', 'De perto', 'De longe']) {
        await p.evaluate(a => [...document.querySelectorAll('.filt button')].find(b => b.textContent == a).click(), aba); await p.waitForTimeout(60);
        const a = await fita(), vistos = new Set(await visiveis()); if (aba == 'Todos') confere(a.n == 19 && !a.seta[0] && a.seta[1], onde + 'a seta não avisa que há mais heróis');
        for (let i = 0; i < 8 && vistos.size < a.n; i++) { await arrasta('.fita', -260, 0); for (const n of await visiveis()) vistos.add(n); }
        const b = await fita(); confere(vistos.size == a.n, `${onde}em ${aba} só deu para ver ${vistos.size} de ${a.n} heróis arrastando`); confere(b.h == a.h, onde + 'arrastar escolheu ' + b.h); if (aba == 'Todos') confere(b.l > 50 && b.seta[0] && !b.seta[1], onde + 'setas no fim da fileira');
      }
      await p.evaluate(() => [...document.querySelectorAll('.filt button')][0].click()); await arrasta('.fita', -200, 0); await p.waitForTimeout(300);
      const t = await p.evaluate(() => { const f = document.querySelector('.fita').getBoundingClientRect(), cx = f.x + f.width / 2, cy = f.y + f.height / 2, b = document.elementFromPoint(cx, cy).closest('.ht') || [...document.querySelectorAll('.ht')].find(b => b.offsetLeft > document.querySelector('.fita').scrollLeft + 60), r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, n: b.textContent }; });
      await toque('touchStart', t.x, t.y); await toque('touchEnd'); await p.waitForFunction(n => CLASSES[heroiM].n == n, t.n, { timeout: 4000 }).catch(() => { throw new Error(onde + 'o toque simples não escolheu ' + t.n); });
      const s = await p.evaluate(() => { const q = x => document.querySelector(x), ro = q('.rol'), ac = q('.ac button'); ro.scrollTop = 1e4; const r = q('.rol').getBoundingClientRect(), a = ac.getBoundingClientRect(); return { cobre: !(r.right <= a.left + 1 || a.right <= r.left + 1 || r.bottom <= a.top + 1 || a.bottom <= r.top + 1), corta: [...document.querySelectorAll('.ht span')].filter(x => x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 2).map(x => x.textContent), sai: [...document.querySelectorAll('.filt button')].filter(b => b.offsetLeft + b.offsetWidth > b.parentNode.offsetLeft + b.parentNode.clientWidth + 2).length }; });
      confere(!s.cobre, onde + 'o botão de jogar cobre a ficha'); confere(!s.corta.length, onde + 'nome cortado: ' + s.corta); confere(!s.sai, onde + 'abas cortadas');
    }
    // inventário: nada se sobrepõe nem sai do lugar, e brilha o espaço onde o item entra
    await p.evaluate(() => { load(fresh('arqueiro')); window.atualiza = update; update = () => {}; playing = true; $('menu').hidden = true; S.lvl = 22; S.gold = 1e6; const c = ARSENAL.catalogo('arqueiro'), pega = (s, r) => ARSENAL.copia(c.find(i => i.slot == s && i.r == r)); for (const s of ['arma', 'elmo', 'anel']) S.gear[s] = pega(s, 1); for (const r of [0, 2, 6]) for (const s in SL) S.bag.push(pega(s, r)); S.bag.push(ARSENAL.copia(ARSENAL.catalogo('mago').find(i => i.slot == 'elmo' && !i.r))); S.rn = { fogo: 2 }; S.runaG = { chamas: 1 }; S.mat.ferro = 9; });
    for (const [w, h] of [[844, 390], [740, 360], [667, 375], [393, 672], [390, 844], [1366, 768]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(80);
      const r = await p.evaluate(() => {
        const ruins = [], diz = (ok, t) => ok || ruins.push(t), q = s => [...inv.querySelectorAll(s)], ret = e => e.getBoundingClientRect(), cruza = (a, b) => { a = ret(a); b = ret(b); return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1; }, dentro = (a, b) => { a = ret(a); b = ret(b); return a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1; };
        cat = '∞'; pick = null; bagPanel(); const esq = q('.esq')[0], pecas = [...q('.esq .slot'), ...q('.palco'), ...q('.num'), ...q('.dir'), ...q('.fic'), ...inv.querySelectorAll(':scope>.row')];
        diz(q('.esq .slot').length == 17, 'espaços: ' + q('.esq .slot').length); for (let i = 0; i < pecas.length; i++) { if (esq.contains(pecas[i])) diz(dentro(pecas[i], esq), 'sai da coluna: ' + pecas[i].textContent); for (let j = i + 1; j < pecas.length; j++) diz(!cruza(pecas[i], pecas[j]), `"${pecas[i].title || pecas[i].className}" sobre "${pecas[j].title || pecas[j].className}"`); }
        for (const b of q('.abas button, .rod button, .rod span')) diz(dentro(b, q('.dir')[0]) && b.scrollWidth <= b.clientWidth + 1 || b.tagName == 'SPAN', 'aba cortada: ' + b.textContent); for (const s of q('.esq .slot span, .num div span')) diz(s.scrollWidth <= s.clientWidth + 1, 'texto cortado: ' + s.textContent);
        const t = q('.num')[0].textContent; for (const x of ['Elfo Arqueiro', 'nível 22', 'Vida', 'Dano', 'Crítico', 'Defesa']) diz(t.includes(x), 'faltou ' + x);
        const brilho = () => q('.slot.alvo').map(b => b.dataset.k).join(), toca = it => q('.gr .cel').find(b => b.querySelector('img').alt == nm(it)).click(), um = (s, ok) => S.bag.find(i => i.slot == s && !travaEquipar(i) == ok); diz(!brilho(), 'brilha sem escolher nada');
        for (const s in SL) { toca(um(s, true)); diz(brilho() == (s == 'anel' || s == 'brinco' ? `${s},${s}2` : s), `${s} acendeu ${brilho()}`); } toca(um('anel', false)); diz(!brilho(), 'item de nível alto acendeu ' + brilho()); toca(S.bag.find(i => i.cls == 'mago')); diz(!brilho(), 'item de outra classe acendeu');
        toca(um('botas', true)); diz(q('.fic .ac button').every(b => dentro(b, q('.fic')[0])), 'botões da ficha fora'); q('.slot').find(b => b.dataset.k == 'arma').click(); diz(!brilho(), 'item já vestido acendeu'); toca(um('botas', true)); q('button').find(b => b.textContent == 'Vender vários').click(); diz(!brilho(), 'brilha durante a venda');
        cat = '🔮'; bagPanel(); diz(brilho() == 'arma', 'runa elemental acendeu ' + brilho()); q('.gr .cel')[1].click(); diz(brilho() == 'runa', 'runa do golpe acendeu ' + brilho()); cat = '∞'; sale = false; pick = null; bagPanel(); return [...new Set(ruins)];
      });
      confere(!r.length, `inventário em ${w}x${h}: ` + r.slice(0, 8).join('; '));
      if (w < 1000) { await arrasta('.gr', 0, -100); const y = await p.evaluate(() => [inv.querySelector('.gr').scrollTop, pick && nm(pick)]); confere(y[0] > 20 && !y[1], `a mochila não rola com o dedo em ${w}x${h}`); }
    }
    // lojas: nome e raridade com contraste de leitura (4,5) no tema escuro e no claro
    for (const tema of ['dark', 'light']) {
      await p.emulateMedia({ colorScheme: tema }); const r = await p.evaluate(() => {
        const ruins = [], cor = c => c.match(/[\d.]+/g).map(Number), lum = c => { const [r, g, b] = cor(c).slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }, raz = (a, b) => { a = lum(a); b = lum(b); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
        S.base = S.cab = S.forj = 7; for (const [n, abas] of [['Loja', 3], ['Comerciante', 2], ['Forja', 5]]) for (let i = 0; i < abas; i++) { ljAba[n] = i; shop({ n }); const f = inv.querySelector('.fx') || inv.querySelector('.est'), fundo = getComputedStyle(f).backgroundColor; if ((cor(fundo)[3] ?? 1) < 1) ruins.push(n + i + ': ficha transparente');
          for (const e of [f, ...f.querySelectorAll('b, small, h4, p, i, .tb span, .etop span')]) if (!e.closest('button, .pips, .esp') && e.textContent.trim()) { const k = raz(getComputedStyle(e).color, fundo); if (k < 4.5) ruins.push(`${n} ${i}: "${e.textContent.slice(0, 20)}" ${k.toFixed(1)}`); } }
        const f = document.createElement('div'); inv.append(f); for (let r = 0; r < 8; r++) { f.innerHTML = rnome(r, 1); const d = document.createElement('div'); d.style.background = 'var(--ficha)'; inv.append(d); const k = raz(getComputedStyle(f.firstChild).color, getComputedStyle(d).backgroundColor); if (k < 4.5) ruins.push(RN[r] + ' ' + k.toFixed(1)); } return ruins; });
      confere(!r.length, `contraste no tema ${tema}: ` + r.slice(0, 8).join('; '));
    }
    // nome da habilidade: nem no aviso, nem escrito sobre o herói ou o amigo; as palavras de impacto continuam
    const n = await p.evaluate(() => {
      const ruins = [], mostrou = [], m0 = msg, a0 = artTex, lim = t => String(t).toLowerCase(); inv.hidden = true; update = atualiza; towersAI = enemyAI = () => {}; msg = (t, s) => { mostrou.push(t); m0(t, s); }; artTex = (tipo, t, c) => { if (t) mostrou.push(t); return a0(tipo, t, c); }; let critico = 0;
      try { for (const cls in CLASSES) { load(fresh(cls)); S.lvl = 60; playing = true; running = true; queue = ['orc', 'orc']; while (queue.length) spawn(); enemies.forEach((e, i) => { e.m.position.set(i, 0, 3); e.hp = e.max = 1e9; }); hero.position.set(0, 0, 0);
        SK[cls].forEach((h, i) => { mostrou.length = 0; cds = cds.map(() => 0); mana = 1e4; paused = false; cast(i, new THREE.Vector3(0, 0, 3)); if (!(cds[i] > 0)) ruins.push(`${cls} ${h[0]} não saiu`); coDesenha({ c: cls, m: hero }, 'c', i, 0, 3); for (let k = 0; k < 8; k++) { hp = maxHp(); update(.05); } critico += mostrou.filter(t => /^CRÍTICO/.test(t)).length;
          const ruim = mostrou.find(t => SK[cls].some(x => lim(t).includes(lim(x[0])))); if (ruim) ruins.push(`${cls}: ${ruim}`); }); } } finally { msg = m0; artTex = a0; }
      if (!critico) ruins.push('as palavras de impacto sumiram'); return ruins; });
    confere(!n.length, 'nome da habilidade na tela: ' + n.slice(0, 8).join('; '));
    // computador: o mouse arrasta sem escolher, e o clique escolhe
    const c = await pagina(null, { viewport: { width: 1366, height: 768 } }); await c.evaluate(() => { render3d = () => {}; detail('guerreiro'); }); await c.waitForTimeout(150);
    const b = await c.locator('.fita').boundingBox(), y = b.y + b.height / 2; await c.mouse.move(b.x + 900, y); await c.mouse.down(); await c.mouse.move(b.x + 300, y, { steps: 8 }); await c.mouse.up(); await c.waitForTimeout(60);
    const k = await c.evaluate(() => [document.querySelector('.fita').scrollLeft, heroiM]); confere(k[0] > 100 && k[1] == 'guerreiro', 'arrastar com o mouse: ' + k); await c.mouse.click(b.x + 600, y); confere(await c.evaluate(() => heroiM != 'guerreiro'), 'o clique do mouse não escolheu'); await c.mouse.wheel(0, -2000); await c.waitForTimeout(60); confere(await c.evaluate(() => document.querySelector('.fita').scrollLeft == 0), 'a roda do mouse não rolou');
  },

  // Menu inicial, salvamentos, escolha de herói e entrada do coop, antes e depois de jogar
  async menu({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      render3d = () => {}; loop = () => {}; const ruins = [], diz = (ok, t) => ok || ruins.push(t), m = $('menu'), bt = (t, r = m) => [...r.querySelectorAll('button')].find(b => b.textContent.includes(t)), some = id => getComputedStyle($(id)).display == 'none';
      diz(bt('Jogar individual') && bt('Modo Coop') && !bt('Continuar'), 'tela inicial'); diz(some('acts') && some('top') && some('hud'), 'controles do jogo aparecem no menu');
      bt('Configurações').click(); bt('Geral', inv).click(); diz(!bt('Salvar o jogo', inv) && !bt('Sair para', inv), 'salvar sem jogo'); bt('Gráfico', inv).click(); inv.querySelector('.gchave').click(); diz(!TETO.auto, 'chave dos gráficos'); inv.querySelector('.gchave').click(); bt('Fechar', inv).click();
      bt('Jogar individual').click(); diz(m.querySelectorAll('.ht').length == 19, 'lista de heróis');
      for (const k in CLASSES) { bt(CLASSES[k].n, m.querySelector('.fita')).click(); const t = m.querySelector('.fich').textContent; if (!t.includes(CLASSES[k].n) || /undefined|NaN|null/.test(t) || m.querySelectorAll('.habs img').length != 10) ruins.push('ficha de ' + k); m.querySelectorAll('.habs button')[9].click(); diz(m.querySelector('.dh').textContent.includes(SK[k][9][0]), 'habilidade de ' + k); while (PALCO.fila.length) PALCO.passo(.03); diz(PALCO.l.length == 1, 'palco de ' + k); }
      const fl = t => { bt(t, m.querySelector('.filt')).click(); return m.querySelectorAll('.ht:not([hidden])').length; }; diz(fl('Físicos') + fl('Mágicos') == 19 && fl('De perto') + fl('De longe') == 19 && fl('Todos') == 19, 'filtros');
      const n0 = scene.children.length; bt('Mítico').click(); while (PALCO.fila.length) PALCO.passo(.03); diz(scene.children.length == n0, 'trocar o equipamento deixou sobra'); diz(!S, 'olhar os heróis mexeu no jogo');
      bt('Mago', m.querySelector('.fita')).click(); bt('Jogar com Mago').click(); diz(playing && S.cls == 'mago' && m.hidden && !PALCO.on && !PALCO.l.length, 'começar'); S.wave = 7; S.lvl = 5; store(); menu(); diz(bt('Continuar') && bt('Continuar').textContent.includes('Mago'), 'continuar'); diz(!playing && !hero.visible, 'herói do jogo no palco'); bt('Continuar').click(); diz(S.wave == 7 && hero.visible && !PALCO.on, 'continuar carregou outro');
      menu(); bt('Jogar individual').click(); diz(m.querySelectorAll('.save').length == 1, 'salvamentos'); bt('🗑️').click(); diz(saves.length == 1, 'apagou sem confirmar'); bt('Apagar?').click(); diz(saves.length == 0 && !m.querySelector('.save'), 'apagar');
      menu(); bt('Modo Coop').click(); const i = m.querySelector('input'), e = bt('Escolher herói'); diz(e.disabled, 'entrar sem código'); i.value = 'abcd'; i.oninput(); diz(!e.disabled, 'código aceito'); e.click(); diz(bt('Entrar na sala ABCD'), 'botão de entrar'); bt('Voltar').click(); bt('Novo herói').click(); diz(bt('Criar sala com'), 'botão de criar'); menu(); return ruins; });
    confere(!r.length, r.slice(0, 8).join('; '));
    await p.goto(p.url().split('#')[0] + '#sala-wxyz'); await p.reload(); await p.waitForFunction(() => typeof casaM == 'function'); confere(await p.evaluate(() => /Entrar na sala WXYZ/.test($('menu').textContent)), 'link de convite');
  },

  // Otimização automática: desce quando os quadros caem, volta quando há folga, respeita a escolha do jogador e lembra do aparelho
  async otimizacao({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      render3d = () => {}; const ruins = [], diz = (ok, t) => ok || ruins.push(t); load(fresh('mago')); playing = true; $('menu').hidden = true; let t = aUlt = 0; const roda = (ms, s) => { for (let k = 0; k < s * 1000 / ms; k++) { t += ms; medeA(t); } };
      GRAF = { ...GALTO, auto: 1 }; aplicaG(); roda(16.7, 30); diz(nivelA == 0 && GRAF.pix == 1.5, 'desceu sem precisar'); roda(33, 5); const a = nivelA; diz(a > 0 && a < 4 && GRAF.pix == 1.25, 'primeiros degraus: ' + a); roda(33, 90); diz(nivelA == DEGRAUS.length && GRAF.eu == 2 && GRAF.ini == 2 && GRAF.equi == 1 && GRAF.enf == 1, 'não chegou ao mais leve ou cortou o que não devia');
      diz(TETO.pix == 1.5 && TETO.sombra == 2048, 'perdeu a escolha do jogador'); salvaG(); diz(JSON.parse(localStorage.getItem(GCH)).pix == 1.5, 'salvou o estado aliviado'); roda(16.7, 900); diz(nivelA == 0 && GRAF.sombra == 2048, 'não devolveu a qualidade: ' + nivelA);
      const era = poeNivel; let n = 0; poeNivel = x => { n++; era(x); }; for (let k = 0; k < 600; k++) roda(nivelA < 1 ? 28 : 16.7, 1); poeNivel = era; diz(n <= 12, 'fica trocando sem parar: ' + n); GRAF = { ...GALTO, auto: 0 }; aplicaG(); roda(50, 30); diz(nivelA == 0 && GRAF.pix == 1.5, 'desligada, mudou'); GRAF = { ...GALTO, auto: 1, qps: 30 }; aplicaG(); roda(33.4, 30); diz(nivelA == 0, '30 quadros escolhidos contam como lentidão'); GRAF = { ...GALTO, auto: 1 }; aplicaG(); poeNivel(4); salvaG(); return ruins; });
    // vila parada em poucas malhas: o lote acompanha muro novo, consertado e derrubado, sem desenhar nada duas vezes nem sumir com ninguém
    r.push(...await p.evaluate(() => {
      const ruins = [], d = fresh('mago'); d.lvl = 20; load(d); const muros = () => structs.filter(s => ehMuro(s.d.t)), q = () => { loteAnel(); return anel.children.reduce((a, o) => a + o.geometry.attributes.position.count, 0); }, soltos = () => muros().reduce((a, s) => a + s.m.children.filter(o => o.isMesh && o.scale.x == 1 && o.visible).length, 0);
      const n = q(), esperado = muros().reduce((a, s) => a + s.m.children.filter(o => o.isMesh && o.scale.x == 1).reduce((b, o) => b + o.geometry.attributes.position.count, 0), 0); if (!n || n != esperado || soltos()) ruins.push(`lote dos muros: ${n} de ${esperado}, ${soltos()} soltos`);
      const s = muros().find(s => s.d.t == 'muro'); reforma(s); if (q() != n || soltos()) ruins.push('muro consertado fora do lote'); const k = muros().find(s => s.d.t == 'muro'); structs.splice(structs.indexOf(k), 1); scene.remove(k.m); if (!(q() < n)) ruins.push('muro derrubado ainda aparece');
      if (core.children.filter(o => o.isMesh).length > 14) ruins.push('a base voltou a ser desenhada peça por peça'); return ruins;
    }));
    confere(!r.length, r.slice(0, 8).join('; ')); await p.reload(); await p.waitForFunction(() => typeof casaM == 'function'); confere(await p.evaluate(() => nivelA == 4 && GRAF.refl == 0 && TETO.refl == 1), 'não lembrou o ponto deste aparelho');
  },

  async coop({ pagina }) {
    const h = await pagina(), g = await pagina();
    for (const p of [h, g]) { await p.route('https://0.peerjs.com/**', r => r.fulfill({ body: 'x' })); await p.evaluate(peerLocal); }
    await h.evaluate(() => coStart('h', 'test', coData('guerreiro')));
    await g.evaluate(() => coStart('g', 'test', coData('guerreiro')));
    await g.waitForFunction(() => coRole === null && !playing, null, { timeout: 15000 }).catch(() => { throw new Error('classe repetida não foi recusada'); });
    await g.evaluate(() => coStart('g', 'test', coData('mago')));
    await g.waitForFunction(() => coAceito && structs.length > 0, null, { timeout: 15000 }).catch(() => { throw new Error('o convidado não entrou na sala'); });
    const vila = p => p.evaluate(() => structs.map(s => s.d.t + s.d.x + ',' + s.d.z).sort().join());
    confere(await vila(h) === await vila(g), 'vila diferente entre host e convidado');
    await h.evaluate(() => { S.core = 1000; $('start').click(); });
    await g.waitForFunction(() => running && enemies.length > 0, null, { timeout: 15000 }).catch(() => { throw new Error('inimigos não chegaram ao convidado'); });
    const ouro = await g.evaluate(() => S.gold), id = await g.evaluate(() => { const e = enemies[0]; hit(e, 1e6); return e.id; });
    await h.waitForFunction(i => !enemies.some(e => e.id == i && !e.dead), id, { timeout: 8000 }).catch(() => { throw new Error('o dano do convidado não chegou ao host'); });
    await g.waitForFunction(o => S.gold > o, ouro, { timeout: 8000 }).catch(() => { throw new Error('o convidado não recebeu ouro'); });
  },

  // Efeitos aplicados pelo convidado precisam valer no host, um de cada vez, com a força do convidado
  async efeitos({ pagina }) {
    const h = await pagina(), g = await pagina();
    for (const p of [h, g]) { await p.route('https://0.peerjs.com/**', r => r.fulfill({ body: 'x' })); await p.evaluate(peerLocal); }
    for (const p of [h, g]) await p.evaluate(() => { render3d = () => {}; }); // sem desenhar, o tempo do jogo acompanha o relógio
    await h.evaluate(() => coStart('h', 'efei', coData('guerreiro')));
    await g.evaluate(() => coStart('g', 'efei', coData('mago')));
    await g.waitForFunction(() => coAceito && structs.length > 0, null, { timeout: 15000 });
    // só os efeitos do convidado agem: torres e inimigos do host não batem em ninguém
    await h.evaluate(() => { towersAI = () => {}; S.wave = 3; $('start').click(); setInterval(() => { S.core = 1000; hp = maxHp(); hero.position.set(0, 0, 3); for (const e of enemies) if (!e.pronto) { e.pronto = 1; e.hp = e.max = 1e5; } }, 30); });
    await g.evaluate(() => { near = () => []; setInterval(() => { hp = maxHp(); }, 30); });
    await g.waitForFunction(() => enemies.filter(e => e.max == 1e5).length >= 5, null, { timeout: 20000 });
    const ids = await g.evaluate(() => { const l = enemies.filter(e => e.max == 1e5).slice(0, 5); l[0].slow = 4; l[1].stun = 2.5; l[2].burn = 4; l[3].veneno = { t: 3, d: power() * .2 }; return l.map(e => e.id); });
    const visto = await h.evaluate(ids => new Promise(ok => {
      const v = { slow: 0, stun: 0 }, t0 = performance.now(), i = setInterval(() => {
        const e = ids.map(id => enemies.find(x => x.id == id)); if (e[0]) v.slow = Math.max(v.slow, e[0].slow || 0); if (e[1]) v.stun = Math.max(v.stun, e[1].stun || 0);
        if (performance.now() - t0 > 7000) { clearInterval(i); ok({ ...v, fimSlow: e[0].slow, fimStun: e[1].stun, perda: e.map(x => 1e5 - x.hp) }); }
      }, 20);
    }), ids);
    const forca = await g.evaluate(() => power()), txt = JSON.stringify({ ...visto, forca });
    confere(visto.slow > 1 && visto.slow <= 4, 'lentidão do convidado não chegou ao host: ' + txt);
    confere(visto.stun > .5 && visto.stun <= 2.5, 'atordoamento do convidado não chegou ao host: ' + txt);
    confere(visto.fimSlow <= 0 && visto.fimStun <= 0, 'efeito não terminou no host: ' + txt);
    const perto = (v, alvo) => Math.abs(v - alvo) <= alvo * .15 + 2;
    confere(perto(visto.perda[2], forca * .25 * 4), 'queimadura com dano errado: ' + txt);
    confere(perto(visto.perda[3], forca * .2 * 3), 'veneno com dano errado: ' + txt);
    confere(visto.perda[0] == 0 && visto.perda[1] == 0 && visto.perda[4] == 0, 'inimigo sem dano contínuo perdeu vida: ' + txt);
    // convidado em segundo plano: o laço do jogo para, os pacotes continuam, e o efeito precisa acabar mesmo assim
    await g.evaluate(i => { enemies.find(e => e.id == i).stun = 1.5; window.requestAnimationFrame = () => 0; }, ids[4]);
    await h.waitForFunction(i => enemies.find(e => e.id == i).stun > 0, ids[4], { timeout: 5000 });
    await h.waitForFunction(i => enemies.find(e => e.id == i).stun <= 0, ids[4], { timeout: 6000 }).catch(() => { throw new Error('convidado em segundo plano deixou o inimigo parado para sempre'); });
  },

  // Celular: abre uma partida, move com o controle virtual e desenha a cena
  // Invocações: cada uma na sua vaga, sem sobrepor, sem teletransporte, sem parar em parede e sem passar do limite
  async invocacoes({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      render3d = () => {}; const ruins = []; for (const c of ['invocador', 'necromante', 'druida', 'engenheiro']) for (const nivel of [1, 25]) {
        load(fresh(c)); S.lvl = nivel; S.core = 1e6; hero.position.set(0, 0, 5); let pulos = 0, parede = 0, juntas = 0, pares = 0, mais = 0; const H = hero.position, inv = SK[c].map((k, i) => k[4].v == 'summon' ? i : -1).filter(i => i >= 0);
        const conj = () => { for (const i of inv) { mana = 999; cds = cds.map(() => 0); cast(i); } allies.forEach(a => a.t = 29); }, soltas = () => allies.filter(a => !a.fixed);
        const passa = () => { hp = maxHp(); const l = soltas().map(a => [a, a.m.position.x, a.m.position.z]); update(.033); if (allies.length > maxTropa()) mais++; const m = soltas(); for (const [a, x, z] of l) if (m.includes(a)) { if (Math.hypot(a.m.position.x - x, a.m.position.z - z) > 1) pulos++; if (!livreT(a.m.position.x, a.m.position.z)) parede++; }
          for (let i = 0; i < m.length; i++) for (let j = 0; j < i; j++) { pares++; if (m[i].m.position.distanceTo(m[j].m.position) < (corpoT(m[i]) + corpoT(m[j])) * .6) juntas++; } };
        for (const [x, z] of [[0, 5], [0, -9], [0, -25], [15, -55], [0, -40], [0, -20], [0, -6], [7, 4]]) { conj(); for (let i = 0; i < 260; i++) { const dx = x - H.x, dz = z - H.z; keys.w = Math.hypot(dx, dz) > .6; if (keys.w) yaw = Math.atan2(-dx, -dz); passa(); } const l = soltas().filter(a => a.m.position.distanceTo(H) > 4.5); if (l.length) ruins.push(`${c}: ${l.length} ficou longe em ${x},${z}`); }
        keys.w = false; if (pulos) ruins.push(c + ': pulou ' + pulos); if (parede > 20) ruins.push(c + ': dentro de parede ' + parede); if (juntas > pares * .01) ruins.push(`${c}: sobrepostas ${juntas}/${pares}`); if (mais) ruins.push(c + ': passou do limite');
      } return ruins;
    });
    confere(!r.length, r.join('; '));
  },

  // Vida das invocações: nascem com vida, atacam longe, apanham de golpe comum e de área, morrem, voltam, não se sobrepõem e não ficam presas
  async servos({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      render3d = () => {}; const ruins = [], H = () => hero.position, tds = () => [...allies, ...coClones()], d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
      const inicia = (c, nivel, w, x, z) => { enemies.forEach(e => scene.remove(e.m)); enemies = []; load(fresh(c)); S.lvl = nivel; S.wave = w; S.core = 1e9; towersAI = () => {}; running = true; queue = ['orc@2']; spawnT = 1e9; H().set(x, 0, z); hp = maxHp(); };
      const conj = () => { SK[S.cls].forEach((k, i) => { if (/summon|clone/.test(k[4].v)) { mana = 999; cds[i] = 0; cast(i, H().clone()); } }); allies.forEach(a => a.t = 29); };
      const poe = (k, x, z, vida = 1e9) => { queue.unshift(k + '@2@t'); spawn(); const e = enemies[enemies.length - 1]; e.m.position.set(x, 0, z); e.hp = e.max = vida; return e; };
      const roda = (s, f) => { for (let t = 0; t < s; t += .033) { hp = maxHp(); dead = 0; S.core = 1e9; update(.033); if (f) f(); } };
      for (const c of ['necromante', 'invocador', 'druida', 'ninja', 'engenheiro']) {
        // nascem com vida, menor que a do dono
        inicia(c, 25, 20, 0, -60); conj(); roda(.5); const vivas = tds(); if (!vivas.length || vivas.some(a => !(a.v > 0) || a.v > a.vm || a.vm > maxHp() * 2.1)) ruins.push(c + ': nasceu sem vida'); if (new Set(vivas.map(a => a.sid)).size != vivas.length) ruins.push(c + ': letras repetidas'); if (vivas.some(a => (a.clone || coClones().includes(a)) && a.vm >= maxHp())) ruins.push(c + ': clone com vida de herói');
        // atacam um inimigo a 10 m do dono (antes paravam em 6,5) e depois voltam
        const e = poe('orc', 0, -70); let sofreu = false, longe = 0; roda(4, () => { e.stun = 9; tds().forEach(a => { a.t = 20; longe = Math.max(longe, d2(a.m.position, H())); }); sofreu = sofreu || e.hp < e.max; }); if (!sofreu) ruins.push(c + ': não atacou a 10 m'); if (longe > INVOC.corda + 1.5) ruins.push(`${c}: foi longe demais (${longe.toFixed(1)})`); if (c != 'engenheiro' && longe < 4.5) ruins.push(`${c}: não avançou (${longe.toFixed(1)})`);
        hit(e, 1e12); roda(3, () => tds().forEach(a => a.t = 20)); const fora = tds().filter(a => !a.fixed && d2(a.m.position, H()) > 4.5); if (fora.length) ruins.push(`${c}: ${fora.length} não voltou depois da luta`);
      }
      // combate cheio: nem umas nas outras nem dentro do herói
      for (const c of ['necromante', 'invocador', 'ninja']) { inicia(c, 30, 20, 0, -60); conj(); const l = [0, 1, 2, 3, 4, 5].map(i => poe('orc', Math.sin(i) * 8, -60 + Math.cos(i) * 8)); let juntas = 0, pares = 0, noHeroi = 0, n = 0; roda(8, () => { l.forEach(e => { e.cd = 9; }); const m = tds().filter(a => !a.fixed); m.forEach((a, i) => { a.t = 20; a.v = a.vm; n++; if (d2(a.m.position, H()) < corpoT(a) * .8) noHeroi++; for (let j = 0; j < i; j++) { pares++; if (d2(a.m.position, m[j].m.position) < (corpoT(a) + corpoT(m[j])) * .6) juntas++; } }); }); if (juntas > pares * .02) ruins.push(`${c}: sobrepostas na luta ${juntas}/${pares}`); if (noHeroi > n * .02) ruins.push(`${c}: em cima do herói ${noHeroi}/${n}`); }
      // apanham de inimigos comuns até morrer, sem segurar todos eles, e a barra só aparece em quem está ferido
      inicia('necromante', 25, 9, 0, -60); conj(); roda(.5); if (allies.some(a => a.m.userData.bsv)) ruins.push('barra em quem está inteira'); { const l = [0, 1, 2, 3, 4, 5, 6, 7].map(i => poe('orc', Math.sin(i) * 3, -60 + Math.cos(i) * 3)), n0 = allies.length; let barra = 0, nelas = 0, tot = 0, t = 0; roda(40, () => { t += .033; allies.forEach(a => { a.t = 20; if (a.v < a.vm && a.m.userData.bsv && a.m.userData.bsv[0].visible) barra++; }); if (allies.length > 2) for (const e of l) if (e.foco && e.al) { tot++; if (e.al.dono) nelas++; } });
        if (!barra) ruins.push('ferida sem barra'); if (allies.length >= n0) ruins.push('nenhuma morreu em 40 s cercada: ' + allies.map(a => (a.v / a.vm).toFixed(2))); if (!nelas) ruins.push('os inimigos ignoram as invocações'); if (nelas > tot * .7) ruins.push(`viraram escudo: ${nelas}/${tot}`); }
      // golpes de área, poça e projétil também ferem; a que morre sai da cena
      for (const g of [{ k: 'circulo', r: 6, t: .1 }, { k: 'cone', r: 9, l: 3, t: .1 }, { k: 'linha', r: 9, l: 9, t: .1, z: -64 }, { k: 'anel', r: 9, t: .1 }, { k: 'poca', r: 6, t: .1, dur: 1 }, { k: 'projetil', r: 12, l: 12, t: .1, z: -66 }]) { inicia('necromante', 25, 20, 0, -60); conj(); roda(1); const v = allies.map(a => a.v); for (const x of g.k == 'projetil' ? [-3, -2, -1, 1, 2, 3] : [0]) golpeLocal({ x, z: -60, a: 0, d: 50, c: 0xff0000, ...g }); roda(1.5); if (!allies.some((a, i) => a.v < v[i]) && allies.length == v.length) ruins.push(g.k + ' não feriu'); }
      { inicia('invocador', 25, 20, 0, -60); conj(); roda(.5); const m = allies.map(a => a.m); golpeLocal({ k: 'circulo', x: 0, z: -60, r: 9, t: .1, d: 1e9, c: 0 }); roda(1); if (allies.length || m.some(x => x.parent)) ruins.push('morta continua em cena'); }
      // não ficam presas: atrás do muro da vila, dentro de uma base fechada e do outro lado da muralha
      for (const [x, z, ax, az, n] of [[0, 5, 6, -13.5, 'muro da vila'], [0, 5, -14, 3, 'lado de fora'], [MAPA.portoes[2].x, MAPA.portoes[2].z + 3, MAPA.bases[2].x, MAPA.bases[2].z, 'base fechada'], [MAPA.bases[1].x + 17, MAPA.bases[1].z, MAPA.bases[1].x + 10, MAPA.bases[1].z, 'muralha']]) { inicia('necromante', 25, 3, x, z); conj(); roda(.3); allies.forEach(a => a.m.position.set(ax, 0, az)); roda(6, () => allies.forEach(a => a.t = 20)); const f = allies.filter(a => d2(a.m.position, H()) > 4.8 || murada(H(), a.m.position)); if (f.length) ruins.push(`${n}: ${f.length} presa`); }
      // torreta: dono longe e sem inimigo por perto, ela é montada de novo ao lado dele
      inicia('engenheiro', 25, 5, 0, -50); conj(); roda(.3); H().set(0, 0, -80); roda(3, () => allies.forEach(a => a.t = 20)); if (allies.some(a => d2(a.m.position, H()) > 6)) ruins.push('torreta ficou para trás');
      return ruins;
    });
    confere(!r.length, r.slice(0, 12).join('; '));
  },

  // Alvos: sozinho, sempre o herói. Em grupo, a pressão se divide, os papéis aparecem e ninguém troca de alvo a toda hora
  async alvos({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      render3d = () => {}; const ruins = []; towersAI = () => {};
      const arma = (grupo, n, papel) => { enemies.forEach(e => scene.remove(e.m)); enemies = []; load(fresh('guerreiro')); S.wave = 20; S.lvl = 25; running = true; queue = ['orc@2']; spawnT = 1e9; hero.position.set(0, 0, -62); coFig = {}; const gente = [[2.5, -60, 'paladino'], [-3, -54, 'arqueiro'], [3, -53, 'mago']].slice(0, grupo); gente.forEach(([x, z, c], i) => { const m = figure(0x888888, 1); m.position.set(x, 0, z); coFig['p' + i] = { m, x, z, a: 0, c, al: [], sig: '' }; });
        for (let i = 0; i < n; i++) { queue.unshift((papel || ['orc', 'u1b', 'esqueleto', 'u2e', 'orc', 'u3a'][i % 6]) + '@2'); spawn(); const e = enemies[enemies.length - 1]; e.m.position.set((i - n / 2) * 1.1, 0, -74 - i % 3); e.hp = e.max = 1e9; } };
      const mede = s => { const conta = {}, ant = new Map(); let trocas = 0; for (let t = 0; t < s; t += .033) { hp = maxHp(); dead = 0; S.core = 1e9; hero.position.set(0, 0, -62); vezU = 1; update(.033); for (const e of enemies) if (e.foco && e.al) { conta[e.al.k] = (conta[e.al.k] || 0) + 1; if (ant.has(e) && ant.get(e) != e.al.k) trocas++; ant.set(e, e.al.k); } } const tot = Object.values(conta).reduce((a, b) => a + b, 0) || 1; for (const k in conta) conta[k] /= tot; return { conta, trocas: trocas / enemies.length / s * 60 }; };
      arma(0, 12); let m = mede(8); if (m.conta.eu !== 1) ruins.push('sozinho: mirou em outro alvo ' + JSON.stringify(m.conta));
      arma(3, 18); m = mede(20); const c = m.conta, txt = JSON.stringify(c); for (const k of ['eu', 'p0', 'p1', 'p2']) if (!(c[k] > .1)) ruins.push('quase ninguém mira em ' + k + ': ' + txt); if (c.eu + c.p0 > .75) ruins.push('corpo a corpo sobrecarregado: ' + txt); if (c.p1 + c.p2 > .6) ruins.push('frágeis massacrados: ' + txt); if (m.trocas > 12) ruins.push(`trocam demais de alvo: ${m.trocas.toFixed(1)} por minuto`);
      // quem morre deixa de ser alvo na hora
      arma(3, 9); mede(3); coFig.p1.m.visible = false; update(.033); if (enemies.some(e => e.al && e.al.k == 'p1')) ruins.push('continua mirando em quem caiu');
      for (const k in coFig) scene.remove(coFig[k].m); coFig = {}; return ruins;
    });
    confere(!r.length, r.join('; '));
  },

  // Invocações no coop: o amigo vê vida e lugar; o inimigo do host fere a invocação do convidado; só apanha quem é o alvo
  async servoscoop({ pagina }) {
    const h = await pagina(), g = await pagina(), espera = (p, f, t, a) => p.waitForFunction(f, a, { timeout: 15000 }).catch(() => { throw new Error(t); });
    for (const p of [h, g]) { await p.route('https://0.peerjs.com/**', r => r.fulfill({ body: 'x' })); await p.evaluate(peerLocal); await p.evaluate(() => { render3d = () => {}; towersAI = () => {}; }); }
    await h.evaluate(() => coStart('h', 'servos', coData('guerreiro'))); await g.evaluate(() => coStart('g', 'servos', coData('necromante'))); await espera(g, () => coAceito && structs.length > 0, 'não entrou');
    await g.evaluate(() => { S.lvl = 25; setInterval(() => { hp = maxHp(); dead = 0; hero.position.set(0, 0, -60); allies.forEach(a => a.t = 20); }, 30); mana = 999; cast(SK.necromante.findIndex(k => k[4].v == 'summon'), hero.position.clone()); });
    await h.evaluate(() => { S.wave = 10; setInterval(() => { hp = maxHp(); dead = 0; S.core = 1e6; hero.position.set(0, 0, 8); }, 30); });
    await espera(h, () => { const f = Object.values(coFig)[0]; return f && f.al.length >= 3 && f.al.every(x => x.userData.vd == 9 && x.userData.sid); }, 'o host não recebeu a vida das invocações');
    let v = false; for (let i = 0; i < 40 && !v; i++) { await h.waitForTimeout(200); const perto = await g.evaluate(() => allies.map(a => [a.sid, a.m.position.x, a.m.position.z])); v = await h.evaluate(l => { const f = Object.values(coFig)[0]; return l.every(([s, x, z]) => { const m = f.al.find(a => a.userData.sid == s); return m && Math.hypot(m.position.x - x, m.position.z - z) < 1.5; }); }, perto); } confere(v, 'posição diferente na tela do amigo');
    // o inimigo do host escolhe uma delas e ela perde vida no aparelho do dono
    await h.evaluate(() => { running = true; queue = ['orc@2']; spawnT = 1e9; for (let i = 0; i < 6; i++) { queue.unshift('orc@2@t'); spawn(); const e = enemies[enemies.length - 1]; e.hp = e.max = 1e9; e.m.position.set(-3 + i * 1.2, 0, -66); } });
    await espera(h, () => enemies.some(e => e.al && e.al.dono && e.al.dono.k != 'eu'), 'o host não mira nas invocações do convidado');
    await espera(g, () => enemies.some(e => /^1[a-z]$/.test(e.tg)), 'o alvo não chegou ao convidado'); await espera(g, () => allies.some(a => a.v < a.vm), 'a invocação do convidado não apanhou');
    await espera(h, () => Object.values(coFig)[0].al.some(x => x.userData.vd > 0 && x.userData.vd < 9 && x.userData.bsv && x.userData.bsv[0].visible), 'o amigo não vê a vida cair');
    // golpe de área do host também
    const n = await g.evaluate(() => { allies.forEach(a => a.v = a.vm); return allies.length; }); confere(n > 0, 'sobrou nenhuma'); await h.evaluate(() => { enemies.forEach(e => scene.remove(e.m)); enemies = []; setInterval(() => { if (Object.values(coFig)[0].al.length) golpe({ k: 'circulo', x: 0, z: -60, r: 9, t: .7, d: 1e7, c: 0xff0000 }); }, 1500); });
    await espera(g, () => !allies.length, 'a área do host não feriu a invocação do convidado'); await espera(h, () => !Object.values(coFig)[0].al.length, 'a invocação morta continua na tela do amigo');
    // só apanha quem é o alvo: inimigo encostado no convidado, mirando no host, não o fere; pacote sem o campo não trava
    const r = await g.evaluate(() => { let n = 0; const a = hurtHero; hurtHero = d => { n++; }; const e = { id: 9999, t: ENEMY.orc, m: figure(0, 1), cd: 0, slow: 0, hp: 9, max: 9, tropa: 1 }; e.m.position.copy(hero.position); const l = enemies; enemies = [e]; const mede = tg => { e.tg = tg; e.cd = 0; n = 0; enemyAI(.03); return n; }, o = [mede('0.'), mede('1.'), mede(undefined), mede('1z')]; enemies = l; hurtHero = a; return o.join(); });
    confere(r === '0,1,1,0', 'alvo do convidado errado: ' + r);
  },

  // Clones: iguais ao herói no corpo, na roupa, nas armas e no tamanho, na tela de quem usa e na do amigo; as outras invocações chegam ao amigo com a cara certa
  async clones({ pagina }) {
    const h = await pagina(), g = await pagina(), espera = (p, f, a, t) => p.waitForFunction(f, a, { timeout: 20000 }).catch(() => { throw new Error(t); });
    for (const p of [h, g]) await p.evaluate(() => {
      render3d = () => {};
      window.cara3 = m => { const l = []; m.traverse(o => { if (o.isMesh && o.visible) l.push(o.geometry.uuid + o.material.type + o.material.color.getHex()); }); return m.scale.x.toFixed(3) + l.sort().join(); };
      window.equipa = r => { const cat = ARSENAL.catalogo(S.cls); for (const s in SL) { const it = cat.find(i => i.slot == s && i.r == r); if (it) S.gear[s] = ARSENAL.copia(it); } changed(); };
      window.conjura = () => { SK[S.cls].forEach((k, i) => { if (/summon|clone/.test(k[4].v)) { mana = 999; cds[i] = 0; cast(i, hero.position.clone()); } }); };
    });
    const r = await h.evaluate(() => { const ruins = [], diz = (ok, t) => ok || ruins.push(t), roda = n => { for (let i = 0; i < n; i++) { hp = maxHp(); update(.033); } };
      for (const c of ['ninja']) { load(fresh(c)); S.lvl = 30; equipa(1); buildHero(); roda(3); const meus = () => [...allies, ...coClones()].map(a => a.m);
        conjura(); roda(5); const igual = t => { const m = meus(), eu = cara3(hero); diz(m.length, c + ': sem clones'); diz(m.every(x => x.parent == scene && cara3(x) == eu), `${c}: clone diferente ${t}`); }; igual('com armadura Comum');
        const bonecos = () => scene.children.filter(o => o.userData.limbs).length, quantos = meus().length, cena = bonecos(); equipa(5); roda(30); igual('depois de trocar o equipamento'); S.gear = {}; changed(); roda(30); igual('sem equipamento'); diz(meus().length == quantos && bonecos() == cena, c + ': trocar de roupa deixou boneco sobrando'); }
      return ruins; });
    confere(!r.length, r.join('; '));
    for (const p of [h, g]) { await p.route('https://0.peerjs.com/**', r => r.fulfill({ body: 'x' })); await p.evaluate(peerLocal); }
    await h.evaluate(() => coStart('h', 'clones', coData('mago'))); await espera(h, () => playing && S.coop, null, 'a sala não abriu');
    for (const [c, tipos] of [['ninja', [2]], ['necromante', [0, 1, 31]], ['druida', [10]], ['invocador', [0, 10, 21, 31, 40]], ['engenheiro', [21, 50]]]) {
      await g.evaluate(c => { const d = coData(c); d.lvl = 30; coStart('g', 'clones', d); }, c); await espera(g, () => coAceito && structs.length > 0, null, c + ': não entrou'); await g.evaluate(() => { S.lvl = 30; S.core = 1e9; equipa(4); buildHero(); conjura(); });
      await espera(h, c => { const f = Object.values(coFig)[0]; return f && f.c == c && f.al && f.al.length && f.sig.includes('|30|'); }, c, c + ': o amigo não vê as invocações');
      await espera(h, () => { const f = Object.values(coFig)[0]; return f.al.every(a => a.userData.tipo != 2 || a.userData.sig == f.sig); }, null, c + ': o clone não acompanhou a roupa');
      const v = await h.evaluate(() => { const f = Object.values(coFig)[0]; const semNome = m => { const s = m.children.filter(o => o.isSprite); s.forEach(o => m.remove(o)); const k = cara3(m); s.forEach(o => m.add(o)); return k; };
        return { t: f.al.map(a => a.userData.tipo), igual: f.al.filter(a => a.userData.tipo == 2).every(a => cara3(a) == semNome(f.m)), placa: f.al.some(a => a.children.some(o => o.isSprite)) }; });
      confere(v.t.every(x => tipos.includes(x)), `${c}: o amigo vê ${v.t}`); confere(v.igual, c + ': para o amigo o clone é diferente'); confere(!v.placa, c + ': clone com placa de nome');
      await g.evaluate(() => menu()); await espera(h, () => !Object.keys(coFig).length, null, c + ': não saiu');
    }
  },

  // Combate: cada habilidade tem execução própria, a força combinada não muda, nada fica sobrando na cena
  async combate({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      render3d = () => {}; const ruins = [], sorte = Math.random, { TAB, FORMAS, COMBO } = COMBATE;
      for (const c in CLASSES) {
        if (!TAB[c] || TAB[c].length != SK[c].length) { ruins.push(c + ': tabela incompleta'); continue; }
        const vistos = new Set(); TAB[c].forEach((t, i) => { if (!FORMAS[t.f]) ruins.push(c + ': forma ' + t.f + ' não existe'); const k = JSON.stringify(t); if (vistos.has(k)) ruins.push(`${c}: ${SK[c][i][0]} repete outra`); vistos.add(k); });
        const l = COMBO[c].slice(1), m = l.slice(0, 4).map(x => +x.split(' ')[1]); if (CLASSES[c].atk == 'melee' && Math.abs(m.reduce((a, b) => a + b, 0) - 4) > .01) ruins.push(c + ': média do combo mudou');
      }
      if (new Set(Object.values(COMBO).map(l => l.join('|'))).size != Object.keys(CLASSES).length) ruins.push('combo repetido entre classes');
      const prepara = (c, d) => { load(fresh(c)); S.lvl = 30; S.core = 1e9; golpes = combo = 0; buffs = {}; running = true; queue = ['orc']; while (queue.length) spawn(); queue = ['orc']; hero.position.set(0, 0, -50); hero.rotation.y = Math.PI; enemies.forEach(e => { e.hp = e.max = 1e9; e.stun = 99; e.esqT = 1e15; e.t = { ...e.t, res: {} }; e.m.position.set(0, 0, -50 - d); }); mana = 999; spawnT = 99; },
        anda = n => { for (let i = 0; i < n; i++) { spawnT = 9; comboT = combo = 0; enemies.forEach(e => { e.stun = 99; e.burn = 0; e.veneno = null; if (fixo) e.m.position.copy(fixo); }); update(.033); } };
      Math.random = () => .6; let fixo;
      for (const c in CLASSES) for (let i = 0; i < 10; i++) {
        const [nome, , , , o] = SK[c][i], d = CLASSES[c].atk == 'melee' ? 2.2 : 3.5; prepara(c, d); const P = power(), e = enemies[0]; fixo = e.m.position.clone();
        try { cast(i, o.aim ? new THREE.Vector3(0, 0, -50 - d) : undefined); for (let n = 0; n < 9; n++) { allies.forEach(a => a.t = -1); anda(30); } } catch (x) { ruins.push(`${c} ${nome}: ${x.message}`); continue; }
        const f = (1e9 - e.hp) / P, espera = o.roll || ['buff', 'summon', 'clone'].includes(o.v) ? null : o.v == 'heal' ? (o.r ? 3 : 0) : o.k;
        if (espera !== null && Math.abs(f - espera) > .06 * espera + .05) ruins.push(`${c} ${nome}: causou ${f.toFixed(2)} e devia ${espera}`);
        if (COMBATE.acoes.some(a => a.dur < 8)) ruins.push(`${c} ${nome}: ação sem fim`); if (hero.position.y || !hero.visible) ruins.push(`${c} ${nome}: herói fora do lugar`);
      }
      for (const c in CLASSES) { const m = CLASSES[c].atk == 'melee'; prepara(c, m ? 1.8 : 4); fixo = enemies[0].m.position.clone(); const P = power(), n = /melee|chi/.test(CLASSES[c].atk) ? 5 : 6; for (let k = 0; k < n; k++) { atkCd = 0; combo = 0; attack(); anda(20); } const f = (1e9 - enemies[0].hp) / P, q = m ? 6.2 : 6; if (Math.abs(f - q) > .1) ruins.push(`${c}: combo básico causou ${f.toFixed(2)} e devia ${q}`); }
      fixo = null;
      // fila: pedir pouco antes da recarga acabar executa assim que puder; cedo demais, não
      prepara('guerreiro', 2); cds[0] = .3; skill(0); anda(15); if (!(cds[0] > 1)) ruins.push('fila não executou'); cds[0] = 3; skill(0); if (COMBATE.fila) ruins.push('fila guardou pedido cedo demais');
      // escudo: segura o dano antes da vida
      prepara('mago', 9); hp = maxHp(); cast(9); const v = COMBATE.escudo; hurtHero(5); if (!(v > 0) || hp < maxHp() - .01 || !(COMBATE.escudo < v)) ruins.push('escudo não segurou o dano');
      // amigos no coop: o desenho de cada golpe e habilidade não causa dano nem deixa resto
      prepara('mago', 4); for (const c in CLASSES) { const f = { m: figure(CLASSES[c].c, 1), c, a: 0 }; f.m.position.set(2, 0, -50); const v = enemies[0].hp, h = hp; try { for (let n = 1; n < 7; n++) { coDesenha(f, 'a', n, 0, -54); anda(4); } for (let i = 0; i < 10; i++) { coDesenha(f, 'c', i, 0, -54); anda(i % 3 ? 8 : 40); } anda(330); } catch (x) { ruins.push('amigo ' + c + ': ' + x.message); } if (v - enemies[0].hp > 1) ruins.push('desenho do amigo causou dano: ' + c); if (COMBATE.acoes.length) ruins.push('desenho do amigo sobrou: ' + c); scene.remove(f.m); }
      Math.random = sorte; return ruins;
    });
    confere(!r.length, r.slice(0, 12).join('; '));
  },

  // Arte e painel: um ícone e uma splash art por habilidade, sem repetir, sem imagem quebrada, com ficha completa
  async arte({ pagina }) {
    const p = await pagina(), r = await p.evaluate(async () => {
      render3d = () => {}; const ruins = [], ic = new Map(), sp = new Map();
      for (const c in CLASSES) { load(fresh(c)); S.lvl = 20; for (let i = 0; i < 10; i++) { const n = c + ' ' + SK[c][i][0];
        for (const [m, u] of [[ic, COMBATE.icone(c, i)], [sp, COMBATE.splash(c, i)]]) { if (!/^data:image/.test(u) || u.length < 3000) ruins.push('imagem vazia: ' + n); if (m.has(u)) ruins.push(n + ' igual a ' + m.get(u)); m.set(u, n); }
        const t = explain(i); if (/undefined|NaN|null/.test(t)) ruins.push('ficha incompleta: ' + n); } }
      load(fresh('mago')); S.lvl = 30; bagPanel(); const b = [...inv.querySelectorAll('button')].find(x => x.textContent == 'Habilidades'); if (!b) return ['aba Habilidades não aparece'];
      b.onclick(); for (let i = 0; i < 10; i++) { inv.querySelectorAll('.hab .lst button')[i].onclick(); const l = [...inv.querySelectorAll('.hab img')]; await Promise.all(l.map(m => m.decode().catch(() => ruins.push('imagem quebrada no painel')))); if (l.length != 11) ruins.push('painel com ' + l.length + ' imagens'); }
      for (const f of ['talents', 'bagPanel', 'classTab']) { window[f](); const q = [...inv.querySelectorAll('button')].filter(x => x.textContent == 'Habilidades').length; if (q != 1) ruins.push(f + ': ' + q + ' abas Habilidades'); }
      detail('druida'); if ($('menu').querySelectorAll('.habs img').length != 10) ruins.push('escolha de personagem sem os ícones'); return ruins;
    });
    confere(!r.length, r.slice(0, 12).join('; '));
  },

  // Movimento: nada salta entre dois quadros, o pé de apoio não escorrega nem atravessa o chão, e a animação não muda quando o golpe acerta
  async movimento({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      render3d = () => {}; const ruins = [], dt = 1 / 60, nota = {}, V = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), E = new THREE.Vector3(), pior = (k, v, q) => { if (!(v <= (nota[k] || [0])[0])) nota[k] = [v, q]; };
      cam.position.set(0, 12, 16); cam.lookAt(0, 1, 0); cam.updateMatrixWorld();
      // rotação de cada osso no mundo, tirada da matriz que vai para a placa de vídeo
      const giros = g => { const k = g.userData.cor, l = []; for (let i = 0; i < k.n; i++) { M.fromArray(k.esq.boneMatrices, i * 16); M.decompose(V, Q, E); l.push(Q.clone().premultiply(g.quaternion)); } return l; };
      const finito = g => g.userData.cor.esq.boneMatrices.every(Number.isFinite);
      // pontos da sola: os vértices mais baixos presos ao osso do pé
      const solas = g => { const k = g.userData.cor, pe = k.ix.P.filter(i => i >= 0), l = pe.map(() => []); for (const m of g.children) if (m.isSkinnedMesh && !m.material.userData.contorno) { const a = m.geometry.attributes; for (let i = 0; i < a.position.count; i++) { const j = pe.indexOf(a.skinIndex.getX(i)); if (j >= 0) l[j].push(new THREE.Vector3().fromBufferAttribute(a.position, i)); } } return l.map((v, j) => { const b = Math.min(...v.map(q => q.y)); return { osso: pe[j], v: v.filter(q => q.y < b + .02) }; }).filter(x => x.v.length); };
      const baixo = (g, s) => { M.fromArray(g.userData.cor.esq.boneMatrices, s.osso * 16); const l = s.v.map(q => q.clone().applyMatrix4(M)); let b = 0; l.forEach((q, i) => { if (q.y < l[b].y) b = i; }); return { y: l[b].y, b, z: l.map(q => q.z) }; };
      // passa por andar, correr, parar, virar, golpes encadeados e habilidades
      const segue = (nome, g, roteiro) => { const s = solas(g); let antes = null; g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); let pes = null;
        roteiro((tipo, n, v, cada) => { let desl = 0, and = 0; for (let f = 0; f < n; f++) { if (cada) cada(f); g.position.x += Math.sin(g.rotation.y) * v * dt; g.position.z += Math.cos(g.rotation.y) * v * dt; if (g.position.length() > 12) { g.position.x -= Math.sin(g.rotation.y) * 9; g.position.z -= Math.cos(g.rotation.y) * 9; }
          anim(g, dt); if (!finito(g)) { ruins.push(nome + ': conta inválida em ' + tipo); return; }
          const q = giros(g); if (antes) q.forEach((x, i) => { const k = g.userData.cor.ix, mao = k.A.includes(i), braco = mao || k.L.indexOf(i) > 1 || k.B.indexOf(i) > 1; pior(tipo + (mao ? ' arma' : braco ? ' braço' : ''), x.angleTo(antes[i]) * 57.3, nome + ' quadro ' + f + ' osso ' + i + '/' + ['L', 'B', 'P', 'A'].map(z => k[z].includes(i) ? z + k[z].indexOf(i) : '').join('')); }); antes = q;
          const ps = s.map(x => baixo(g, x)); ps.forEach(x => pior('chão ' + tipo, -x.y, nome + ' quadro ' + f)); if (pes && ps.length && /anda|corre/.test(tipo) && f > n / 2) { let b = 0; ps.forEach((x, i) => { if (x.y < ps[b].y) b = i; }); const k = ps[b].b, pa = v * dt / g.scale.z; if (ps[b].y < .03 && pes[b].y < .03) { desl += Math.abs(ps[b].z[k] - pes[b].z[k] + pa); and += pa; } } pes = ps; }
          if (and) pior('escorrega ' + tipo, desl / and, nome); }); };
      let vez = 0;
      for (const c in CLASSES) { load(fresh(c)); S.lvl = 30; if (++vez % 2) { for (const s in SL) { const it = ARSENAL.catalogo(c).find(i => i.slot == s && i.r == 3); if (it) S.gear[s] = ARSENAL.copia(it); } } changed(); playing = true; paused = true; const g = hero, u = g.userData; let n = 0;
        // o desenho de um herói não cresce: uma malha por material e poucas peças soltas
        let malhas = 0; g.traverse(o => { if (o.isMesh && o.visible) malhas++; }); pior('malhas', malhas, c);
        const cd = Math.max(8, Math.round(CLASSES[c].cd * 60)), bate = f => { if (f % cd == 0) { golpeBasico(++n, [], null, CLASSES[c]); u.swing = .22; } };
        segue(c, g, faz => { faz('parado', 20, 0); faz('anda', 70, 2.4); faz('corre', 80, 6); faz('para', 40, 0); faz('vira', 30, 0, f => { if (!f) g.rotation.y += 2.6; }); faz('vira', 30, 6, f => { if (!f) g.rotation.y -= 2; }); faz('golpe', cd * 6 + 20, 0, bate); faz('golpe', cd * 6 + 20, 6, bate);
          for (const t of ['desce', 'corteE', 'corteD', 'sobe', 'estoca', 'estocaE', 'duplo', 'gira', 'arco', 'tiro', 'conjura', 'ergue', 'planta', 'comanda', 'arremessa', 'chuta', 'grita', 'medita', 'guarda', 'corre', 'palmas', 'surfa', 'rajada']) faz('habilidade', 26, 0, f => { if (!f) u.pose = { tipo: t, dur: .5, v: 1, t: 0 }; }); faz('para', 40, 0); }); }
      // inimigos e chefes: andam, batem e morrem sem conta inválida
      load(fresh('guerreiro')); playing = true; S.wave = 3; for (const k in ENEMY) { queue = [k + '@2']; spawn(); update(.001); update(.001); const e = enemies.pop(); if (!e) continue; for (const o of enemies) scene.remove(o.m); enemies = []; const g = e.m, u = g.userData; if (!u.cor || !u.limbs || !u.limbs.length) { scene.remove(g); continue; }
        g.rotation.set(0, 0, 0); segue(k, g, faz => { faz('inimigo anda', 50, (e.t.s || e.t.v || 2) * .9); faz('inimigo golpe', 40, 0, f => { if (!f) u.swing = .25; }); }); const q = { m: g, t: 1.6 }; for (let f = 0; f < 60; f++) { q.t -= dt; caiMorto(q, dt); } if (!finito(g) || !Number.isFinite(g.position.y)) ruins.push(k + ': queda inválida'); scene.remove(g); }
      return { ruins, nota };
    });
    if (process.env.NOTAS) console.log(r.nota);
    // limites: graus que um osso gira em 1/60 s, quanto o pé afunda e a parte do passo que ele escorrega
    for (const [k, max] of Object.entries({ parado: 5, 'parado braço': 3, 'parado arma': 3, anda: 20, 'anda braço': 10, 'anda arma': 10, corre: 30, 'corre braço': 20, 'corre arma': 20, para: 30, 'para braço': 35, 'para arma': 40, vira: 60, 'vira braço': 60, 'vira arma': 70, golpe: 80, 'golpe braço': 80, 'golpe arma': 95, habilidade: 60, 'habilidade braço': 70, 'habilidade arma': 80, 'inimigo anda': 40, 'inimigo golpe': 60, 'chão parado': .02, 'chão anda': .02, 'chão corre': .02, 'chão para': .02, 'chão golpe': .05, 'chão habilidade': .05, 'chão inimigo anda': .06, 'escorrega anda': .25, 'escorrega corre': .25, 'escorrega inimigo anda': .3, malhas: 20 }))
      if (!r.nota[k] || !(r.nota[k][0] <= max)) r.ruins.push(`${k}: ${r.nota[k] ? r.nota[k].join(' em ') : 'não medido'} (limite ${max})`);
    // o golpe acerta nos mesmos quadros com a animação ligada e parada: duas páginas novas, mesma sequência, sorteio fixo
    const acertos = async liga => (await pagina()).evaluate(liga => {
      render3d = () => {}; Math.random = () => .5; if (!liga) anim = () => {}; const q = {};
      for (const c in CLASSES) { load(fresh(c)); S.lvl = 30; changed(); playing = true; paused = running = false; hero.position.set(0, 0, 0); hero.rotation.y = 0; S.wave = 1; queue = ['ogro@1']; spawn(); queue = []; const e = enemies[0], l = []; let antes = e.max = e.hp = 1e9;
        for (let f = 0; f < 200; f++) { hp = maxHp(); S.core = coreMax(); e.m.position.set(0, 0, 2); e.stun = 1; if (f < 120) attack(); else if (f == 150) skill(0); update(1 / 60); if (e.hp < antes - .01) { l.push(f); antes = e.hp; } }
        enemies.forEach(e => scene.remove(e.m)); enemies = []; q[c] = l.join(); } return q; }, liga);
    const [a, b] = [await acertos(true), await acertos(false)];
    for (const c in a) if (!a[c] || a[c] != b[c]) r.ruins.push(`${c}: acerto muda com a animação: ${a[c]} e ${b[c]}`);
    confere(!r.ruins.length, r.ruins.slice(0, 12).join('; '));
  },

  // Curva de dificuldade: cresce sem saltos, tem teto, e o começo não mata quem acabou de entrar
  async dificuldade({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      render3d = () => {}; const ruins = [], vida = {}, dano = {}; load(fresh('guerreiro'));
      const mede = (k, w) => { S.wave = w; queue = [k + '@2']; spawn(); const e = enemies.pop(); scene.remove(e.m); return e.max; };
      for (const k of ['u2a', 'c_m5_2']) { let antes = 0; for (let w = 1; w <= 120; w++) { const v = mede(k, w); if (!(v > antes)) ruins.push(k + ' não cresce na wave ' + w); if (antes && v > antes * 1.35) ruins.push(k + ' salta na wave ' + w + ': ' + (v / antes).toFixed(2)); antes = v; } }
      // golpe no jogador: wave 1 tira menos de 10% da vida de nível 1; wave 40, de 2% a 45% no nível 32 com o equipamento dessa altura (Épico)
      for (const [w, lv, min, max] of [[1, 1, .005, .1], [40, 32, .02, .45]]) { S.wave = w; S.lvl = lv; if (w > 1) { for (const s in SL) { const it = ARSENAL.catalogo('guerreiro').find(i => i.slot == s && i.r == 3); if (it) S.gear[s] = ARSENAL.copia(it); } changed(); } hp = maxHp(); dodge = 0; dead = 0; const q = mede('u2a', w) && { t: ENEMY.u2a, evo: 0 }; hurtHero(danoDe(q)); const f = 1 - hp / maxHp(); if (!(f >= min && f <= max)) ruins.push('golpe da wave ' + w + ' tira ' + f.toFixed(3)); }
      // dezoito inimigos soltos levam pelo menos 5 s para derrubar o núcleo, em qualquer wave
      for (const w of [1, 10, 20, 35, 60, 120]) { S.wave = w; S.base = Math.min(6, 1 + (w / 8 | 0)); const t = coreMax() / (18 * danoDe({ t: ENEMY.u2e, evo: 0 }) * pesoNucleo() / 1.8); if (t < 5) ruins.push('núcleo cai em ' + t.toFixed(1) + ' s na wave ' + w); }
      // sala: cada jogador a mais traz mais inimigos, mais fortes e mais duros
      const papel = coRole; S.coop = { code: 'sala' }; for (const w of [1, 10, 30, 60]) { let antes = null; for (let n = 0; n <= 5; n++) { coPeers = n; const a = { n: plan(w).length, v: mede('u2a', w), t: mede('orc', w), d: danoDe({ t: ENEMY.u2a, evo: 0 }) }; if (antes) for (const k in a) if (!(a[k] > antes[k])) ruins.push(`wave ${w}: com ${n + 1} jogadores ${k} não sobe`); antes = a; } }
      // amigo que entra no meio da wave chama reforço uma vez; cair e voltar não chama de novo
      coRole = 'h'; coPeers = 1; S.wave = 5; enemies = []; running = false; update(.01); queue = plan(5); running = true; spawnT = 99; update(.01); const q0 = queue.length;
      coPeers = 2; update(.01); const q1 = queue.length; coPeers = 1; update(.01); coPeers = 2; update(.01); if (q1 != q0 + DIF.sala.reforco * 3 || queue.length != q1) ruins.push(`reforço da sala: ${q0} ${q1} ${queue.length}`); while (queue.length) spawn(); if (enemies.some(e => !(e.hp > 0))) ruins.push('reforço sem vida');
      // o aviso de quem entra só promete mais inimigos quando eles vêm: nos desafios não há reforço
      const aviso = msg, lidos = []; msg = (...a) => { lidos.push(String(a[0])); aviso(...a); };
      for (const et of ['', 'sup1', 'due1', 'inv1']) { S.camp = { et, d: {}, evo: 0 }; coPeers = 1; enemies = []; running = false; update(.001); queue = ['orc@1']; running = true; spawnT = 99; update(.001); const q = queue.length; coPeers = 2; lidos.length = 0; update(.001);
        const t = lidos.find(x => x.includes('jogadores na sala')) || '', veio = queue.length > q; if (!t || t.includes('maior número') != veio || veio != (et == '')) ruins.push(`aviso da sala em "${et}": ${t || 'nenhum'}, fila ${q} para ${queue.length}`); }
      msg = aviso;
      // garra: cada derrota alivia um pouco a próxima tentativa, vai no save, tem limite e acaba quando a wave é vencida
      { const papelG = coRole, peersG = coPeers; coRole = null; coPeers = 0; const novo = () => { const id = S.id; load(JSON.parse(JSON.stringify(saves.find(x => x.id == id)))); }, dn = () => { const c = S.core; danoNucleo(10); return c - S.core; }; load(fresh('guerreiro')); S.wave = 46; const d0 = dn(); let antesG = d0;
        for (let i = 1; i <= 7; i++) { S.wave = 46; running = true; fail(); novo(); S.wave = 46; const d = dn(); if (i <= DIF.garra[2] ? !(d < antesG) : Math.abs(d - antesG) > .01) ruins.push(`garra ${i}: ${d} depois de ${antesG}`); antesG = d; } if (antesG < d0 * .3) ruins.push('garra forte demais'); S.wave = 47; if (garraN()) ruins.push('garra continua depois de vencer'); S.wave = 46; S.camp.et = 'sup3'; if (garraN()) ruins.push('garra vale no desafio'); S.camp.et = ''; const v = JSON.parse(JSON.stringify(S)); delete v.garra; load(v); if (garraN() || !S.garra) ruins.push('save antigo sem garra');
        coRole = papelG; coPeers = peersG; S.coop = { code: 'sala' }; S.lvl = 25; }
      // com mais gente eles também chegam mais depressa: em 10 s, cada amigo a mais faz a fila andar mais
      S.camp = { et: '', d: {}, evo: 0 }; S.wave = 5; let andou = 0; for (let n = 0; n <= 5; n++) { coPeers = n; enemies.forEach(e => scene.remove(e.m)); enemies = []; running = false; update(.001); queue = Array(60).fill('orc@1'); running = true; spawnT = 0; S.core = coreMax(); for (let i = 0; i < 500; i++) { S.core = coreMax(); update(.02); } const saiu = 60 - queue.length; if (!(saiu > andou)) ruins.push(`chegada: com ${n + 1} jogadores saíram ${saiu}, com ${n} saíram ${andou}`); andou = saiu; }
      enemies.forEach(e => scene.remove(e.m)); enemies = []; queue = []; running = false; coPeers = 0; coRole = papel; S.coop = 0;
      return ruins;
    });
    confere(!r.length, r.slice(0, 8).join('; '));
  },

  // Opções gráficas: mudam só o desenho. O dano de todas as habilidades é igual com tudo ligado e tudo desligado
  async graficos({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      render3d = () => {}; const ruins = [], sorte = Math.random; $('bCfg').onclick();
      const nada = Object.fromEntries(Object.keys(GDEF).map(k => [k, GDEF[k][0]])), tudo = Object.fromEntries(Object.keys(GDEF).map(k => [k, GDEF[k][GDEF[k].length - 1]]));
      const mede = g => {
        const d = {}; GRAF = { ...g }; aplicaG();
        for (const c in CLASSES) for (let i = 0; i <= 10; i++) {
          load(fresh(c)); S.lvl = 20; hp = maxHp() / 2; golpes = 0; combo = 0; buffs = {}; Math.random = () => .5; running = true; queue = ['orc', 'orc', 'orc']; while (queue.length) spawn(); queue = ['orc'];
          enemies.forEach((e, j) => { e.m.position.set(j - 1, 0, -50); e.hp = e.max = 1e7; e.stun = 99; }); hero.position.set(0, 0, -47); hero.rotation.y = Math.PI; mana = 999;
          if (i < 10) cast(i, new THREE.Vector3(0, 0, -50)); else for (let n = 0; n < 6; n++) { atkCd = 0; attack(); }
          for (let n = 0; n < 30; n++) { S.core = 1e5; enemies.forEach(e => e.stun = 99); spawnT = 9; update(.033); }
          d[c + i] = [enemies.reduce((a, e) => a + e.max - e.hp, 0).toFixed(1), allies.length, hp.toFixed(1)].join('|'); Math.random = sorte; running = false; enemies.forEach(e => scene.remove(e.m)); enemies = []; queue = [];
        } return d;
      };
      const a = mede(tudo), b = mede(nada); for (const k in a) if (a[k] !== b[k]) ruins.push(`${k}: ${a[k]} com efeitos e ${b[k]} sem`);
      load(fresh('mago')); const c0 = scene.children.length; cast(0, new THREE.Vector3(0, 0, -5)); const n = scene.children.length; if (n - c0 > projs.length) ruins.push('sobrou efeito com tudo desligado: ' + (n - c0) + ' objetos, ' + projs.length + ' projéteis');
      como('ini', () => golpeLocal({ k: 'circulo', x: 0, z: 0, r: 5, t: 1, d: 1, c: 0xff0000 })); if (!(scene.children.length > n)) ruins.push('o aviso de perigo sumiu');
      for (const k in GDEF) for (const v of GDEF[k]) { GRAF = { ...tudo, [k]: v }; aplicaG(); update(.033); }
      localStorage.removeItem(GCH); localStorage.removeItem(CHA); return ruins;
    });
    confere(!r.length, r.slice(0, 8).join('; '));
    // tela: uma chave só, que vale na hora, fica salva e volta ao reabrir
    const abre = async () => { await p.reload(); await p.waitForFunction(() => typeof coRota == 'function' && typeof configSom == 'function'); await p.evaluate(() => { load(fresh('mago')); configG(); }); };
    const ve = () => p.evaluate(() => { const c = inv.querySelectorAll('.scroll button'); return { n: c.length, on: c[0].getAttribute('aria-checked'), auto: TETO.auto, g: GRAF.auto, pix: TETO.pix, sombra: GRAF.sombra, nivelA, alt: c[0].offsetHeight }; }), toca = () => p.click('#inv .gchave');
    await abre(); let v = await ve(); confere(v.n == 1 && v.on == 'true' && v.auto == 1 && v.alt >= 44, 'a tela devia ter uma chave só, ligada: ' + JSON.stringify(v));
    await p.evaluate(() => { poeNivel(9); configG(); }); await toca(); v = await ve(); confere(v.on == 'false' && v.auto == 0 && v.nivelA == 0 && v.sombra == 2048 && v.pix == 1.5, 'desligar não pôs tudo no máximo: ' + JSON.stringify(v));
    await abre(); v = await ve(); confere(v.on == 'false' && v.sombra == 2048, 'a escolha não voltou ao reabrir'); await toca(); v = await ve(); confere(v.on == 'true' && v.auto == 1 && v.nivelA == 9, 'ligar não voltou ao ponto deste aparelho: ' + JSON.stringify(v));
    // guardados da versão antiga (vinte opções), com valor inválido ou quebrados não prendem ninguém no modo leve
    for (const s of [JSON.stringify({ v: 1, part: 0, sombra: 0, eu: 0, auto: 0 }), '{quebrado', JSON.stringify({ v: 2, part: 'x', sombra: 7, auto: 1, velho: 1 })]) {
      await p.evaluate(s => { localStorage.setItem(GCH, s); localStorage.removeItem(CHA); }, s); await abre(); confere(await p.evaluate(() => TETO.auto == 1 && GRAF.part == 1 && GRAF.sombra > 0 && GRAF.eu == 2 && !('velho' in GRAF)), 'salvamento antigo ou inválido: ' + s);
    }
  },

  // Cada jogador do coop com os seus gráficos: entrar na sala, sair e voltar não muda a escolha nem a do amigo
  async graficoscoop({ pagina }) {
    const h = await pagina(), g = await pagina(); for (const p of [h, g]) { await p.route('https://0.peerjs.com/**', r => r.fulfill({ body: 'x' })); await p.evaluate(peerLocal); await p.evaluate(() => { render3d = () => {}; }); }
    await g.evaluate(() => { GRAF = { ...GALTO, out: 0, trop: 0, equi: 0, sombra: 512 }; salvaG(); aplicaG(); coStart('g', 'graf', coData('mago')); }); await h.evaluate(() => { coStart('h', 'graf', coData('invocador')); });
    const junta = () => g.waitForFunction(() => coAceito && structs.length > 0 && Object.keys(coFig).length == 1, null, { timeout: 15000 }); await junta();
    confere(await g.evaluate(() => sun.castShadow && sun.shadow.mapSize.x == 512 && GRAF.out === 0), 'entrar na sala trocou os gráficos do convidado'); confere(await h.evaluate(() => GRAF.out == 2), 'a escolha do convidado passou para o host');
    await h.evaluate(() => { S.lvl = 20; mana = 999; cast(SK[S.cls].findIndex(k => k[4].v == 'summon')); }); await g.waitForFunction(() => Object.values(coFig)[0].al.length > 0, null, { timeout: 8000 });
    confere(await g.evaluate(() => Object.values(coFig)[0].al.every(a => !a.visible) && !projs.length), 'invocação do amigo apareceu mesmo oculta'); confere(await h.evaluate(() => allies.length > 0 && allies.every(a => a.m.visible)), 'a invocação sumiu para o dono');
    await g.evaluate(() => { menu(); coStart('g', 'graf', coData('mago')); }); await junta(); confere(await g.evaluate(() => GRAF.trop === 0 && GRAF.sombra == 512 && sun.castShadow), 'reconectar perdeu os gráficos');
  },

  // Áudio: carrega de verdade, cada ação dispara o som certo na hora certa, e a música acompanha a situação
  async som({ pagina }) {
    const p = await pagina(() => { window.ruins = []; const a = console.warn; console.warn = (...x) => { ruins.push(x.join(' ')); a(...x); }; });
    await p.mouse.click(5, 5); await p.waitForFunction(() => SOM.pronto && SOM.cache.get('interface/geral')?.b && SOM.musica == 'tema', null, { timeout: 30000 });
    const faltam = await p.evaluate(() => [...Object.keys(ENEMY).filter(k => !Object.keys(SOM.manifesto.efeitos).some(g => g.startsWith('inimigos/') && g.endsWith('/' + k))), ...Object.keys(HAB).filter(h => !SOM.manifesto.efeitos['inimigos/golpes_aviso'][h]),
      ...Object.keys(CLASSES).filter(c => !SOM.manifesto.efeitos[`classes/${c}/ataque`])]);
    confere(!faltam.length, 'sem som: ' + faltam); confere(Math.abs(await p.evaluate(() => SOM.ajuste)) < .12, 'atraso do MP3 fora do esperado');
    for (const cls of process.env.CLASSES ? process.env.CLASSES.split(' ') : ['guerreiro', 'mago', 'engenheiro']) {
      await p.evaluate(c => { load(fresh(c)); S.lvl = 30; hp = maxHp(); for (const k in SL) { } S.camp && (S.wave = 1); }, cls);
      await p.waitForFunction(c => Array.from({ length: 10 }, (_, i) => SOM.cache.get(`classes/${c}/habilidade${i}`)?.b).every(Boolean) && SOM.cache.get(`classes/${c}/ataque`)?.b && SOM.cache.get('combate/geral')?.b, cls, { timeout: 40000 });
      const r = await p.evaluate(async c => {
        const ruim = []; enemies.length = 0; queue.unshift('ogro@1'); spawn(); const e = enemies[0]; e.hp = e.max = 1e9;
        for (let i = 0; i < 10; i++) {
          cds = cds.map(() => 0); mana = 9999; paused = false; dead = 0; hp = maxHp(); hero.position.set(0, 0, -6); e.m.position.set(0, 0, -8); const n = SOM.log.length ? SOM.log[SOM.log.length - 1][0] : 0, t0 = Math.floor(performance.now());
          const q = SK[c][i][4]; S.lvl = 60; cast(i, q.aim ? new THREE.Vector3(0, 0, -8) : undefined); if (cds[i] <= 0) { ruim.push(`${c} ${i}: não conjurou`); continue; }
          const g = `classes/${c}/habilidade${i}`, meus = () => SOM.log.filter(x => x[0] >= t0 && x[1] == g);
          while (performance.now() - t0 < 4000 && !(meus().some(x => x[2] == 'f') && performance.now() - t0 > 500)) await new Promise(k => setTimeout(k, 60));
          const l = meus(), f = l.map(x => x[2]); if (f[0] != 'p' || !f.includes('a')) ruim.push(`${c} ${i}: fases ${f}`);
          const ini = l.find(x => x[2] == 'a'); if (ini && ini[0] - t0 > 900) ruim.push(`${c} ${i}: ativação atrasou ${ini[0] - t0 | 0} ms`);
          if (q.k > 0 && !q.v && !f.some(x => x[0] == 'i')) ruim.push(`${c} ${i} (${SK[c][i][0]}): sem impacto, ${f}`);
        }
        hero.position.set(0, 0, -6); e.m.position.set(0, 0, -7.5); await new Promise(k => setTimeout(k, 300)); hero.position.set(0, 0, -6); e.m.position.set(0, 0, -7.5); const t1 = Math.floor(performance.now()); atkCd = 0; attack(); let l = []; while (performance.now() - t1 < 6000 && !l.some(x => /carne/.test(x))) { await new Promise(k => setTimeout(k, 60)); l = SOM.log.filter(x => x[0] >= t1 && x[1] == `classes/${c}/ataque`).map(x => x[2]); }
        if (!l.some(x => x[0] == 'g') || !l.some(x => /carne|osso|pedra|metal|alma/.test(x))) ruim.push(`${c}: ataque básico tocou ${l}`);
        enemies.forEach(e => scene.remove(e.m)); enemies.length = 0; return ruim;
      }, cls);
      confere(!r.length, r.join(' | '));
    }
    // música por situação, vozes limitadas com a tela cheia de inimigos, volumes e desligar
    const s = await p.evaluate(async () => {
      const o = {}; load(fresh('guerreiro')); o.vila = SOM.situacao(); hero.position.set(0, 0, -40); hero.position.z = -50; o.campo = SOM.situacao(); const b = MAPA.bases[2]; hero.position.set(b.x, 0, b.z); o.base = SOM.situacao(); hero.position.set(0, 0, -30);
      running = true; queue.unshift('u3a@3'); spawn(); o.luta = SOM.situacao(); queue.unshift('c_m5_1@1'); spawn(); o.chefe = SOM.situacao();
      for (let i = 0; i < 45; i++) { queue.unshift('ogro@1'); spawn(); } let m = 0; for (let i = 0; i < 20; i++) { enemies.forEach(e => { e.m.position.set(Math.random() * 20 - 10, 0, -30 + Math.random() * 20 - 10); SOM.acerto(e, 1); }); SOM.toca('combate/geral', 'explosao', {}); m = Math.max(m, SOM.vozes.length); await new Promise(k => setTimeout(k, 40)); }
      o.vozes = m; enemies.forEach(e => scene.remove(e.m)); enemies.length = 0; queue = []; running = false; config(); o.abas = [...inv.querySelectorAll('.gabas button')].map(b => b.textContent).join(); configSom(); const r = inv.querySelectorAll('input[type=range]'); o.barras = r.length; r[1].value = 20; r[1].oninput(); r[1].onchange(); o.salvo = JSON.parse(localStorage.vigilia_som).musica;
      mute = true; const n = SOM.log.length; SOM.snd('boom'); snd('boom'); o.mudo = SOM.log.length == n; mute = false; o.ruins = ruins.filter(x => /áudio|som/.test(x)); o.falhas = [...SOM.falhas]; return o;
    });
    confere(s.vila == 'vila' && s.campo == 'campo' && s.base == 'base_brasa' && s.luta == 'combate_mortos' && s.chefe == 'chefe', 'música errada: ' + JSON.stringify(s)); confere(s.vozes <= 32, 'vozes demais: ' + s.vozes);
    confere(/Som/.test(s.abas) && s.barras == 5 && s.salvo == .2 && s.mudo && !s.ruins.length && !s.falhas.length, 'aba Som: ' + JSON.stringify(s));
  },

  // Barras de volume obedecem ao dedo com o celular em pé (jogo girado) e deitado
  async volumes({ pagina }) {
    for (const [w, h] of [[393, 672], [844, 390]]) {
      const p = await pagina(null, { hasTouch: true, isMobile: true, viewport: { width: w, height: h } }), c = await p.context().newCDPSession(p);
      await p.evaluate(() => { load(fresh('mago')); configSom(); }); await p.waitForTimeout(400); const pe = h > w, r = await p.locator('#inv input[type=range]').first().boundingBox();
      const em = k => [pe ? r.x + r.width / 2 : r.x + 10 + (r.width - 20) * k, pe ? r.y + 10 + (r.height - 20) * k : r.y + r.height / 2].map(Math.round), t = (type, k) => c.send('Input.dispatchTouchEvent', { type, touchPoints: k == null ? [] : [{ x: em(k)[0], y: em(k)[1] }] });
      await t('touchStart', .9); for (const k of [.7, .5, .3, .2]) await t('touchMove', k); await t('touchEnd'); await p.waitForTimeout(200);
      const v = await p.evaluate(() => [SOM.V.geral, JSON.parse(localStorage.vigilia_som).geral]); confere(Math.abs(v[0] - .2) < .06 && v[1] == v[0], `${w}x${h}: o dedo em 20% deixou o volume em ${v}`);
    }
  },

  // Coop: cada um ouve o amigo, com posição, e o convidado ouve chefes e ataques que só o host decide
  async somcoop({ pagina }) {
    const h = await pagina(), g = await pagina(); for (const p of [h, g]) { await p.route('https://0.peerjs.com/**', r => r.fulfill({ body: 'x' })); await p.evaluate(peerLocal); await p.evaluate(() => { render3d = () => {}; unlock(); SOM.liga(); }); }
    await g.evaluate(() => { coStart('g', 'somk', coData('mago')); }); await h.evaluate(() => { coStart('h', 'somk', coData('guerreiro')); }); await g.waitForFunction(() => coAceito && Object.keys(coFig).length == 1, null, { timeout: 15000 });
    await h.evaluate(() => { const c = cast; S.lvl = 60; mana = 999; c(0); }); await g.waitForFunction(() => SOM.cache.get('inimigos/golpes_chao')?.b && SOM.cache.get('classes/guerreiro/habilidade0')?.b && SOM.cache.get('classes/guerreiro/ataque')?.b, null, { timeout: 40000 });
    await h.evaluate(() => { cds = cds.map(() => 0); mana = 999; cast(0); atkCd = 0; attack(); golpe({ k: 'circulo', x: 0, z: 0, r: 3, t: .7, d: 1 }); queue.unshift('ogro@1'); spawn(); enemies[0].m.position.set(2, 0, -2); enemies[0].hp = enemies[0].max = 1e6; });
    await g.waitForFunction(() => { const l = SOM.log.map(x => x[1]); return l.includes('classes/guerreiro/habilidade0') && l.includes('classes/guerreiro/ataque') && l.includes('inimigos/golpes_chao'); }, null, { timeout: 15000 }).catch(async () => { throw new Error('convidado não ouviu o host: ' + await g.evaluate(() => JSON.stringify(SOM.log.slice(-20)))); });
    await g.waitForFunction(() => enemies.length && SOM.cache.get('inimigos/monstros/ogro')?.b, null, { timeout: 20000 }); await h.evaluate(() => hit(enemies[0], 1e9));
    await g.waitForFunction(() => SOM.log.some(x => x[1] == 'inimigos/monstros/ogro' && x[2] == 'morte'), null, { timeout: 8000 }).catch(() => { throw new Error('convidado não ouviu a morte do inimigo'); });
  },

  async celular({ pagina }) {
    const p = await pagina(null, { hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile', viewport: { width: 844, height: 390 } });
    await p.evaluate(() => load(fresh('mago')));
    const z = await p.evaluate(() => hero.position.z), j = await p.locator('#joy').boundingBox();
    await p.mouse.move(j.x + j.width / 2, j.y + j.height / 2); await p.mouse.down(); await p.mouse.move(j.x + j.width / 2, j.y + 8);
    await p.waitForFunction(z => Math.abs(hero.position.z - z) > .5, z, { timeout: 15000 }).catch(() => { throw new Error('o controle virtual não moveu o herói'); });
    await p.mouse.up();
    confere(await p.evaluate(() => { render3d(.016); return ren.info.render.calls > 0; }), 'nada foi desenhado');
    if (process.env.CAPTURA) await p.screenshot({ path: process.env.CAPTURA });
  },
};

(async () => {
  const nomes = filtro.length ? filtro : atualiza ? ['recursos'] : Object.keys(TESTES);
  for (const n of nomes) if (!TESTES[n]) { console.error(`Teste desconhecido: ${n}. Existem: ${Object.keys(TESTES).join(', ')}`); process.exit(3); }
  const sv = http.createServer((q, r) => {
    const f = path.join(raiz, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^[\\/]+$/, 'index.html'));
    fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : d); });
  });
  await new Promise(ok => sv.listen(0, '127.0.0.1', ok));
  const url = `http://localhost:${sv.address().port}/`, nav = await chromium.launch(); let falhas = 0; const fila = [...nomes];
  const roda = async () => {
    for (let n; (n = fila.shift());) {
      const t = Date.now(), ctxs = {}, erros = [];
      const pagina = async (antes, opc = {}) => {
        const k = JSON.stringify(opc), ctx = ctxs[k] = ctxs[k] || await nav.newContext({ viewport: { width: 640, height: 320 }, serviceWorkers: 'block', ...opc });
        const p = await ctx.newPage(); p.on('pageerror', e => erros.push(e.message)); p.on('dialog', d => d.accept());
        p.on('console', m => m.type() == 'error' && !/favicon|ERR_/.test(m.text()) && erros.push(m.text()));
        if (antes) await p.addInitScript(antes);
        p.setDefaultNavigationTimeout(90000); await p.goto(url); await p.waitForFunction(() => typeof coRota == 'function' && typeof menu == 'function' && $('menu').innerText); return p;
      };
      let falha = '';
      try { await TESTES[n]({ pagina }); if (erros.length) falha = 'erros no console: ' + [...new Set(erros)].slice(0, 5).join(' | '); } catch (e) { falha = e.message; }
      for (const k in ctxs) await ctxs[k].close();
      if (falha) falhas++;
      console.log(`${falha ? 'FALHOU' : 'ok    '} ${n} (${((Date.now() - t) / 1000).toFixed(1)} s)${falha ? '\n    ' + falha : ''}`);
    }
  };
  await Promise.all([roda(), roda(), roda()]);
  await nav.close(); sv.close();
  console.log(falhas ? `${falhas} teste(s) falharam` : 'Tudo certo'); process.exit(falhas ? 1 : 0);
})();
