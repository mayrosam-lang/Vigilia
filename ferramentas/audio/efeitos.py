"""Efeitos sonoros do Vigília, gerados do zero a partir dos dados do próprio jogo (jogo.json).

  python efeitos.py                 gera tudo em ../../audio
  python efeitos.py classes/mago    gera só os grupos cujo caminho começa assim

Cada arquivo MP3 é um grupo (uma habilidade, um inimigo, um assunto) com vários trechos separados por silêncio.
manifesto.json diz onde cada trecho começa e quanto dura.
"""
import json
import os
import subprocess
import sys
from multiprocessing import Pool

import instrumento as I
import sintese as S
from familias import F
from sintese import *

AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.normpath(os.path.join(AQUI, '../../audio'))
JOGO = json.load(open(os.path.join(AQUI, 'jogo.json'), encoding='utf8'))
N = I.nota


def pico(x):
    return x / (np.abs(x).max() + 1e-9)


def ate(x, d, solta=.08):
    """Encurta para no máximo d segundos, com saída suave."""
    return pontas(x[:n_(d)], .001, min(solta, d * .6))


def cresce(x, k=2.):
    return x * np.linspace(0, 1, len(x)) ** k


def some(x, k=1.5):
    return x * np.linspace(1, 0, len(x)) ** k


# ============ elementos: carga, solta, corpo, impacto, fim. T = tamanho (1 normal, 2 enorme) ============
def fogo_(f, d, T, n):
    if f == 'carga':
        return junta(cresce(F('chama', n, d=3)[:n_(d)]), (0, cresce(sopro(d, 200, 900, 1500, .9)), .7))
    if f == 'solta':
        return junta(F('golpe_ar', n, d=.5 * T ** .3, f_x=.5 / T ** .4), (.03, some(F('chama', n + 1)[:n_(.7)]), .6), (0, baque(.3, 140, 50, .04, .1), .4))
    if f == 'corpo':
        return F('chama', n)[:n_(d)]
    if f == 'impacto':
        return junta(ate(F('explosao', n, tiro=.3), .9 + .7 * T, .5), (.08, some(F('chama', n + 2)[:n_(.8 + .6 * T)]), .45))
    return junta(some(F('chama', n)[:n_(d)]), (0, some(F('sibilo', n, d=d)), .15))


def gelo_(f, d, T, n):
    if f == 'carga':
        return junta(cresce(brilho(d, [1175, 1760, 2637], 0, 7, .3)), (0, inverte(ate(F('cacos', n), d)), .5))
    if f == 'solta':
        return junta(F('golpe_ar', n, f_x=1.4), (.02, ate(F('cacos', n + 1, tx_x=.5), .5), .5))
    if f == 'corpo':
        return junta(F('vento_', n, f_x=1.8)[:n_(d)], (0, graos(d, 35, (2500, 9000), (.003, .02), 'modo', mat='vidro'), .5))
    if f == 'impacto':
        return junta(ate(F('cacos', n), .9 + .4 * T, .4), (0, baque(.5, 170, 42, .05, .14 * T, 2), .7), (.0, ate(F('cacos', n + 3, f0_x=.6, f1_x=.6), .6), .6))
    return graos(d, 26, (2200, 8000), (.01, .05), 'modo', mat='vidro', forma=lambda t: np.exp(-t / d * 3))


def raio_(f, d, T, n):
    if f == 'carga':
        return cresce(ate(F('raio', n, d=d + .1, f_x=1.2), d))
    if f == 'solta':
        return junta(ate(F('raio', n + 1), .45), (0, estalo(.05, 4000, 1.2, .01), 1.), (0, baque(.2, 300, 80, .02, .05), .4))
    if f == 'corpo':
        return F('raio', n, d=max(.5, d))[:n_(d)]
    if f == 'impacto':
        return junta((0, pa(ruido(.12), 1200) * expo(.12, .02, .0003), 1.6), ate(F('trovao', n, d=2.4), .8 + .7 * T, .6), (0, ate(F('raio', n + 2), .5), .6))
    return some(F('raio', n + 3, d=max(.5, d), tx_x=.6)[:n_(d)])


def veneno_(f, d, T, n):
    if f == 'carga':
        return cresce(F('fervura', n, f0_x=.8)[:n_(d)], 1)
    if f == 'solta':
        return junta(F('golpe_ar', n, f_x=.7), (.02, ate(F('agua', n, f_x=.7), .5), .7))
    if f == 'corpo':
        return junta(F('fervura', n)[:n_(d)], (0, F('sibilo', n, d=d + .1)[:n_(d)], .25))
    if f == 'impacto':
        return junta(ate(F('agua', n, f0_x=.7, f1_x=.7, d=1.1), .9), (.05, some(F('fervura', n + 1)[:n_(1.1)]), .7), (.02, F('sibilo', n + 1, d=.9), .4), (0, baque(.3, 130, 50, .04, .09), .6))
    return some(F('fervura', n + 2, tx_x=.5)[:n_(d)])


def sombra_(f, d, T, n):
    if f == 'carga':
        return junta(cresce(eco(coro(d, [73.4, 110], 'u', 4, .02, .02), 'abismo', .4, .01)[:n_(d)]), (0, inverte(ate(F('golpe_ar', n, d=.6, f_x=.5), d)), .8))
    if f == 'solta':
        return eco(junta(F('golpe_ar', n, f_x=.45, d=.5), (0, baque(.4, 95, 34, .06, .14, 2.5), .7)), 'caverna', .35, .4)
    if f == 'corpo':
        return junta(F('vento_', n, f_x=.5)[:n_(d)], (0, coro(d, [55, 77.8, 82.4], 'u', 4, .1, .1), .7))
    if f == 'impacto':
        return eco(junta(baque(1.1, 120, 28, .1, .35 * T, 3), (0, ate(F('explosao', n, f0_x=.5, f1_x=.4), 1.1, .5), .6), (.03, some(coro(1.1, [58, 82, 87], 'u', 5, .03, .4)), .7)), 'abismo', .3, .7)
    return junta(some(F('vento_', n, f_x=.6)[:n_(d)]), (0, some(inverte(ate(F('gemido', n, f0_x=.7), d))), .3))


def luz_(f, d, T, n):
    a = [[440, 554, 659], [392, 494, 587], [466, 587, 698], [523, 659, 784]][n % 4]
    if f == 'carga':
        return cresce(junta(coro(d, a, 'a', 4, .02, .02), (0, brilho(d, [2 * v for v in a], 0, 5, .2), .5)))
    if f == 'solta':
        return eco(junta(modos(1., a[0] * 2, 'sino', .35, .6), (0, some(coro(.8, a, 'a', 5, .03, .3)), .8), (0, F('golpe_ar', n, f_x=1.2), .35)), 'salao', .3, .5)
    if f == 'corpo':
        return junta(coro(d, a, 'a', 5, .1, .15), (0, brilho(d, [v * 2 for v in a], 0, 4, .2), .4))
    if f == 'impacto':
        return eco(junta(baque(.7, 140, 40, .06, .2 * T, 2), (0, modos(1.6, a[0], 'sino', .7, .7), .9), (0, ate(I.crua('Splash', -3), 1.1, .7), .35), (.02, some(coro(1.3, [v / 2 for v in a] + a, 'a', 4, .03, .5)), .9)), 'catedral', .25, .7)
    return some(eco(brilho(d, [v * 2 for v in a] + [a[0] * 4], d * .5), 'salao', .3, .1)[:n_(d)])


def natureza_(f, d, T, n):
    if f == 'carga':
        return junta(cresce(F('folhas', n)[:n_(d)], 1), (0, ate(F('rangido', n), d), .5))
    if f == 'solta':
        return junta(F('golpe_ar', n, f_x=.8), (0, ate(F('folhas', n + 1), .6), .8), (.03, ate(F('madeira', n), .3), .5))
    if f == 'corpo':
        return junta(np.tile(F('folhas', n), int(d / 1.2) + 1)[:n_(d)], (0, F('vento_', n)[:n_(d)], .4))
    if f == 'impacto':
        return junta(ate(F('madeira', n, f_x=.6), .6), (.01, ate(F('entulho', n, tx_x=.6), .9, .4), .6), (.02, F('folhas', n + 2), .7), (0, baque(.4, 130, 45, .05, .11 * T, 2), .8))
    return some(F('folhas', n + 3)[:n_(d)])


def arcano_(f, d, T, n):
    a = [[196, 294, 440], [185, 277, 415], [220, 330, 466], [174, 261, 392]][n % 4]
    if f == 'carga':
        return cresce(junta(brilho(d, [v * 2 for v in a], 0, 9, .5), (0, sopro(d, 300, 2400, 3000, .95), .5)))
    if f == 'solta':
        return eco(junta(F('golpe_ar', n, f_x=1.1), (0, brilho(.8, a + [a[2] * 2], .22, 11, .6), .9), (0, baque(.25, 220, 60, .03, .08), .5)), 'salao', .25, .4)
    if f == 'corpo':
        return junta(brilho(d, a + [a[1] * 3], 0, 6, .5), (0, F('vento_', n, f_x=1.4)[:n_(d)], .3))
    if f == 'impacto':
        return eco(junta(baque(.8, 180, 34, .08, .24 * T, 2.6), (0, brilho(1.3, [v / 2 for v in a] + a, .4, 13, .8), .8), (.01, ate(F('cacos', n + 2, f0_x=.7), .7), .35), (0, ate(F('explosao', n), .8, .5), .45)), 'salao', .3, .6)
    return some(brilho(d, [v * 4 for v in a], d * .6, 7, .3))


def sangue_(f, d, T, n):
    if f == 'carga':
        b = baque(.25, 80, 45, .03, .06, 2)
        return junta(cresce(F('rosnado', n)[:n_(d)]), (0, b, .7), (min(.22, d * .5), b, .9))
    if f == 'solta':
        return junta(F('golpe_ar', n, f_x=.6, d=.4), (.03, ate(F('agua', n, f_x=.5, f0_x=.6, f1_x=.5), .4), .6))
    if f == 'corpo':
        return F('fervura', n, f0_x=.6, f1_x=.6)[:n_(d)]
    if f == 'impacto':
        return junta(ate(F('agua', n, f_x=.5, f0_x=.6, f1_x=.5, d=.8), .7), F('corpo', n, b0_x=.8), (.01, F('corpo', n + 1), .6), (0, baque(.4, 110, 38, .05, .13 * T, 2.5), .8))
    return some(F('agua', n + 2, f_x=.4, f0_x=.6, f1_x=.5, tx_x=.4)[:n_(d)])


