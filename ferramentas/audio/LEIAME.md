# Oficina de áudio do Vigília

O jogo só lê os MP3 prontos de `audio/`. Estes programas servem para criar ou trocar sons e não rodam na partida.

| Arquivo | Para quê |
|---|---|
| `efeitos.py` | todos os efeitos: 19 classes (10 habilidades e ataque), 69 inimigos, golpes, passos, interface, ambiente |
| `musica.py` | as 17 músicas, escritas como partitura |
| `ace_step.py` | gera músicas com o ACE-Step 1.5 num servidor local e troca as do jogo |
| `manifesto.py` | atualiza versões e materiais em `audio/manifesto.json` (os três acima já chamam) |
| `confere.py` | confere arquivos, duração, picos, volume e habilidades parecidas demais |
| `sintese.py`, `instrumento.py`, `familias.py` | blocos de síntese, instrumentos e famílias de som |
| `genes.json`, `escolhas.json`, `jogo.json` | modelos escolhidos de cada família, variação escolhida de cada grupo e lista de classes e inimigos |

Precisa de Python 3.11+ com `numpy` e `scipy`, `ffmpeg`, e, no Linux, `apt install fluidsynth musescore-general-soundfont-lossless` (ou `VIGILIA_SF2` apontando para outra SoundFont).

```
python efeitos.py classes/mago      # só o mago
python musica.py chefe              # só a música de chefe
python ace_step.py --confere        # o servidor do ACE-Step responde?
python confere.py
node ../../tests/verifica.js
```

**ACE-Step 1.5**: instalação no começo de `ace_step.py`. Ele é um modelo de música, com mínimo de 10 segundos; por isso os efeitos curtos não vêm dele. Placa de vídeo é detectada pelo próprio servidor; sem placa, funciona no processador, bem mais devagar.

**Classe, habilidade ou inimigo novo**: atualize `jogo.json`, dê uma receita em `efeitos.py` e rode. `node tests/jogo.js som` acusa o que ficou sem som.
