"""Trilha original do Vigília: partituras escritas aqui, tocadas com instrumentos gravados e mixadas.

  python musica.py            todas as faixas
  python musica.py chefe      só uma

Um tema (TEMA) em ré menor volta transformado em quase todas. Cada povo inimigo tem a própria escala e a própria
orquestra: Presa de Ferro (frígio, tambores e trompas), Brasa Viva (frígio dominante, cordas dedilhadas e palhetas),
Corte dos Mortos (menor harmônica em três tempos, órgão, sinos e coro).
"""
import json
import os
import re
import subprocess
import sys
from multiprocessing import Pool

import numpy as np
from scipy import signal

import instrumento as I
from sintese import SR, db, limita, n_, pa, realce, ruido, semente, volume, lento
import sintese

SAIDA = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../audio'))
PC = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
TIPO = {'': (0, 4, 7), 'm': (0, 3, 7), '5': (0, 7), 'sus4': (0, 5, 7), 'sus2': (0, 2, 7), 'dim': (0, 3, 6), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'maj7': (0, 4, 7, 11), 'add9': (0, 4, 7, 14), 'm9': (0, 3, 7, 14), 'b2': (0, 1, 7)}


def pc(t):
    return (PC[t[0]] + t.count('#') - t[1:].count('b')) % 12


def acorde(t):
    """'Bbmaj7/D' -> (classe do baixo, [classes])"""
    t, _, b = t.partition('/')
    r, k = re.match(r'([A-G][#b]?)(.*)', t).groups()
    return pc(b or r), [(pc(r) + i) % 12 for i in TIPO[k]]


def midi(t):
    m = re.match(r'([A-G][#b]*)(-?\d)', t)
    return pc(m[1]) + 12 * (int(m[2]) + 1) - (12 if m[1][0] == 'C' and 'b' in m[1] else 0)


def canto(txt, sobe=0, v=96, liga=.97, ini=0.):
    """'A4:1.5 D5:.5 -:2' -> notas em tempos. | é só enfeite; ^ acentua."""
    t, o = ini, []
    for p in txt.replace('|', ' ').split():
        n, d = p.split(':')
        d = float(d)
        if n != '-':
            o.append((t, d * liga, midi(n.strip('^')) + sobe, v + (14 if '^' in n else 0)))
        t += d
    return o


def fecha(pcs, perto, lo, hi):
    """Vozes do acorde mais próximas das anteriores, dentro da tessitura."""
    o = []
    for i, p in enumerate(perto):
        c = [n for n in range(lo, hi + 1) if n % 12 in pcs and n not in o]
        o.append(min(c, key=lambda n: (abs(n - p) + (.6 if n % 12 in [q % 12 for q in o] else 0))))
    return sorted(o)


class Peca:
    def __init__(s, nome, bpm, acordes, tempos=4, sala='salao', lufs=-18.5):
        s.nome, s.b, s.T, s.sala, s.lufs = nome, 60 / bpm, tempos, sala, lufs
        s.ac = acordes.replace('|', ' ').split()
        s.n = len(s.ac)
        s.dur = s.n * tempos * s.b
        s.pistas = []
        semente(nome)

    # ----- geradores de notas (em tempos) -----
    def almofada(s, centro=(57, 62, 65), lo=50, hi=76, v=78, de=0, ate=None, prende=.995):
        o, per = [], list(centro)
        for i, a in enumerate(s.ac):
            per = fecha(acorde(a)[1], per, lo, hi)
            if de <= i < (ate or s.n):
                o += [(i * s.T, s.T * prende, n, v) for n in per]
        return o

    def baixo(s, ritmo='x...', lo=36, v=92, de=0, ate=None, liga=.9, oitava=False):
        """ritmo: x fundamental, o quinta, u oitava acima, - sustenta; cada sinal divide o compasso por igual."""
        o, p = [], s.T / len(ritmo)
        for i in range(de, ate or s.n):
            b, t = acorde(s.ac[i])
            n = lo + (b - lo) % 12
            q = next((c for c in t if (c - b) % 12 in (6, 7, 8)), b)
            for j, c in enumerate(ritmo):
                if c in 'xou':
                    k = 1
                    while j + k < len(ritmo) and ritmo[j + k] == '-':
                        k += 1
                    m = n if c == 'x' else n + 12 if c == 'u' else n + (q - b) % 12
                    o.append((i * s.T + j * p, p * k * liga, m, v + (10 if j == 0 else 0)))
                    if oitava:
                        o.append((i * s.T + j * p, p * k * liga, m - 12, v))
        return o

    def arpejo(s, desenho='01234321', lo=50, v=80, de=0, ate=None, liga=1.2, voltas=1):
        """Graus do acorde empilhados a partir de lo; . é pausa."""
        o, p = [], s.T / len(desenho) / voltas
        for i in range(de, ate or s.n):
            b, t = acorde(s.ac[i])
            e = sorted({lo + (c + 12 * k - lo) % 12 + 12 * k for c in t for k in range(3)})
            for w in range(voltas):
                for j, c in enumerate(desenho):
                    if c != '.':
                        o.append((i * s.T + (j + w * len(desenho)) * p, p * liga, e[int(c) % len(e)], v + (12 if j == 0 else 0)))
        return o

    def bate(s, desenho, nota, v=100, de=0, ate=None, cada=1, fase=0):
        """Percussão: X forte, x normal, . silêncio, r rufo. O desenho ocupa `cada` compassos."""
        o, p = [], s.T * cada / len(desenho)
        for i in range(de, ate or s.n, cada):
            for j, c in enumerate(desenho):
                t = (i + fase) * s.T + j * p
                if c in 'Xxo':
                    o.append((t, p, nota, {'X': v + 18, 'x': v, 'o': v - 28}[c]))
                elif c == 'r':
                    o += [(t + k * p / 4, p / 4, nota, v - 30 + k * 7) for k in range(4)]
        return [q for q in o if q[0] < s.n * s.T]

    # ----- pistas -----
    def toca(s, prog, notas, nivel=-22, pan=0., sala=.3, banco=0, dinamica=None, antes=0., corta=60, brilho=0., solto=.007, cc=()):
        """dinamica: [(compasso, 0..1)] vira expressão contínua. antes: segundos de antecipação (arco lento)."""
        if not notas:
            return
        r = sintese.R
        nn = [(max(0, a * s.b - antes + r.normal(0, solto)), d * s.b + antes * .6, n, v + r.normal(0, 4)) for a, d, n, v in notas]
        c = list(cc)
        if dinamica:
            x, y = zip(*dinamica)
            g = np.linspace(0, s.n, s.n * 16 + 1)
            for t, v in zip(g, np.interp(g, x, y)):
                c += [(t * s.T * s.b, 11, 127 * v)] + ([(t * s.T * s.b, 2, 20 + 107 * v)] if banco >= 17 and banco < 60 else [])
        s.pistas.append((prog, banco, nn, c, nivel, pan, sala, corta, brilho))

    def som(s, t, x, nivel=-22, pan=0., sala=.3):
        """Gravação ou ruído solto no tempo t (em tempos)."""
        s.pistas.append((None, t * s.b, x, None, nivel, pan, sala, 40, 0))

    def mixa(s, fim=None):
        """fim None: laço exato (a cauda volta para o começo). fim em segundos: termina sozinha."""
        cauda = 5.
        N = n_(s.dur + cauda)
        seco, molhado = np.zeros((N, 2)), np.zeros((N, 2))
        for prog, banco, nn, c, nivel, pan, sala, corta, brilho in s.pistas:
            if prog is None:
                x = np.zeros((N, 2))
                i = n_(banco) if banco > 0 else 0
                m = min(len(nn), N - i)
                x[i:i + m] = nn[:m, None]
            else:
                x = I.toca(prog, nn, s.dur, banco, cc=c, cauda=cauda + .01)[:N]
            x = np.stack([pa(x[:, k], corta) for k in (0, 1)], 1)
            if brilho:
                x = np.stack([realce(x[:, k], 3500, brilho, .6) for k in (0, 1)], 1)
            x *= db(nivel - volume(x, True))
            # panorama: aproxima os canais e desloca
            l, r_ = np.cos((pan + 1) * np.pi / 4) * 2 ** .5, np.sin((pan + 1) * np.pi / 4) * 2 ** .5
            x = np.stack([x[:, 0] * l, x[:, 1] * r_], 1)
            seco += x * (1 - sala * .4)
            molhado += x * sala
        h = salao(s.sala)
        w = np.stack([signal.fftconvolve(molhado[:, k] + .25 * molhado[:, 1 - k], h[:, k])[:N] for k in (0, 1)], 1)
        y = seco + w * 1.1
        y = np.stack([realce(realce(y[:, k], 280, -1.5, .8), 9000, 2., .7) for k in (0, 1)], 1)
        if fim is None:
            L = n_(s.dur)
            y[:N - L] += y[L:]
            y = y[:L]
        else:
            y = y[:n_(fim)]
            k = n_(min(2.5, fim / 3))
            y[-k:] *= np.linspace(1, 0, k)[:, None] ** 1.5
        y *= db(s.lufs + 1 - volume(y, True))
        y = np.tanh(y * 1.25) / 1.25          # cola: segura os ataques sem achatar
        if fim is None:                          # limita enxergando a emenda
            k = n_(.5)
            z = limita(np.concatenate([y[-k:], y, y[:k]]) * db(s.lufs - volume(y, True)), -1.6)[k:-k]
        else:
            z = limita(y * db(s.lufs - volume(y, True)), -1.6)
        return z


