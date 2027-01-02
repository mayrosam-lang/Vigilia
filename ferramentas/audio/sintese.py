"""Oficina de som do Vigília: blocos para construir efeitos do zero, sem gravações de terceiros.

Cada bloco imita uma causa física: massa que bate (baque), objeto que vibra (modos), ar deslocado
(sopro), atrito e fragmentos (graos), garganta (voz), arco elétrico (eletrico). Os efeitos do jogo,
em efeitos.py, são camadas desses blocos dentro de um espaço (sala). Tudo em ponto flutuante, mono, 44,1 kHz.
"""
import numpy as np
from scipy import signal

SR = 44100
R = np.random.default_rng(7)


def semente(txt):
    """Sorteio repetível: o mesmo nome gera sempre o mesmo som."""
    global R
    h = 2166136261
    for c in str(txt).encode():
        h = (h ^ c) * 16777619 & 0xffffffff
    R = np.random.default_rng(h)
    return R


def n_(d):
    return max(1, int(round(d * SR)))


def tempo(d):
    return np.arange(n_(d)) / SR


def db(v):
    return 10 ** (v / 20)


def curva(d, pontos, suave=False):
    """Linha quebrada no tempo: [(segundo, valor), ...]."""
    t = tempo(d)
    x, y = zip(*pontos)
    v = np.interp(t, x, y)
    if suave:
        k = n_(min(.02, d / 8))
        v = np.convolve(np.pad(v, k, mode='edge'), np.hanning(2 * k + 1) / k, 'same')[k:-k][:len(t)]
    return v


def expo(d, tau, ataque=.002):
    """Batida: sobe em `ataque` e cai com constante `tau`."""
    t = tempo(d)
    return np.minimum(1, t / max(ataque, 1e-5)) * np.exp(-np.maximum(0, t - ataque) / tau)


def sino(d, pico=.5, abre=2., fecha=2.):
    """Envelope de gesto: cresce até `pico` (fração) e recolhe."""
    u = tempo(d) / d
    return np.where(u < pico, (u / pico) ** abre, np.maximum(0, (1 - u) / (1 - pico)) ** fecha)


def lento(d, hz, lo=0., hi=1., suav=3):
    """Variação aleatória contínua (mão, chama, vento)."""
    n = max(4, int(d * hz) + 4)
    p = R.uniform(lo, hi, n)
    x = np.linspace(0, n - 1, n_(d))
    i = np.clip(x.astype(int), 0, n - 2)
    f = x - i
    f = f * f * (3 - 2 * f)
    return p[i] * (1 - f) + p[i + 1] * f


# ---------- ruído e filtros ----------
def ruido(d, cor=0.):
    """Ruído com inclinação `cor` em dB por oitava: 0 branco, -3 rosa, -6 marrom."""
    n = n_(d)
    m = signal.fftpack.next_fast_len(n + 64) if hasattr(signal, 'fftpack') else n + 64
    X = np.fft.rfft(R.standard_normal(m))
    if cor:
        f = np.fft.rfftfreq(m, 1 / SR)
        X *= (np.maximum(f, 25) / 1000) ** (cor / 6.02)
    x = np.fft.irfft(X, m)[:n]
    return x / (np.std(x) + 1e-12) * .25


def pb(x, f, o=2):
    return signal.sosfilt(signal.butter(o, min(f, SR * .48), 'low', fs=SR, output='sos'), x)


def pa(x, f, o=2):
    return signal.sosfilt(signal.butter(o, f, 'high', fs=SR, output='sos'), x)


def faixa(x, a, b, o=2):
    return signal.sosfilt(signal.butter(o, [a, min(b, SR * .48)], 'band', fs=SR, output='sos'), x)


def realce(x, f, g, q=1.):
    """Sino paramétrico (g em dB)."""
    A = 10 ** (g / 40)
    w = 2 * np.pi * f / SR
    al = np.sin(w) / 2 / q
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]
    a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x)


def molda(x, ganho, jan=1024):
    """Filtro que muda com o tempo: ganho(t em s, f em Hz) -> amplitude, aplicado no espectro."""
    n, h = len(x), jan // 4
    y = np.pad(x, (jan, jan + h))
    w = np.hanning(jan + 1)[:-1]
    k = (len(y) - jan) // h + 1
    q = np.lib.stride_tricks.sliding_window_view(y, jan)[::h][:k] * w
    X = np.fft.rfft(q, axis=1)
    f = np.maximum(np.fft.rfftfreq(jan, 1 / SR), 10)[None, :]
    t = np.clip((np.arange(k) * h - jan / 2) / SR, 0, n / SR)[:, None]
    q = np.fft.irfft(X * ganho(t, f), jan, axis=1) * w
    o = np.zeros(len(y))
    for i in range(k):
        o[i * h:i * h + jan] += q[i]
    return o[jan:jan + n] / 1.5