def terra_(f, d, T, n):
    if f == 'carga':
        return junta(cresce(pb(ruido(d, -6), 160) * (.5 + lento(d, 18)), 1), (0, cresce(graos(d, 90, (300, 1800), (.003, .015))), .5))
    if f == 'solta':
        return junta(F('golpe_ar', n, f_x=.45, d=.45), (.02, baque(.4, 120, 36, .05, .13, 2.5), .9), (.03, ate(F('entulho', n, d=.7), .5), .5))
    if f == 'corpo':
        return junta(pb(ruido(d, -5), 220) * (.4 + lento(d, 14)), (0, graos(d, 120, (250, 2200), (.003, .018)), .7))
    if f == 'impacto':
        return eco(junta(baque(1., 130, 30, .08, .28 * T, 3), (0, ate(F('entulho', n, f0_x=.7, f1_x=.7, d=1.3), 1.2, .5), .9), (0, ate(F('explosao', n, f1_x=.4), .8, .4), .5)), 'campo', .2, .4)
    return some(graos(d, 110, (300, 2600), (.002, .012), forma=lambda t: np.exp(-t / d * 2.5)))


def aco_(f, d, T, n):
    if f == 'carga':
        return ate(raspa(n, max(.3, d)), d)
    if f == 'solta':
        return junta(F('golpe_ar', n), (0, ate(F('metal', n + 1, za_x=.3), .5, .3), .25))
    if f == 'corpo':
        return junta(F('golpe_ar', n, d=max(.2, d * .8)), (.02, ate(F('metal', n, za_x=.3), d), .2))
    if f == 'impacto':
        return junta(ate(F('metal', n, f1_x=1 / T ** .5), .7 + .4 * T, .4), (0, baque(.4, 150, 45, .04, .1 * T, 2), .8), (0, F('corpo', n), .5))
    return some(ate(F('metal', n + 2, za_x=0), d, d * .8))


def vento__(f, d, T, n):
    if f == 'carga':
        return cresce(sopro(d, 250, 700, 1100, .9, .6))
    if f == 'solta':
        return junta(F('golpe_ar', n, d=.55, f_x=.9), (.05, F('golpe_ar', n + 2, d=.5, f_x=.6), .6))
    if f == 'corpo':
        return F('vento_', n)[:n_(d)]
    if f == 'impacto':
        return junta(F('golpe_ar', n + 1, d=.45 * T ** .4, em=.15, f_x=.5), (0, baque(.5, 110, 40, .05, .14 * T, 2), .8), (.04, ate(F('folhas', n), .7), .25))
    return some(F('vento_', n + 1)[:n_(d)])


EL = dict(fogo=fogo_, gelo=gelo_, raio=raio_, veneno=veneno_, sombra=sombra_, luz=luz_, natureza=natureza_, arcano=arcano_, sangue=sangue_, terra=terra_, aco=aco_, vento=vento__)


def el(e, f, d=.5, T=1., n=0):
    return pico(EL[e](f, d, T, n))


def raspa(n=0, d=.5):
    """Lâmina saindo da bainha ou deslizando em outra."""
    x = signal.fftconvolve(ruido(d, 0) * curva(d, [(0, .1), (d * .7, 1), (d, 0)]) * (.4 + lento(d, 60)), F('metal', n, za_x=0)[:n_(.4)])[:n_(d + .3)]
    return pico(pa(x, 900))


# ============ armas: gesto no ar e pancada ============
def golpe_arma(w, n, forte=0):
    k = 1.35 if forte else 1.
    if w == 'great':
        return junta(F('golpe_ar', n, d=.46 * k, f_x=.5), (0, pb(ruido(.45 * k, -4), 200) * sino(.45 * k, .5), .8), (.04, ate(F('metal', n, f1_x=.7, za_x=0), .6, .5), .14))
    if w == 'axe':
        return junta(F('golpe_ar', n + 1, d=.42 * k, f_x=.42, em=.6), (.0, F('grunhido', n, d=.3), .22 if n % 2 else .1))
    if w == 'hammer':
        return junta(F('golpe_ar', n + 2, d=.44 * k, f_x=.4), (.02, ate(F('engrena', n), .22), .3))
    if w == 'scythe':
        return junta(F('golpe_ar', n + 3, d=.55 * k, f_x=.75, em=.55), (.05, eco(brilho(.45, [587, 622], .25, 6, .5), 'catedral', .4, .3), .25), (.05, ate(F('metal', n + 2, f1_x=1.3, za_x=0), .7, .6), .16))
    if w == 'sword':
        return junta(F('golpe_ar', n, d=.3 * k, f_x=.95), (.03, ate(F('metal', n + 1, f1_x=1.15, za_x=0), .5, .4), .16))
    if w == 'dagger':
        return junta(F('golpe_ar', n + 4, d=.2 * k, f_x=1.7), (.02, ate(F('metal', n + 3, f1_x=1.8, za_x=0), .18, .14), .1))
    if w == 'fist':
        return junta(F('golpe_ar', n + 5, d=.24 * k, f_x=.8), (.05, banda(ruido(.06), 1500, .8) * expo(.06, .012), .6))
    if w == 'bow':
        return corda(n, forte)
    if w == 'rifle':
        return junta(ate(F('tiro', n, d=.5), .38 + .25 * forte, .25), (.09, modos(.06, 2300, 'lamina', .012), .12), (.13, modos(.05, 1500, 'placa', .01), .1))
    return F('golpe_ar', n, d=.3, f_x=.8)


def corda(n=0, forte=0):
    """Arco: madeira estala, corda chicoteia, flecha some no ar."""
    c = N(45, 33 + n % 3, .15, 120, cauda=.4)
    return junta((0, pico(c[:n_(.3)]) * expo(len(c[:n_(.3)]) / SR, .05), .8), (0, modos(.12, 260 + 20 * (n % 3), 'madeira', .025), .6), (.012, F('flecha', n, d=.42 + .2 * forte, pz=0, co=0), .8), (0, estalo(.03, 2600, .8, .005), .5))


def pancada(w, mat, n, T=1.):
    """O acerto: peso da arma + o que foi atingido."""
    peso = dict(great=1.5, axe=1.4, hammer=1.6, scythe=1.1, sword=1., dagger=.6, fist=.9, bow=.5, rifle=.6, staff=.7)[w] * T
    c = [(0, baque(.3, 120 + 60 / peso, 48, .03, .05 + .05 * peso, 2), .35 + .35 * peso)]
    corta_ = w in ('great', 'axe', 'scythe', 'sword', 'dagger')
    if mat == 'carne':
        c += [(0, F('corpo', n, b0_x=1 / peso ** .3), .9)]
        if corta_:
            c += [(.004, ate(F('agua', n, d=.5, f_x=.8, f0_x=.8), .25), .4), (0, sopro(.09, 3500, 2200, 1200, .2, .5), .5)]
    elif mat == 'osso':
        c += [(0, ate(F('madeira', n, f_x=1.3), .25), .8), (.005, ate(F('ossos', n, d=.5), .4), .6)]
    elif mat == 'pedra':
        c += [(0, ate(F('entulho', n, d=.6), .5), .9)] + ([(0, ate(F('metal', n, d=.6), .35), .3)] if corta_ else [])
    elif mat == 'metal':
        c += [(0, ate(F('metal', n, d=.9, f1_x=1 / peso ** .3), .6, .35), .9)]
    elif mat == 'alma':
        c += [(0, eco(sopro(.35, 1400, 700, 300, .2, .3), 'catedral', .5, .5), .8), (0, some(F('gemido', n, f0_x=1.6, d=.9)[:n_(.4)]), .25)]
    elif mat == 'madeira':
        c += [(0, ate(F('madeira', n), .5), 1.)]
    if w in ('bow',):
        c += [(.004, modos(.14, 240, 'madeira', .03), .35), (.01, np.sin(2 * np.pi * 52 * tempo(.22)) * np.exp(-tempo(.22) / .06), .25)]
    return eco(junta(*c), 'campo', .1, .12)


# ============ assinatura de cada classe: o timbre que abre as habilidades ============
def assina(c, n=0, d=.9):
    r = [0, 3, 5, 7, 10, 12, 2, 8, -2, 7][n % 10]
    f = {
        'guerreiro': lambda: junta(N(60, [41 + r % 8, 48 + r % 8], d, 118, cauda=.5), (0, N(116, 41, .5, 125), 1.)),
        'arqueiro': lambda: junta(N(46, [69 + r, 76 + r], d, 90), (.06, N(46, 81 + r, d, 75), .7), (0, N(45, 45 + r % 6, .3, 90), .6)),
        'mago': lambda: junta(N(8, 76 + r, d, 95), (.05, N(8, 83 + r, d, 85), .8), (0, N(92, 64 + r, d, 90), .8)),
        'assassino': lambda: junta(inverte(ate(F('sibilo', n, d=.5), .45)), (.18, N(45, 31 + r % 7, .4, 110, 50), 1.2)),
        'swordmaster': lambda: junta(N(77, 67 + r, d * .7, 105, bend=[(0, -1), (.12, 0), (.4, .3)]), (0, raspa(n, .35), .25)),
        'necromante': lambda: junta(N(52, [43 + r % 5, 50 + r % 5], d, 105, bend=[(0, -12)]), (.05, ate(F('ossos', n), .5), .25)),
        'fuzileiro': lambda: junta((0, modos(.1, 1900, 'lamina', .015), .7), (.09, modos(.12, 1100, 'placa', .02), 1.), (0, N(0, 38, .2, 70, 128), .3)),
        'berserker': lambda: junta(ate(F('rosnado', n, f0_x=1.25, d=.9), d), (0, N(116, 38, .5, 127), .9), (.16, N(116, 43, .4, 110), .6)),
        'ceifador': lambda: junta(N(14, 43 + r % 7, d, 110, 8), (0, sopro(d, 300, 800, 300, .5), .2)),
        'ninja': lambda: junta(N(106, 57 + r, .4, 115, bend=[(0, .5), (.05, 0)]), (.1, N(115, 72 + r % 6, .2, 110, 1), .6)),
        'ladino': lambda: junta(N(45, 52 + r, .25, 105), (.07, N(45, 58 + r, .25, 95), .8), (.05, ate(F('corrente', n), .35), .15)),
        'engenheiro': lambda: junta(ate(F('engrena', n), .42), (.3, ate(F('sibilo', n, d=.5), .4), .3)),
        'paladino': lambda: junta(N(52, [57 + r % 7, 64 + r % 7], d, 110), (0, N(14, 69 + r % 7, d, 95), .5)),
        'druida': lambda: junta(N(75, 64 + r, d * .6, 100, bend=[(0, -.6), (.1, 0)]), (0, ate(F('rangido', n), .5), .25), (.1, ate(F('folhas', n), .5), .2)),
        'invocador': lambda: junta(inverte(N(94, [48 + r % 6, 55 + r % 6], .5, 105)[:n_(.55)]), (.45, N(54, 43 + r % 6, .6, 110), .9)),
        'cavaleiro_sombrio': lambda: junta(cheio(N(57, [33 + r % 6, 34 + r % 6], d, 125), 4), (0, ate(F('corrente', n, f0_x=.6, f1_x=.6), .5), .25)),
        'monge': lambda: junta(modos(1.4, 196 * 2 ** ((r % 8) / 12), 'taca', .9, .45, .006, .004), (0, N(115, 60 + r % 7, .2, 110, 1), .5)),
        'elementalista': lambda: junta(N(92, [60 + r, 67 + r], d, 105), (0, sopro(d, 400, 1300, 500, .6), .35)),
        'cavaleiro_arcano': lambda: junta(ate(F('metal', n, f1_x=1.3, za_x=.2), .7, .5), (.03, N(98, 67 + r, d, 105), .9)),
        'shinobi': lambda: junta(N(107, 57 + r, d, 115), (.07, N(107, 64 + r, d, 100), .8), (0, N(116, 50, .3, 105), .5)),
    }[c]()
    return pico(ate(f, d + .5, .5))


