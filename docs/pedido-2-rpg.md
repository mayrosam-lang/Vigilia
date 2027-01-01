# Comando 2 da fila: pedido original

Texto como foi enviado em 2027-01-01. Substitui o anterior, que tinha chegado cortado na seção 10: as seções 1 a 9 são iguais, a 10 veio inteira e há quatro pedidos novos no fim.

Único ponto sem regras: o título pede árvores de talentos por classe, mas nenhuma seção diz como devem ser. Sem mais detalhes do dono, as árvores atuais ficam e se ligam às runas e aos atributos novos.

---

DESENVOLVIMENTO COMPLETO E INTEGRADO DO SISTEMA DE RPG: ITENS, LOOT, RUNAS, TALENTOS, ESTRUTURAS, ECONOMIA E PROGRESSÃO

Quero que você desenvolva, reformule e integre ao meu jogo um sistema completo de RPG, envolvendo progressão de equipamentos, raridades, atributos, elementos, evolução de itens, árvores de talentos específicas para cada classe, economia, estruturas defensivas, fabricação e recompensas.

ATENÇÃO: ANTES DE COMEÇAR A IMPLEMENTAÇÃO, ANALISE TODA A ESTRUTURA DO PROJETO.

Investigue a arquitetura existente, os sistemas de personagens, classes, inimigos, Bosses, inventário, equipamentos, atributos, combate, talentos, ferreiro, comerciante, base, muralhas, waves, economia, saves e multiplayer.

Não crie sistemas isolados ou duplicados.

Aproveite a arquitetura existente e faça a integração completa. Preserve todas as funcionalidades que já estão funcionando.

Não presuma que uma classe, item, estrutura, atributo ou funcionalidade existe sem verificar o projeto.

---

1. SISTEMA DE RARIDADE DOS ITENS

Crie oito níveis de raridade:

1. Comum.
2. Incomum.
3. Raro.
4. Épico.
5. Lendário.
6. Legado.
7. Mítico.
8. Único.

Cada raridade deverá possuir:

- Identidade visual própria.
- Cor específica.
- Ícone próprio.
- Efeitos visuais de acordo com sua raridade.
- Atributos progressivamente superiores.
- Chances de obtenção diferentes.
- Possibilidade de aprimoramento no Ferreiro, respeitando os limites das estruturas.

Progressão de poder

- Comum: atributos básicos.
- Incomum: pequenos bônus adicionais.
- Raro: atributos melhores e possibilidade de bônus especiais.
- Épico: atributos elevados e efeitos adicionais.
- Lendário: atributos poderosos e propriedades especiais.
- Legado: equipamentos extremamente raros, com atributos diferenciados e efeitos exclusivos.
- Mítico: equipamentos de altíssimo nível, com atributos superiores e propriedades especiais.
- Único: equipamentos exclusivos de Bosses específicos, com identidade própria, habilidades passivas, aparência e efeitos especiais que não existem nos equipamentos comuns.

Os itens Únicos deverão possuir:

- Nome exclusivo.
- Aparência própria.
- História ou descrição especial.
- Atributos exclusivos.
- Efeitos passivos ou habilidades especiais.
- Boss específico responsável por sua obtenção.

Regra obrigatória: itens Únicos não podem ser comprados nem fabricados normalmente. São recompensas exclusivas de Bosses específicos.

Não permita que itens comuns superem equipamentos de raridade superior sem uma justificativa de progressão muito específica.

A raridade do item não deve ser confundida com seu nível de aprimoramento de +0 até +10.

---

2. SISTEMA DE ESTRUTURAS E PROGRESSÃO INDEPENDENTE

O jogo deverá possuir quatro estruturas principais:

1. Base principal.
2. Comerciante.
3. Ferreiro.
4. Muralhas.

Cada estrutura deverá possuir sete níveis de evolução independentes.

A progressão das sete primeiras raridades deverá corresponder aos níveis das estruturas:

Nível| Raridade liberada
1| Comum
2| Incomum
3| Raro
4| Épico
5| Lendário
6| Legado
7| Mítico

A raridade Único não será liberada por evolução de estrutura, pois será exclusiva de Bosses específicos.

Regras obrigatórias

- Evoluir a Base não evolui automaticamente o Comerciante.
- Evoluir a Base não evolui automaticamente o Ferreiro.
- Evoluir a Base não evolui automaticamente as Muralhas.
- Evoluir qualquer estrutura não altera o nível das outras.
- Cada estrutura possui nível, custo, requisitos e benefícios próprios.
- Todas as evoluções utilizam exclusivamente Cristais compartilhados.
- Nenhuma estrutura poderá ser evoluída utilizando Ouro.

Regras de disponibilidade

A Base determina o limite geral de raridade liberada pela progressão.

O Comerciante determina quais materiais de fabricação e aprimoramento podem ser comprados.

O Ferreiro determina quais receitas de fabricação e níveis de aprimoramento estão disponíveis.

As Muralhas determinam a capacidade defensiva e resistência dos muros.

Exemplos:

Exemplo 1:

- Base nível 7.
- Comerciante nível 3.
- Ferreiro nível 4.
- Muralhas nível 2.

Resultado:

- Base libera progressão até Mítico.
- Comerciante disponibiliza materiais até Raro.
- Ferreiro trabalha com receitas até Épico.
- Muralhas possuem benefícios defensivos do nível Incomum.

Exemplo 2:

- Base nível 7.
- Comerciante nível 7.
- Ferreiro nível 3.
- Muralhas nível 5.

Resultado:

- Comerciante pode disponibilizar materiais até Mítico.
- Ferreiro somente libera fabricação e aprimoramento até Raro.
- Muralhas possuem benefícios do nível Lendário.
- A Base continua liberando a progressão até Mítico.

Não permitir que uma estrutura libere automaticamente funções pertencentes a outra.

Itens obtidos por drop

Um equipamento de raridade superior poderá ser obtido legitimamente por drop, mesmo que o Comerciante ou Ferreiro ainda não tenha nível suficiente.

O jogador poderá manter e equipar esse equipamento, respeitando os requisitos de classe e nível do personagem.

Entretanto, o aprimoramento continuará bloqueado até que a Base e o Ferreiro possuam os níveis necessários.

---

3. ECONOMIA DO JOGO: OURO INDIVIDUAL E CRISTAL COMPARTILHADO

O jogo deverá possuir duas moedas distintas.

3.1 Ouro individual

Cada personagem terá seu próprio saldo de Ouro.

O Ouro não será compartilhado entre jogadores.

Será utilizado para:

- Comprar materiais no Comerciante.
- Fabricar armas no Ferreiro.
- Aprimorar armas e equipamentos no Ferreiro.
- Evoluir runas no Ferreiro.
- Outras funcionalidades já existentes que utilizem Ouro.

O Ouro deverá permanecer individual no modo cooperativo.

3.2 Cristal compartilhado

Criar ou integrar uma moeda chamada Cristal, compartilhada entre todos os jogadores da mesma partida.

Os Cristais serão obtidos principalmente pela conclusão de waves.

A quantidade poderá aumentar conforme:

- Número da wave.
- Dificuldade.
- Eventos especiais.
- Eliminação de Bosses.
- Desafios especiais já existentes no jogo.

Os Cristais serão utilizados exclusivamente para:

1. Evoluir a Base.
2. Evoluir o Comerciante.
3. Evoluir o Ferreiro.
4. Evoluir as Muralhas.
5. Reparar as Muralhas.

Não utilizar Cristais para comprar materiais, fabricar armas, evoluir runas ou aprimorar equipamentos.

Regras de segurança