def banda(x, fc, larg=.5, jan=1024):
    """Passa-faixa em sino que acompanha fc (número ou lista de pontos); larg em oitavas."""
    d = len(x) / SR
    c = fc if isinstance(fc, (list, tuple)) else [(0, fc), (d, fc)]
    l = larg if isinstance(larg, (list, tuple)) else [(0, larg), (d, larg)]
    return molda(x, lambda t, f: np.exp(-.5 * (np.log2(f / np.interp(t, *zip(*c))) / np.interp(t, *zip(*l))) ** 2), jan)


# ---------- corpos que vibram ----------
MATERIAL = {  # razões das parciais e o quanto as agudas morrem antes
    'lamina': ([1, 2.76, 5.4, 8.93, 13.3, 18.6, 3.9, 7.2, 11.1], .75),
    'placa': ([1, 1.58, 2.14, 2.3, 2.65, 2.92, 3.16, 3.5, 3.6, 4.06, 4.6, 5.13, 6.2, 7.7, 9.1], .7),
    'sino': ([.5, 1, 1.19, 1.5, 2, 2.51, 2.66, 3.01, 4.17, 5.43, 6.8], .6),
    'taca': ([1, 2.71, 5.15, 8.3, 12.1], .5),
    'osso': ([1, 2.1, 3.37, 5.2, 7.9], .9),
    'madeira': ([1, 2.57, 4.1, 5.9, 8.2], 1.1),
    'pedra': ([1, 1.47, 2.09, 2.9, 3.8, 5.3, 7.1], .9),
    'vidro': ([1, 2.32, 4.25, 6.63, 9.38, 3.1, 5.6], .55),
    'pele': ([1, 1.59, 2.14, 2.3, 2.65, 2.92, 3.5], .8),
    'corrente': ([1, 1.83, 2.9, 3.7, 4.8, 6.6], .8),
}


def modos(d, f0, mat='lamina', tau=.4, brilho=.6, desaf=.004, ataque=.0006):
    """Objeto percutido: soma de parciais com queda própria, cada uma dobrada para dar batimento."""
    raz, q = MATERIAL[mat]
    t = tempo(d)
    x = np.zeros(len(t))
    for i, r in enumerate(raz):
        f = f0 * r * (1 + R.normal(0, .006))
        if f > SR * .45:
            continue
        a = brilho ** (np.log2(max(r, .5)) + .2 * i) * R.uniform(.65, 1.2)
        ta = tau * max(r, .4) ** -q * R.uniform(.8, 1.2)
        for s in (-1, 1):
            g = f * (1 + s * desaf * R.uniform(.3, 1))
            x += .5 * a * np.exp(-t / ta) * np.sin(2 * np.pi * g * t + R.uniform(0, 6.283))
    return x * np.minimum(1, t / ataque) * .5


def baque(d=.35, f0=150, f1=45, queda=.05, tau=.12, sat=1.5, ataque=.001):
    """Massa: tom que despenca, saturado para aparecer em alto-falante pequeno."""
    t = tempo(d)
    f = f1 + (f0 - f1) * np.exp(-t / queda)
    return np.tanh(np.sin(2 * np.pi * np.cumsum(f) / SR) * expo(d, tau, ataque) * sat) / np.tanh(sat)


def estalo(d=.02, f=3000, larg=.8, tau=.004):
    return banda(ruido(d + .01), f, larg, 256)[:n_(d)] * expo(d, tau, .0003) * 2


def sopro(d, ini, pico, fim, em=.5, larg=.45, abre=2.2, fecha=1.8, cor=-1, tremor=0.):
    """Ar cortado: ruído estreito que sobe e desce de altura com a velocidade do gesto."""
    x = banda(ruido(d, cor), [(0, ini), (d * em, pico), (d, fim)], larg) * sino(d, em, abre, fecha)
    return x * (1 + tremor * (lento(d, 45) - .5) * 2) * 2.2 if tremor else x * 2.2