_h = {}


def salao(tipo):
    if tipo not in _h:
        rt, tom, pre = {'salao': (2.3, 3800, .024), 'catedral': (4., 2900, .035), 'campo': (1.5, 3500, .02), 'caverna': (3., 1700, .03)}[tipo]
        g = np.random.default_rng(11)
        t = np.arange(int(rt * SR)) / SR
        y = np.zeros((len(t) + int(pre * SR), 2))
        for lo, hi, k in ((120, 500, 1.1), (500, 2000, 1.), (2000, 6000, .7), (6000, 14000, .4)):
            sos = signal.butter(2, [lo, hi], 'band', fs=SR, output='sos')
            for c in (0, 1):
                y[int(pre * SR):, c] += signal.sosfilt(sos, g.standard_normal(len(t))) * np.exp(-6.9 * t / (rt * k)) * np.minimum(1, t / .02) / (1 + ((lo * hi) ** .5 / tom) ** 1.4)
        _h[tipo] = y / np.sqrt((y ** 2).sum(0))
    return _h[tipo]


# ---------- naipes prontos ----------
def cordas(p, v=78, nivel=-23, din=None, de=0, ate=None, rapido=False, tremolo=False, graves=True):
    k = 44 if tremolo else 48 if rapido else 49
    a = .09 if k == 49 else .03
    p.toca(k, p.almofada((62, 65, 69), 57, 81, v, de, ate), nivel, -.35, .45, 21, din, a)
    p.toca(k, p.almofada((50, 57, 62), 48, 66, v, de, ate), nivel - 1, .2, .4, 31, din, a)
    if graves:
        p.toca(k, p.baixo('x---', 36, v, de, ate, .99), nivel, .4, .35, 41, din, a)


def solo(p, prog, notas, nivel=-20, pan=0, sala=.4, banco=0, din=None, antes=.03):
    p.toca(prog, notas, nivel, pan, sala, banco, din, antes, 120)


def tambores(p, des, nivel=-20, de=0, ate=None, v=100, cada=1):
    """Dois taikos e bumbo de orquestra."""
    p.toca(116, p.bate(des[0], 41, v, de, ate, cada), nivel, -.15, .4, corta=35)
    if len(des) > 1:
        p.toca(116, p.bate(des[1], 50, v - 12, de, ate, cada), nivel - 4, .25, .4, corta=50)
    if len(des) > 2:
        p.toca(116, p.bate(des[2], 38, v, de, ate, cada), nivel - 1, 0, .45, banco=8, corta=30)


def pratos(p, compassos, nivel=-27, rev=True):
    for c in compassos:
        p.som(c * p.T, I.crua('MCym1 crash mf2'), nivel, .1, .4)
        if rev and c > 0:
            x = I.crua('ReverseCymbal')
            p.som(c * p.T - len(x) / SR / p.b, x, nivel - 2, -.1, .4)


T1 = 'A4:1.5 D5:.5 D5:1 E5:1 | F5:1.5 E5:.5 D5:2 | C5:1.5 D5:.5 E5:1 C5:1 | A4:4'
T2 = 'Bb4:1.5 D5:.5 D5:1 F5:1 | G5:1.5 F5:.5 E5:1 D5:1 | E5:1.5 F5:.5 E5:1 C#5:1 | D5:4'
TEMA = T1 + ' ' + T2
HARM = 'Dm Bb C F/A Gm Gm A7 Dm'


