# Arquitetura do Vigília

Referência comum de todos os agentes. Cita nomes de funções, não números de linha, porque as linhas mudam: localize com Grep em `index.html`.

## Arquivos

| Arquivo | Papel |
|---|---|
| `index.html` | O jogo inteiro: CSS, Three.js r128, PeerJS e o código (cerca de 300 KB do total de 1 MB) |
| `sw.js` | Busca sempre a versão nova e guarda cópia para jogar sem internet |
| `manifest.webmanifest` | Manifesto que o `index.html` usa |
| `tests/` | Verificação rápida, testes no navegador e fotografia dos recursos |

## A regra mais importante: camadas

O jogo cresceu por camadas. Cada bloco novo guarda a função anterior e a envolve:

```js
const coHit=hit;hit=function(e,d){ /* antes */ coHit(e,d); /* depois */ };
```

`update` tem 19 camadas; `load`, 13; `cast`, 7; `hit` e `attack`, 6. Consequências:

- **Ler só a primeira definição engana.** Ache todas: Grep por `nome=function` e `nome=(`, e leia da última para a primeira. A última é a mais externa.
- **Para estender, siga o padrão**: envolva a função num bloco `{ }` ou numa função anônima perto do fim do arquivo, ou ajuste a camada que já cuida do assunto. Não junte camadas antigas sem um pedido explícito.
- **A ordem importa.** Uma camada posterior pode sobrescrever seu valor (`BAL` redefine vida e dano das classes declaradas em `CLASSES` e `NEW`; o bloco "inimigos mais fortes" multiplica `ENEMY`).
- **Os blocos `<script>` dividem o escopo global.** Repetir um `const` ou `let` do topo derruba o bloco inteiro. `node tests/verifica.js` acusa.
- Poucas funções foram trocadas por completo, sem chamar a anterior. Em `bagPanel`, por exemplo, só vale a última versão. Confira se a camada chama a anterior antes de concluir.

## Estado

- `S`: a partida salva. Classe, nível, `gold`, `wave`, `core`, `gear`, `bag`, `mat`, `tal`, `runes`, `base`, `forj`, `cab`, `def`, `b` (construções) e, no coop, `cri` (cristais).
- Estado da sessão, fora do save: `hp`, `mana`, `sta`, `enemies`, `structs`, `allies`, `queue`, `fx`, `running` (wave em curso), `playing`, `paused`, `cds` (recargas), `buffs`.
- `fresh(classe)` cria, `load(dados)` abre e completa campos que faltam, `store()` salva no `localStorage`.

## Quadro a quadro

`loop` → `update(dt)` → `enemyAI(dt)` e `towersAI(dt)` → `ui()` a cada 100 ms → câmera → `anim` → `render3d(dt)`. O `dt` é limitado a 0,05 s. Tudo que depende de tempo usa `dt`.

## Sistemas e onde mexer