def graos(d, taxa, f=(800, 4000), dur=(.004, .02), tipo='ruido', forma=None, disp=.9, mat='pedra'):
    """Fragmentos: muitos estalos pequenos sorteados no tempo (fagulha, cascalho, ossos, folhas)."""
    n = n_(d)
    o = np.zeros(n + n_(.3))
    k = R.poisson(taxa * d)
    if forma is None:
        pos = R.uniform(0, d, k)
    else:  # mais fragmentos onde a forma é maior
        p = np.cumsum(np.maximum(1e-6, forma(np.linspace(0, d, 400))))
        pos = np.interp(R.uniform(0, 1, k), p / p[-1], np.linspace(0, d, 400))
    banco = []
    for _ in range(min(18, k)):
        fc = np.exp(R.uniform(np.log(f[0]), np.log(f[1])))
        du = R.uniform(*dur)
        if tipo == 'ruido':
            g = estalo(du * 4, fc, .5, du)
        elif tipo == 'modo':
            g = modos(du * 7, fc, mat, du * 1.4, .6)
        else:  # bolha: tom curto que sobe
            t = tempo(du * 4)
            g = np.sin(2 * np.pi * fc * (t + t * t * R.uniform(4, 14))) * expo(du * 4, du, du * .25) * .5
        banco.append(g)
    for p in pos:
        g = banco[R.integers(len(banco))]
        i = int(p * SR)
        o[i:i + len(g)] += g[:len(o) - i] * np.exp(R.normal(0, disp)) * .4
    return o[:n]


# ---------- energia ----------
def eletrico(d, f=95, aspero=1., chia=.5, estala=40):
    """Arco elétrico: zumbido áspero que falha, chiado agudo e estalos."""
    t = tempo(d)
    fr = f * (1 + .25 * (lento(d, 30) - .5) + .03 * R.standard_normal(len(t)).cumsum() / np.sqrt(len(t)))
    fase = np.cumsum(fr) / SR
    serra = 2 * (fase % 1) - 1
    porta = (lento(d, 55) > .34) * 1.
    porta = signal.sosfilt(signal.butter(1, 400, fs=SR, output='sos'), porta)
    z = pa(np.tanh(serra * 3 * aspero) * porta, 500) * .35
    z += pa(ruido(d), 3500) * (np.abs(serra) ** 6) * porta * chia * 1.6
    return z + graos(d, estala, (2500, 9000), (.001, .005), disp=1.1) * 1.3


def fogo(d, forte=1., estala=28):
    """Chama: rugido grave que respira, sopro médio e crepitar."""
    g = pb(ruido(d, -5), 420) * (.45 + .9 * lento(d, 9)) * 1.5
    m = banda(ruido(d, -2), 900, .9) * (.25 + .8 * lento(d, 14)) * .7
    return (g + m) * forte + graos(d, estala, (900, 6000), (.001, .008), disp=1.2) * .9


def vento(d, grave=300, agudo=900, rajada=2.5, larg=.35):
    """Vento: duas faixas que assobiam conforme a rajada."""
    L = lento(d, rajada)
    k = np.linspace(0, d, 24)
    c = [(a, grave + (agudo - grave) * np.interp(a, np.linspace(0, d, len(L)), L)) for a in k]
    x = banda(ruido(d, -2), c, larg) * (.35 + .9 * L)
    return x * 2 + banda(ruido(d, -2), [(a, b * 2.3) for a, b in c], larg * .6) * L ** 2


def borbulha(d, taxa=14, f=(180, 900)):
    return graos(d, taxa, f, (.02, .07), 'bolha', disp=.6) * 1.4


def brilho(d, notas, tau=.5, vibra=5, sopro_=.15):
    """Energia mágica: vidro soprado, parciais com batimento e um véu de ar afinado."""
    t = tempo(d)
    x = np.zeros(len(t))
    for i, f in enumerate(notas):
        for k, a in ((1, 1), (2.01, .35), (3.02, .16), (4.98, .07)):
            if f * k < SR * .42:
                x += a * np.sin(2 * np.pi * f * k * t * (1 + R.normal(0, .0015)) + .8 * np.sin(2 * np.pi * vibra * t + i) + R.uniform(0, 6)) / (1 + .25 * i)
    x = x / len(notas) * .6
    if sopro_:
        for f in notas[:3]:
            x += banda(ruido(d), f * 2, .05, 4096) * sopro_ * 3
    return x * (np.exp(-t / tau) if tau else 1)


def coro(d, notas, vogal='a', vozes=5, ataque=.15, solta=.3):
    """Vozes humanas ao longe cantando uma vogal."""
    t = tempo(d)
    x = np.zeros(len(t))
    for f in notas:
        for _ in range(vozes):
            fr = f * (1 + R.normal(0, .004)) * (1 + .006 * np.sin(2 * np.pi * R.uniform(4.6, 6) * t + R.uniform(0, 6)))
            x += (2 * ((np.cumsum(fr) / SR + R.uniform()) % 1) - 1)
    x = pb(x / vozes ** .5 / len(notas), 5000) * .5 + ruido(d, -3) * .12
    F = VOGAL[vogal]
    x = molda(x, lambda t, f: sum(a / (1 + ((f - c) / (.07 * c + 40)) ** 2) for c, a in zip(F, (1, .6, .25))))
    return x * np.minimum(1, t / ataque) * np.minimum(1, np.maximum(0, (d - t) / solta)) * 1.6