# ============ faixas ============
def tema():
    """Menu: violoncelo sozinho, a vila acorda, o exército inteiro canta o tema."""
    p = Peca('tema', 72, f'Dm Bbmaj7 Gm9 A {HARM} {HARM} Bb C Dm Dm', lufs=-18.5)
    d = [(0, .45), (4, .55), (11.8, .75), (12, .95), (19, 1), (21, .8), (24, .45)]
    p.toca(46, p.arpejo('01234543', 50, 74, 0, 12) + p.arpejo('02345420', 50, 70, 20), -25, .3, .5)
    cordas(p, 80, -23.5, d, 2)
    solo(p, 42, canto('-:16 ' + TEMA, -12, 92), -20, .15, .45, 17, [(0, .6), (4, .75), (11, .95), (12, .6), (24, .6)])
    p.toca(60, canto('-:48 ' + TEMA, -12, 104) , -19.5, -.3, .5, 17, [(0, .7), (12, .85), (19, 1), (24, .6)], .04)
    p.toca(48, canto('-:48 ' + TEMA, 0, 96), -21, -.35, .45, 21, [(0, .8), (24, .8)], .03)
    p.toca(52, p.almofada((57, 62, 69), 53, 74, 92, 12, 22), -23, 0, .65, dinamica=d, antes=.08)
    p.toca(58, p.baixo('x---', 29, 92, 12, 20), -24, .2, .35, dinamica=d)
    tambores(p, ['X.....x.x...x...', '......x...x...xx'], -23, 12, 20, 92)
    p.toca(47, p.bate('X......r', 38, 96, 11, 12) + [(48, 2, 38, 118), (64, 2, 38, 112), (80, 3, 38, 112)], -24, .1, .5)
    pratos(p, [12, 20])
    solo(p, 73, canto('-:80 D5:2 F5:1 E5:1 | G5:2 E5:2 | D5:4', 0, 84), -24, .25, .55, 17, [(0, .7), (24, .7)])
    return p.mixa()


def vila():
    """Exploração, perto de casa: flauta, harpa, pizzicato. O tema em modo claro."""
    h = 'F C/E Dm Bb F C Bb C'
    p = Peca('vila', 84, f'{h} Dm Am Bb F Gm F/A Bb C {h} Dm Am Bb F Gm C F F', sala='campo', lufs=-20)
    p.toca(46, p.arpejo('0246.542', 53, 72), -24, .35, .45)
    m = 'C5:1.5 F5:.5 F5:1 G5:1 | A5:1.5 G5:.5 E5:2 | D5:1.5 E5:.5 F5:1 A5:1 | G5:1 F5:1 D5:2 | C5:1.5 F5:.5 A5:1 C6:1 | Bb5:1 A5:1 G5:2 | F5:1 D5:1 G5:1 F5:1 | G5:4'
    solo(p, 73, canto(m, 0, 90), -20.5, -.15, .45, 17, [(0, .75), (8, .9), (32, .8)])
    solo(p, 68, canto('-:32 D5:2 A4:1 D5:1 | E5:1.5 D5:.5 C5:2 | D5:1 F5:1 Bb5:1 A5:1 | A5:3 G5:1 | G5:1 Bb5:1 D5:1 G5:1 | F5:2 C5:2 | D5:1 F5:1 Bb4:1 D5:1 | C5:4', 0, 88), -21, .2, .45, 17, [(0, .8), (32, .8)])
    solo(p, 73, canto('-:64 ' + m, 0, 88), -21, -.15, .45, 17, [(0, .8), (32, .8)])
    solo(p, 40, canto('-:64 A4:4 | G4:4 | F4:4 | D5:2 F5:2 | A4:4 | G4:2 E5:2 | D5:4 | E5:2 C5:2 | D5:4 | E5:4 | F5:2 D5:2 | C5:4 | D5:2 Bb4:2 | C5:4 | A4:8', 0, 80), -24, .3, .5, 18, [(0, .7), (32, .7)])
    cordas(p, 62, -27, [(0, .5), (8, .6), (16, .7), (28, .75), (32, .5)], 4)
    p.toca(45, p.baixo('x.o.', 36, 84), -23, .35, .3, 40)
    p.toca(45, p.arpejo('.2.3.2.3', 53, 70, 8), -27, -.3, .35, 30)
    p.toca(0, p.bate('x..xx.x.', 54, 60, 8, 30), -33, .3, .3, 128)
    return p.mixa()


def campo():
    """Exploração, estrada aberta: trompa inglesa, cordas largas, tambor de mão."""
    h = 'Dm C Bb C Dm F Gm A'
    p = Peca('campo', 76, f'{h} {h} Bb F C Dm Bb F Gm A', sala='campo', lufs=-20)
    solo(p, 69, canto(TEMA, 0, 88), -20.5, .1, .5, 17, [(0, .7), (4, .9), (8, .7), (24, .8)])
    solo(p, 60, canto('-:64 D4:3 F4:1 | A4:3 C5:1 | G4:2 E4:2 | F4:4 | D4:3 F4:1 | C5:2 A4:2 | Bb4:2 G4:2 | A4:4', 0, 88), -21, -.25, .55, 17, [(0, .6), (16, .7), (21, .95), (24, .6)])
    solo(p, 42, canto('-:32 D4:4 | E4:4 | F4:3 D4:1 | E4:4 | F4:4 | A4:3 G4:1 | G4:2 Bb4:2 | A4:4', 0, 84), -21, .25, .5, 17, [(0, .7), (24, .7)])
    cordas(p, 70, -24, [(0, .45), (8, .6), (16, .7), (20, .9), (24, .45)])
    p.toca(46, p.arpejo('0.2.4.2.', 45, 66), -27, .4, .5)
    p.toca(0, p.bate('X..x..x...x.x...', 64, 74, 8), -29, -.3, .35, 128)
    p.toca(116, p.bate('X.......x.......', 41, 72, 8), -27, 0, .5, corta=35)
    return p.mixa()


def magica():
    """Vila nas eras altas: celesta, vidro, coro leve. Quintas suspensas."""
    h = 'Dsus2 Bbmaj7 Fadd9 C'
    p = Peca('magica', 78, f'{h} {h} Gm9 Dm7 Bbmaj7 A7 {h} {h} Gm9 Bbmaj7 C Dsus2', sala='catedral', lufs=-20.5)
    p.toca(8, p.arpejo('0352.4130.52.341', 62, 66), -25, .3, .6)
    p.toca(92, p.almofada((62, 69, 74), 57, 81, 78), -25, -.2, .5)
    p.toca(46, p.arpejo('0.1.2.3.', 50, 66, 4), -26, -.35, .5)
    p.toca(52, p.almofada((62, 69, 74), 60, 79, 72, 8), -25, 0, .7, dinamica=[(0, .5), (8, .5), (12, .85), (16, .6), (24, .7)], antes=.1)
    solo(p, 73, canto('-:16 ' + T1 + ' -:16 ' + T1 + ' D5:2 F5:2 | A5:3 G5:1 | E5:4 | D5:4', 12, 74), -23, .15, .6, 17, [(0, .7), (24, .7)])
    solo(p, 40, canto('-:32 Bb4:2 D5:2 | F5:3 E5:1 | D5:2 A4:2 | C#5:4 ' + '-:32 D5:4 | F5:4 | E5:4 | D5:4', 0, 78), -24, -.1, .6, 18, [(0, .7), (24, .7)])
    p.toca(49, p.baixo('x---', 36, 70, 4, None, .99), -26, .3, .4, 41, antes=.08)
    return p.mixa()


