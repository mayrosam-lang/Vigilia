"""Fecha o manifesto que o jogo lê: versão de cada arquivo, material de cada inimigo e o instante do primeiro som.

  python manifesto.py     (efeitos.py e musica.py já chamam sozinhos)
"""
import hashlib
import json
import os

AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.normpath(os.path.join(AQUI, '../../audio'))
ARQ = os.path.join(SAIDA, 'manifesto.json')


def fecha(M=None):
    import numpy as np
    import efeitos as E
    from confere import abre
    M = M or json.load(open(ARQ))
    arqs = {k: k + '.mp3' for k in M['efeitos']} | {k: m['arq'] for k, m in M.get('musicas', {}).items()}
    M['versao'] = {k: hashlib.sha1(open(os.path.join(SAIDA, f), 'rb').read()).hexdigest()[:8] for k, f in arqs.items() if os.path.exists(os.path.join(SAIDA, f))}
    M['materia'] = {k: E.NAT[q.split()[0]]['mat'] for k, q in E.QUEM.items()}
    # navegadores cortam (ou não) o atraso do MP3: o jogo compara este instante com o que ele mesmo mede
    x = np.abs(abre(os.path.join(SAIDA, 'interface/geral.mp3')))
    M['inicio'] = round(int(np.argmax(x > .01)) / 44100, 4)
    json.dump(M, open(ARQ, 'w'), ensure_ascii=False, separators=(',', ':'))
    return M


if __name__ == '__main__':
    M = fecha()
    print(len(M['versao']), 'arquivos,', M['inicio'], 's')
