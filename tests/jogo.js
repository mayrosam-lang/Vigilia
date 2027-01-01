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
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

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

  // Vence a wave 1, ganha ouro, salva, recarrega a página e continua
  async progresso({ pagina }) {
    const p = await pagina();
    const r = await p.evaluate(() => {
      load(fresh('arqueiro')); store(); const ouro = S.gold; $('start').click();
      for (let i = 0; i < 4000 && running; i++) { S.core = 1000; hp = maxHp(); update(.033); enemies.forEach(e => e.m.position.length() < 12 && hit(e, 1e6)); }
      return { wave: S.wave, ganhou: S.gold - ouro, gold: S.gold, id: S.id };
    });
    confere(r.wave == 2 && r.ganhou > 0, 'a wave 1 não terminou com prêmio: ' + JSON.stringify(r));
    await p.reload(); await p.waitForFunction(() => typeof coRota == 'function');
    const s = await p.evaluate(id => { const v = saves.find(x => x.id == id); if (v) load(JSON.parse(JSON.stringify(v))); return v && { wave: S.wave, gold: S.gold, ok: playing }; }, r.id);
    confere(s && s.ok && s.wave == 2 && s.gold == r.gold, 'o salvamento não voltou igual: ' + JSON.stringify(s));
  },

  // Chefe na wave 10 e derrota voltando ao começo do bloco de 10 waves
  async chefe({ pagina }) {
    const p = await pagina(), r = await p.evaluate(() => {
      load(fresh('guerreiro')); S.wave = 10; S.lvl = 20; $('start').click(); let chefe = false;
      for (let i = 0; i < 2500 && running && !chefe; i++) { S.core = 1000; hp = maxHp(); update(.033); chefe = enemies.some(e => e.boss); if (!chefe) enemies.forEach(e => hit(e, 1e6)); }
      const nivel = S.lvl; S.core = 0; update(.033);
      return { chefe, running, wave: S.wave, manteve: S.lvl == nivel };
    });
    confere(r.chefe, 'o chefe não apareceu na wave 10');
    confere(!r.running && r.wave == 1 && r.manteve, 'derrota com resultado errado: ' + JSON.stringify(r));
  },

  // Salvamento da primeira versão (chave antiga, poucos campos) precisa continuar abrindo
  async saveantigo({ pagina }) {
    const p = await pagina(() => { if (!localStorage.getItem('vigilia_saves')) localStorage.setItem('vigilia1', JSON.stringify({ cls: 'mago', lvl: 7, xp: 10, gold: 555, wave: 6, core: 900, b: [{ t: 'muro', x: 4, z: 4, l: 1 }] })); });
    const r = await p.evaluate(() => { const v = saves[0]; load(JSON.parse(JSON.stringify(v))); for (let i = 0; i < 30; i++) update(.033); return { lvl: S.lvl, gold: S.gold, wave: S.wave, antiga: localStorage.getItem('vigilia1') }; });
    confere(r.lvl == 7 && r.gold == 555 && r.wave == 6 && r.antiga === null, 'migração errada: ' + JSON.stringify(r));
  },

  // Host e convidado em duas páginas: entrada, classe única, vila e inimigos sincronizados, dano do convidado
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
    await h.evaluate(() => coStart('h', 'efei', coData('guerreiro')));
    await g.evaluate(() => coStart('g', 'efei', coData('mago')));
    await g.waitForFunction(() => coAceito && structs.length > 0, null, { timeout: 15000 });
    for (const p of [h, g]) await p.evaluate(() => { render3d = () => {}; }); // sem desenhar, o tempo do jogo acompanha o relógio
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
        await p.goto(url); await p.waitForFunction(() => typeof coRota == 'function' && typeof menu == 'function' && $('menu').innerText); return p;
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