def misterio():
    """Campo das waves altas, lugares misteriosos: segundas menores, clarineta grave, harpa em meio-tom."""
    h = 'Dm Ebmaj7 Dm Dbdim Gm Ab Dm A'
    p = Peca('misterio', 66, f'{h} {h}', sala='catedral', lufs=-21)
    p.toca(46, p.arpejo('0..2.1..3...2...', 50, 70), -25, .35, .6)
    p.toca(8, p.arpejo('......4.......5.', 62, 60), -28, -.4, .7)
    solo(p, 71, canto('D4:3 Eb4:1 | G4:2 F4:2 | D4:3 A3:1 | Bb3:2 Db4:2 | D4:1 G4:2 Bb4:1 | Ab4:3 Eb4:1 | F4:2 D4:2 | C#4:4', 0, 82), -21, .15, .6, 17, [(0, .6), (16, .7)])
    solo(p, 42, canto('-:32 ' + 'D4:3 Eb4:1 | G4:2 F4:2 | D4:3 A3:1 | Bb3:2 Db4:2 | D4:1 G4:2 Bb4:1 | Ab4:3 Eb4:1 | F4:2 D4:2 | C#4:4', 0, 80), -22, -.2, .6, 17, [(0, .7), (16, .7)])
    cordas(p, 60, -26, [(0, .5), (4, .75), (8, .4), (12, .8), (16, .5)], tremolo=True)
    p.toca(53, p.almofada((62, 65, 69), 60, 77, 70, 8), -28, 0, .8, dinamica=[(0, .6), (16, .6)], antes=.1)
    p.toca(116, p.bate('X...............', 36, 80, 0, None, 2), -25, 0, .7, corta=30)
    return p.mixa()


def perigo():
    """Perto das bases inimigas: pedal grave, metais abafados, pulso de coração."""
    p = Peca('perigo', 92, 'D5 D5 Eb/D Dm D5 Bb/D Eb/D A/D Gm/D Gm/D Eb/D Dm Ab/D G/D Eb/D A7/D D5 D5 Eb/D Dm D5 Bb/D Eb/D A/D', sala='caverna', lufs=-20)
    p.toca(44, p.baixo('x---', 26, 84, 0, None, 1.), -22, .2, .4, 50, [(0, .6), (8, .8), (16, .95), (24, .6)])
    cordas(p, 74, -24, [(0, .4), (7, .8), (8, .5), (15, 1), (16, .5), (23, .8), (24, .4)], tremolo=True, graves=False)
    p.toca(116, p.bate('X.x.............', 38, 92), -22, 0, .5, corta=30)
    p.toca(116, p.bate('........x..x..xx', 48, 78, 8), -25, .3, .5)
    solo(p, 57, canto('-:16 D3:3 Eb3:1 | D3:4 | A2:3 Bb2:1 | A2:4 | D3:3 G3:1 | F3:2 Eb3:2 | Eb3:3 D3:1 | D3:4 | Ab3:3 G3:1 | G3:4 | Eb3:2 Bb2:2 | C#3:4', 0, 96), -21, -.25, .5, 17, [(0, .6), (12, .8), (15, 1), (24, .6)])
    solo(p, 69, canto('-:64 A4:3 D5:1 | Eb5:3 D5:1 | Bb4:4 | A4:4 | D5:2 A4:2 | F5:3 Eb5:1 | Eb5:2 Bb4:2 | C#5:4', 0, 84), -23, .2, .6, 17, [(0, .7), (24, .7)])
    p.toca(45, p.arpejo('0.0.1.0.', 38, 80, 8), -26, .35, .35, 50)
    return p.mixa()


def base_ferro():
    """Masmorra da Presa de Ferro: tambores de guerra, trompas, gaita de foles ao longe. Mi frígio."""
    h = 'Em F Em Dm Em F G F'
    p = Peca('base_ferro', 96, f'{h} {h} Am F Em Em C F B5 B5', sala='caverna', lufs=-19.5)
    tambores(p, ['X..x..X...x.X.x.', '....x.....x..xxx', 'X.......X.......'], -20.5, 0, None, 100)
    p.toca(0, p.bate('..x...x...x...x.', 76, 70), -31, .4, .4, 128)
    p.toca(41, p.baixo('x-x.x-o.', 28, 96, 0, None, .7), -22, .3, .3, 0)
    p.toca(48, p.baixo('x.xxx.xo', 28, 92, 4, None, .5), -22, .35, .3, 50)
    solo(p, 60, canto('-:16 E3:2 F3:1 G3:1 | F3:3 E3:1 | B3:2 A3:1 G3:1 | F3:4 | E4:2 D4:1 B3:1 | C4:2 A3:2 | B3:1 G3:1 D4:2 | C4:2 A3:2 | E4:2 F4:1 D4:1 | C4:3 A3:1 | B3:4 | E3:4', 0, 106), -20, -.3, .5, 17, [(0, .8), (24, .85)])
    solo(p, 109, canto('-:64 E4:2 D4:.5 E4:.5 F4:1 | E4:1 C4:1 A3:2 | B3:2 G3:1 F3:1 | E3:4 | G4:1.5 F4:.5 E4:2 | F4:1 E4:1 C4:2 | B3:4 | B3:4', 0, 84), -25, .3, .7)
    p.toca(61, p.baixo('x...x...', 40, 100, 16), -23, -.1, .4)
    p.toca(52, p.almofada((52, 59, 64), 47, 66, 88, 8), -25, 0, .6, dinamica=[(0, .7), (24, .8)], antes=.08)
    pratos(p, [0, 16], -30)
    return p.mixa()