PASSIVA = {'guerreiro': 'vila', 'arqueiro': 'campo', 'mago': 'salao', 'assassino': 'seco', 'swordmaster': 'vila', 'necromante': 'caverna', 'fuzileiro': 'campo', 'berserker': 'campo', 'ceifador': 'catedral', 'ninja': 'seco', 'ladino': 'sala', 'engenheiro': 'sala', 'paladino': 'catedral', 'druida': 'campo', 'invocador': 'abismo', 'cavaleiro_sombrio': 'caverna', 'monge': 'salao', 'elementalista': 'salao', 'cavaleiro_arcano': 'salao', 'shinobi': 'vila'}

# duração do corpo sustentado e tamanho de cada forma
CORPO = dict(zona=2.2, vortice=1.1, tornado=1.5, feixe=.8, campo=.9, orbita=.9, drenar=.95, curatempo=.8, orbe=.8, sopro=.9, prisao=1.1, tempestade=1., dragao=1., elo=1., colosso=1., correntes=.5, implode=.6, meteoro=.75, missil=.4, bombardeio=.9, espada=.5, laminas=.5)
GRANDE = dict(meteoro=1.8, dragao=1.8, missil=1.9, implode=1.7, bombardeio=1.5, espada=1.7, fenda=1.4, aneis=1.4, salto=1.5, meteoros=1.2, vortice=1.4, laminas=1.3, pilar=1.2, execucao=1.2, grito=1.3)
GESTO = 'giro corte milcortes estocadas saltita onda investida racha execucao recua orbita'.split()
LANCA = 'salva perfura leque ricochete bumerangue guiado bola orbe lob gruda morteiro'.split()
CURA = 'curaja curatempo kit elo drenar'.split()


def lanca(mod, som, w, e, n):
    """Saída de um projétil, pelo que ele é."""
    m = mod or som
    if m in ('flecha', 'arrow') or w == 'bow' and not mod:
        return junta(corda(n, 1), (.02, el(e, 'solta', .3, 1, n), .2 if e in ('aco', 'vento') else .45))
    if m in ('bullet',) or w == 'rifle' and not mod:
        return golpe_arma('rifle', n)
    if m in ('faca', 'machado', 'foice', 'penas') or w in ('dagger',):
        k = {'machado': .5, 'foice': .7}.get(m, 1.5)
        g = junta(*[(i * .075 / max(.6, k ** .3), F('golpe_ar', n + i, d=.16, f_x=k), .9 - .2 * i) for i in range(3)])
        return junta(g, (0, ate(F('metal', n, f1_x=k, za_x=0), .3, .25), .15))
    if m in ('punho', 'soco'):
        return junta(golpe_arma('fist', n), (.02, el(e, 'solta', .3, 1, n), .35))
    if m in ('caveira', 'alma'):
        return junta(el('sombra', 'solta', .4, 1, n), (.02, some(F('gemido', n, f0_x=1.5)[:n_(.7)]), .45))
    if m == 'bone':
        return junta(F('golpe_ar', n, f_x=.8), (0, ate(F('ossos', n), .35), .7))
    return el(e, 'solta', .4, 1, n)


# ============ toques próprios de habilidades marcantes: (classe, número): (fase, som, ganho) ============
def _bicho(k, d=1., **m):
    return lambda n: ate(F(k, n, **m), d, .4)


