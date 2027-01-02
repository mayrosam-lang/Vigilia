# Diagnóstico do projeto

Feito em 1º de janeiro de 2027, com o jogo rodando no Chromium sem modificações. Os itens corrigidos depois estão marcados; os demais esperam decisão.

## Situação

Jogo completo e estável. Three.js r128 e JavaScript puro em um `index.html` de 1 MB, sem build. Tem 20 classes com 10 habilidades cada, 18 tipos de inimigo, 32 chefes, 6 construções, 14 espaços de equipamento, 17 runas, 6 eras da base, modo individual e coop para até 6. Todas as classes jogaram uma wave 15 acelerada sem erro no console.

## Problemas encontrados

### 1. Efeitos do convidado no coop (corrigido em 1º de janeiro de 2027)
Lentidão, queimadura, atordoamento e veneno aplicados por um convidado ficavam só no aparelho dele. Agora o dano contínuo vai pelo canal de dano, com a força do convidado, e lentidão e atordoamento vão no campo `ef` do pacote. Coberto pelo teste `efeitos`.
**Ainda em aberto**: empurrar e puxar inimigos (`afeta`) continuam valendo só na tela do convidado, porque o host define as posições.
**Responsável**: `multiplayer-engineer`, com `combat-designer`.

### 2. Falha ao salvar é silenciosa (médio, visto no código)
`persist()` ignora qualquer erro do `localStorage`. Com armazenamento cheio ou bloqueado, o jogador perde progresso sem aviso. Também não há como exportar um save.
**Responsável**: `gameplay-programmer`.

### 3. Manifesto impede a instalação como app (médio, visto no código)
O `index.html` usa `manifest.webmanifest`, que declara `"display": "browser"`. O Chrome só oferece instalação com `fullscreen`, `standalone` ou `minimal-ui`. O antigo `manifest.json`, com `fullscreen` e paisagem, não era usado e saiu na limpeza. Pode ter sido intencional: confirmar antes de mudar.
**Responsável**: `gameplay-programmer`.

### 4. Chamadas de desenho (médio, medido depois das três estradas)
Com 50 inimigos e 3 chefes na zona de combate: de 991 para 446 chamadas de cor, e de 535 para 278 de sombra, em relação à versão do mapa redondo. A vila com 40 inimigos por perto foi de 453 para 231 chamadas de cor e de 295 para 185 de sombra, ao juntar a base, as lojas, os NPCs e o anel de muros (`juntaParadas`, `loteAnel`). Falta medir quadros por segundo em celular real.

### 5. Pequeno vazamento ao abrir partidas (baixo, medido)
Cada `load` deixa uma geometria sem descartar. Só pesa após centenas de partidas sem recarregar. As texturas crescem nas primeiras waves, mas os caches têm limite (90 e 50).
**Responsável**: `performance-engineer`.

### 5b. Três estradas: pontos a observar
- As waves iniciais demoram mais que no mapa antigo, porque os inimigos vêm andando das bases.
- Defender colado ao portão é bem seguro: nos testes com robô, três classes venceram a campanha toda sem perder o núcleo.
- Não testados: conexão real entre aparelhos, iPhone, coop com 5 e 6 jogadores e fps em aparelho.

### 6. Manutenção (risco de longo prazo)
- `update` tem 19 camadas e `load` tem 13. Funciona, mas achar a regra que vale exige ler todas.
- O histórico do Git só tem "Add files via upload", sem descrição do que mudou. Voltar a uma versão específica é difícil.
- Não havia testes nem documentação. Agora há.

### 7. Chão preto no modo de computador (corrigido)
O céu usado como luz de ambiente era gravado sem a conversão de cor do mapa de reflexos (RGBE), e a luz estourava: chão e muros saíam pretos no modo de computador. A conversão foi acrescentada na criação de `scene.environment`. Conferido no Chromium sem placa de vídeo; falta ver num computador comum.
