# Comando 6: telas do celular e mais modelos de itens

Na fila, depois dos comandos 4 e 5 (áudio).

## Texto do pedido

> Nesta parte onde seleciona os personagens deixe tudo um pouco mais minimizado para otimizar
> A opção onde está marcada todos eu não consigo ver todos só os que tão na tela faça de forma que ao clicar em todos tenha a opção de arrastar os heróis para o lado para poder ver os outros e nas outras abas também.
>
> Foto 2
>
> As informações estão se sobrepondo otimize e deixe um pouco mais simples.
> Porém preservando tudo.
> Acrescenta a opção de que quando clicar no item o local onde ele pode ser equipado brilhe para facilitar entender qual item é.
>
> Foto 3
> Quando ativar habilidades de todos os heróis não precisa aparecer o nome na tela tire isso
>
> Foto 4
>
> Muito pouca opção de item quero ao menos 6 modelos de itens para cada raridade os itens únicos mantém como está esses novos itens deve ser feito para todas as classes sendo para cada classe itens diferentes que de acordo com a classe cada personagem jogável, com aparência e modelo diferente com foco de status diferentes proporcionando builds diferentes para cada classe e para cada raridade de item menos os únicos mantém como estão mas sempre respeitando o que já tem no jogo
>
> Após tudo isso teste o jogo no Github e veja se está tudo certo

## O que as fotos mostram (celular em pé, com o jogo girado de lado)

1. **Escolha seu herói**, aba "Todos": a fileira de baixo mostra 9 heróis (Guerreiro a Ceifador) e não arrasta até os outros 11. O painel da direita fica apertado: o botão "Jogar com" cobre as últimas linhas e as barras encostam nos números. Suspeita a conferir: com o jogo girado por CSS, o gesto do dedo não rola a fileira na direção esperada.
2. **Inventário**, mochila vazia: nomes dos espaços quebrados no meio ("Armadu/ra", "Escud/o", "Pulsei/ra"), coluna direita cortada ("Amulet", "Brinco", "Anel"), abas de filtro cortadas ("Ru…").
3. **Em jogo**: "Flecha trovão" em letras grandes no centro ao usar a habilidade. Tirar em todas as classes.
4. **Comerciante**, Acessórios: um modelo por espaço e por raridade (fileiras I a VII). Também visível: a ficha cinza deixa o nome e a raridade do item quase ilegíveis e há um degradê claro atrás do botão de compra.

## Cuidados

- Pelo menos 6 modelos por raridade, por classe, com aparência e foco de status diferentes; Únicos ficam como estão.
- Itens de saves antigos continuam valendo, com o mesmo ID e os mesmos números.
- Conferir ferreiro, comerciante, saque, coop e `tests/base.json`.
