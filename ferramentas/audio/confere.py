"""Confere os arquivos de audio/ contra o manifesto: existem, abrem, não são mudos, não estouram, têm o volume e a duração
esperados, nenhum sobra e nenhum par de habilidades é igual.   python confere.py [grupo]"""
import json
import os
import subprocess
import sys
from multiprocessing import Pool

import numpy as np

from sintese import SR, volume

RAIZ = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../audio'))


def abre(f, canais=1):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', str(canais), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True)
    if b.returncode or b.stderr:
        raise ValueError(b.stderr.decode()[:200])
    x = np.frombuffer(b.stdout, '<f4').astype(float)
    return x.reshape(-1, canais) if canais > 1 else x


def marca(x):
    """Impressão digital: energia por faixa e instante."""
    k = 24
    q = np.array_split(x, k)
    m = []
    for p in q:
        X = np.abs(np.fft.rfft(p * np.hanning(len(p)), 4096)) ** 2
        b = np.geomspace(3, 1500, 21).astype(int)
        m.append([X[a:c].sum() + 1e-9 for a, c in zip(b, b[1:])])
    m = np.log(np.array(m))
    return (m - m.mean()).ravel() / (m.std() + 1e-9) / m.size ** .5


def um(a):
    nome, pos = a
    av, imp = [], None
    try:
        x = abre(os.path.join(RAIZ, nome + '.mp3'))
    except Exception as e:
        return nome, [f'{nome}: não abre: {e}'], None
    fim = max(a + d for a, d in pos.values())
    if len(x) / SR < fim - .05:
        av.append(f'{nome}: dura {len(x) / SR:.2f} s, o manifesto pede {fim:.2f}')
    if np.abs(x).max() > .999:
        av.append(f'{nome}: pico estourado {np.abs(x).max():.3f}')
    for k, (i, d) in pos.items():
        y = x[int(i * SR):int((i + d) * SR)]
        v = volume(y) if len(y) else -99
        if v < -45 or v > -8:
            av.append(f'{nome}:{k} volume {v:.1f}')
        if 'ambiente' not in nome and len(y) and np.argmax(np.abs(y) > np.abs(y).max() * .1) / SR > .5:
            av.append(f'{nome}:{k} demora {np.argmax(np.abs(y) > np.abs(y).max() * .1) / SR:.2f} s para aparecer')
    if 'habilidade' in nome:
        i, d = pos['a']
        imp = marca(x[int(i * SR):int((i + d) * SR)])
    return nome, av, imp


if __name__ == '__main__':
    M = json.load(open(os.path.join(RAIZ, 'manifesto.json')))
    q = sys.argv[1] if len(sys.argv) > 1 else ''
    with Pool() as P:
        r = P.map(um, [(n, p) for n, p in M['efeitos'].items() if n.startswith(q)], chunksize=4)
    av = [a for _, l, _ in r for a in l]
    L = [(n, i) for n, _, i in r if i is not None]
    if L:
        K = np.array([i for _, i in L])
        if len(L) > 20:   # tira o que todas têm em comum
            K = K - K.mean(0)
            K /= np.linalg.norm(K, axis=1, keepdims=True)
        C = K @ K.T - 2 * np.eye(len(L))
        i, j = np.unravel_index(C.argmax(), C.shape)
        print(f'habilidades mais parecidas: {L[i][0]} e {L[j][0]} ({C[i, j]:.2f})')
        av += [f'iguais demais: {L[a][0]} e {L[b][0]} ({C[a, b]:.3f})' for a, b in zip(*np.where(C > .97)) if a < b]
    for n, m in M.get('musicas', {}).items():
        try:
            x = abre(os.path.join(RAIZ, m['arq']), 2)
            v = volume(x, True)
            if abs(len(x) / SR - m['dur']) > .2 or not -24 < v < -13 or np.abs(x).max() > .999:
                av.append(f'{n}: dura {len(x) / SR:.2f} (manifesto {m["dur"]}), volume {v:.1f}, pico {np.abs(x).max():.2f}')
        except Exception as e:
            av.append(f'{n}: {e}')
    tem = {os.path.relpath(os.path.join(d, f), RAIZ) for d, _, fs in os.walk(RAIZ) for f in fs if f.endswith('.mp3')}
    usa = {n + '.mp3' for n in M['efeitos']} | {m['arq'] for m in M.get('musicas', {}).values()}
    av += [f'sobra: {f}' for f in sorted(tem - usa)] + [f'falta: {f}' for f in sorted(usa - tem)]
    for a in av:
        print('AVISO', a)
    print(len(r), 'grupos,', len(M.get('musicas', {})), 'músicas,', len(av), 'avisos')
    sys.exit(bool(av))