def base_brasa():
    """Masmorra da Brasa Viva: cítara, shenai, darbuka, baixo que ferve. Lá frígio dominante."""
    h = 'A Bb A Gm A Bb C Bb'
    p = Peca('base_brasa', 104, f'{h} {h} Dm Dm A A Gm Bb A A', sala='caverna', lufs=-19.5)
    p.toca(104, p.arpejo('0.12.10.2.13.210', 45, 84), -23, .3, .35)
    p.toca(15, p.arpejo('..3...4...3.5...', 57, 74, 8), -26, -.35, .45)
    for d, k, v, a in (('X..x..x.X..x....', 64, 92, 0), ('..x..x...x..x.xx', 63, 78, 0), ('x.x.x.x.x.x.x.x.', 54, 56, 8)):
        p.toca(0, p.bate(d, k, v, a), -26 if k != 54 else -33, .15 if k == 64 else -.25, .3, 128)
    tambores(p, ['X.....x...X.....'], -22, 0, None, 96)
    m = 'A4:1.5 Bb4:.25 A4:.25 C#5:2 | D5:1 C#5:.5 Bb4:.5 A4:2 | E5:1.5 F5:.25 E5:.25 D5:1 C#5:1 | Bb4:1 A4:.5 G4:.5 Bb4:2 | A4:1 C#5:.5 E5:.5 A5:2 | G5:.5 F5:.5 E5:1 F5:2 | E5:1 D5:.5 C#5:.5 Bb4:2 | A4:4'
    solo(p, 111, canto('-:16 ' + m.split(' | ', 4)[4], 0, 84), -23, -.1, .5)
    solo(p, 111, canto('-:32 ' + m, 0, 90), -22.5, -.1, .5)
    solo(p, 42, canto('-:64 D4:3 E4:1 | F4:2 E4:1 D4:1 | C#4:3 D4:1 | E4:4 | D4:2 Bb3:2 | F4:2 D4:2 | E4:3 Bb3:1 | A3:4', 0, 92), -21.5, .2, .5, 17, [(0, .8), (24, .85)])
    p.toca(44, p.almofada((57, 61, 64), 52, 70, 76), -26, -.2, .45, 30, [(0, .5), (7, .8), (8, .5), (16, .8), (23, 1), (24, .5)])
    p.toca(43, p.baixo('x--x--x-', 33, 94, 0, None, .8), -22, .3, .3, 0)
    return p.mixa()


def base_mortos():
    """Masmorra da Corte dos Mortos: valsa lenta de órgão, cravo, sino e coro. Dó menor harmônica."""
    h = 'Cm Ab Fm G Cm Eb Fm G'
    p = Peca('base_mortos', 84, f'{h} {h} Ab Eb Bb Fm Ddim G7 Cm G Ab Eb Db Fm Ddim G7 Cm Cm', tempos=3, sala='catedral', lufs=-20)
    p.toca(19, p.almofada((48, 55, 60), 43, 65, 74), -25, 0, .6)
    p.toca(6, p.arpejo('012.12', 48, 76), -25, .35, .45)
    solo(p, 40, canto('G4:2 Ab4:1 | G4:1.5 F4:.5 Eb4:1 | F4:2 C5:1 | B4:3 | C5:2 D5:1 | Eb5:1.5 D5:.5 C5:1 | Ab4:1 G4:1 F4:1 | G4:3', 0, 84), -22, -.25, .6, 18, [(0, .7), (36, .7)])
    solo(p, 40, canto('-:24 G5:2 Ab5:1 | G5:1.5 F5:.5 Eb5:1 | F5:2 C5:1 | D5:3 | Eb5:2 G5:1 | G5:1.5 F5:.5 Eb5:1 | C5:1 D5:1 F5:1 | D5:3', 0, 84), -22, -.25, .6, 18, [(0, .7), (36, .8)])
    solo(p, 52, canto('-:48 C5:2 Eb5:1 | G5:2 Eb5:1 | F5:2 D5:1 | C5:3 | D5:2 F5:1 | F5:2 D5:1 | Eb5:3 | D5:3 | C5:2 Eb5:1 | Bb4:2 G4:1 | Ab4:2 F5:1 | Ab5:2 F5:1 | F5:1 D5:1 Ab4:1 | G4:2 B4:1 | C5:6', 0, 94), -21.5, 0, .75, din=[(0, .7), (24, .95), (36, .7)], antes=.08)
    cordas(p, 66, -25, [(0, .4), (8, .55), (16, .8), (24, .9), (34, .6), (36, .4)], 8)
    for c in range(0, 36, 8):
        p.toca(14, [(c * 3, 3, 48, 96)], -27, -.2, .8, 8)
    p.toca(45, p.baixo('x..', 36, 84, 8), -24, .3, .4, 50)
    p.toca(47, p.bate('X.....', 36, 84, 16), -26, .15, .6)
    return p.mixa()


def _combate(p, grave, perc, nivel=-20):
    """Motor de combate: cordas em semicolcheias, taikos, caixa de orquestra."""
    p.toca(48, p.baixo(grave, 36, 96, 0, None, .55), nivel - 1.5, .3, .22, 40, solto=.004)
    p.toca(48, p.baixo(grave, 28, 92, 0, None, .55), nivel - 3, .35, .22, 50, solto=.004)
    tambores(p, perc, nivel, 0, None, 102)
    p.toca(48, p.bate('....x.......x.xx', 38, 80, 4), nivel - 7, -.1, .35, 128)


def combate_ferro():
    """Batalha contra a Presa de Ferro: o tema nas trompas sobre tambores de guerra."""
    h = 'Dm Dm Bb C Dm Dm Gm A'
    p = Peca('combate_ferro', 138, f'{h} {h} F C Gm Dm Bb F Gm A Dm Bb C F/A Gm Gm A7 Dm', sala='salao', lufs=-17.5)
    _combate(p, 'xxoxxxoxxxoxuxox', ['X..x..x.X..x..x.', '..x..x....x..x.x', 'X.......x.......'])
    solo(p, 60, canto('-:16 D4:1.5 E4:.5 F4:1 A4:1 | G4:1 F4:1 E4:2 | D4:1.5 Bb3:.5 D4:1 G4:1 | A4:4 | ^A4:1.5 ^D5:.5 D5:1 C5:1 | A4:2 F4:2 | Bb4:1.5 A4:.5 F4:1 D4:1 | E4:2 G4:2 | ^A4:1.5 ^D5:.5 F5:1 E5:1 | D5:2 A4:2 | G4:1 Bb4:1 D5:1 Bb4:1 | C#5:4', 0, 108), -19.5, -.3, .4, 17, [(0, .8), (32, .9)])
    solo(p, 56, canto('-:96 ' + TEMA, 0, 104), -20.5, .2, .4, 17, [(0, .8), (32, .9)])
    p.toca(48, canto('-:64 C5:1 A4:1 F4:1 A4:1 | G4:1 C5:1 E5:2 | D5:1 Bb4:1 G4:1 Bb4:1 | A4:1 D5:1 F5:2 | F5:1 D5:1 Bb4:1 D5:1 | C5:1 F5:1 A5:2 | G5:1 F5:1 D5:1 Bb4:1 | A4:1 C#5:1 E5:2 | ' + TEMA, 0, 100), -20.5, -.35, .4, 21, [(0, .9), (32, .9)], .02)
    p.toca(61, p.baixo('x..x..x.', 48, 104, 8), -23, .1, .35)
    p.toca(61, [(a, d, n + 12, v) for a, d, n, v in p.almofada((50, 53, 57), 45, 62, 84, 16, None, .9)], -24, -.1, .35)
    p.toca(52, p.almofada((62, 65, 69), 57, 76, 96, 24), -23.5, 0, .55)
    p.toca(48, p.arpejo('0121012101210121', 62, 82, 16, None, .7), -25.5, .3, .3, 20)
    pratos(p, [0, 8, 16, 24], -27)
    return p.mixa()


