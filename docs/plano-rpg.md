# Plano do comando 2: sistema completo de RPG

Pedido na íntegra: `pedido-2-rpg.md`. Este arquivo diz o que existe hoje, o que muda, em que ordem e como cada parte é testada. Estado de cada etapa no fim.

## Diagnóstico: o que existe hoje e o que o pedido muda

| Assunto | Hoje | Depois |
|---|---|---|
| Raridades | 7 (Comum a Mítico e Único) | 8, com Legado entre Lendário e Mítico; cor, símbolo e efeito próprios |
| Estruturas | Base até 6; Forja e Shopping até 5, presos ao nível da Base; Oficina com muros, torres e canhões separados | Base, Comerciante, Ferreiro e Muralhas, cada uma até 7, sem depender uma da outra |
| Vida do muro | Nível do muro e também nível da Base | Só o nível das Muralhas |
| Conserto | Em Ouro; fechar e abrir o jogo consertava de graça | Em Cristais, pela tela MURALHAS; a vida de cada segmento fica salva |
| Cristais | Quase tudo vem das mortes | A maior parte vem da conclusão da wave, uma vez só por wave |
| Itens que caem | Nome e atributos sorteados, fora do catálogo | Cópia de um item do catálogo da classe, com ID |
| Únicos | Qualquer chefe, 15% | Cada chefe grande, gigante ou líder tem os seus |
| Comerciante | 5 materiais, todos sempre à venda | Materiais por raridade, liberados pelo nível dele e pelo da Base |
| Ferreiro | Fabrica armas; forja qualquer item, sem teto | Fabrica armas principais, secundárias e runas; aprimora até +10 só o que está equipado |
| Runas | Golpe especial (17) e 5 passivas | Continuam, e entram as 7 elementais, encaixadas na arma |
| Aparência | 5 estágios; Comum e Incomum iguais; cinto, pulseira e brinco não aparecem | 7 estágios e Únicos próprios, todos os espaços no corpo |

Classes reais: 10 físicas (guerreiro, arqueiro, assassino, swordmaster, fuzileiro, berserker, ninja, ladino, engenheiro, monge) e 10 mágicas (mago, necromante, druida, invocador, elementalista, paladino, cavaleiro arcano, cavaleiro das sombras, ceifador, shinobi, este depois retirado). O pedido cita Feiticeiro, que não existe no jogo: nenhuma classe é criada.

## Decisões

1. **Quem valida.** O jogo é uma página estática, sem servidor. No coop quem valida é o host: saldo de Cristais, evolução, conserto e vida dos muros vivem nele, e o convidado só pede. O pedido leva o nível que o convidado viu; se outro já evoluiu, o host ignora. Ouro, materiais e itens são de cada jogador e ficam no save dele.
2. **Saves.** Nenhuma chave muda. `S.rar4` marca a conversão para oito raridades (Mítico 5 vira 6, Único 6 vira 7). Base 6, que era o máximo e dava Mítico, vira 7. As Muralhas antigas viram o nível que dá pelo menos a mesma vida. Nenhum item perde atributo.
3. **Torres e canhões** fazem parte do anel das Muralhas e acompanham o nível delas, porque Cristal só pode evoluir as quatro estruturas. Quem já tinha torre ou canhão em nível maior não perde.
4. **Shopping** continua: é a fonte existente de vestimentas e acessórios, em Ouro. Faz parte do Comerciante (mesmo nível). A banca do Comerciante vende materiais, que é a função principal.
5. **Regra de poder.** Com o mesmo nível e o mesmo aprimoramento, raridade maior é sempre mais forte. Só o aprimoramento ou o nível justificam um item menor superar um maior.
6. **Runa elemental.** O jogador tem uma runa de cada elemento, nos níveis 1 a 5, encaixada em uma arma por vez. Trocar ou vender a arma não perde a runa. O dano elemental soma ao da arma e nunca o substitui.
7. **Talentos.** O título pede árvores por classe, mas nenhuma seção diz como. As árvores atuais, que já são por classe, ficam e passam a influenciar runas e atributos novos.
8. **Lugar das coisas.** Nada muda de posição: muros, colisões, quantidade de segmentos, lojas e o renascimento ao lado da base ficam como estão. A Base 7 usa o mesmo raio da 6, porque o corredor do mapa começa logo depois.

## Etapas

Cada etapa termina com os testes dela passando, os antigos também, e commit na branch. A publicação na `main` vem no fim.

1. **Raridades.** Oito níveis, conversão de saves, símbolos e cores. Teste: save antigo com Mítico e Único, e a regra de poder em todo o catálogo.
2. **Estruturas, Cristais e Muralhas.** Sete níveis independentes, prêmio por wave uma vez só, conserto em Cristais, tela MURALHAS, vida salva. Teste: independência, desconto único, pedido repetido do convidado, recarregar sem consertar.
3. **Catálogo, drop e Únicos.** Catálogo por classe com ID, nível, descrição e origem; tabela central de drop; Únicos por chefe com passiva própria. Teste: todo item que cai existe no catálogo, distribuição medida, limite da Base, rolagem igual no coop.
4. **Comerciante e Ferreiro.** Materiais por raridade, receitas, aprimoramento até +10. Teste: todo material tem uso, cada requisito bloqueia sozinho, nada é cobrado sem entregar.
5. **Runas elementais.** Sete elementos, cinco níveis, status com duração, limite e recarga, resistências, visual e coop. Teste: 100 + 25 = 125, chefe não fica preso, efeito do convidado vale no host.
6. **Aparência e telas.** Corpo muda com cada item; inventário, habilidades e talentos mais completos e mais leves. Teste: trocar item troca o modelo, sem sobrar peça antiga; custo de abrir e tocar em cada tela.
7. **Gráficos, menu e heróis.** Otimização automática, menu inicial e seleção novos. Teste: computador e celular, com toque.
8. **Balanceamento e publicação.** Robôs no individual e no coop, bateria completa, diferença de `tests/base.json`, site publicado e testado nos dois modos.

## Riscos

- **Save antigo:** toda conversão roda uma vez só, com marca própria, e é testada com saves das versões anteriores.
- **Poder a mais:** os níveis 6 e 7 e as runas deixam o jogador mais forte; a dificuldade precisa ser medida de novo.
- **Pacote do coop:** cada campo novo precisa caber no limite e ser ignorado por quem tiver versão antiga.
- **Celular:** mais peças no corpo custam desenho; as peças do herói são unidas em poucas malhas.

## Estado

| Etapa | Estado |
|---|---|
| 1 Raridades | feita |
| 2 Estruturas, Cristais e Muralhas | feita |
| 3 Catálogo, drop e Únicos | feita |
| 4 Comerciante e Ferreiro | feita |
| 5 Runas dos sete elementos | feita |
| 6 Aparência e telas | feita |
| 7 Otimização automática, menu e heróis | feita |
| 8 Balanceamento e publicação | feita |