| Sistema | Dados | Funções |
|---|---|---|
| Classes (19) | `CLASSES`, `NEW`, `BAL`, `LORE`, `PAS` | `buildHero`, `figure`, `weapon`, `dress` |
| Habilidades (10 por classe) | `DEF`, `EXTRA`, `NOVAS`, `SK`, `MOTIVOS`, `TABELA` | `skill`, `cast`, `motivo`, `afeta`, `FORMAS` |
| Dano | `BAL`, `KIT`, `EL`, `RG`, `SETS` | `power`, `B(atributo)`, `strike`, `hit`, `heavy`, `runaGolpe`, `hurtHero` |
| Talentos e vantagens | `CT`, `CR`, `CR2`, `ASC`, `PERKS` | `talents`, `classTab` |
| Itens (14 espaços) | `SL`, `BASEV`, `ARSENAL`, `SHOP`, `SINGULAR`, `MATER` | `ARSENAL.catalogo`, `criaUnico`, `give`, `loot`, `equip`, `bagPanel`, `dress`, `look` |
| Inimigos | `ENEMY`, `THEMES`, `STUFF` | `plan(wave)`, `spawn`, `enemyAI`, `monster`, `reskin` |
| Caminhos | grade `GN` de 37x37, células de 2 m | `nav`, `nextCell` |
| Construções | `BUILD`, `PARTE`, `PN`, `S.def` | `makeStruct`, `skin`, `towersAI`, `vila`, `expandir`, `reparaTudo` |
| Quatro estruturas (Base, Comerciante, Ferreiro, Muralhas, 7 níveis cada) | `ERAS`, `VR`, `NOMES`, `CUSTO` | `montaBase`, `applyBase`, `juntaLojas`, `dados`, `evolui`, `pede` |
| Animação | `userData.limbs` (pernas 0 e 1, braços 2 e 3), `swing`, `pose`, `cor` (ossos), `mov` (estado) | `anim`, `mergeFig`, `move`, `caiMorto` |
| Visual | `MAT`, `STEEL`, `TX`, `ARCO` | `part`, `mesh`, `artTex`, `pop`, `ring`, `trail`, `burst`, `emit` |
| Qualidade | `high`, `low`, `nivelG` (0 a 4), `fraco` | `render3d`, `degrau`, `coLeve`, `onScreen` |
| Som | bloco `SOM` no fim do `index.html`, arquivos em `audio/`; `SFX` (sintetizado) é a reserva | `snd`, `SOM` |

`strike` é o golpe do herói (crítico, resistência, efeitos). `hit` é o dano puro, usado também por torres e veneno: quem aplica recompensa por morte é `hit`.

## Campanha das três estradas

Os seis últimos blocos `<script>` do `index.html`, nesta ordem: mapa, bases e golpes, visual dos chefes, dados e habilidades, cena final, núcleo.