- Recompensas por wave devem ser concedidas uma única vez.
- Impedir duplicação de Cristais por desconexão e reconexão.
- A recompensa deve ser validada pelo servidor.
- Todos os jogadores devem visualizar o mesmo saldo.
- A evolução de estruturas deve descontar Cristais uma única vez.
- Reparações também devem descontar Cristais uma única vez.
- Proteger as operações contra compras simultâneas e manipulação pelo cliente.
- Persistir corretamente o saldo no modo cooperativo.

O sistema de recompensa por wave deverá ser balanceado considerando os custos das quatro estruturas e das reparações.

---

4. ESTRUTURA MURALHAS: EVOLUÇÃO UNIFICADA E REPARAÇÃO

Adicionar uma estrutura própria chamada MURALHAS.

Essa estrutura deverá controlar todos os segmentos de muro que protegem a base.

4.1 Evolução unificada

Todos os muros deverão pertencer a uma única estrutura de evolução.

Não quero evolução individual de cada segmento.

Ao evoluir Muralhas, todos os segmentos deverão receber os benefícios simultaneamente.

Criar sete níveis:

1. Comum.
2. Incomum.
3. Raro.
4. Épico.
5. Lendário.
6. Legado.
7. Mítico.

Cada nível deverá melhorar de forma equilibrada:

- Vida máxima dos muros.
- Resistência física.
- Resistência elemental, quando aplicável.
- Resistência contra ataques especiais.
- Capacidade de proteção da base.

A evolução poderá modificar a aparência dos muros, adicionando reforços, novos materiais, detalhes e elementos visuais conforme o nível.

Não alterar indevidamente posições, colisões ou quantidade de segmentos existentes.

4.2 Custo de evolução

- Utilizar exclusivamente Cristais compartilhados.
- Não utilizar Ouro.
- O custo deverá aumentar progressivamente.
- Mostrar custo da próxima evolução.
- Mostrar saldo disponível.
- Mostrar benefícios da próxima evolução.
- Validar os requisitos antes de permitir a evolução.

4.3 Reparação das Muralhas

Criar um sistema funcional de reparação utilizando exclusivamente Cristais compartilhados.

O jogador deverá conseguir reparar os muros danificados por uma interface própria da estrutura Muralhas.

O sistema deverá:

- Identificar a vida atual de cada segmento.
- Identificar a vida máxima.
- Calcular o dano recebido.
- Calcular o custo de reparação.
- Permitir reparar todos os segmentos danificados em uma única operação.
- Restaurar a integridade dos muros.
- Atualizar o saldo compartilhado.
- Sincronizar a vida dos muros entre todos os jogadores.

O custo deverá ser proporcional à quantidade de vida perdida e considerar o nível atual das Muralhas.

Não cobrar Cristais se todos os muros estiverem com vida completa.

Não permitir reparação quando o saldo for insuficiente.

Evitar cobrança duplicada, reparação duplicada ou restauração indevida.

4.4 Integração com as waves

Os inimigos deverão conseguir atacar e danificar os muros.

Quando um segmento chegar a zero de vida, utilizar o sistema de destruição estrutural existente ou implementar uma solução compatível.

A reparação deverá restaurar os segmentos danificados sem duplicá-los ou alterar indevidamente sua posição.

A evolução deverá beneficiar todos os segmentos.

4.5 Interface das Muralhas

Apresentar:

- Nome MURALHAS.
- Nível atual.
- Raridade correspondente.
- Vida atual e máxima.
- Integridade geral.
- Situação de cada segmento.
- Botão de reparar.
- Custo de reparação.
- Botão de evoluir.
- Custo da próxima evolução.
- Benefícios da próxima evolução.
- Saldo de Cristais.
- Requisitos para as operações.

---

5. SISTEMA DE EQUIPAMENTOS PARA TODAS AS CLASSES

Criar equipamentos compatíveis com todas as classes existentes no projeto.

Antes de implementar, identifique as classes reais e suas características.

Não crie classes duplicadas ou incompatíveis com o sistema atual.

Classes de dano físico

Criar equipamentos adequados para:

- Guerreiro.
- Assassino.
- Arqueiro.
- Outras classes físicas existentes.

Atributos possíveis:

- Dano físico.
- Força.
- Velocidade de ataque.
- Chance crítica.
- Dano crítico.
- Penetração de armadura.
- Precisão.
- Velocidade de movimento.
- Resistência física.

Classes de dano mágico

Criar equipamentos adequados para:

- Mago.
- Feiticeiro.
- Invocador.
- Outras classes mágicas existentes.

Atributos possíveis:

- Poder mágico.
- Inteligência.
- Regeneração de mana.
- Redução de recarga.
- Chance crítica mágica.
- Dano crítico mágico.
- Penetração mágica.
- Resistência elemental.

Tipos de equipamentos

Criar ou integrar:

- Armas principais.
- Armas secundárias.
- Capacetes.
- Peitorais.
- Calças.
- Botas.
- Luvas.
- Anéis.
- Colares.
- Acessórios, caso o projeto possua esses espaços.

Cada equipamento deverá possuir:

- ID único.
- Nome.
- Ícone.
- Raridade.
- Classe compatível.
- Nível requerido.
- Atributos.
- Descrição.
- Origem.
- Nível de aprimoramento.
- Compatibilidade com runas, quando aplicável.

Não criar slots que não existam na arquitetura atual sem implementar corretamente sua integração.

---

6. SISTEMA DE RUNAS ELEMENTAIS

Desenvolver um sistema completo de runas inseridas nos espaços de runas existentes nas armas.

Elementos iniciais:

1. Fogo.
2. Gelo.
3. Raio.
4. Veneno.
5. Terra.
6. Luz.
7. Trevas.

Funcionamento

A arma deverá manter seu dano original.

O dano elemental será ADICIONAL ao dano original.

Exemplo:

Arma:

- Dano físico: 100.

Runa de fogo:

- Dano elemental: 25.

Resultado:

- Dano físico: 100.
- Dano de fogo: 25.
- Dano total bruto: 125 antes das resistências.

O dano elemental nunca deverá substituir o dano original da arma.

Efeitos elementais

Fogo: dano adicional e queimadura.

Gelo: dano adicional e lentidão, com congelamento somente quando balanceado.

Raio: dano elétrico adicional e possibilidade de atordoamento curto.

Veneno: dano adicional periódico e enfraquecimento.

Terra: dano adicional e possibilidade de redução de defesa.

Luz: dano adicional e efeitos especiais contra inimigos compatíveis.

Trevas: dano adicional e efeitos de enfraquecimento.

Cada elemento deverá possuir:

- Efeito visual na arma.
- Efeito durante o combate.
- Efeito de impacto nos inimigos.
- Efeito de status correspondente.
- Resistência própria.
- Interações com talentos e habilidades.

Evitar controle infinito.

Implementar duração, resistência, limites de aplicação e tempo de recarga interno.

Evolução das runas

As runas poderão evoluir no Ferreiro até o nível 5:

1. Básico.
2. Aprimorado.
3. Avançado.
4. Superior.
5. Máximo.

Cada evolução deverá aumentar o dano elemental e, quando apropriado, melhorar os efeitos especiais.

A interface deverá mostrar:

- Runa selecionada.
- Elemento.
- Nível atual.
- Próximo nível.
- Dano atual.
- Dano futuro.
- Materiais necessários.
- Ouro necessário.
- Resultado da evolução.

---

7. COMERCIANTE: VENDA DE MATERIAIS DE FABRICAÇÃO

Reformular e integrar o Comerciante ao sistema de fabricação.

O Comerciante deverá ter como função principal vender materiais, e não armas ou equipamentos prontos.

O jogador deverá utilizar seu Ouro individual para comprar materiais.

Os materiais adquiridos pertencem exclusivamente ao inventário do jogador que realizou a compra.

Categorias de materiais

Criar ou organizar materiais de acordo com as receitas reais do jogo:

- Metais.
- Materiais de fabricação.
- Componentes de armas.
- Fragmentos elementais.
- Componentes de runas.
- Materiais especiais.
- Materiais de aprimoramento.
- Recursos de raridade elevada.

Evitar confusão entre os materiais de fabricação e a moeda Cristal compartilhado.

Se houver materiais chamados cristais, utilizar nomes específicos, como fragmentos elementais ou cristais de energia.

Evolução do Comerciante

O Comerciante terá sete níveis.

Cada nível libera materiais de raridade correspondente.

O Comerciante também deverá respeitar a raridade máxima liberada pela Base.

Exemplo:

- Base nível 5.
- Comerciante nível 7.

Mesmo que o Comerciante esteja no nível 7, a compra de materiais acima da raridade liberada pela Base deverá continuar bloqueada.

Interface

Cada material deverá apresentar:

- Nome.
- Ícone.
- Descrição.
- Raridade.
- Quantidade.
- Preço em Ouro.
- Uso.
- Receitas compatíveis.

O estoque deverá estar integrado às receitas reais do Ferreiro.

Não criar materiais sem utilidade ou incompatíveis com as receitas.

---

8. FERREIRO: FABRICAÇÃO E APRIMORAMENTO

O Ferreiro deverá possuir três funções principais:

1. Fabricação de armas principais.
2. Fabricação de armas secundárias.
3. Fabricação de runas elementais.

Além disso, deverá permitir aprimorar armas e equipamentos equipados pelo personagem.

Não fabricar todos os equipamentos do jogo.

Capacetes, peitorais, calças, botas, luvas, anéis, colares e demais equipamentos deverão continuar sendo obtidos por drops ou pelas fontes existentes.

Esses equipamentos poderão ser aprimorados no Ferreiro, desde que estejam equipados no personagem principal e sejam compatíveis com o sistema de slots existente.

8.1 Fabricação de armas

Criar receitas para todas as classes existentes.

Cada receita deverá apresentar:

- ID.
- Nome.
- Tipo de arma.
- Raridade.
- Classe compatível.
- Dano base.
- Atributos.
- Materiais necessários.
- Custo em Ouro.
- Requisitos de estruturas.
- Nível necessário do personagem, se aplicável.

As armas de maior raridade deverão exigir receitas mais complexas e materiais de maior qualidade.

A dificuldade de fabricação deverá crescer progressivamente por meio de:

- Quantidade de materiais.
- Raridade dos materiais.
- Componentes especiais.
- Custo de Ouro.
- Requisitos de estruturas.

Itens Únicos não poderão ser fabricados normalmente.

8.2 Requisitos para fabricação

Para fabricar uma arma de determinada raridade, deverão ser cumpridos simultaneamente:

- Base com nível suficiente.
- Comerciante com nível suficiente para disponibilizar os materiais.
- Ferreiro com nível suficiente para liberar a receita.
- Materiais necessários no inventário individual.
- Ouro suficiente.

Se qualquer requisito não for cumprido, a fabricação deverá permanecer bloqueada.

8.3 Aprimoramento de equipamentos

Criar aprimoramento de +0 até +10.

O Ferreiro poderá aprimorar:

- Armas principais equipadas.
- Armas secundárias equipadas.
- Capacetes equipados.
- Peitorais equipados.
- Calças equipadas.
- Botas equipadas.
- Luvas equipadas.
- Anéis equipados.
- Colares equipados.
- Outros slots existentes no projeto.

Não permitir aprimoramento de equipamentos que estejam apenas no inventário.

Requisitos para aprimoramento

Para aprimorar, exigir:

- Base com nível suficiente para a raridade do item.
- Ferreiro com nível suficiente para a raridade do item.
- Ouro individual suficiente.
- Materiais necessários no inventário.

O nível do Comerciante não deverá ser requisito para aprimorar caso o jogador já possua legitimamente os materiais necessários.

O aprimoramento deverá aumentar atributos de maneira equilibrada.