PROPRIO = {
    ('guerreiro', 3): ('a', lambda n: junta(F('berro', n, d=1.2, f0_x=.8), (0, N(60, [41, 48, 53], 1.2, 127), .8)), 1.1),
    ('guerreiro', 5): ('a', lambda n: junta(N(60, [36, 43], 1.2, 127), (0, N(47, 36, 1., 125), 1.)), .9),
    ('guerreiro', 7): ('a', lambda n: junta(el('terra', 'impacto', 1, 1.2, n), (.1, F('metal', n, f1_x=.6), .5)), .9),
    ('arqueiro', 4): ('a', lambda n: junta(F('guincho', n, d=.7, f0_x=1.4), (.25, F('guincho', n + 1, d=.5, f0_x=1.5), .7)), .35),
    ('arqueiro', 5): ('a', lambda n: junta(F('asas', n), (.1, F('folhas', n), .5)), .7),
    ('mago', 4): ('c', lambda n: inverte(el('sombra', 'impacto', 1, 1.5, n))[:n_(1.1)], .7),
    ('mago', 5): ('a', lambda n: N(52, [57, 64, 69, 73], 1., 120), .8),
    ('mago', 8): ('c', lambda n: junta(el('terra', 'corpo', 2.), (0, el('fogo', 'corpo', 2.), .8)), 1.),
    ('assassino', 2): ('i', lambda n: F('sibilo', n, d=1.4, f_x=.6), .9),
    ('assassino', 3): ('i', lambda n: junta(raspa(n, .2), (.05, pancada('dagger', 'carne', n, 1.5), 1.)), .8),
    ('assassino', 7): ('a', lambda n: N(14, 38, 1.2, 115, 8), .6),
    ('swordmaster', 5): ('a', lambda n: junta(raspa(n, .9), (0, N(77, 74, .8, 110), .5)), .7),
    ('necromante', 0): ('a', lambda n: junta(F('ossos', n, d=1.2), (.1, F('entulho', n, tx_x=.4), .5)), 1.),
    ('necromante', 1): ('a', lambda n: junta(F('rugido', n, f0_x=.55, d=1.8), (0, F('entulho', n), .8), (.1, F('ossos', n, f0_x=.5, f1_x=.5), .8)), 1.),
    ('necromante', 5): ('a', lambda n: junta(*[(i * .13, F('ossos', n + i), .7) for i in range(5)], (0, F('gemido', n, d=1.8, f0_x=.8), .6)), 1.),
    ('necromante', 7): ('a', lambda n: junta(F('rugido', n, f0_x=.7, d=1.8), (.1, F('asas', n, hz=3), .8), (0, F('ossos', n, f0_x=.6), .5)), 1.1),
    ('fuzileiro', 3): ('a', lambda n: junta((0, modos(.1, 900, 'placa', .03), 1.), (.14, modos(.08, 2400, 'lamina', .01), .7), (.35, np.sin(2 * np.pi * 1900 * tempo(.07)) * sino(.07), .18)), 1.),
    ('fuzileiro', 5): ('a', lambda n: junta(cresce(F('vento_', n, f_x=.35)[:n_(1.)]), (0, sopro(.9, 1900, 1500, 500, .7, .12), .6)), .9),
    ('fuzileiro', 7): ('c', lambda n: junta(sopro(.9, 600, 1400, 900, .5, .8), (0, el('fogo', 'corpo', .9), .6)), 1.),
    ('berserker', 2): ('a', _bicho('rugido', 1.3), 1.),
    ('berserker', 4): ('a', lambda n: junta(F('rugido', n, d=1.6, f0_x=.85), (0, F('berro', n, d=1.2), .6)), 1.3),
    ('berserker', 5): ('a', lambda n: junta(F('berro', n, d=1.2, f0_x=.85), (0, N(60, [34, 41, 46], 1.4, 127), .8)), .9),
    ('berserker', 6): ('a', lambda n: junta(*[(i * .28, baque(.25, 85, 42, .03, .07, 2.5), .9) for i in range(4)], (.2, F('rosnado', n), .7)), 1.),
    ('ceifador', 1): ('c', lambda n: F('gemido', n, f0_x=1.4, d=1.)[:n_(1.)], .5),
    ('ceifador', 3): ('a', lambda n: F('corrente', n, f0_x=.6, f1_x=.7), 1.),
    ('ceifador', 5): ('a', lambda n: junta(N(14, 36, 1.4, 127, 8), (0, coro(1.3, [73, 110, 117], 'o', 6, .1, .4), .8)), 1.),
    ('ceifador', 7): ('a', lambda n: junta(*[(i * .15, F('gemido', n + i, f0_x=1.3 + .15 * i, d=1.), .5) for i in range(4)]), .8),
    ('ninja', 1): ('a', lambda n: F('sibilo', n, d=.5, f_x=.55), .8),
    ('ninja', 2): ('a', lambda n: junta(*[(i * .11, F('sibilo', n + i, d=.5, f_x=.55), .8) for i in range(3)]), .9),
    ('ninja', 7): ('a', lambda n: junta(F('rugido', n, d=1.6), (0, el('fogo', 'corpo', 1.5), .7)), 1.1),
    ('ladino', 1): ('a', lambda n: junta((0, ate(F('engrena', n), .3), .7), (.3, F('metal', n, d=.7), .7)), 1.),
    ('ladino', 2): ('a', lambda n: junta(*[(i * .06, modos(.35, 2600 + 300 * (i * 7 % 5), 'vidro', .06), .6) for i in range(8)]), 1.),
    ('engenheiro', 1): ('a', lambda n: junta(F('engrena', n), (.5, F('metal', n, f1_x=.8, d=.7), .5), (.9, F('sibilo', n, d=.5), .4)), 1.),
    ('engenheiro', 2): ('c', lambda n: junta(F('metal', n, f1_x=1.3, d=.6), (.16, F('metal', n + 1, f1_x=1.3, d=.6), .8)), .7),
    ('engenheiro', 5): ('a', lambda n: junta(F('engrena', n, f_x=.5, hz_x=.6), (0, F('explosao', n), .9), (.3, F('metal', n, f1_x=.4, d=1.3), .8), (.6, F('sibilo', n, d=1.), .5)), 1.1),
    ('engenheiro', 7): ('c', lambda n: cheio(np.sin(2 * np.pi * np.cumsum(curva(.9, [(0, 70), (.9, 130)])) / SR) * (.6 + .4 * np.sin(2 * np.pi * 27 * tempo(.9))), 4), .7),
    ('paladino', 5): ('a', lambda n: junta(N(52, [50, 57, 62, 66], 1.3, 125), (0, N(14, 50, 1.3, 120, 8), .7)), 1.),
    ('paladino', 7): ('a', lambda n: N(52, [57, 61, 64, 69], 1.2, 110), .8),
    ('druida', 1): ('a', lambda n: junta(F('uivo', 0, d=1.6), (.3, F('uivo', 0, d=1.5, f0_x=1.2), .7)), 1.),
    ('druida', 3): ('a', lambda n: F('rugido', n, f0_x=.6, d=1.7), 1.2),
    ('druida', 7): ('a', lambda n: junta(eco(F('uivo', 0, d=1.8, f0_x=.8), 'catedral', .5, .8), (.35, eco(F('uivo', 0, d=1.6), 'catedral', .5, .8), .8)), 1.),
    ('druida', 9): ('c', lambda n: junta(F('golpe_ar', n, f_x=1.3), (.17, estalo(.04, 2800, 1.2, .008), 1.2)), 1.),
    ('invocador', 0): ('a', _bicho('grunhido', .8, f0_x=1.3), .9),
    ('invocador', 1): ('a', lambda n: junta(*[(i * .09, F('guincho', n + i, d=.35, f0_x=1.3 + .1 * i), .4) for i in range(6)]), .8),
    ('invocador', 4): ('a', lambda n: junta(el('terra', 'impacto', 1, 1.5, n), (.2, F('rugido', n, f0_x=.45, d=1.5), .8)), 1.),
    ('invocador', 5): ('a', lambda n: junta(F('rugido', n, f0_x=.4, d=2.2), (0, el('terra', 'impacto', 1, 2, n), .9), (0, N(57, [26, 33], 1.6, 127), .6)), 1.2),
    ('invocador', 7): ('a', lambda n: junta(eco(F('uivo', 0, d=1.7, f0_x=1.1), 'abismo', .5, .8), (.25, brilho(1.4, [440, 660], .7), .5)), 1.),
    ('cavaleiro_sombrio', 5): ('a', lambda n: junta(cheio(N(57, [26, 32, 33], 1.4, 127), 4), (0, N(14, 33, 1.4, 120, 8), .5)), 1.),
    ('monge', 3): ('a', lambda n: junta(modos(2., 147, 'taca', 1.4, .4, .006, .01), (.05, N(52, [45, 52], 1.3, 90), .5)), 1.),
    ('monge', 7): ('a', lambda n: junta(F('rugido', n, d=1.6, f0_x=1.1), (0, N(52, [57, 64, 69], 1.3, 120), .9)), 1.1),
    ('elementalista', 5): ('a', lambda n: junta(el('fogo', 'carga', 1., 1, n), (0, el('terra', 'carga', 1., 1, n), .8), (0, F('trovao', n)[:n_(1.5)], .6)), 1.1),
    ('elementalista', 7): ('a', lambda n: junta(el('fogo', 'impacto', 1, 1, n), (.1, F('guincho', n, f0_x=.8), .3)), 1.),
    ('cavaleiro_arcano', 5): ('a', lambda n: junta(*[(i * .1, raspa(n + i, .35), .6) for i in range(4)], (0, N(98, [67, 74], 1., 115), .7)), 1.),
    ('shinobi', 0): ('a', lambda n: junta(F('sibilo', n, d=.6, f_x=.5), (0, F('golpe_ar', n, f_x=.7), .7)), 1.),
    ('shinobi', 1): ('c', lambda n: junta(sopro(.7, 700, 1500, 1900, .8, .3) * (.55 + .45 * np.sin(2 * np.pi * np.cumsum(curva(.7, [(0, 9), (.7, 28)])) / SR)), (0, el('arcano', 'corpo', .7), .5)), 1.2),
    ('shinobi', 3): ('a', lambda n: junta(F('sibilo', n, d=.5, f_x=.55), (.06, modos(.3, 300, 'madeira', .06), 1.), (.16, modos(.3, 260, 'madeira', .05), .6)), 1.),
    ('shinobi', 4): ('a', lambda n: junta(*[(i * .04, F('guincho', n + i, d=.3, f0_x=1.8), .12) for i in range(8)], (0, F('raio', 0, d=.9), 1.)), 1.2),
    ('shinobi', 5): ('c', lambda n: sopro(.8, 1800, 2600, 2200, .5, .25) * (.5 + .5 * np.sin(2 * np.pi * 21 * tempo(.8))), 1.),
    ('shinobi', 6): ('a', lambda n: junta(*[(i * .09, F('sibilo', n + i, d=.5, f_x=.5 + .05 * i), .7) for i in range(5)]), 1.),
    ('shinobi', 8): ('a', lambda n: junta(F('agua', 0, d=1.4, f_x=.6), (0, pico(I.crua('Sea Shore', 2)), .8)), 1.2),
    ('fuzileiro', 9): ('a', lambda n: junta(F('folhas', n)[:n_(.3)], (.25, modos(.1, 1500, 'placa', .02), .6)), .6),
}


def habilidade(c, i):
    """As cinco fases: p preparo, a ativação, c1-c3 corpo (variações), i1-i2 impacto, f dissipação."""
    C = JOGO['classes'][c]
    h = C['hab'][i]
    f, q, e, w = h['f'], h['q'], h['el'], C['arma']
    n = i + len(c) * 3 + VAR
    T = GRANDE.get(f, 1.) * (1 + .03 * (h['r'] or 0)) * (1.15 if i in (5, 7) else 1)
    sala = PASSIVA[c]
    # cada habilidade tem a própria altura dentro da classe: pequena e rápida soa aguda, a suprema soa enorme
    alt = [0, 4, -4, 7, -2, -7, 2, -5, 5, -3][i] + (len(c) % 3 - 1)

    def el(e, f, d=.5, T=1., n=0):
        return tom(globals()['el'](e, f, d * 2 ** (alt / 12) + .02, T, n), alt * .8)
    ag = .4 if e in ('aco', 'vento') else 1.
    s = {}
    s['p'] = junta((0, el(e, 'carga', .28 + .02 * (i % 5), 1, n), .8), (0, ate(assina(c, i, .5), .7, .4), .7)), -25
    # ativação: assinatura cheia + o gesto
    if f in GESTO and w not in ('staff', 'rifle', 'bow'):
        g = golpe_arma(w, n, 1)
    elif f in LANCA:
        g = lanca(q.get('mod'), q.get('som'), w, e, n)
    else:
        g = el(e, 'solta', .5, T, n)
    s['a'] = eco(junta((0, pico(g), 1.), (0, el(e, 'solta', .45, T, n + 1), .5 * ag), (0, assina(c, i, .9), .5)), sala, .18, .4), -20
    # corpo
    d = CORPO.get(f)
    for k in range(2 if d else 3):
        if d:
            x = junta((0, el(e, 'corpo', d, T, n + k), 1.), (0, ate(assina(c, i + k, .5), d, .3), .25))
            x = pontas(x, .05, min(.25, d * .3))
        elif f in GESTO:
            x = junta((0, pico(golpe_arma(w if w not in ('staff', 'rifle', 'bow') else 'sword', n + k)), 1.), (0, ate(el(e, 'solta', .3, 1, n + k), .4), .4 * ag))
        elif f in LANCA or f == 'chuva':
            x = ate(lanca(q.get('mod'), q.get('som'), w, e, n + k), .7, .3)
        elif f in CURA or f in ('reforco', 'escudo', 'invoca'):
            x = junta((0, el(e if e != 'aco' else 'luz', 'solta', .4, .8, n + k), .7), (0, ate(assina(c, i + k, .5), .7, .4), .6))
        else:
            x = ate(el(e, 'solta', .4, T, n + k), .6, .3)
        s[f'c{k + 1}'] = x, -22
    # impacto
    if f not in CURA and f not in ('reforco', 'escudo', 'colosso', 'nada') or (c, i) == ('mago', 8):
        for k in range(2):
            x = el(e, 'impacto', 1, T, n + k)
            if f in GESTO and w not in ('staff', 'rifle', 'bow'):
                x = junta(x, (0, pico(pancada(w, 'carne', n + k, T)), .9))
            elif f == 'invoca':
                x = junta((0, x, .6), (0, el('terra', 'impacto', 1, 1, n + k), .7))
            s[f'i{k + 1}'] = ate(eco(x, sala, .12, .3), 1.1 + .5 * T, .6), -17 + min(1.5, T - 1)
    s['f'] = eco(el(e, 'fim', .6 + .15 * T, 1, n), sala, .3, .5), -28
    if (c, i) in PROPRIO:
        fase, fn, g = PROPRIO[c, i]
        for k in ([fase] if fase in s else [a for a in s if a[0] == fase]) or ['a']:
            x, v = s[k]
            s[k] = junta((0, pico(x), .6), (0, pico(fn(n)), g)), v
    return s