- **Mapa (`MAPA`)**: vila na origem (metade do lado = raio do muro + 3, refeita por `montaVila` a cada era), passagem de 18 m de largura e um campo aberto único (`CAMPO`, contorno convexo) com a zona de combate em (0,-66), raio 30, e as três bases, todas a 62 m do centro da zona. O jogador anda livre pelo campo inteiro. `mapaDist(x,z)` diz se um ponto é andável (<=0) e `limita(p,ax,az)` segura quem sai. O relevo é cortado a 16 m da área de jogo. Norte é -z.
- **Bases muradas (`PORTAO`, `MAPA.portoes`)**: muralha redonda de raio 14 com o portão na entrada, numa estrutura só (`modeloPortao`). `muralha` só deixa passar pelo portão: inimigos sempre; o jogador, quando `acessoBase(r)` (invasão daquela base ou base já destruída). `portaoAberto(r)` abre com a wave. Use `limitaHeroi` em todo movimento do herói.
- **Ligação**: quando a base 1 ou a 3 cai, aparece a estrada que liga as três (`abreLigacao`), por onde chegam os caçadores.
- **Waves infinitas**: `plan(w)` devolve sempre os 6 inimigos com nome de cada base (`u1a` a `u3f`, 18 no total), a tropa comum de cada base (`tropaDaWave`, marcada com `@t`, prêmio pela metade) e, nas múltiplas de 5, três chefes em rodízio (`MINIS` nas 5, 15, 25...; `GRANDES` nas 10, 20, 30...). `queue` guarda `tipo@estrada` ou `tipo@estrada@t`. Não há última wave. A dificuldade fica toda em `DIF` (`[valor na wave 1, quanto sobe por wave, teto]`): `vida` e `forca` dos 18, `vidaC` e `forcaC` dos chefes, `heroi` (peso a mais nos golpes contra o jogador), `golpe` (teto suave de um golpe só, `amacia`: o que passa dessa parte da vida do herói dói menos) e `nucleo` (alívio do dano no núcleo, `pesoNucleo`). `tropa` é quantos comuns cada base manda, com `vidaT` e `forcaT`. `sala` é o que cada amigo soma: `tropa` (proporção) e `mais` (fixo) na quantidade; `vida`, `dano` e `ritmo` (pressa com que saem da fila) em pares `[primeiro amigo, cada outro]`, lidos por `pesoSala`; e `reforco` por base quando alguém entra no meio da wave (uma vez por lugar: cair e voltar não repete; nos desafios não há reforço e o aviso diz só que ficaram mais fortes). A vida no coop vem de `coSpawn` e de `vidaUni`. Nunca há mais de 50 vivos: o resto espera na fila.
- **Desafio opcional (`DESAFIOS`)**: base 1 na wave 20, base 3 na 40, base 2 na 60, sempre nessa ordem. `desafioLivre()` diz qual botão (`#desafio`) aparece ao lado de `Iniciar wave`.
- **Estado salvo em `S.camp`**: `et` é a etapa (`''` waves, `supN` super wave, `invN` invadir a base, `lidN` líder liberado, `dueN` luta contra o líder, `fim`), `d` são as bases destruídas e `evo` a evolução dos inimigos. Ao carregar, `sup` volta a `''`, `due` volta a `lid` e `fim` vira `''` (o save segue nas waves infinitas). `migra` cria o campo em saves antigos.
- **Sequência do desafio**: super wave (tropa antiga de `POVOS`, os 6 da base e os `GIGANTES`) → `fimDaWave` → invasão (`nasceBase`) → `baseCaiu` → `casa` teleporta → botão de enfrentar o líder → waves (ou `cena` depois da base 2). O desafio não gasta nem derruba o número da wave, e com o líder liberado as waves normais continuam.
- **Renascimento**: em combate (`emCombate`) cada morte espera `RENASCE` = 10 s, com contador em `#renasce`. Fora dele, 5 s.
- **Inimigos com nome (`UNICOS`)**: `uni` é o papel (`corpo`, `magia`, `tiro`), `hab` as duas habilidades (mesmas de `HAB`), `mag` marca dano mágico (`fere`: atravessa metade da defesa). `habilUnico` usa as habilidades em turnos (`vezU`); quem ataca de longe recua se encostarem (`e.fug`), `caca` procura quem luta de longe e chega pelo lado, `esq` salta de lado ao apanhar.
- **IA**: `enemyAI` segue `e.via` na faixa `e.faixa`; foca um jogador ou invocação à vista (`escolheAlvo`) e volta com `reta`. Sozinho e sem invocação, o alvo é sempre o herói. Em grupo, `pressao` conta quantos já lutam com cada um e cada jogador atrai ou afasta conforme a sua parte (a de quem luta de longe é 80% da dos outros; o Monge conta como combatente de perto, em `fichaJog`); `querLonge` dá o papel de ir atrás de quem luta de longe aos caçadores, aos atiradores com nome, a um em cada três da tropa e, em turnos de 9 s, aos chefes. A decisão se repete a cada 0,35 a 0,6 s e quem já escolheu tem preferência. Invocação aceita 2 inimigos (4 nas grandes e na torreta) e as de um dono nunca ficam com a maior parte. O alvo fica em `e.al` e vale enquanto `emFoco(e)` o devolver. `e.cac` marca caçadores, que só perseguem jogadores. Perto da vila usa `nextCell`.
- **Cena final (`cenaFinal`)**: cinco páginas de mangá em preto e branco (`pagina1` a `pagina5`, quadros de `grade`/`quadro`), depois os créditos coloridos. Tocar na folha vira a página.
- **Chefes**: dados em `CHEFES`, habilidades em `HAB`, aparência em `VISUAL`; entram em `ENEMY` como `c_<id>`.
- **Golpes**: o host chama `golpe(g)`; cada aparelho desenha (`golpeLocal`) e fere só o próprio herói. Seguem no campo `gp` do pacote; a etapa segue em `cp`.

## Coop