# ---------- garganta ----------
VOGAL = {'a': (730, 1090, 2440), 'o': (500, 840, 2410), 'u': (320, 800, 2240), 'e': (530, 1840, 2480), 'i': (280, 2250, 3000), 'r': (440, 1250, 1650), 'n': (260, 1200, 2300)}


def voz(d, f0, vogais='ao', corpo=1., rouco=.5, ar=.3, treme=.02, sub=.4, morde=2., env=None):
    """Criatura: pregas vocais irregulares (rouco, sub) por um trato de tamanho `corpo`
    (menor que 1 = bicho grande). f0 é número ou pontos; `morde` é a distorção."""
    t = tempo(d)
    p = f0 if isinstance(f0, (list, tuple)) else [(0, f0), (d, f0)]
    f = np.interp(t, *zip(*p)) * (1 + treme * (lento(d, 22, -1, 1) + .5 * lento(d, 70, -1, 1)))
    fase = np.cumsum(f) / SR
    u = fase % 1
    ab = .62
    pulso = np.where(u < ab, np.sin(np.pi * u / ab) ** 2 * (u / ab), 0)  # abre devagar e fecha de uma vez
    g = np.diff(pulso, prepend=0) * SR / np.maximum(f, 30) * .22
    ciclo = np.floor(fase).astype(int)
    am = 1 - sub * (ciclo % 2) * lento(d, 6, .5, 1)                       # período dobrado: rosnado
    am *= 1 - rouco * R.uniform(0, 1, ciclo.max() + 2)[ciclo]             # cada ciclo sai com uma força
    sopro_ = ruido(d, -1) * (.35 + np.where(u < ab, 1, .25)) * ar
    x = g * am + sopro_ * 1.1
    m = len(vogais)
    k = [(i * d / max(1, m - 1), v) for i, v in enumerate(vogais)]
    F = [[(a, VOGAL[v][j] * corpo) for a, v in k] for j in range(3)]
    amp = (1, .7, .35)

    def filtro(tt, ff):
        s = .06
        for j in range(3):
            c = np.interp(tt, *zip(*F[j])) if m > 1 else F[j][0][1]
            s = s + amp[j] / (1 + ((ff - c) / (.09 * c + 45 * corpo)) ** 2)
        return s / (1 + (ff / (5200 * max(.55, corpo))) ** 2)
    x = molda(x, filtro)
    x = x / (np.abs(x).max() + 1e-9)
    if morde:
        x = np.tanh(x * morde) / np.tanh(morde)
    e = sino(d, .25, .7, .9) if env is None else env
    return x * e * .8


# ---------- espaço, mistura e acabamento ----------
SALA = {  # duração, tom (Hz em que o agudo já caiu à metade), primeira reflexão
    'seco': (.18, 5000, .006), 'campo': (.55, 3200, .03), 'vila': (.7, 4200, .018), 'sala': (1.1, 4500, .012),
    'salao': (2.1, 3800, .022), 'catedral': (3.4, 3000, .03), 'caverna': (2.4, 1500, .02), 'abismo': (4.2, 900, .04), 'gelo': (2.2, 8000, .01),
}
_ir = {}


def eco(x, tipo='campo', mix=.25, cauda=None):
    """Põe o som num lugar. A cauda aumenta o arquivo; `cauda` limita quanto sobra dela."""
    if tipo not in _ir:
        rt, tom, pre = SALA[tipo]
        g = np.random.default_rng(len(tipo) * 97 + int(tom))
        t = np.arange(int(rt * 1.1 * SR)) / SR
        y = np.zeros(len(t))
        for lo, hi, k in ((60, 400, 1.15), (400, 1600, 1.), (1600, 5000, .75), (5000, 14000, .45)):
            b = signal.sosfilt(signal.butter(2, [lo, hi], 'band', fs=SR, output='sos'), g.standard_normal(len(t)))
            y += b * np.exp(-6.9 * t / (rt * k)) / (1 + ((lo * hi) ** .5 / tom) ** 1.5)
        y *= np.minimum(1, t / .012)
        for i in range(7):
            p = int((pre * (1 + i * .83) + g.uniform(0, .006)) * SR)
            if p < len(y):
                y[p] += (.55 ** i) * 1.2 * (1 if i % 2 else -1)
        _ir[tipo] = y / np.sqrt(np.sum(y * y))
    h = _ir[tipo]
    w = signal.fftconvolve(x, h)
    if cauda is not None:
        m = min(len(w), len(x) + n_(cauda))
        w = w[:m]
        f = min(n_(cauda) if cauda > .01 else 1, m)
        w[-f:] *= np.linspace(1, 0, f) ** 1.5
    y = np.zeros(len(w))
    y[:len(x)] = x * (1 - mix * .35)
    return y + w * mix


