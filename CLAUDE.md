# Vigília: defenda a vila

RPG de ação em terceira pessoa com defesa de vila. Roda no navegador (celular e computador), é publicado como página estática e funciona como app instalável.

- **Engine**: Three.js r128, embutido no `index.html`. Não é Unity, Unreal nem Godot.
- **Linguagem**: JavaScript puro, com HTML e CSS. Sem TypeScript, sem npm, sem etapa de build.
- **Áudio**: MP3 em `audio/`, tocados pelo bloco `SOM`; feitos em `ferramentas/audio` (Python, fora do jogo).
- **Coop**: PeerJS (WebRTC), até 6 jogadores, com o host simulando a partida.
- **Idioma**: textos do jogo, comentários e respostas em português do Brasil.

Leia `docs/arquitetura.md` antes de mexer em qualquer sistema. Problemas conhecidos: `docs/diagnostico.md`.

## Regras de toda a equipe

1. **Diagnóstico antes de mudar.** Antes de alterar um sistema do jogo, mostre ao usuário como ele funciona hoje, o que muda, o que pode quebrar e como será testado. Só edite depois do "sim".
2. **Nada do que existe se perde.** Não apague arquivos, classes, habilidades, itens, inimigos nem telas. Não reescreva um sistema que funciona para deixá-lo mais bonito.
3. **Salvamentos são sagrados.** Não mude as chaves `vigilia1`, `vigilia_saves`, `vigilia_conv` e `vigilia_graficos`. Campo novo em `S` precisa de valor padrão em `load`, porque saves antigos não o têm.
4. **Bibliotecas embutidas não se editam** (Three.js e PeerJS, as linhas gigantes do `index.html`). Busque com Grep e leia trechos; não leia o arquivo inteiro.
5. **Um de cada vez no `index.html`.** O jogo todo está nesse arquivo: agentes podem analisar em paralelo, mas só um edita por vez.
6. **Coop e celular sempre contam.** Toda mudança precisa responder: funciona para host, convidado e sozinho? Funciona com toque e no modo leve?
7. **Testado ou não concluído.** Rode os testes abaixo e relate o resultado real, inclusive falhas e o que não deu para testar.

## Testes

```
node tests/verifica.js            # 1 s, sem dependências: sintaxe, bibliotecas, saves, agentes
node tests/jogo.js                # cerca de 2 min, precisa do Playwright
node tests/jogo.js classes coop   # só alguns: abre recursos chefes bases eventos eventoscoop estradas campanha waves unicos renasce campanhacoop classes monge progresso chefe saveantigo raridades estruturas muralhas muralhascoop catalogo modelos drop unicoschefe dropcoop materiais ferreiro lojascoop runas runascoop aparencia inventario telas menu otimizacao coop efeitos invocacoes servos alvos servoscoop combate arte movimento dificuldade graficos graficoscoop celular clones som somcoop volumes
```

`tests/base.json` é a fotografia de classes, habilidades, inimigos e números. Só regrave com `--atualiza-base` quando a mudança de balanceamento foi pedida, e mostre a diferença ao usuário.

## Equipe

Para trabalho que envolve mais de uma área, use `/diretor`. Para uma área só, chame o especialista direto.

| Agente | Cuida de |
|---|---|
| `game-director` | prioridades, divisão do trabalho, conflitos entre áreas |
| `gameplay-programmer` | laço principal, movimento, progressão, itens, menus |
| `combat-designer` | dano, habilidades, runas, balanceamento |
| `ai-engineer` | inimigos, chefes, caminhos, torres, invocações |
| `animation-specialist` | movimentos de personagens e golpes |
| `level-designer` | vila, mapa, construções, composição das waves |
| `multiplayer-engineer` | salas, sincronização, saves do coop |
| `character-designer` | classes, identidade visual, equipamentos no corpo, monstros |
| `technical-artist` | materiais, shaders, partículas, luz, ícones |
| `performance-engineer` | quadros por segundo, memória, modo leve |
| `qa-tester` | testes, regressão, relatos de bug |