def ataque(c):
    """Ataque básico: g1-g4 gesto, gf golpe final, t passo de armadura, e o acerto em cada material."""
    C = JOGO['classes'][c]
    w, e = C['arma'], C['el']
    s = {}
    for k in range(4):
        if C['atk'] == 'orb':
            x = junta((0, el(e, 'solta', .3, .8, k), 1.), (0, ate(assina(c, k * 2, .3), .4, .3), .3))
            x = ate(x, .55, .3)
        else:
            x = golpe_arma(w, k + len(c) + VAR)
            if e not in ('aco', 'vento'):
                x = junta((0, pico(x), 1.), (0, ate(el(e, 'solta', .3, .8, k), .35), .25))
        s[f'g{k + 1}'] = x, -23
    s['gf'] = junta((0, pico(golpe_arma(w, 7, 1) if C['atk'] != 'orb' else el(e, 'solta', .5, 1.5, 5)), 1.), (.05, ate(el(e, 'impacto', 1, 1.2, 4), .9, .5), .5), (0, assina(c, 5, .5), .3)), -19
    for m in ('carne', 'osso', 'pedra', 'metal', 'alma'):
        for k in range(2):
            x = pancada(w, m, k + len(c) + VAR)
            if C['atk'] == 'orb':
                x = junta((0, pico(x), .7), (0, ate(el(e, 'impacto', 1, .7, k), .6, .35), .8))
            s[f'{m}{k + 1}'] = ate(x, .8, .3), -20
    return s


# ============ inimigos ============
# natureza: (rosnado, rugido, dor), altura, trato vocal, passo
def _N(r, g, v, f, co, p, mat):
    return dict(r=r, g=g, v=v, f=f, co=co, p=p, mat=mat)


NAT = {
    'goblin': _N('rosnado', 'berro', 'grunhido', 1.7, 1.25, 'leve', 'carne'), 'orc': _N('rosnado', 'rugido', 'grunhido', 1., 1., 'pesado', 'carne'),
    'besta': _N('rosnado', 'rugido', 'rosnado', 1.25, 1.1, 'pata', 'carne'), 'demonio': _N('rosnado', 'rugido', 'rugido', .8, .9, 'casco', 'carne'),
    'diabrete': _N('guincho', 'guincho', 'guincho', 1.1, 1.3, 'pata', 'carne'), 'morto': _N('gemido', 'gemido', 'gemido', .9, .9, 'arrasta', 'carne'),
    'osso': _N('ossos', 'sibilo', 'ossos', 1., 1., 'osso', 'osso'), 'alma': _N('gemido', 'uivo', 'gemido', 1.5, 1.2, 'nada', 'alma'),
    'pedra': _N('entulho', 'rugido', 'entulho', .55, .75, 'pedra', 'pedra'), 'dragao': _N('rosnado', 'rugido', 'guincho', .9, .85, 'asa', 'carne'),
    'humano': _N('sibilo', 'berro', 'grunhido', 1.25, 1.1, 'bota', 'carne'), 'humana': _N('sibilo', 'berro', 'berro', 1.75, 1.3, 'bota', 'carne'),
    'armadura': _N('rosnado', 'berro', 'grunhido', .75, .85, 'armadura', 'metal'), 'serpente': _N('sibilo', 'sibilo', 'sibilo', 1., 1., 'rasteja', 'carne'),
    'inseto': _N('engrena', 'sibilo', 'guincho', 1.2, 1.3, 'inseto', 'osso'), 'maquina': _N('engrena', 'rugido', 'metal', .6, .7, 'armadura', 'metal'),
    'ave': _N('guincho', 'guincho', 'guincho', .75, 1.05, 'asa', 'carne'),
}
# quem é quem: natureza, tamanho e um elemento que tempera a voz
QUEM = dict(
    goblin='goblin 1', lobo='besta .9', orc='orc 1.2', ogro='orc 1.6', chefe='orc 2.4', esqueleto='osso 1', zumbi='morto 1.1', lanceiro='goblin 1.05', xama='goblin 1.1 natureza',
    demonio='demonio 1.3 fogo', golem='pedra 1.6 fogo', draconete='dragao 1.1 fogo', elite='armadura 1.3', diabrete='diabrete .8 fogo', cultista='humano 1 fogo', espectro='alma 1 sombra',
    arqueiro_osso='osso 1.1', abominacao='morto 1.7 veneno',
    u1a='orc 1.25 aco', u1b='goblin 1.1 aco', u1c='humana 1 natureza', u1d='humana 1.1 sombra', u1e='goblin 1.15 vento', u1f='orc 1.45 terra',
    u2a='demonio 1.3 fogo', u2b='serpente 1 fogo', u2c='humana 1.05 fogo', u2d='humano 1.1 sombra', u2e='demonio 1.1 fogo', u2f='diabrete 1.1 fogo',
    u3a='armadura 1.2 aco', u3b='morto 1.1 sangue', u3c='alma 1.1 gelo', u3d='morto 1. sombra', u3e='osso 1.1 vento', u3f='osso 1.3 terra', fortaleza='maquina 2.5 terra',
    c_m5_1='besta 1.6', c_m5_2='diabrete 1.5 fogo', c_m5_3='morto 1.5 terra', c_c10_1='orc 1.8 aco', c_c10_2='humana 1.5 fogo', c_c10_3='armadura 1.8 gelo',
    c_m15_1='orc 1.7 raio', c_m15_2='serpente 1.7 fogo', c_m15_3='osso 1.7', c_s20='pedra 2.9 terra', c_l1='orc 2.5 sangue', c_m25_1='besta 1.9 terra', c_m25_2='diabrete 1.6 aco',
    c_m25_3='armadura 1.7 natureza', c_s30='osso 2.9 sombra', c_l3='morto 2.5 sombra', c_m35_1='humano 1.7 sangue', c_m35_2='maquina 1.7 fogo', c_m35_3='morto 1.8 gelo',
    c_b40_1='orc 2.1 sangue', c_b40_2='ave 2.2 fogo', c_b40_3='inseto 2. sombra', c_b45_1='besta 2.2 raio', c_b45_2='inseto 2. fogo', c_b45_3='alma 2.1 sombra',
    c_s50a='pedra 2.8 fogo', c_s50b='humana 2.3 fogo', c_final='demonio 3. sombra', c_g1='orc 1.8 terra', c_g2='demonio 1.8 fogo', c_g3='morto 1.7 luz', c_g4='alma 1.7 aco',
    n1a='orc 1.6 terra', n1b='goblin 1. vento', n1c='orc 1.5 aco', n1d='goblin 1.35 aco', n1e='humana 1.2 natureza', n2a='diabrete 1.3 fogo', n2b='humana 1.15 luz', n2c='demonio 1.5 fogo', n2d='diabrete 1.2 vento', n2e='demonio 1.45 raio',
    n3a='alma 1.2 sombra', n3b='humana 1.3 luz', n3c='osso 1.4 terra', n3d='morto 1.7 veneno', n3e='alma 1.45 raio', n1a2='orc 1.1 terra', escudeiro='goblin 1.2 aco', estopim='diabrete .8 fogo', gosma='serpente 1.1 veneno', gosminha='serpente .8 veneno',
    corneteiro='orc 1.15 vento', duende='goblin .85 luz', c_dragao='dragao 3. fogo')
# marca de presença dos chefes: instrumento que se ouve junto do rugido
MARCA = dict(
    c_m5_1=(60, 0, [43, 50]), c_m5_2=(111, 0, [70, 71]), c_m5_3=(14, 8, [41]), c_c10_1=(61, 0, [38, 45]), c_c10_2=(56, 0, [57, 64]), c_c10_3=(19, 0, [38, 45, 50]), c_m15_1=(116, 0, [36, 43]), c_m15_2=(111, 0, [57, 58]),
    c_m15_3=(13, 0, [60, 66]), c_s20=(58, 0, [26, 33]), c_l1=(60, 0, [36, 43, 48]), c_m25_1=(58, 0, [31, 37]), c_m25_2=(21, 0, [64, 70]), c_m25_3=(20, 0, [43, 49]), c_s30=(19, 0, [26, 38, 41]), c_l3=(52, 0, [43, 50, 55]),
    c_m35_1=(109, 0, [50, 57]), c_m35_2=(57, 0, [33, 39]), c_m35_3=(22, 0, [50, 53]), c_b40_1=(58, 0, [29, 30]), c_b40_2=(56, 0, [62, 68]), c_b40_3=(44, 20, [72, 73]), c_b45_1=(47, 0, [33, 38]), c_b45_2=(104, 0, [45, 46]),
    c_b45_3=(14, 8, [36, 42]), c_s50a=(57, 0, [26, 32]), c_s50b=(111, 0, [57, 61]), c_final=(61, 0, [26, 33, 38, 41]), c_g1=(116, 0, [38]), c_g2=(56, 0, [55, 61]), c_g3=(19, 0, [43, 46]), c_g4=(92, 0, [55, 61]), chefe=(60, 0, [36, 43]), fortaleza=(58, 0, [24, 31]), c_dragao=(58, 0, [26, 32, 38]))


def pisada(tipo, T, n):
    b = lambda a, t, g: (0, baque(.35, 95 / T ** .3 * a, 38, .03, t * T ** .6, 2), g)
    chao = lambda g: (.005, ate(F('passos', n, seg=.3), .24), g)
    return {
        'leve': lambda: junta(chao(1.), b(1, .03, .3)), 'bota': lambda: junta(chao(.9), b(1.1, .035, .6)), 'pata': lambda: junta(chao(.7), (.07, ate(F('passos', n + 1), .2), .5), b(1.3, .02, .3)),
        'pesado': lambda: junta(b(.9, .07, 1.), chao(.5)), 'casco': lambda: junta(b(1.2, .05, .8), (0, ate(F('madeira', n, f_x=.9), .15), .6)), 'arrasta': lambda: junta(sopro(.35, 500, 900, 500, .6, .8), b(.9, .05, .5)),
        'osso': lambda: junta(ate(F('ossos', n, tx_x=.7), .22), (0, modos(.1, 800, 'osso', .012), .6)), 'nada': lambda: eco(sopro(.4, 300, 600, 300, .5, .4), 'catedral', .4, .2),
        'pedra': lambda: junta(b(.8, .11, 1.), (0, ate(F('entulho', n, f0_x=.7, f1_x=.7), .45), .5)), 'asa': lambda: ate(F('asas', n, hz=3.2 / T ** .3, f_x=.7), .32, .12),
        'armadura': lambda: junta(b(.9, .06, .8), (.01, ate(F('corrente', n, f0_x=.8), .22), .45), (0, ate(F('metal', n, f1_x=.8, d=.6), .18), .2)), 'rasteja': lambda: sopro(.4, 900, 1800, 800, .5, .9, tremor=.7),
        'inseto': lambda: junta(*[(i * .045, modos(.05, 1700 + 200 * i, 'osso', .008), .7) for i in range(5)]),
    }[tipo]()


