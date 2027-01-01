# Reforma das habilidades, combate, invocações e gráficos

Pedido do dono do jogo. Regra dele: um comando por vez, terminado e testado antes do próximo; corrigir bugs sem mudar o jogo. Nada do que existe se perde: classes, limites, custos, recargas, saves e coop continuam iguais.

## Auditoria (estado inicial)

- 20 classes, 10 habilidades cada (`SK[classe][i] = [nome, ícone, recarga, nível de mana, {v,r,k,aim,slow,dash,n}]`), liberadas por nível. Custo em mana por `cost(i)`; ataque básico e esquiva não gastam mana.
- As 200 habilidades saem de 11 moldes (`v`): slash, quake, meteor, shots, rain, storm, ice, summon, clone, heal, buff. Muitas são o mesmo golpe com outro nome (ex.: "r5 k3.5 slash" aparece em 9 classes). `motivo(nome)` dá o efeito extra pelo nome (lento, queima, puxa, empurra, atordoa, prende, rouba vida).
- Talentos, runas (`RG`), secundárias e atributos entram por `B(...)`, `T('m'+i)` e por camadas em volta de `cast`. Nomes das habilidades são chave de runas, arte (`skillArt`) e descrição: não renomear sem atualizar tudo.
- Ataque básico: corpo a corpo acerta até 3 no alcance, em qualquer direção, com a mesma animação; a cada 5 golpes vem um forte. De longe, cada classe só muda o projétil.
- Invocações (`allies`, `tropa`): limite `maxTropa()` (2 a 6), 30 s no máximo, dano do exército inteiro limitado. Giram em círculo fixo, sem olhar parede nem umas às outras.
- Coop: cada ataque ou habilidade vira um evento curto (`coGrava`) que o outro aparelho desenha em `coDesenha`, sem dano. Invocações seguem no campo `al`.
- Gráficos: um único botão alto/leve, não fica salvo. O jogo baixa a qualidade sozinho (`degrau`) se os quadros caírem.

## Etapas

Marque aqui ao terminar cada uma (feita = testada, publicada e conferida no site).

- [x] 1. Configurações: abas, seção "Otimização de desempenho", salvar e restaurar padrão
- [x] 2. Invocações: formação inteligente
- [x] 3. Ataque básico próprio de cada classe, com fila de comandos
- [x] 4. Habilidades: mecânica própria para cada uma das 200
- [x] 5. Splash arts e ícones por habilidade, com marca de função, e painel de informações
- [x] 6. Desempenho no celular, bateria final e relatório
- [x] 7. Balanceamento e escalonamento dos inimigos: "difícil, porém não impossível de ganhar" (pedido do dono). Medir com o combate novo pronto, sozinho e no coop
- [x] 8. Final de tudo: rodar no GitHub, individual e coop, sem travamentos nem erros; corrigir o que aparecer

## Fila de comandos

1. Reforma das habilidades, combate, invocações e gráficos (este documento): concluída e publicada, ver `relatorio-reforma.md`.
2. Sistema de RPG (itens, loot, runas, talentos, estruturas, economia): texto em `docs/pedido-2-rpg.md`. Só começa com o comando 1 terminado, testado e publicado.
3. Jogo mais difícil e balanceado, com mais inimigos, e dificuldade maior a cada jogador que entra na sala: feito. Passou à frente do item 2, que espera o resto do texto do dono.

## Medições do item 3

Robôs que andam, desviam, evoluem a vila e compram itens. Antes, com a vila evoluída, guerreiro venceu as 60 waves sem perder nenhuma.

| Robô | Derrotas até vencer o chefe final |
|---|---|
| Guerreiro, mediano | 3 |
| Elementalista, mediano | 4 |
| Ladino, mediano | 6 |
| Paladino, joga mal | 1 (em outras rodadas com números parecidos, 6) |

O resultado varia bastante com a sorte nos itens.

| Inimigos na wave | 1 jogador | 2 | 4 | 6 |
|---|---|---|---|---|
| 30 (era 21 no solo) | 60 | 78 | 111 | 144 |
