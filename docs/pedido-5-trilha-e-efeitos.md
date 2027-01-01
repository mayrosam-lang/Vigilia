Adicionar a fila


document:
DESENVOLVIMENTO COMPLETO DA TRILHA SONORA E EFEITOS SONOROS DO RPG 3D

Quero que você desenvolva um sistema completo de áudio profissional para o meu RPG 3D, utilizando o ACE-Step 1.5 como ferramenta de geração de músicas e conteúdos sonoros originais.

IMPORTANTE: Não quero sons genéricos, infantis, exagerados ou que pareçam pertencer a um jogo mobile simples. Quero uma identidade sonora madura, imersiva, cinematográfica e coerente com a proposta visual e narrativa do jogo.

Antes de produzir qualquer áudio, analise todas as classes, habilidades, inimigos, armas, animações, cenários, chefes e mecânicas existentes no projeto.

Não altere as características das classes ou habilidades. Os sons devem se adaptar ao funcionamento e à identidade de cada personagem.

1. TRILHA SONORA PRINCIPAL

Crie uma trilha sonora original dividida em diferentes situações:

- Tema principal do jogo.
- Música de exploração.
- Música de regiões perigosas.
- Música de masmorras.
- Música de batalhas comuns.
- Música de batalhas contra chefes.
- Música de batalhas épicas.
- Música de vitória.
- Música de derrota.
- Música de ambientes misteriosos.
- Música de áreas mágicas.
- Música de áreas sombrias.
- Música de momentos importantes da narrativa.

Cada região deve possuir uma identidade musical própria.

As músicas devem apresentar transições suaves, evitando mudanças abruptas de volume ou interrupções perceptíveis.

2. IDENTIDADE SONORA INDIVIDUAL DAS CLASSES

Analise cada classe existente e desenvolva efeitos sonoros exclusivos.

Cada classe deverá possuir uma identidade sonora que combine com:

- Sua personalidade.
- Seu estilo de combate.
- Seu elemento predominante.
- Seu tipo de arma.
- Suas animações.
- Sua velocidade de ataque.
- Seu papel dentro do jogo.

Não reutilize indiscriminadamente os mesmos efeitos entre classes diferentes.

3. SONS DAS HABILIDADES

Gere efeitos sonoros individuais para TODAS as habilidades de TODAS as classes.

Cada habilidade deverá possuir:

1. Som de preparação.
2. Som de ativação.
3. Som principal da habilidade.
4. Som de impacto, quando aplicável.
5. Som de dissipação ou encerramento, quando aplicável.

Respeite o funcionamento de cada habilidade.

Exemplos de identidade sonora:

GUERREIRO:

- Golpes pesados com espadas.
- Impactos metálicos.
- Cortes de ar.
- Energia de habilidades físicas.
- Ondas de choque.

MAGO:

- Canalização de energia.
- Sons arcanos.
- Explosões mágicas.
- Manipulação elemental.
- Ressonância de feitiços.

ARQUEIRO:

- Cordas de arco.
- Projéteis atravessando o ar.
- Impactos de flechas.
- Habilidades de precisão.
- Disparos especiais.

ASSASSINO:

- Cortes rápidos.
- Movimento furtivo.
- Golpes precisos.
- Deslocamentos instantâneos.
- Impactos secos e discretos.

INVOCADORES:

- Portais de invocação.
- Sons de materialização.
- Chamados mágicos.
- Sons individuais das criaturas invocadas.
- Efeitos de comando.
- Dissipação das invocações.

Esses exemplos são referências. Faça a adaptação para TODAS as classes reais do projeto, inclusive as classes que invocam criaturas.

4. SISTEMA DE ÁUDIO DOS INIMIGOS

Todos os inimigos precisam possuir efeitos sonoros coerentes com sua aparência, tamanho, natureza e comportamento.

Crie sons individuais para:

- Respiração.
- Vocalizações.
- Rugidos.
- Movimentação.
- Ataques.
- Habilidades especiais.
- Recebimento de dano.
- Morte.
- Invocação de criaturas.
- Transformações.
- Chefes e inimigos especiais.

Um esqueleto não deve possuir a mesma identidade sonora de uma criatura demoníaca, um animal ou um chefe gigantesco.

Chefes precisam apresentar identidade sonora marcante, transmitindo força, ameaça e presença.

5. SISTEMA DE COMBATE REALISTA

Desenvolva uma biblioteca completa de sons de combate:

- Espadas colidindo.
- Escudos recebendo impactos.
- Armaduras metálicas.
- Golpes corporais.
- Pancadas.
- Flechas.
- Projéteis.
- Explosões.
- Magias.
- Impactos no chão.
- Destruição de objetos.
- Sons de esquiva.
- Bloqueios.
- Contra-ataques.
- Acertos críticos.

Os sons devem acompanhar precisamente as animações.

O som de impacto deve ocorrer no momento exato em que o golpe atinge o alvo, não simplesmente quando a animação começa.

6. EQUILÍBRIO E QUALIDADE SONORA

Não permita que os efeitos sonoros cubram completamente a música ou outros elementos importantes.

Implemente:

- Controle de volume individual.
- Limitação de picos de áudio.
- Normalização de volume.
- Variação natural de efeitos repetidos.
- Controle de sons simultâneos.
- Atenuação de sons conforme a distância.
- Posicionamento de áudio 3D.
- Áudio espacial quando suportado.
- Redução inteligente de sons repetitivos.

Evite reproduzir dezenas de sons iguais simultaneamente.

Utilize pequenas variações de pitch, intensidade e versões alternativas para evitar repetição artificial.

7. ORGANIZAÇÃO DOS ARQUIVOS

Organize os arquivos de maneira profissional:

Audio/
Music/
MainTheme/
Exploration/
Combat/
Bosses/
Victory/
Defeat/

Classes/
    Warrior/
    Mage/
    Archer/
    Assassin/
    Summoner/

Enemies/
    Monsters/
    Undead/
    Beasts/
    Demons/
    Bosses/

Combat/
    Weapons/
    Impacts/
    CriticalHits/
    Blocks/
    Dodges/
    Explosions/

Environment/
    Forest/
    Dungeon/
    Village/
    Caves/

UI/
    Menu/
    Inventory/
    Skills/
    Notifications/

Adapte os nomes das pastas às classes e categorias realmente existentes no projeto.

8. INTEGRAÇÃO E TESTES

Integre todos os sons aos eventos reais do jogo.

Não basta gerar os arquivos: eles precisam estar conectados às respectivas animações, habilidades, inimigos e eventos.

Verifique:

- Sincronização entre animação e áudio.
- Ausência de sons duplicados.
- Ausência de arquivos inexistentes.
- Ausência de erros de carregamento.
- Desempenho durante batalhas com muitos inimigos.
- Funcionamento em modo individual e cooperativo.
- Compatibilidade com os dispositivos suportados pelo jogo.

Não deixe efeitos sonoros desconectados ou sistemas incompletos.

Faça testes reais de combate e corrija os problemas encontrados.

OBJETIVO FINAL:

Transformar o áudio do meu RPG em uma experiência cinematográfica e imersiva, com identidade sonora própria para cada classe, habilidade, inimigo e ambiente.

Preserve todos os sistemas existentes e não remova funcionalidades para implementar o áudio.