def inimigo(k):
    nat, tam, *el_ = QUEM[k].split()
    T, V, e = float(tam), NAT[nat], el_[0] if el_ else None
    n = sum(map(ord, k)) % 97 + VAR
    chefe = k in MARCA
    gr = V['f'] / T ** .62

    def garg(fam, v, d, g=1.):
        """A garganta (ou o corpo) desta criatura: mais grave e escura quanto maior."""
        if fam in ('rosnado', 'rugido', 'grunhido', 'guincho', 'uivo', 'gemido', 'berro'):
            x = F(fam, n + v, d=d * T ** .25, f0_x=gr * (1 + .05 * (v % 3 - 1)), co_x=max(.5, V['co'] / T ** .28))
        elif fam == 'sibilo':
            x = F(fam, n + v, d=d * T ** .2, f_x=.9 / T ** .35)
        elif fam == 'engrena':
            x = ate(F(fam, n + v, f_x=1 / T ** .6, hz_x=1 / T ** .3), d)
        elif fam == 'metal':
            x = ate(F(fam, n + v, f1_x=.6 / T ** .4), d)
        else:
            x = ate(F(fam, n + v, f0_x=1 / T ** .5, f1_x=1 / T ** .4), d)
        if nat == 'osso' and fam == 'sibilo':
            x = junta((0, x, .6), (.02, ate(F('ossos', n + v, f0_x=1 / T ** .4, d=d), d), .9), (0, ate(F('gemido', n + v, f0_x=.9 / T ** .4), d), .5))
        if e:
            x = junta((0, pico(x), 1.), (0, ate(el(e, 'corpo', d, 1, n + v), d, .2), .22))
        if nat == 'alma':
            x = eco(x, 'catedral', .5, .5)
        elif nat == 'armadura':
            x = eco(x, 'sala', .4, .15)   # voz dentro do elmo
        return pico(x) * g
    s = {
        'respira': (pontas(ate(garg(V['r'], 0, .9), 1.1, .4), .15, .3), -31),
        'voz': (garg(V['v'], 1, .5), -25), 'voz2': (garg(V['r'], 2, .7), -26),
        'rugido': (garg(V['g'], 0, 1.1 if not chefe else 1.7), -20 if not chefe else -15),
        'passo1': (pisada(V['p'], T, n), -30 + 3.2 * (T - 1)), 'passo2': (pisada(V['p'], T, n + 1), -30 + 3.2 * (T - 1)),
        'dor1': (garg(V['v'], 3, .3), -24), 'dor2': (garg(V['v'], 4, .36), -24),
    }
    for a in (1, 2):
        g = F('golpe_ar', n + a, d=.3 * T ** .3, f_x=.8 / T ** .5)
        s[f'ataque{a}'] = junta((0, g, 1.), (0, garg(V['v'], 5 + a, .35), .55)), -23
    s['especial'] = junta((0, garg(V['g'], 2, .8), 1.), (0, el(e or ('terra' if T > 1.4 else 'vento'), 'carga', .5, 1, n), .5)), -20
    m = junta((0, garg(V['g'], 3, .9), 1.), (.35, baque(.5, 110 / T ** .3, 36, .05, .09 * T, 2), .8), (.37, ate(F('ossos' if V['mat'] == 'osso' else 'entulho' if V['mat'] == 'pedra' else 'corpo', n), .6), .6))
    if V['mat'] == 'metal':
        m = junta(m, (.36, F('metal', n, f1_x=.7), .6))
    if chefe:
        m = junta((0, pico(m), 1.), (0, garg(V['g'], 1, 2.2), .8), (.9, el(e or 'terra', 'impacto', 1, 2, n), .9))
    s['morte'] = m, -18 if not chefe else -14
    if chefe:
        p, b, nt = MARCA[k]
        chama = junta((0, pico(cheio(N(p, nt, 1.6, 126, b, cauda=1.2), 2.2)), .8), (0, N(116, 36, .6, 127), .9), (.02, garg(V['g'], 0, 1.8), 1.))
        s['entrada'] = eco(chama, 'abismo' if T > 2 else 'salao', .25, .9), -14
        s['furia'] = eco(junta((0, garg(V['g'], 1, 1.9), 1.), (.1, garg(V['g'], 2, 1.6), .7), (0, pico(cheio(N(p, [q + 1 for q in nt], 1.4, 127, b), 3)), .7), (0, el(e or 'sangue', 'impacto', 1, 1.8, n), .6)), 'salao', .25, .8), -14
        s['invoca'] = junta((0, garg(V['g'], 4, 1.), 1.), (.1, el('sombra' if nat in ('osso', 'morto', 'alma') else e or 'terra', 'impacto', 1, 1.2, n), .7)), -18
    return s


# ============ golpes de chefe: aviso, golpe, fim ============
def golpes():
    o = {}
    E_ = dict(investida='vento', arremesso='terra', rajada='fogo', salto='terra', gancho='aco', marca='sombra', leque='aco', sombra='sombra', rastro='terra', dois_lados='aco', bumerangue='aco', quique='terra', pancada='terra', onda='vento', sopro='fogo',
              varredura='vento', meteoros='fogo', pocas='veneno', fendas='terra', espiral='arcano', aneis='vento', cruz='luz', cerco='sombra', setores='arcano', faixas='raio', muralha='terra', minas='fogo', redemoinho='vento', chama='sombra', couraca='aco',
              bebe_vida='sangue', tres_terremotos='terra', cacada='sangue', colheita='sombra', eclipse='sombra', prisao_de_brasa='fogo', ponteiro='fogo', tres_coroas='arcano', fim_da_vigilia='sombra', mira='vento', cura_grupo='natureza', protege='aco', fumaca='sombra', morde='sangue',
              arpao='aco', badalada='luz', martelo_do_rei='terra', furia_do_rei='sangue', valsa='sombra', noite_eterna='sombra', coroas_partidas='arcano', ultimo_rei='fogo')
    for j, h in enumerate(JOGO['hab']):
        e = E_[h]
        S.semente('golpe ' + h)
        T = 1.9 if h in ('tres_terremotos', 'fim_da_vigilia', 'eclipse', 'tres_coroas', 'pancada', 'salto', 'colheita', 'martelo_do_rei', 'furia_do_rei', 'noite_eterna', 'ultimo_rei') else 1.2
        o[h] = junta((0, el(e, 'carga', .65, 1, j), 1.), (0, cresce(N(47 if j % 2 else 44, 31 + j % 9, .7, 100, 0 if j % 2 else 50)[:n_(.7)]), .6)), -22
    return o


def golpes_chao():
    """Por tipo de golpe desenhado no chão: valendo."""
    o = {}
    for j, (k, e) in enumerate(dict(circulo='terra', cone='fogo', linha='vento', anel='vento', poca='veneno', projetil='arcano').items()):
        for v in (1, 2):
            x = el(e, 'solta' if k == 'projetil' else 'impacto', 1, 1.4, j + v)
            o[f'{k}{v}'] = (x if k == 'projetil' else junta((0, x, 1.), (0, el('terra', 'impacto', 1, 1.5, j + v), .6))), -17 if k != 'projetil' else -22
    return o


def eventos():
    """Chegada dos mega chefes, acontecimentos de wave e golpes do dragão."""
    asa = lambda n, d=.55: ate(F('asas', n, hz=1.6, f_x=.38), d, .2)
    return {
        'portao_treme': (junta(*[(i * .5, baque(.6, 88, 30, .06, .2, 3), .7 + .1 * i) for i in range(4)], *[(i * .5, ate(F('entulho', i, f0_x=.6, f1_x=.6), .5), .5) for i in range(4)], (.2, F('corrente', 2, f0_x=.5, f1_x=.5, d=1.4), .5), (1.5, F('rangido', 1, d=1.1), .5)), -17),
        'corno': (eco(junta((0, N(60, [45], 1.6, 122, bend=[(0, -2), (.25, 0)]), 1.), (0, N(58, [33], 1.6, 112), .6), (.9, N(60, [52], .9, 124), .9)), 'campo', .35, 1.), -16),
        'uivo': (eco(junta((0, F('uivo', 1, d=1.6, f0_x=.9), 1.), (.45, F('uivo', 4, d=1.5, f0_x=1.15), .7), (.9, F('uivo', 6, d=1.3, f0_x=1.02), .5)), 'campo', .4, 1.), -19),
        'duende': (junta(*[(i * .07, modos(.5, 1900 + 330 * (i * 3 % 5), 'vidro', .09), .7) for i in range(6)], (.1, F('guincho', 3, d=.45, f0_x=1.5), .35)), -22),
        'chuva': (eco(junta((0, F('chama', 2), .8), (.1, pb(ruido(2., -6), 160) * np.linspace(.2, 1, n_(2.)), .8), (.5, ate(F('explosao', 2, f1_x=.4), 1.2, .6), .7)), 'caverna', .3, .6), -19),
        'asas1': (junta((0, asa(1), 1.), (.05, sopro(.5, 120, 420, 130, .7, .6), .9)), -21), 'asas2': (junta((0, asa(4), 1.), (.05, sopro(.55, 110, 380, 120, .7, .6), .9)), -21),
        'pouso': (eco(junta((0, baque(1.1, 75, 24, .1, .35, 3), 1.), (0, ate(F('explosao', 5, f1_x=.5), 1.4, .7), .6), (.03, F('entulho', 4, d=1.5, f0_x=.6), .8), (.05, asa(2, .6), .5)), 'campo', .25, .6), -13),
        'sopro': (junta((0, ate(el('fogo', 'solta', 1.3, 2, 3), 1.6, .5), 1.), (0, F('chama', 4), .9), (0, pb(ruido(1.5, -6), 200) * sino(1.5, .5), .8)), -16),
        'rabada': (junta((0, F('golpe_ar', 4, d=.7, f_x=.42), 1.), (.22, baque(.5, 100, 34, .05, .12, 3), .9), (.22, ate(F('entulho', 1), .6), .6)), -17),
        'dragao_ruge': (eco(junta((0, F('rugido', 7, d=2.3, f0_x=.42, co_x=.55), 1.), (.05, F('rugido', 3, d=2., f0_x=.66, co_x=.7), .6), (.1, F('guincho', 5, d=1.6, f0_x=.5), .35), (0, ate(el('fogo', 'corpo', 1.6, 1, 2), 1.8, .5), .25)), 'abismo', .3, 1.2), -13),
    }


