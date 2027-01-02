"""Ponte com o ACE-Step 1.5: pede músicas a um servidor local do modelo e as coloca no jogo.

O ACE-Step gera MÚSICA (de 10 s a 10 min). Ele não é um gerador de efeitos: golpes, monstros e habilidades saem de efeitos.py.

  1. Instale e ligue o servidor oficial (https://github.com/ace-step/ACE-Step-1.5, Python 3.11 ou 3.12):
       git clone https://github.com/ace-step/ACE-Step-1.5.git && cd ACE-Step-1.5 && uv sync
       uv run acestep-api                          # porta 8001; baixa os modelos na primeira vez (~10 GB)
     Com GPU NVIDIA a partir de 4 GB, AMD, Intel ou Mac ele a usa sozinho. Sem GPU funciona na CPU, bem mais devagar:
       ACESTEP_INIT_LLM=false uv run acestep-api   # só o gerador, sem o planejador
  2. python ace_step.py --confere                  # o servidor responde? quais modelos e qual aparelho?
  3. python ace_step.py chefe epica                # gera essas faixas (sem nomes: todas)
     python ace_step.py --versoes 3 chefe          # três sementes; fica a de melhor medida
  Para voltar a uma faixa composta aqui: python musica.py chefe

Endereço e chave: ACESTEP_API_URL (padrão http://127.0.0.1:8001) e ACESTEP_API_KEY. Nada disto roda durante a partida: o jogo só lê os MP3 prontos.
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

import numpy as np

import musica
from confere import abre
from sintese import SR, limita, db, volume

URL = os.environ.get('ACESTEP_API_URL', 'http://127.0.0.1:8001').rstrip('/')
CHAVE = os.environ.get('ACESTEP_API_KEY', '')
BASE = 'dark fantasy video game soundtrack, cinematic orchestral score, instrumental, mature, realistic live orchestra, no vocals, '
# faixa: (pedido, andamento, tom, compasso, segundos, volume)
PEDIDOS = dict(
    tema=('main theme, solo cello opening, harp, french horns carrying a noble melody, choir, slow build', 72, 'D minor', '4', 90, -18.5),
    vila=('peaceful medieval village, flute, harp, pizzicato strings, warm, hopeful exploration', 84, 'F Major', '4', 90, -20),
    campo=('open road exploration, english horn, wide strings, frame drum, melancholic and vast', 76, 'D minor', '4', 90, -20),
    magica=('enchanted celestial city, celesta, glass harmonica, soft wordless choir, shimmering strings', 78, 'D minor', '4', 90, -20.5),
    misterio=('mysterious fog, bass clarinet, harp semitones, string tremolo, distant wordless choir, suspense', 66, 'D minor', '4', 75, -21),
    perigo=('dangerous enemy territory, low drone, muted brass, heartbeat war drum, rising tension', 92, 'D minor', '4', 75, -20),
    base_ferro=('orc war fortress dungeon, taiko drums, low brass, war horns, phrygian, brutal', 96, 'E minor', '4', 75, -19.5),
    base_brasa=('infernal temple dungeon, sitar, duduk, darbuka, cellos, phrygian dominant, heat', 104, 'A minor', '4', 75, -19.5),
    base_mortos=('haunted court of the dead dungeon, pipe organ, harpsichord, church bell, slow gothic waltz, wordless choir', 84, 'C minor', '3', 75, -20),
    combate_ferro=('battle against orcs, driving string ostinato, taiko drums, heroic french horns', 138, 'D minor', '4', 75, -17.5),
    combate_brasa=('frantic battle against demons, ethnic percussion, aggressive strings, trumpet, odd meter feel', 152, 'A minor', '4', 75, -17.5),
    combate_mortos=('battle against the undead, galloping strings, pipe organ, powerful choir, timpani', 126, 'C minor', '3', 75, -17.5),
    chefe=('boss battle, heavy march, low brass clusters, aggressive choir, huge drums, menacing', 108, 'D minor', '4', 90, -17),
    epica=('epic final battle, full orchestra and choir, soaring theme, fast war drums, triumphant and desperate', 144, 'D minor', '4', 90, -16.5),
    vitoria=('short victory fanfare, trumpets, full orchestra, glorious ending', 100, 'D Major', '4', 20, -18),
    derrota=('short defeat, lonely cello, sparse low strings, mourning, fading out', 58, 'D minor', '4', 25, -20),
    narrativa=('emotional story moment, piano and solo violin, gentle strings, bittersweet hope', 70, 'D minor', '4', 80, -19))


def chama(rota, dados=None, tempo=60):
    cab = {'Content-Type': 'application/json'} | ({'Authorization': 'Bearer ' + CHAVE} if CHAVE else {})
    q = urllib.request.Request(URL + rota, None if dados is None else json.dumps(dados).encode(), cab)
    try:
        with urllib.request.urlopen(q, timeout=tempo) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(f'o servidor recusou {rota}: {e.code} {e.read()[:200].decode(errors="replace")}') from e
    except OSError as e:
        raise RuntimeError(f'sem resposta em {URL} ({e}). O servidor do ACE-Step está ligado? Veja o começo deste arquivo.') from e


def gera(nome, semente=-1, passos=8, espera=7200):
    """Pede uma faixa, acompanha a fila e devolve (som estéreo, semente usada)."""
    pedido, bpm, tom, compasso, seg, _ = PEDIDOS[nome]
    r = json.loads(chama('/release_task', dict(prompt=BASE + pedido, lyrics='[Instrumental]', bpm=bpm, key_scale=tom, time_signature=compasso, audio_duration=seg, inference_steps=passos,
                                              audio_format='wav', batch_size=1, use_random_seed=semente < 0, seed=semente, thinking=False)))
    if r.get('error') or not (r.get('data') or {}).get('task_id'):
        raise RuntimeError(f'pedido recusado: {r.get("error") or r}')
    tarefa, t0 = r['data']['task_id'], time.time()
    while time.time() - t0 < espera:
        d = json.loads(chama('/query_result', dict(task_id_list=[tarefa])))['data']
        d = d[0] if d else {}
        if d.get('status') == 2:
            raise RuntimeError(f'o modelo falhou em {nome}: {str(d.get("result"))[:200]}')
        if d.get('status') == 1:
            o = json.loads(d['result'])[0]
            b = chama(o['file'] if o['file'].startswith('/') else '/v1/audio?path=' + urllib.parse.quote(o['file'], safe=''), tempo=300)
            with tempfile.TemporaryDirectory() as pasta:
                f = os.path.join(pasta, 'bruto')
                open(f, 'wb').write(b)
                return abre(f, 2), o.get('seed_value', '')
        time.sleep(3)
    raise RuntimeError(f'{nome}: passou de {espera} s')


def defeitos(x, seg):
    """Motivos para não usar a faixa. O silêncio das pontas não conta: prepara() o corta."""
    v = np.flatnonzero(np.abs(x).max(1) > .004)
    if not len(v):
        return ['muda']
    x = x[v[0]:v[-1] + 1]
    n, r = len(x) / SR, []
    if n < seg * (.8 if seg > 30 else .4):
        r.append(f'curta demais ({n:.0f} s de {seg})')
    if not np.isfinite(x).all():
        r.append('valores inválidos')
        return r
    if volume(x, True) < -45:
        r.append('quase muda')
    if np.mean(np.abs(x) > .999) > .002:
        r.append('distorcida')
    e = np.sqrt((x[:len(x) // SR * SR].reshape(-1, SR, 2) ** 2).mean((1, 2)))
    if (e < 1e-3).mean() > .15:
        r.append('buracos de silêncio')
    return r


def prepara(x, nome, cruza=2.5):
    """Tira silêncio das pontas, fecha o laço cruzando o fim com o começo e acerta o volume."""
    v = np.flatnonzero(np.abs(x).max(1) > .004)
    x = x[v[0]:v[-1] + 1]
    if musica.FAIXAS[nome][1]:
        k = int(cruza * SR)
        g = np.sin(np.linspace(0, np.pi / 2, k))[:, None]
        y = x[:-k].copy()
        y[:k] = y[:k] * g + x[-k:] * g[::-1]
        x = y
    lufs = PEDIDOS[nome][5]
    for _ in range(2):
        x = limita(x * db(lufs - volume(x, True)), -1.6)
    return x


if __name__ == '__main__':
    p = argparse.ArgumentParser(description='Gera músicas do Vigília com o ACE-Step 1.5')
    p.add_argument('faixas', nargs='*', choices=[[], *PEDIDOS], help='nomes das faixas (vazio: todas)')
    p.add_argument('--confere', action='store_true', help='só testa o servidor')
    p.add_argument('--versoes', type=int, default=1, help='quantas sementes por faixa')
    p.add_argument('--semente', type=int, default=-1)
    p.add_argument('--passos', type=int, default=8, help='8 no modelo turbo')
    p.add_argument('--guarda', help='pasta para guardar todas as versões geradas, em FLAC')
    a = p.parse_args()
    try:
        print('servidor:', chama('/health', tempo=15).decode()[:300])
        print('modelos:', chama('/v1/models', tempo=15).decode()[:400])
        if a.confere:
            sys.exit()
        M = json.load(open(os.path.join(musica.SAIDA, 'manifesto.json')))
        ruim = 0
        for nome in a.faixas or PEDIDOS:
            bons = []
            for i in range(a.versoes):
                t = time.time()
                x, s = gera(nome, a.semente + i if a.semente >= 0 else -1, a.passos)
                d = defeitos(x, PEDIDOS[nome][4])
                print(f'{nome} semente {s}: {time.time() - t:.0f} s', '; '.join(d) or 'ok', flush=True)
                if a.guarda:
                    os.makedirs(a.guarda, exist_ok=True)
                    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', os.path.join(a.guarda, f'{nome}_{s}.flac')], input=x.astype('<f4').tobytes(), check=True)
                if not d:
                    bons.append((abs(volume(x, True) + 16), i, x, s))
            if not bons:
                ruim += 1
                print(f'{nome}: nenhuma versão serviu, a faixa atual continua no jogo')
                continue
            _, _, x, s = min(bons)
            n, m = musica.grava(nome, prepara(x, nome), f'ACE-Step 1.5, semente {s}')
            M['musicas'][n] = m
            from manifesto import fecha
            fecha(M)
        sys.exit(1 if ruim else 0)
    except RuntimeError as e:
        sys.exit('Erro: ' + str(e))
