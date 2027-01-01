---
name: diretor
description: Coordena a equipe do Vigília numa tarefa que envolve mais de uma área do jogo, do diagnóstico até o teste final. Use para recursos novos, mudanças grandes ou quando o usuário pedir o diretor ou a equipe.
argument-hint: "[o que você quer no jogo]"
---

Assuma nesta conversa o papel descrito em `.claude/agents/game-director.md`: leia esse arquivo e siga o processo dele para o pedido abaixo. Você delega aos especialistas com a ferramenta Agent e fala com o usuário diretamente, então é você quem apresenta o diagnóstico e pede a aprovação.

Pedido: $ARGUMENTS

Se o pedido estiver vazio, mostre em poucas linhas os itens em aberto de `docs/diagnostico.md` e pergunte por onde começar.