- O host simula; o convidado envia posição, eventos visuais e dano acumulado por inimigo (`coPend`). Cada lado manda um pacote a cada 150 ms.
- `coRole` é `'h'`, `'g'` ou `null`. `coGuest()` diz se é convidado.
- O convidado não roda `enemyAI` nem `towersAI` de verdade e não altera `S.core`, `S.wave`, `S.cri` ou construções: ele pede, o host aplica. Ouro, XP e cristais vêm do total da equipe (`soma`, `me.tot`).
- Estado novo que afeta a partida precisa ir no pacote: escreva em `coExtraPacote` (host para convidado, e vice-versa) e leia em `coApply` ou no laço do host. Campos novos devem tolerar ausência, pois host e convidado podem estar em versões diferentes por alguns minutos.
- Há dois transportes: PeerJS nos links públicos e a sala do Claude (`coPronto`), que corta pacotes acima de 4 KB em `coCabe`.
- Cada classe só pode ser usada por um jogador da sala.

## Limites conhecidos

- Celular troca `MeshStandardMaterial` por `MeshLambertMaterial` logo no início: sem brilho metálico nem relevo ali.
- O Three.js r128 é antigo: use a API daquela versão (`outputEncoding`, não `outputColorSpace`; sem `CapsuleGeometry`).
- Objetos temporários precisam de `geometry.dispose()` e `material.dispose()`. Geometrias e materiais compartilhados (`BOX`, `BALL`, `CYL`, `MAT[...]`) nunca podem ser descartados.

## Construções em poucas malhas

`juntaParadas(lista, grupo)` funde peças que não se mexem sozinhas, com a cor gravada nos vértices: usado na base e em cada loja. Os muros continuam um objeto por posição em `structs`, mas quem aparece é `anel`, uma malha por material; `loteAnel()` roda antes de cada quadro e refaz o lote quando `s.m.children[0]` de algum muro muda. Peça nova que se mexe não pode entrar nesses grupos.

## Opções gráficas

O jogador vê uma chave só, **Otimização automática** (`configG`, aba Gráfico). `GDEF` lista os valores de cada opção do motor, `GRAF` guarda o que vale agora e `aplicaG()` passa para o motor.

- **Ligada** (padrão): `TETO` é o melhor que o aparelho mostra e `GRAF` o que vale agora. `medeA` mede os quadros em jogo; se caem, `poeNivel` desce um passo de `DEGRAUS` (até três de uma vez se estiver muito lento), e sobe de novo quando há folga, esperando cada vez mais se a subida não deu certo. O degrau fica em `vigilia_auto`; aparelho fraco que nunca jogou começa no 6. O último passo fixa 30 quadros. Nunca corta habilidades, avisos de perigo, equipamentos nem enfeites do mapa.
- **Desligada**: `cheioG(0)`, tudo no máximo e sem ajuste.
- Salva na hora em `vigilia_graficos` (`v:2`). Os salvamentos `v:1`, de quando havia vinte opções, são ignorados e a chave começa ligada. No coop com a chave ligada o teto é mais baixo (`coLeve`).
- Para mudar gráficos por código, atribua `GRAF={...}` e chame `aplicaG()`.
- `dono` diz de quem é o efeito em desenho: `eu`, `out` (amigos), `ini` (inimigos), `tor` (torres). `como(dono, fn)` troca o dono durante `fn`; projéteis guardam o seu em `q.dono`.
- Todo efeito novo deve passar por `ring`, `pop`, `smoke`, `debris`, `decal`, `shell`, `part2` ou perguntar a `podeFx(posição, tipo)`. Regra de jogo nunca depende de `podeFx`.
- Avisos de golpe (`golpeLocal`) não passam por `podeFx`: o perigo sempre aparece.

## Invocações: vida, luta e volta

**Vida**: `nasceServo` dá a vida (`DIF.inv`: partes da vida do dono por tipo, mais a evolução e o bônus de invocação) e `fereServo` aplica o golpe com a defesa do dono, reduzido a `DIF.inv.dano`. Cada aparelho calcula a vida das **próprias** invocações, como faz com o herói: golpes de área por `fereServos` (chamado em `atualizaGolpes`; o projétil fere, mas não para nelas) e golpes comuns pela IA. Sem apanhar por 4 s, recuperam 6% por segundo. `barraServo` mostra a barra só em quem está ferido. Duração, recarga e dano não mudaram.