def combate_brasa():
    """Batalha contra a Brasa Viva: compasso de sete tempos que não deixa respirar."""
    h = 'A A Bb A Gm A Bb A'
    p = Peca('combate_brasa', 152, f'{h} {h} Dm Dm A A Gm Gm Bb A Dm C Bb A Gm A Bb A', tempos=7 / 2, sala='salao', lufs=-17.5)
    g = 'xxoxxuxoxxoxuo'
    p.toca(48, p.baixo(g, 33, 98, 0, None, .55), -21, .3, .22, 40, solto=.004)
    p.toca(48, p.baixo(g, 28, 92, 0, None, .55), -23, .35, .22, 50, solto=.004)
    tambores(p, ['X..x..X.x.X...', '..x..x...x..xx', 'X.............'], -20, 0, None, 102)
    for d, k, v in (('X.xx.xX.x.X.xx', 64, 92), ('..x.xx.x.x.xx.', 63, 80), ('x.x.x.x.x.x.x.', 54, 62)):
        p.toca(0, p.bate(d, k, v, 4), -27 if k != 54 else -33, .2 if k == 64 else -.3, .25, 128)
    m = 'A4:1.5 Bb4:.5 C#5:1 D5:.5 | E5:2 D5:.5 C#5:1 | F5:1.5 E5:.5 D5:1 Bb4:.5 | C#5:2.5 A4:1 | G4:1 Bb4:1 D5:1 F5:.5 | E5:1.5 C#5:1 A4:1 | Bb4:1 D5:1 F5:1.5 | E5:3.5'
    solo(p, 111, canto('-:28 ' + m, 0, 92), -22.5, -.1, .4)
    solo(p, 56, canto('-:56 A4:1.5 D5:1 E5:1 | F5:2 E5:.5 D5:1 | C#5:1.5 E5:1 A5:1 | G5:1.5 E5:2 | Bb4:1.5 D5:1 G5:1 | F5:1.5 D5:2 | D5:1 F5:1 Bb5:1.5 | A5:3.5 | ^A5:1.5 F5:1 D5:1 | G5:1.5 E5:1 C5:1 | F5:1.5 D5:1 Bb4:1 | E5:2.5 C#5:1 | D5:1.5 Bb4:1 G4:1 | C#5:1.5 E5:2 | F5:1 D5:1 Bb4:1.5 | A4:3.5', 0, 104), -20, .2, .4, 17, [(0, .85), (32, .9)])
    p.toca(48, canto('-:56 A4:1.5 D5:1 E5:1 | F5:2 E5:.5 D5:1 | C#5:1.5 E5:1 A5:1 | G5:1.5 E5:2 | Bb4:1.5 D5:1 G5:1 | F5:1.5 D5:2 | D5:1 F5:1 Bb5:1.5 | A5:3.5', 0, 96), -21.5, -.35, .4, 21, [(0, .9), (32, .9)], .02)
    solo(p, 60, canto('-:84 D4:3.5 | E4:3.5 | F4:3.5 | E4:2 C#4:1.5 | Bb3:3.5 | C#4:3.5 | D4:2 F4:1.5 | E4:3.5', 0, 108), -20.5, -.3, .4, 17, [(0, .9), (32, .9)])
    p.toca(57, p.baixo('x-----x----...', 33, 104, 8), -23, .15, .35)
    p.toca(52, p.almofada((57, 61, 64), 52, 72, 94, 16), -24, 0, .5)
    pratos(p, [0, 8, 16, 24], -27)
    return p.mixa()


def combate_mortos():
    """Batalha contra a Corte dos Mortos: galope em seis, órgão e coro em latim sem palavras."""
    h = 'Cm Cm Ab G Cm Eb Fm G'
    p = Peca('combate_mortos', 126, f'{h} {h} Fm Cm G Cm Fm Ab Ddim G7 Cm Ab Eb Bb Fm Cm/G G7 Cm', tempos=3, sala='catedral', lufs=-17.5)
    p.toca(48, p.baixo('xxxoxx', 36, 98, 0, None, .6), -21, .3, .25, 40, solto=.004)
    p.toca(48, p.baixo('x.xo.x', 28, 94, 0, None, .6), -23, .35, .25, 50, solto=.004)
    tambores(p, ['X..x.xX..x..', '....x....x.x', 'X...........'], -20, 0, None, 102, 2)
    p.toca(48, p.bate('..x..xx.x.xx', 38, 76, 4, None, 2), -28, -.1, .4, 128)
    p.toca(19, p.almofada((60, 63, 67), 55, 75, 84, 8), -24.5, 0, .45)
    p.toca(6, p.arpejo('012321', 60, 84, 0, 16, .8), -26, .35, .3)
    solo(p, 48, canto('-:12 C5:1.5 D5:.5 Eb5:1 | G5:2 F5:.5 Eb5:.5 | F5:1.5 Eb5:.5 C5:1 | D5:2 B4:1 | G5:1.5 Ab5:.5 G5:1 | Eb5:2 C5:1 | C5:1.5 D5:.5 Eb5:1 | D5:2 G4:1 | G5:1 Eb5:1 Bb4:1 | G5:1 F5:1 Eb5:1 | Ab5:1.5 G5:.5 F5:1 | G5:3', 0, 98), -20.5, -.35, .4, 21, [(0, .9), (32, .9)], .02)
    solo(p, 52, canto('-:48 C5:1.5 F5:.5 F5:1 | G5:1.5 F5:.5 Eb5:1 | D5:1.5 Eb5:.5 F5:1 | Eb5:3 | C5:1.5 F5:.5 Ab5:1 | Ab5:2 Eb5:1 | F5:1 D5:1 Ab4:1 | B4:3 | ^C5:1.5 ^G5:.5 G5:1 | Ab5:1.5 G5:.5 F5:1 | G5:1.5 Eb5:.5 Bb4:1 | F5:3 | F5:1.5 Ab5:.5 G5:1 | Eb5:2 C5:1 | D5:1.5 F5:.5 D5:1 | C5:3', 0, 108), -19.5, 0, .55, din=[(0, .9), (32, .95)], antes=.05)
    solo(p, 60, canto('-:72 C4:3 | C4:3 | Bb3:2 Eb4:1 | D4:3 | Ab3:2 C4:1 | Eb4:3 | F4:2 D4:1 | C4:3', 0, 108), -20.5, -.25, .4, 17, [(0, .9), (32, .9)])
    p.toca(57, p.baixo('x-----', 36, 104, 16), -23, .2, .4)
    for c in (0, 8, 16, 24):
        p.toca(14, [(c * 3, 3, 48, 110)], -26, -.2, .7, 8)
    pratos(p, [0, 16, 24], -27)
    return p.mixa()