# ============ combate geral ============
def combate():
    o = {}
    for k in range(3):
        o[f'critico{k + 1}'] = junta((0, baque(.5, 210, 40, .05, .14, 3), 1.), (0, ate(F('metal', k, f1_x=1.2), .7, .5), .5), (0, F('corpo', k), .9), (.0, ate(F('explosao', k), .5, .3), .45)), -17
        o[f'bloqueio{k + 1}'] = junta((0, ate(F('metal', k + 3, f1_x=.55), .8, .5), 1.), (0, ate(F('madeira', k, f_x=.6), .3), .7), (0, baque(.3, 150, 60, .03, .07), .7)), -18
        o[f'esquiva{k + 1}'] = junta((0, F('golpe_ar', k, d=.38, f_x=.6), 1.), (.05, ate(F('folhas', k), .3), .35), (.2, ate(F('passos', k), .2), .5)), -25
        o[f'heroi_dor{k + 1}'] = junta((0, F('corpo', k), 1.), (0, baque(.3, 130, 45, .04, .08, 2), .7)), -19
        o[f'flecha_acerto{k + 1}'] = pancada('bow', 'carne', k), -21
        o[f'carne{k + 1}'] = pancada('fist', 'carne', k), -22
        o[f'osso{k + 1}'] = pancada('fist', 'osso', k), -22
        o[f'pedra{k + 1}'] = pancada('hammer', 'pedra', k), -21
        o[f'metal{k + 1}'] = pancada('sword', 'metal', k), -21
        o[f'madeira{k + 1}'] = pancada('hammer', 'madeira', k), -21
        o[f'alma{k + 1}'] = pancada('fist', 'alma', k), -23
        o[f'explosao{k + 1}'] = ate(F('explosao', k), 2., .9), -15
        o[f'quebra{k + 1}'] = junta((0, ate(F('madeira', k, f_x=.5), .8), 1.), (.02, F('entulho', k, d=1.3), 1.), (.1, ate(F('madeira', k + 2, f_x=.7), .6), .6)), -17
    o['contra1'] = junta((0, raspa(1, .2), .6), (.06, ate(F('metal', 2), .7, .5), 1.)), -19
    o['escudo_quebra'] = junta((0, ate(F('cacos', 1), 1., .5), .8), (0, F('metal', 2, f1_x=.6), .5)), -19
    o['heroi_morre'] = junta((0, baque(.9, 100, 30, .1, .3, 2.5), 1.), (.05, N(44, [38, 39], 1.4, 110, 40), .7), (.1, some(coro(1.5, [110, 131], 'u', 5, .1, .6)), .6)), -18
    o['heroi_volta'] = el('luz', 'solta', .6, 1, 2), -21
    o['cura'] = el('luz', 'fim', .8, 1, 1), -26
    o['clone_some'] = F('sibilo', 2, d=.6, f_x=.55), -27
    o['servo_ataca1'], o['servo_ataca2'] = (ate(F('golpe_ar', 1, f_x=.9), .4), -28), (ate(F('golpe_ar', 3, f_x=.7), .4), -28)
    o['invocado_some'] = el('arcano', 'fim', .7, 1, 3), -27
    return o


def armas_base():
    """Torres, armadilhas e portões."""
    o = {}
    for k in range(3):
        o[f'torre{k + 1}'] = corda(k, 1), -26
        o[f'canhao{k + 1}'] = junta(ate(F('explosao', k + 3), 1.3, .6), (0, ate(F('tiro', k), .6), .6)), -19
        o[f'magica{k + 1}'] = ate(el('gelo', 'solta', .4, 1, k), .7), -26
    o['armadilha1'] = junta((0, ate(F('engrena', 1), .15), .5), (.06, F('metal', 3, d=.7), 1.)), -24
    o['armadilha2'] = junta((0, ate(F('engrena', 2), .15), .5), (.06, F('metal', 4, d=.7), 1.)), -24
    o['portao'] = junta((0, F('corrente', 2, f0_x=.5, f1_x=.5, d=1.4), .6), (0, F('rangido', 1, d=1.3), .5), (1.2, baque(.6, 90, 32, .06, .18, 3), 1.), (1.2, ate(F('madeira', 1, f_x=.4), .5), .8)), -21
    o['torreta1'], o['torreta2'] = (ate(F('tiro', 3, d=.5), .3), -28), (ate(F('tiro', 4, d=.5), .3), -28)
    return o


def passos_heroi():
    o = {}
    for t, (fx, fa) in dict(terra=(1, 1), grama=(1.5, .7), pedra=(1.2, 1.3), cinza=(.7, .8)).items():
        for k in range(4):
            S.semente(f'passo{t}{k}')
            x = ate(F('passos', k + len(t), f0_x=fx, tx_x=fa), .26)
            o[f'{t}{k + 1}'] = junta((0, x, 1.), (0, baque(.2, 110, 55, .02, .03), .4)), -33
    for k in range(3):
        o[f'malha{k + 1}'] = ate(F('corrente', k, f0_x=1.1), .24, .15), -38
        o[f'couro{k + 1}'] = ate(F('folhas', k, f0_x=.6, f1_x=.6), .22, .12), -40
    return o


# ============ interface e recompensas ============
def interface():
    o = {}
    clique = lambda f, t=.02: junta((0, modos(.12, f, 'madeira', t), 1.), (0, estalo(.01, 3500, .6, .002), .3))
    o['toque1'], o['toque2'], o['toque3'] = (clique(620), -32), (clique(660), -32), (clique(590), -32)
    o['abre'] = junta((0, ate(F('folhas', 2, f0_x=.7), .35), .7), (.02, modos(.2, 300, 'madeira', .04), .8)), -29
    o['fecha'] = junta((0, inverte(ate(F('folhas', 3, f0_x=.7), .25)), .6), (.18, modos(.2, 230, 'madeira', .05), .9)), -29
    o['aba'] = ate(F('folhas', 5, f0_x=.8), .2), -32
    o['erro'] = junta((0, N(45, 41, .3, 110, 50), 1.), (.09, N(45, 40, .3, 110, 50), 1.)), -27
    o['equipa'] = junta((0, ate(F('corrente', 1), .3), .5), (.06, ate(F('metal', 1, f1_x=.8, za_x=.6), .5, .35), .6), (.05, baque(.2, 160, 70, .02, .05), .6)), -25
    o['tira'] = junta((0, ate(F('corrente', 3), .3), .6), (.05, ate(F('folhas', 1), .25), .6)), -28
    o['moeda'] = junta(*[(i * .055, modos(.4, 2900 + 260 * (i * 3 % 4), 'vidro', .07), .7) for i in range(4)]), -27
    o['venda'] = junta(*[(i * .05, modos(.4, 2700 + 250 * (i * 5 % 6), 'vidro', .06), .7) for i in range(8)]), -26
    o['cristal'] = eco(junta((0, modos(.8, 1568, 'taca', .2), 1.), (.07, modos(.8, 2349, 'taca', .2), .8)), 'gelo', .3, .5), -26
    o['forja1'] = junta((0, F('metal', 0, f1_x=1.1, d=1.2), 1.), (0, baque(.2, 180, 80, .02, .05), .5)), -21
    o['forja2'] = junta((0, F('metal', 1, f1_x=1.15, d=1.2), 1.), (0, baque(.2, 180, 80, .02, .05), .5)), -21
    o['forja_ok'] = junta((0, F('metal', 2, d=1.3), .8), (.18, N(61, [55, 62, 67], .8, 112), .7), (.05, F('sibilo', 1, d=.9), .3)), -20
    o['forja_falha'] = junta((0, F('metal', 5, f1_x=.5), .8), (.05, F('sibilo', 2, d=.8), .6), (0, N(43, [33, 34], .6, 110), .6)), -21
    o['runa'] = eco(junta((0, modos(.3, 700, 'pedra', .05), .8), (.08, brilho(1.1, [330, 494, 740], .4), .9)), 'salao', .3, .5), -23
    o['talento'] = eco(junta((0, N(46, 64, .8, 100), 1.), (.08, N(46, 71, .8, 100), .9), (.16, N(46, 76, .9, 100), .9), (.16, N(92, 64, .9, 80), .6)), 'salao', .25, .6), -23
    o['nivel'] = eco(junta((0, N(60, [50, 57, 62], .35, 115), 1.), (.3, N(61, [55, 62, 67, 71], 1.2, 120), 1.), (.3, N(47, 43, 1., 115), .8), (.3, ate(I.crua('MCym1 crash mf2'), 1.8, 1.2), .25)), 'salao', .25, .8), -17
    o['conquista'] = eco(junta((0, N(48, [57, 64, 69], .3, 110), .8), (.25, N(56, [69, 73], 1., 110), .7), (.25, N(48, [57, 61, 64, 69], 1.1, 110), .8)), 'salao', .25, .7), -19
    for i, (nt, v) in enumerate([([76], -30), ([71, 76], -28), ([67, 74, 79], -26), ([64, 71, 76, 80], -24), ([62, 69, 74, 78], -22), ([57, 64, 69, 73, 76], -20), ([50, 57, 62, 66, 69], -18), ([45, 52, 57, 61, 64, 69], -16)]):
        c = [(j * .07, N(46, q + (12 if i < 3 else 0), .9, 100), .8) for j, q in enumerate(nt)] + [(0, modos(.7, 1100 - 70 * i, 'taca', .2), .4)]
        if i > 3:
            c += [(.1, N(52, nt[-3:], 1. + .1 * i, 105), .8)]
        if i > 5:
            c += [(.1, N(61, nt[:3], 1.4, 115), .8), (.1, N(47, 38, 1., 115), .8), (.1, ate(I.crua('MCym1 crash mf2'), 2.2, 1.6), .2)]
        o[f'item{i}'] = eco(junta(*c), 'salao', .25, .7), v
    o['constroi'] = junta((0, F('madeira', 1, f_x=.9), .9), (.22, F('madeira', 2, f_x=1.), .8), (.44, F('madeira', 0, f_x=.8), 1.), (.44, F('entulho', 1, d=.6), .4)), -21
    o['evolui'] = junta((0, F('entulho', 3, d=1.1), .6), (.1, F('metal', 2, d=1.), .6), (.3, N(60, [43, 50, 55], 1.2, 118), .9), (.3, N(116, 41, .7, 120), .8)), -18
    o['trompa'] = eco(junta((0, N(60, [38, 45], 1.7, 120, bend=[(0, -1), (.15, 0)]), 1.), (.02, N(58, [26, 33], 1.7, 110), .7), (1.0, N(116, 38, .6, 125), .7)), 'abismo', .3, .9), -16
    o['wave_fim'] = eco(junta((0, N(60, [50, 57], .3, 112), 1.), (.28, N(60, [55, 62, 67], 1.1, 118), 1.), (.28, N(47, 43, .8, 105), .6)), 'campo', .25, .6), -18
    o['aviso'] = eco(junta((0, N(14, 45, 1., 115, 8), 1.), (.55, N(14, 45, 1., 105, 8), .8)), 'vila', .25, .6), -20
    o['ponto'] = junta((0, N(45, 69, .2, 95), 1.), (.06, N(45, 76, .2, 95), .9)), -28
    o['amigo'] = junta((0, N(75, 67, .25, 95), 1.), (.16, N(75, 74, .4, 95), 1.)), -25
    return o