**Coop**: em `al`, o quarto valor é a vida de 1 a 9 e a letra da invocação (`codServo`, `leServo`). O host manda `tg`, dois caracteres por inimigo na ordem de `e`: dono (0 é o host, depois a ordem de `ok`) e letra da invocação, `.` se é o herói, `..` se não mira em ninguém. O convidado só apanha de golpe comum se `tg` aponta para ele (`miraEmMim`); sem o campo, vale a distância, como antes.

**Luta e volta**: procuram inimigos a até `INVOC.area` (12 m) do dono e se afastam até `INVOC.corda` (10,5 m); atrás de muro não vale (`retaT`, que também respeita a muralha das bases, `murada`). Sem alvo, voltam à vaga; `voltaServo` traz quem não chega mais perto em 3 s. `separaServos` desfaz a sobreposição que sobrar. A torreta não anda: com o dono a mais de 14 m e ninguém ao alcance, é montada de novo ao lado dele (`remonta`). Os clones do shinobi abrem para perto do inimigo (`postoClone`) e continuam batendo só quando o herói bate.

`tropa(dt)` decide alvo e dano; `formacao()` dá a cada invocação uma vaga fixa em duas alas atrás do dono (grandes ao lado, corredor da câmera livre); `andaT()` move com aceleração, separação e desvio de obstáculos (`livreT`, `retaT`) e, sem caminho reto, segue as `migalhas` (passos do dono). Só reaparece ao lado do dono a mais de 24 m ou presa por 3 s. Limites: `raise` (10) e `maxTropa()` (2 a 6), iguais aos de antes.

**Clones** (ninja): `cloneHeroi()` monta o próprio herói de novo (`heroiSolto`), com roupa, armas, runas e tamanho; `atualizaClone` refaz o clone quando `caraH()` muda. No coop, o campo `al` leva o tipo de cada invocação (`a.tp`): 0 servo, 1 gigante, 2 clone (o amigo usa o boneco do dono), 50 torreta e, nos demais, dezena = `ESPT`, unidade = gigante.

## Combate e arte das habilidades (último bloco do `index.html`, dentro de uma função; acesso por `window.COMBATE`)

- **`acao(dur, passo, fim, presa)`**: tudo que dura (golpe, projétil, área). `presa` cancela se o herói morrer. `limpaAcoes` roda ao carregar e ao ir ao menu.
- **`TABELA`**: que forma cada habilidade usa, na ordem de `SK`, com opções (`giro v=2`). Nenhuma se repete dentro da classe. `SK` continua dona de força, área, recarga e nível.
- **`FORMAS`**: uma função por jeito de executar. A soma das frações recebidas por quem fica na área é 1: a força total é sempre a de `SK`. `cast` base só cobra recarga e energia e cuida de buff e invocação.
- **`contexto(...)`**: `real` é falso para os amigos no coop. Aí a mesma forma só desenha, sem dano, cura ou movimento.
- **`COMBO`**: ataque básico de cada classe. Passos com média 1 e um último golpe de 2,2 em volta. `golpeBasico` é chamado por `attack`.
- **`POSE` / `posa(g, tipo, dur)`**: poses por cima da animação de andar. Bonecos unidos usam a tabela `P` do motor de movimento (abaixo); `POSE` segue valendo para os que não passaram por `mergeFig` (prévias do menu).

### Movimento e superfície dos bonecos