def chefe():
    """Chefe: marcha pesada, coro grave, metais em segundas menores."""
    h = 'Dm Dm Eb Dm Dm Bb Eb A'
    p = Peca('chefe', 108, f'{h} {h} Gm Dm Eb Bb Gm Ab A A7', sala='salao', lufs=-17)
    p.toca(48, p.baixo('x.xxx.xxx.xxu.ox', 36, 100, 0, None, .55), -21, .3, .22, 40, solto=.004)
    p.toca(48, p.baixo('x.xxx.xxx.xxu.ox', 26, 96, 0, None, .55), -22.5, .35, .22, 50, solto=.004)
    tambores(p, ['X...x.xXX...x...', '..x...x...x.xxxx', 'X.......X.......'], -19, 0, None, 108)
    p.toca(47, p.bate('X.......x.....rr', 38, 100), -24, .1, .45)
    p.toca(57, p.baixo('x-----x-x-------', 38, 112), -21, .2, .35, 17, [(0, .85), (24, .95)])
    p.toca(58, p.baixo('x-------x-------', 26, 108), -22.5, .1, .35)
    solo(p, 52, canto('-:16 D4:2 Eb4:2 | D4:3 A3:1 | Bb3:2 D4:2 | C#4:4 | D5:2 C5:1 D5:1 | Eb5:3 D5:1 | Bb4:2 G4:2 | A4:4 | D5:2 F5:1 D5:1 | Bb4:2 D5:2 | Eb5:2 G5:2 | E5:4 | G5:2 D5:2 | F5:3 D5:1 | G5:2 Eb5:2 | D5:4 | Bb4:2 D5:1 G5:1 | Ab5:3 Eb5:1 | E5:4 | C#5:4', 0, 112), -19.5, 0, .55, din=[(0, .85), (24, 1)], antes=.05)
    solo(p, 52, canto('-:32 D4:2 C4:1 D4:1 | Eb4:3 D4:1 | Bb3:2 G3:2 | A3:4 | D4:2 F4:1 D4:1 | Bb3:2 D4:2 | Eb4:2 G4:2 | E4:4', 0, 110), -22, .15, .5, antes=.05)
    solo(p, 60, canto('-:16 ^D4:1 D4:.5 Eb4:.5 D4:2 | -:4 | ^D4:1 D4:.5 F4:.5 Eb4:2 | C#4:4 | -:32 G4:2 Bb4:1 A4:1 | A4:4 | G4:2 Bb4:1 G4:1 | F4:4 | G4:2 Bb4:2 | Ab4:2 C5:2 | C#5:4 | E5:4', 0, 112), -20, -.3, .4, 17, [(0, .9), (24, 1)])
    p.toca(48, p.arpejo('0120012001200120', 62, 88, 8, None, .7), -23.5, -.35, .35, 20)
    p.toca(61, p.baixo('x.....x.x.......', 50, 108, 16), -22, .1, .35)
    pratos(p, [0, 4, 8, 16], -25)
    return p.mixa()


def epica():
    """Super waves, líderes e a batalha final: o tema inteiro, tudo o que a orquestra tem."""
    p = Peca('epica', 144, f'Dm Dm Bb C {HARM} Dm Bb F C Gm Bb A A {HARM} {HARM}', sala='salao', lufs=-16.5)
    _combate(p, 'xxxxoxxxuxxxoxux', ['X..xX..xX..xX.x.', '..x...x...x.xxxx', 'X...X...X...X...'], -19.5)
    alto = [(0, .85), (12, 1), (20, .9), (36, 1)]
    solo(p, 60, canto('-:16 ' + TEMA + ' D4:3 F4:1 | D4:2 Bb3:2 | C4:3 F4:1 | E4:2 G4:2 | Bb3:2 D4:2 | F4:3 D4:1 | E4:4 | C#4:4 | ' + TEMA + ' ' + TEMA, 0, 112), -19, -.3, .4, 17, alto)
    solo(p, 57, canto('-:16 ' + TEMA + ' -:32 ' + TEMA + ' ' + TEMA, -12, 110), -21, .25, .4, 17, alto)
    p.toca(48, canto('-:48 F5:3 E5:1 | D5:2 F5:2 | A5:3 G5:1 | E5:4 | D5:2 G5:2 | F5:2 D5:2 | E5:4 | C#5:2 E5:2 | ' + TEMA, 0, 106), -20, -.35, .4, 21, alto, .02)
    p.toca(48, canto('-:112 ' + TEMA, 12, 106), -20.5, -.35, .4, 21, alto, .02)
    p.toca(52, p.almofada((62, 65, 69), 57, 77, 106, 4), -21.5, 0, .55, antes=.05)
    solo(p, 52, canto('-:80 ' + TEMA + ' ' + TEMA, 0, 112), -20, 0, .55, antes=.05)
    solo(p, 56, canto('-:112 F5:2 D5:2 | F5:4 | G5:2 E5:2 | F5:4 | Bb5:2 G5:2 | Bb5:2 D5:2 | C#5:2 E5:2 | A5:4', 0, 108), -21, .2, .4, 17, alto)
    p.toca(58, p.baixo('x-------x-----x-', 26, 108), -22, .1, .35)
    p.toca(47, p.bate('X...x...X.x.rrrr', 38, 100, 3, None, 4), -25, .1, .45)
    p.toca(47, p.bate('X...X...', 38, 104, 20), -26, .1, .45)
    pratos(p, [0, 4, 12, 20, 24, 28, 32], -25)
    return p.mixa()