def junta(*c):
    """Camadas: (início em s, som, ganho) ou só o som."""
    l = [(0, q, 1.) if isinstance(q, np.ndarray) else (q + (1.,))[:3] for q in c if q is not None]
    n = max(n_(a) + len(x) for a, x, _ in l)
    o = np.zeros(n + 1)
    for a, x, g in l:
        i = int(a * SR)
        o[i:i + len(x)] += x * g
    return o


def tom(x, s):
    """Muda altura e velocidade juntas (semitons), como fita."""
    f = 2 ** (s / 12)
    return np.interp(np.arange(0, len(x) - 1, f), np.arange(len(x)), x)


def cheio(x, k=2.):
    """Saturação: engrossa e segura os picos."""
    p = np.abs(x).max() + 1e-9
    return np.tanh(x / p * k) / np.tanh(k) * p


def inverte(x):
    return x[::-1].copy()


def pontas(x, a=.002, b=.02):
    x = x.copy()
    i, j = min(len(x), n_(a)), min(len(x), n_(b))
    x[:i] *= np.linspace(0, 1, i)
    x[-j:] *= np.linspace(1, 0, j) ** 1.3
    return x


def corta(x, chao=-58, folga=.03):
    """Tira o silêncio do começo e do fim."""
    e = np.abs(x)
    p = e.max()
    if p < 1e-6:
        return x[:n_(.05)]
    i = np.where(e > p * db(chao))[0]
    return x[max(0, i[0] - 8):min(len(x), i[-1] + n_(folga))]


# volume percebido: curva K (ITU-R BS.1770), no trecho de 400 ms mais forte
_k1 = signal.bilinear_zpk if False else None


def _peso(x):
    b1, a1 = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585]
    b2, a2 = [1., -2., 1.], [1, -1.99004745483398, .99007225036621]
    y = signal.resample_poly(x, 160, 147) if SR == 44100 else x
    return signal.lfilter(b2, a2, signal.lfilter(b1, a1, y))


def volume(x, inteiro=False):
    """LUFS. Curto: o pedaço de 400 ms mais forte. inteiro: média com porta, para música."""
    x = np.atleast_2d(x.T if x.ndim > 1 else x)
    p = sum(_peso(c) ** 2 for c in x)
    j, h = 19200, 4800
    if len(p) < j:
        p = np.pad(p, (0, j - len(p)))
    s = np.concatenate([[0], np.cumsum(p)])
    b = (s[j::h] - s[:-j:h][:len(s[j::h])]) / j
    l = -.691 + 10 * np.log10(b + 1e-12)
    if not inteiro:
        return float(l.max())
    b = b[l > -70]
    if not len(b):
        return -99.
    r = -.691 + 10 * np.log10(b.mean()) - 10
    b = b[-.691 + 10 * np.log10(b) > r]
    return float(-.691 + 10 * np.log10(b.mean()))


def limita(x, teto=-1., olha=.003, solta=.06):
    """Limitador com antecipação: nenhum pico passa do teto."""
    T = db(teto)
    e = np.abs(x) if x.ndim == 1 else np.abs(x).max(1)
    k = n_(olha)
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    g = np.minimum(1, T / np.maximum(maximum_filter1d(e, 2 * k + 1), 1e-9))
    r = np.exp(-1 / (solta * SR))
    v = signal.lfilter([1 - r], [1, -r], 1 - g)  # volta devagar
    g = uniform_filter1d(np.minimum(g, 1 - v), k)
    y = x * (g if x.ndim == 1 else g[:, None])
    p = np.abs(y).max()
    return y * min(1, T / (p + 1e-9))


def acaba(x, lufs=-18., teto=-1.5, pes=35):
    """Acabamento: tira o que não se ouve, acerta o volume percebido e segura picos."""
    x = pa(np.asarray(x, float), pes)
    x = pontas(corta(x))
    for _ in range(2):
        x = limita(x * db(np.clip(lufs - volume(x), -40, 60)), teto)
    return x