- **Ossos**: `mergeFig` junta as peças por material e cria `userData.cor` (classe `Corpo`): raiz, torso, cabeça, e em cada membro a parte de baixo (joelho, cotovelo), o pé e a mão. Os ângulos ficam em vetores (`cor.a`), não em `limbs[i].rotation`: girar `limbs` de um boneco já unido não faz nada. Peça solta (brilho, rosto, transparência) fica presa por `cor.segura(g, osso)`.
- **Motor** (`move`, bloco próprio): passada pela velocidade real com o pé parado no chão, postura da arma (`GU`), quadros-chave do golpe (`P`, traduzidos por grupo de arma em `TRAD`) e molas de peso. Ao trocar de pose, a diferença some aos poucos. Só lê o jogo: dano e tempos não dependem dele.
- **Pose nova**: uma linha em `P` (`[tempo, 'canal valor ...', curva]`, canais em `NOMES`) e o nome em `COMBO` ou `POSEF`. `window.MOVE` expõe as poses. O teste `movimento` cobra saltos, pés, contas inválidas e o quadro do acerto.
- **Superfície**: `superficie` escolhe tecido, couro, metal, pelo, osso ou pele; `pelicula` aplica no material uma textura só de 128x128 (`SUPERF`). `DETALHE.value` vai a 0 quando `low`.
- **Fila**: habilidade tocada a menos de 0,5 s do fim da recarga sai assim que puder. **Escudo**: `daEscudo(valor, tempo)` segura o dano antes da vida.
- **Arte**: `TRACO` tem um desenho por forma; `icone(cls,i)` e `splash(cls,i)` são feitos na hora e guardados. `categoria` define a cor da moldura. `ficha(cls,i)` calcula os números reais para a aba Habilidades e para `explain`.
- **Monge** (seção "Monge" do mesmo bloco): `atk` é `chi`, alcance 6,5: quatro socos que voam (`socoChi`) e uma onda de palmas no 5º, que aciona a runa. **Vendaval de punhos** (`SK.monge[9]`, `folego:1`) é contínuo: dura enquanto o dedo ou a tecla 0 segurar e gasta `sta`, a barra verde, e não energia; `cost` devolve 0 e `k` é a força com a barra cheia. Param a rajada: soltar, barra vazia, toque cancelado, perder o foco, tela aberta, pausa, morte, esquiva e outra habilidade. No coop vai só `bl: 2` no pacote enquanto dura. **Dragão celeste** usa a forma `montadragao`: anda com `C.anda` (`limitaHeroi`), por isso respeita muro e mapa. As poses são `palmas`, `surfa` e `rajada`, na tabela `P` do motor de movimento.
- **Shinobi, classe retirada**: `aposenta` (começo do arquivo) troca a classe do save para `ninja` e guarda o original na chave `vigilia_shinobi`; `converteShinobi` troca os itens pelos equivalentes e devolve os talentos. Vale para `vigilia_saves` e `vigilia_conv`.
- Habilidade nova: linha em `SK`, forma em `TABELA` e, se a forma for nova, `FORMAS`, `TRACO`, `POSEF` e `TXT`. Os testes `combate` e `arte` cobram isso.

## Áudio

- **Arquivos**: um MP3 por grupo (`classes/<classe>/habilidade0..9` e `ataque`, `inimigos/<povo>/<id>`, `combate/`, `interface/`, `ambiente/`, `musica/`), cada um com vários trechos. `audio/manifesto.json` diz onde cada trecho começa e quanto dura, a versão do arquivo (`?v=`), o material de cada inimigo e as músicas. São feitos em `ferramentas/audio` (veja o `LEIAME.md` de lá).
- **`snd(k, vol, pos)`**: porta de sempre. `k` pode ser `'nome:reserva'`: toca o gravado e, se ele ainda não carregou, o sintetizado. `pos` dá distância e lado.
- **`SOM`**: canais geral, música, efeitos, ambiente e interface, compressor e limitador no fim, no máximo 32 vozes (16 no modo leve) com prioridade, intervalo mínimo por som e variação de tom. Carrega só depois do primeiro toque, três arquivos por vez, e descarta o mais antigo acima de 110 MB (45 MB no leve).
- **Habilidades**: `SOM.inicia(C)` toca o preparo; o primeiro `C.som` é a ativação, os seguintes o corpo; `estoura` e cada acerto tocam o impacto; 0,45 s depois do último, a dissipação. Vale para o herói e para os amigos.
- **Inimigos, vida, recursos e menus**: `vigia()` olha o estado a cada 80 ms e percebe o que mudou. Por isso funciona igual para o convidado, sem nada novo na rede.
- **Música**: `situacao()` escolhe a faixa; `vinheta()` toca vitória, derrota e narrativa por cima da regra.
- Volumes em `vigilia_som`, só deste aparelho. `sw.js` guarda os MP3 no cache `vigilia-sons` e joga fora a versão antiga.