def vitoria():
    """Vitória: o tema em maior, curto."""
    p = Peca('vitoria', 100, 'Bb C D D G A D D', lufs=-18)
    m = 'F4:.5 Bb4:.5 D5:1 F5:2 | G5:1.5 F5:.5 E5:2 | ^A4:1.5 ^D5:.5 D5:1 E5:1 | F#5:1.5 E5:.5 D5:2 | B4:1.5 D5:.5 G5:1 B5:1 | A5:1.5 G5:.5 E5:2 | ^D5:8'
    solo(p, 56, canto(m, 0, 108), -19, .2, .45, 17, [(0, .8), (8, 1)])
    solo(p, 60, canto(m, -12, 108), -19.5, -.3, .5, 17, [(0, .8), (8, 1)])
    cordas(p, 96, -22, [(0, .6), (2, .9), (6, 1), (8, .9)], rapido=True)
    p.toca(52, p.almofada((62, 66, 69), 57, 78, 100, 2), -22, 0, .6)
    p.toca(47, p.bate('X.....rr', 38, 100, 1, 2) + [(8, 2, 38, 118), (16, 2, 43, 110), (20, 2, 45, 110), (24, 3, 38, 122)], -23, .1, .45)
    tambores(p, ['X..x..x.X..x..x.'], -24, 2, 6, 92)
    pratos(p, [2, 6], -25)
    return p.mixa(21)


def derrota():
    """Derrota: o tema desfeito num violoncelo sozinho."""
    p = Peca('derrota', 58, 'Dm Bbmaj7 Gm9 A Dm Dm', sala='catedral', lufs=-20)
    solo(p, 42, canto('A3:1.5 D4:.5 D4:1 E4:1 | F4:1.5 E4:.5 D4:2 | Bb3:1.5 A3:.5 G3:2 | C#4:2 E4:1 C#4:1 | D4:6', 0, 88), -19.5, .1, .55, 17, [(0, .8), (3, .9), (6, .4)])
    cordas(p, 62, -24, [(0, .4), (3, .8), (6, .3)], 1)
    p.toca(53, p.almofada((62, 65, 69), 57, 74, 76, 2), -26, 0, .8, dinamica=[(0, .6), (6, .5)], antes=.1)
    p.toca(14, [(0, 4, 38, 92), (16, 4, 38, 84)], -26, -.1, .8, 8)
    return p.mixa(24)


def narrativa():
    """Base destruída e cena final: piano, violino e a vila respirando aliviada."""
    p = Peca('narrativa', 70, f'Dm Bbmaj7 F C {HARM} D G D/F# A Bm G A D', sala='catedral', lufs=-19)
    p.toca(0, p.arpejo('01232123', 50, 66, 0, None, 1.6), -23, .15, .5)
    solo(p, 40, canto('-:16 ' + TEMA + ' ^A4:1.5 D5:.5 D5:1 E5:1 | F#5:1 E5:.5 D5:.5 B4:2 | A4:1 D5:1 F#5:1 A5:1 | E5:4 | F#5:1.5 E5:.5 D5:2 | B4:1 D5:1 G5:2 | E5:2 C#5:2 | D5:4', 0, 92), -19.5, -.15, .55, 18, [(0, .7), (12, .9), (19, 1), (20, .7)])
    cordas(p, 70, -23.5, [(0, .3), (4, .5), (12, .8), (17, 1), (20, .4)], 2)
    solo(p, 60, canto('-:48 F#4:4 | G4:2 B4:2 | A4:4 | C#5:2 A4:2 | D4:4 | G4:4 | A4:2 G4:2 | F#4:4', 0, 92), -22, -.35, .55, 17, [(0, .7), (20, .9)])
    p.toca(52, p.almofada((62, 66, 69), 57, 76, 84, 12), -24, 0, .7, antes=.1)
    p.toca(47, [(47, 1, 45, 84), (48, 3, 38, 104), (76, 3, 38, 90)], -26, .1, .5)
    pratos(p, [12], -30)
    return p.mixa()


# nome: (pasta, laço, função)
FAIXAS = dict(
    tema=('tema_principal', 1, tema), vila=('exploracao', 1, vila), campo=('exploracao', 1, campo), magica=('areas_magicas', 1, magica), misterio=('misterio', 1, misterio), perigo=('regioes_perigosas', 1, perigo),
    base_ferro=('masmorras', 1, base_ferro), base_brasa=('masmorras', 1, base_brasa), base_mortos=('masmorras', 1, base_mortos),
    combate_ferro=('combate', 1, combate_ferro), combate_brasa=('combate', 1, combate_brasa), combate_mortos=('combate', 1, combate_mortos), chefe=('chefes', 1, chefe), epica=('epicas', 1, epica),
    vitoria=('vitoria', 0, vitoria), derrota=('derrota', 0, derrota), narrativa=('narrativa', 1, narrativa))
BORDA = .3   # música repetida dos dois lados: o laço nunca encosta na borda do MP3


def grava(nome, x=None, origem='composição própria'):
    pasta, laco, fn = FAIXAS[nome]
    x = fn() if x is None else x
    d = len(x) / SR
    if laco:
        b = n_(BORDA)
        x = np.concatenate([x[-b:], x, x[:b]])
    f = f'musica/{pasta}/{nome}.mp3'
    os.makedirs(os.path.dirname(os.path.join(SAIDA, f)), exist_ok=True)
    r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', '128k', '-map_metadata', '-1', os.path.join(SAIDA, f)], input=x.astype('<f4').tobytes(), capture_output=True)
    if r.returncode:
        raise SystemExit(r.stderr.decode())
    return nome, dict(arq=f, dur=round(len(x) / SR, 3), origem=origem, **({'laco': [BORDA, round(BORDA + d, 5)]} if laco else {}))


if __name__ == '__main__':
    quer = sys.argv[1:] or list(FAIXAS)
    with Pool(min(4, len(quer))) as P:
        r = P.map(grava, quer, chunksize=1)
    arq = os.path.join(SAIDA, 'manifesto.json')
    M = json.load(open(arq)) if os.path.exists(arq) else {}
    M.setdefault('musicas', {}).update(r)
    M['musicas'] = {k: M['musicas'][k] for k in FAIXAS if k in M['musicas']}
    json.dump(M, open(arq, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(', '.join(f"{n} {m['dur']:.0f} s" for n, m in r))
