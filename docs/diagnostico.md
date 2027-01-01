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
O `index.html` usa `manifest.webmanifest`, que declara `"display": "browser"`. O Chrome só oferece instalação com `fullscreen`, `standalone` ou `minimal-ui`. O `manifest.json`, com `fullscreen` e paisagem, não é usado. Pode ter sido intencional: confirmar antes de mudar.
**Responsável**: `gameplay-programmer`.

### 4. Chamadas de desenho (médio, medido depois das três estradas)
Com 50 inimigos e 3 chefes na zona de combate: de 991 para 446 chamadas de cor, e de 535 para 278 de sombra, em relação à versão do mapa redondo. A vila vazia segue em cerca de 440, das quais 318 são construções e lojas: juntar as peças de cada loja é o próximo ganho. Falta medir quadros por segundo em celular real.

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

### 7. Chão preto com GPU por software (a conferir)
No Chromium sem placa de vídeo, chão e muros aparecem pretos ou estourados no modo de computador; some ao desligar `scene.environment` e não ocorre no modo celular. Provável limite do ambiente de teste. Vale abrir uma vez num computador comum para confirmar.
**Responsável**: `technical-artist`.

## Ordem sugerida

1. Empurrar e puxar do convidado no coop (resto do item 1).
2. Aviso de falha ao salvar e exportação do save (item 2).
3. Manifesto (item 3), depois de confirmar a intenção.
4. Medir em celular real e então decidir sobre desempenho (item 4).

Separar o `index.html` em módulos não é recomendado agora: o risco é alto e não traz nada ao jogador.

## Por que não instalamos o Claude Code Game Studios inteiro

Ele traz 49 agentes, mais de 70 comandos e ganchos feitos para projetos novos em Godot, Unity, Unreal ou web com TypeScript e build. Aqui a maior parte ficaria sem uso ou pediria arquivos que o jogo não tem. Foram adaptadas as ideias que servem: diretor que delega, domínios separados, conflito resolvido por quem está acima, aprovação antes de editar e verificação automática depois de cada edição.

Referência: <https://github.com/Donchitos/Claude-Code-Game-Studios>, licença MIT, Copyright (c) 2026 Donchitos.