## RPG: itens, lojas, materiais e runas

- **Raridades** (`RN`, `RCOL`, 0 a 7): Comum, Incomum, Raro, Épico, Lendário, Legado, Mítico, Único. `rar4` marca a conversão de saves antigos.
- **Catálogo** (`ARSENAL.catalogo(classe)`): 734 itens por classe (244 originais e 490 das linhas de modelos), com ID, nível (`nv`), espaço, elemento (`el`) e atributos. É a única fonte do Ferreiro, do Shopping e do que cai. `ATR` diz os atributos de cada espaço para classes físicas e mágicas. Únicos ficam em `SINGULAR` e só caem do próprio chefe.
- **Modelos por classe** (`LINHAS`, bloco logo depois do arsenal): cinco linhas por classe (`DADOS`), cada uma com um foco de atributos (`FOCO`), nome, peças 3D e ícone próprios. Com o original são 6 modelos por espaço e raridade. `junta` gera os itens dentro do orçamento do original do mesmo espaço e raridade, com o mesmo preço e nível. O item leva `ln` (linha 1 a 5); armas de linha não têm elemento, e `fr` diz qual fragmento a receita pede. `veste` e `arma` montam a peça no corpo; `icone` pinta a mesma peça num canvas 2D, só quando pedida, e guarda. No coop o nome vai como `~número` da linha (`rede`), por isso a ordem de `DADOS` não pode mudar. Linha nova: uma entrada em `DADOS`, com foco que a classe ainda não use.
- **Estruturas**: só Cristais pagam. A raridade que uma loja vende é limitada por `nivelLoja()` (Base e Comerciante); fabricar pede também o Ferreiro.
- **Ferreiro**: `receita`, `pedeFab`, `fabrica`; `custoUp`, `pedeUp`, `aprimora` (só o que está equipado, até +10). Toda ação passa por `exame` e `paga`, que cobram tudo ou nada.
- **Runas elementais**: `S.rn` (nível por elemento), `S.re` (encaixe na arma principal e na secundária), `pedeRuna`, `forjaRuna`, `encaixa`, `emUso`. O dano soma ao da arma em `golpeEl`.
- **Aparência**: `look(it)` dá estágio, cor e acabamento; `dress` monta as peças por família (placa, couro, manto). `caraH()` é a assinatura: `buildHero` só remonta quando ela muda e une tudo com `mergeFig`. `heroiSolto()` monta uma cópia para prévias.
- **Curva**: tudo em `DIF`. A defesa do herói para em 55% (`hurtHero`).

## Menu inicial

Último bloco do `index.html`. `menu` chama as camadas antigas (que limpam o estado) e depois `casaM()`. `detail(k)` e `coDetalhe(k)` abrem `escolheM(k, modo)`. `PALCO` põe heróis na cena 3D: monta um por quadro, só depois de a página carregar, e vira imagem parada em aparelho lento. `comHeroi(classe, equipamento, fn)` empresta `S` para consultar uma classe sem tocar na partida.

