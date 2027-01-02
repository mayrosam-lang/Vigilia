// Verificação rápida, sem navegador e sem dependências: node tests/verifica.js
// Também roda sozinha depois de cada edição (veja .claude/settings.json); nesse caso recebe --gancho.
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const raiz = path.join(__dirname, '..'), le = f => fs.readFileSync(path.join(raiz, f), 'utf8'), erros = [];
const confere = (ok, texto) => { if (!ok) erros.push(texto); };

if (process.argv.includes('--gancho')) {
  let alvo = '';
  try { alvo = JSON.parse(fs.readFileSync(0, 'utf8')).tool_input.file_path || ''; } catch (e) {}
  const rel = path.relative(raiz, path.resolve(raiz, alvo)).replace(/\\/g, '/');
  if (!/^(index\.html|sw\.js|manifest\.\w+|\.claude\/(agents|skills)\/.*)$/.test(rel)) process.exit(0);
}

// 1. Cada bloco <script> precisa compilar
const html = le('index.html'), blocos = [];
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  blocos.push({ codigo: m[1], linha: html.slice(0, m.index).split('\n').length });
const onde = e => (String(e.stack).match(/^index\.html:\d+/) || ['index.html'])[0];
for (const b of blocos)
  try { new vm.Script(b.codigo, { filename: 'index.html', lineOffset: b.linha - 1 }); }
  catch (e) { erros.push(`${onde(e)}: ${e.message}`); }

// 2. Os blocos dividem o mesmo escopo global: repetir um const/let do topo derruba o bloco inteiro no navegador
const jogo = blocos.filter(b => b.codigo.length < 400000 && !b.codigo.includes('isUnifiedPlanSupported'));
if (!erros.length)
  try { new vm.Script(jogo.map(b => b.codigo).join('\n;')); }
  catch (e) { erros.push(`conflito entre blocos <script>: ${e.message}`); }

// 3. Bibliotecas embutidas não podem ser alteradas por acidente
const resumo = t => crypto.createHash('sha256').update(t).digest('hex').slice(0, 16);
const libs = blocos.filter(b => !jogo.includes(b)).map(b => resumo(b.codigo));
confere(libs.join() === '9274bbcec8d96168,de689012f650e2ec', `Three.js ou PeerJS embutido mudou (${libs.join()})`);

// 4. Chaves de salvamento: trocar qualquer uma apaga o progresso dos jogadores
for (const k of ["KEY='vigilia1'", "SLOTS='vigilia_saves'", "CHAVE='vigilia_conv'"])
  confere(html.includes(k), `chave de salvamento ausente: ${k}`);

// 5. App instalável
try { new vm.Script(le('sw.js')); } catch (e) { erros.push('sw.js: ' + e.message); }
for (const f of ['manifest.json', 'manifest.webmanifest'])
  try { for (const i of JSON.parse(le(f)).icons) confere(fs.existsSync(path.join(raiz, i.src)), `${f}: falta ${i.src}`); }
  catch (e) { erros.push(`${f}: ${e.message}`); }

// 6. Áudio: todo arquivo do manifesto existe, tem conteúdo e a versão certa; nada sobra na pasta
try {
  const M = JSON.parse(le('audio/manifesto.json')), tem = new Set(), A = 'audio';
  const espera = { ...Object.fromEntries(Object.keys(M.efeitos).map(k => [k, k + '.mp3'])), ...Object.fromEntries(Object.entries(M.musicas).map(([k, m]) => [k, m.arq])) };
  for (const k in espera) {
    const f = path.join(raiz, A, espera[k]); tem.add(espera[k]);
    if (!fs.existsSync(f)) { erros.push('áudio ausente: ' + espera[k]); continue; }
    confere(crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 8) == M.versao[k], `áudio mudou sem atualizar o manifesto: ${espera[k]} (rode ferramentas/audio/manifesto.py)`);
  }
  for (const k in M.efeitos) for (const n in M.efeitos[k]) { const [i, d] = M.efeitos[k][n]; confere(i >= 0 && d > .05 && d < 60, `trecho inválido: ${k}/${n}`); }
  const classes = [...new Set(Object.keys(M.efeitos).filter(k => k.startsWith('classes/')).map(k => k.split('/')[1]))];
  confere(classes.length == 20, `áudio cobre ${classes.length} classes, e não 20`);
  for (const c of classes) { confere(M.efeitos[`classes/${c}/ataque`], `sem som de ataque: ${c}`); for (let i = 0; i < 10; i++) { const h = M.efeitos[`classes/${c}/habilidade${i}`]; confere(h && ['p', 'a', 'f'].every(x => h[x]), `habilidade sem preparo, ativação ou fim: ${c} ${i}`); } }
  const anda = d => { for (const e of fs.readdirSync(path.join(raiz, A, d), { withFileTypes: true })) { const f = d ? d + '/' + e.name : e.name; if (e.isDirectory()) anda(f); else if (/\.mp3$/.test(f)) confere(tem.has(f), 'áudio sem uso: ' + f); } };
  anda('');
} catch (e) { erros.push('audio/manifesto.json: ' + e.message); }

// 7. Equipe de agentes
const EQUIPE = ['game-director', 'gameplay-programmer', 'combat-designer', 'ai-engineer', 'animation-specialist', 'level-designer',
  'multiplayer-engineer', 'character-designer', 'technical-artist', 'performance-engineer', 'qa-tester'];
for (const a of EQUIPE) {
  const f = `.claude/agents/${a}.md`;
  if (!fs.existsSync(path.join(raiz, f))) { erros.push('agente ausente: ' + f); continue; }
  const cab = (le(f).match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || '';
  confere(new RegExp(`^name: ${a}$`, 'm').test(cab) && /^description: .{20,}/m.test(cab) && /^tools: \S/m.test(cab), `${f}: cabeçalho inválido`);
  confere(le(f).includes('docs/arquitetura.md'), `${f}: não aponta para docs/arquitetura.md`);
}

if (erros.length) { console.error('FALHOU\n- ' + erros.join('\n- ')); process.exit(2); }
console.log(`ok: ${blocos.length} blocos de script, bibliotecas intactas, ${EQUIPE.length} agentes`);