Apresentar:

- Equipamento selecionado.
- Raridade.
- Aprimoramento atual.
- Próximo nível.
- Atributos atuais.
- Atributos futuros.
- Materiais necessários.
- Ouro necessário.
- Resultado esperado.

Não inventar falhas de aprimoramento se o sistema atual não possuir essa mecânica. Priorizar uma evolução segura e previsível.

Impedir consumo incorreto de materiais, perda de equipamentos, duplicação e aprimoramentos sem pagamento.

---

9. REFORMULAÇÃO COMPLETA DO DROP DOS INIMIGOS

O sistema atual apresenta itens que não correspondem corretamente aos equipamentos existentes.

Reformular o sistema utilizando uma tabela de drop centralizada e vinculada ao catálogo real de itens cadastrados.

Não criar nomes ou IDs fictícios.

Categorias de inimigos

Inimigos comuns:

- Predominância de Comum e Incomum.
- Pequenas chances de Raro e Épico conforme nível e dificuldade.

Inimigos de elite:

- Melhores chances de Raro e Épico.
- Possibilidade de Lendário conforme progressão.

Mini-Bosses:

- Melhores chances de Épico e Lendário.
- Possibilidade de Legado e outras raridades superiores conforme dificuldade.

Bosses:

- Tabelas próprias.
- Recompensas exclusivas.
- Possibilidade de itens Únicos específicos.
- Drops coerentes com a identidade do Boss.

Distribuição inicial de referência

Utilizar como referência configurável:

- Comum: 55%.
- Incomum: 25%.
- Raro: 12%.
- Épico: 5%.
- Lendário: 2%.
- Legado: 0,8%.
- Mítico: 0,2%.

Esses valores são uma referência global de distribuição entre as sete raridades de progressão.

Não aplicar indiscriminadamente a todos os inimigos.

Ajustar os pesos conforme categoria, nível e dificuldade.

A raridade Único deverá ter uma tabela separada, exclusiva de Bosses específicos. Não utilizar a chance de 0,2% como chance universal de Único.

A raridade máxima disponível no drop de progressão deverá respeitar o limite da Base, sem bloquear itens Únicos que estejam definidos legitimamente nas tabelas especiais de Bosses.

Drop individual no cooperativo

Cada jogador elegível deverá possuir sua própria rolagem individual.

Regras:

- Todos os jogadores elegíveis possuem as mesmas probabilidades.
- Não utilizar loot compartilhado em que um jogador pega o item antes dos outros.
- Não reduzir a chance individual conforme o número de jogadores.
- Cada recompensa pertence ao inventário individual.
- Impedir duplicação por reconexão ou exploits.
- Validar recompensas no servidor.
- Garantir persistência correta.

Cada Boss deverá possuir tabela própria de recompensas.

---

10. REFORMULAÇÃO DA INTERFACE DE INVENTÁRIO

Atualizar a interface mantendo a identidade visual atual.

Quando equipado um item ele modifica o personagem principal e cada item tem aparência diferente sem prejudicar ou bugar o jogo o personagem usa o que está equipado substituindo o que estava antes.

Ao selecionar um item, apresentar:

- Nome.
- Raridade.
- Ícone ou imagem.
- Nível necessário.
- Classe compatível.
- Dano.
- Defesa.
- Atributos adicionais.
- Bônus elementais.
- Nível de aprimoramento.
- Descrição.
- Origem, quando conhecida.

Faça uma otimização na aba de inventário habilidade
Talentos 

Coloca uma opção na aba de engrenagem sessão de gráficos uma opção de otimização automática para que o jogo rode em todo celular sem perder o gráfico e qualidade 

Ao finalizar faça teste para conferir se tem algum erro ou bug, se achar corrija e faça rodar no Github um teste completo de jogabilidade modo solo e individual 



Faça também uma otimização na aba inicial de menu principal e de seleção dos heróis mais detalha otimizada faça uma de menu inicial digna do meu jogo