# ============ ambiente: trechos que se repetem sem emenda ============
def laco(x, d, cruza=1.2):
    """Costura o fim no começo; sobra exatamente d segundos."""
    a, b = n_(d), n_(cruza)
    y = x[:a].copy()
    k = np.linspace(0, 1, b)
    y[:b] = x[:b] * np.sqrt(k) + x[a:a + b] * np.sqrt(1 - k)
    return y


def ambiente(q):
    d, c = 14, 1.3
    D = d + c + .1
    V = lambda n, **m: np.concatenate([F('vento_', n + i, **m) * np.sin(np.pi * tempo(4) / 4) for i in range(5)])[:n_(D)] + np.roll(np.concatenate([F('vento_', n + i + 1, **m) * np.sin(np.pi * tempo(4) / 4) for i in range(5)]), n_(2))[:n_(D)]
    solto = lambda fn, k, g: [(S.R.uniform(.3, D - 2.8), pico(fn(i)), g * S.R.uniform(.4, 1)) for i in range(k)]
    passaro = lambda i: junta(*[(j * .14, np.sin(2 * np.pi * np.cumsum(curva(.1, [(0, 2600 + 300 * (i % 4)), (.05, 3700 + 150 * i), (.1, 2900)])) / SR) * sino(.1, .4), .5) for j in range(2 + i % 3)])
    if q == 'vila':
        c_ = [(0, V(0, f_x=1.1), .35), (0, el('fogo', 'corpo', 3), 0)] + solto(passaro, 6, .12) + solto(lambda i: eco(F('metal', i, f1_x=1.1), 'vila', .6, .6), 4, .08) + solto(lambda i: eco(ate(F('madeira', i), .5), 'vila', .5, .5), 4, .1) + solto(lambda i: ate(F('folhas', i), 1.1), 5, .1)
    elif q == 'campo':
        c_ = [(0, V(1), .6)] + solto(passaro, 4, .07) + solto(lambda i: ate(F('folhas', i), 1.1), 8, .18)
    elif q == 'ferro':       # base da Presa de Ferro: tambor longe, forja, feras
        c_ = [(0, V(2, f_x=.8), .5)] + solto(lambda i: eco(N(116, 38, .5, 110), 'caverna', .6, 1.2), 5, .3) + solto(lambda i: eco(F('metal', i, f1_x=.8), 'caverna', .6, .8), 4, .12) + solto(lambda i: eco(F('rosnado', i, f0_x=.9), 'caverna', .6, .8), 3, .2)
    elif q == 'brasa':
        L = np.concatenate([F('chama', i) for i in range(6)])[:n_(D)]
        c_ = [(0, L, .5), (0, pb(ruido(D, -6), 120) * (.4 + lento(D, .8)), .6), (0, np.tile(F('fervura', 1, f0_x=.35, f1_x=.35), 6)[:n_(D)], .25)] + solto(lambda i: eco(F('explosao', i, f1_x=.3), 'caverna', .6, 1.), 2, .25)
    elif q == 'mortos':
        c_ = [(0, V(3, f_x=.55), .7), (0, eco(coro(D, [55, 82.4, 87.3], 'u', 4, 1., 1.), 'abismo', .5, .01)[:n_(D)], .22)] + solto(lambda i: eco(F('gemido', i), 'catedral', .7, 1.2), 4, .16) + solto(lambda i: eco(N(14, 41, 1., 90, 8), 'abismo', .6, 1.4), 2, .15) + solto(lambda i: ate(F('ossos', i), .6), 3, .1)
    elif q == 'batalha':     # massa distante da horda
        c_ = [(0, V(4, f_x=.6), .5)] + solto(lambda i: eco(F(('berro', 'rugido', 'grunhido')[i % 3], i, f0_x=.9), 'abismo', .9, 1.), 22, .14) + solto(lambda i: eco(F('metal', i), 'abismo', .9, .8), 10, .07) + solto(lambda i: eco(N(116, 36, .5, 110), 'abismo', .8, 1.), 7, .25)
    elif q == 'portal':
        c_ = [(0, brilho(D, [73, 110, 147], 0, .7, .6), .7), (0, V(5, f_x=.9), .4)]
    x = junta(*c_)[:n_(D)]
    return {'laco': (laco(x, d), -33)}


# a variação escolhida de cada grupo (escolhas.json) troca os modelos sorteados sem mudar a receita
GRUPOS = {}
_e = os.path.join(AQUI, 'escolhas.json')
ESCOLHA = json.load(open(_e)) if os.path.exists(_e) else {}
VAR = 0
for c in JOGO['classes']:
    GRUPOS[f'classes/{c}/ataque'] = (ataque, c)
    for i in range(10):
        GRUPOS[f'classes/{c}/habilidade{i}'] = (habilidade, c, i)
PASTA = dict(goblin='monstros', orc='monstros', humano='monstros', humana='monstros', armadura='monstros', maquina='monstros', pedra='monstros', besta='feras', dragao='feras', serpente='feras', inseto='feras', ave='feras', demonio='demonios', diabrete='demonios', morto='mortos', osso='mortos', alma='mortos')
for k in JOGO['inimigos']:
    GRUPOS[f"inimigos/{'chefes' if k[:2] == 'c_' or k in ('chefe', 'fortaleza') else PASTA[QUEM[k].split()[0]]}/{k}"] = (inimigo, k)
GRUPOS.update({'inimigos/golpes_aviso': (golpes,), 'inimigos/golpes_chao': (golpes_chao,), 'inimigos/eventos': (eventos,), 'combate/geral': (combate,), 'combate/defesas': (armas_base,), 'combate/passos': (passos_heroi,), 'interface/geral': (interface,)})
for q in ('vila', 'campo', 'ferro', 'brasa', 'mortos', 'batalha'):
    GRUPOS[f'ambiente/{q}'] = (ambiente, q)


def grava(nome, var=None):
    """Monta o MP3 do grupo e devolve (nome, {trecho: [início, duração]}, avisos)."""
    global VAR
    VAR = ESCOLHA.get(nome, 0) if var is None else var
    fn, *a = GRUPOS[nome]
    semente(f'{nome}{VAR or ""}')
    s = fn(*a)
    amb = nome.startswith('ambiente/')
    av, pos, l, t = [], {}, [np.zeros(n_(.1))], .1
    for k, (x, v) in s.items():
        x = np.asarray(x, float)
        if not np.isfinite(x).all():
            av.append(f'{nome}:{k} tem valor inválido')
            x = np.nan_to_num(x)
        y = x * min(db(v - volume(x, True)), .7 / (np.abs(x).max() + 1e-9)) if amb else acaba(x, v + 6, -2.6)
        if np.abs(y).max() < .003:
            av.append(f'{nome}:{k} saiu mudo')
        pos[k] = [round(t, 4), round(len(y) / SR, 4)]
        l += [y, np.zeros(n_(.14))]
        t = sum(map(len, l)) / SR
    x = np.concatenate(l)
    if amb:   # margem dos dois lados para o laço não pegar a borda do MP3
        y = l[1]
        x = np.concatenate([y[-n_(.3):], y, y[:n_(.3)]])
        pos = {'laco': [.3, round(len(y) / SR, 4)]}
    f = os.path.join(os.environ.get('VIGILIA_AUDIO') or SAIDA, nome + '.mp3')
    os.makedirs(os.path.dirname(f), exist_ok=True)
    r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '32000', '-b:a', '56k', '-map_metadata', '-1', f], input=x.astype('<f4').tobytes(), capture_output=True)
    if r.returncode or not os.path.getsize(f):
        av.append(f'{nome}: ffmpeg falhou {r.stderr.decode()[:200]}')
    return nome, pos, av


if __name__ == '__main__':
    quer = sys.argv[1:] or ['']
    nomes = [n for n in GRUPOS if any(n.startswith(q) for q in quer)]
    arq = os.path.join(SAIDA, 'manifesto.json')
    M = json.load(open(arq)) if os.path.exists(arq) else {}
    M.setdefault('efeitos', {})
    erros = []
    with Pool(os.cpu_count()) as P:
        for i, (n, pos, av) in enumerate(P.imap_unordered(grava, nomes, chunksize=2)):
            M['efeitos'][n] = pos
            erros += av
    M['efeitos'] = {k: M['efeitos'][k] for k in sorted(M['efeitos']) if k in GRUPOS}
    from manifesto import fecha
    fecha(M)
    print(len(nomes), 'grupos;', sum(len(v) for v in M['efeitos'].values()), 'trechos;', f"{sum(v[1] for g in M['efeitos'].values() for v in g.values()):.0f} s")
    for e in erros:
        print('AVISO', e)
    sys.exit(bool(erros))