- **Escolha de herói**: `escolheM` monta a ficha em `.rol` (rola) e o botão fora dela (`.ac`), para nunca cobrir texto. A fileira `.fita` passa por `rolaX`: o dedo usa a rolagem do navegador, o mouse arrasta ou gira a roda, e as setas só aparecem quando há mais heróis para aquele lado.
- **Celular em pé**: o jogo é girado 90 graus (`R`), mas `touch-action` vale para a tela do aparelho, então `pan-x` e `pan-y` ficam trocados. A classe `vira` em `#g` libera as duas direções. Lista nova que rola precisa entrar nessa regra (perto de `vira`).
- **Inventário**: estilos em `cssI`. Cada espaço tem `data-k`; `acendeInv([espaços])` faz brilhar onde o escolhido entra, e só quando `travaEquipar` deixa.
- **Lojas**: fundo das fichas em `--ficha` e cores de raridade em `--r0` a `--r7` (`RTX`), com um conjunto para o tema claro e outro para o escuro. Não use cor fixa de texto nessas telas.
- **Habilidades não escrevem o próprio nome na tela.** Ficam só as palavras de impacto e os avisos (sem energia, nível, escudo). O teste `telas` cobra isso.

## Mega chefes, nomeados, experiência e eventos

Três blocos de script logo depois do núcleo (antes dos gráficos). **Todos os números ficam em `PROVA`**, no começo do primeiro bloco.

- **Luta final da base** (`etapaLider()`): `plan` põe a escolta do povo (`ESCOLTA`: mini chefes, subchefes e comandantes) e o mega chefe (`MEGA`: `l1`, `l3`, `final`) por último. `esperaMega` segura a saída dele por `PROVA.atraso` segundos, ou menos se a escolta cair; `anunciaMega` treme o portão. `faseDe(e)` lê a vida (70% e 35%), então host e convidado chegam à mesma fase sem mensagem extra. `habilidades` tem uma camada com intervalos menores por fase.
- **Paciência**: depois de `PROVA.paciencia` segundos (cada herói caído encurta, `impaciente`), `marchaMega` liga `e.marcha`: o rei ignora heróis e lentidão, derruba o que estiver no caminho e bate mais forte no núcleo (`forcaMarcha`). É isso que torna a luta impossível de arrastar sem evoluir.
- **Recomendado**: `recomendado()` e `poderHeroi()` alimentam o painel `#reco`, perto do botão do desafio. Nunca impede a entrada.
- **Nomeados**: `NOMEADOS` (15) e `NOVATOS` (tipos comuns com característica). Cada um tem um `dom`; a regra fica em `DOM[dom](e,dt)` (host), no `hit` (escudo, espelho, levantar) ou em `aoMorrer`. Aparência em `VKIT.N`. Quantos por wave: `PROVA.nomeado.quando`; nas waves de chefe (múltiplas de 5) vem só um. Para criar outro: entrada na tabela, `dom`, aparência e som.
- **Experiência**: `xpDe(e)` e `xpWave(w)` são os únicos pontos que calculam. `pesoNivel` reduz o que rende lutar muito abaixo do próprio nível (piso de 30%). No coop o host calcula com a média de nível da equipe e manda o valor pronto.
- **Eventos**: `sorteiaEvento(w)` escolhe no começo da wave, só no host; nunca antes da 5, em múltiplos de 5 nem em desafios; um por wave. `S.evt={n,d}` guarda waves sem evento e sem dragão (com padrão em `load`).
- **Dragão** (`ENEMY.c_dragao`): modelo próprio, sem `limbs`, com cor nos vértices. `dragaoIA` é a máquina de estados (chega, ruge, chão, sopro, rabada, investida, sobe, no ar, cai, vai embora); `posa_` desenha a partir de estado e tempo. Acima de 3 m ninguém o atinge. Sai sozinho depois de `PROVA.dragao.fica`, sem prêmio (`some`).
- **Pacote do coop**: `en` (estado dos nomeados), `eq` (evento e tempo), `at`/`an` (avisos numerados, lidos uma vez), `dg` (dragão). Quem entra no meio recebe o estado atual, não os avisos passados.
- **Golpes com efeito no herói**: bits em `g.m`: 1 mágico, 2 puxa, 4 empurra, 8 cala. A esquiva anula todos.
