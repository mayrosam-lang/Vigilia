"""Instrumentos reais: toca a biblioteca MuseScore General (licença MIT) pelo FluidSynth, direto na memória.

Instalação (Ubuntu/Debian): apt install fluidsynth musescore-general-soundfont-lossless
Outra biblioteca .sf2/.sf3 no padrão General MIDI também serve: VIGILIA_SF2=/caminho/arquivo.sf2
"""
import ctypes as C
import ctypes.util
import os
import struct

import numpy as np

SR = 44100
SF2 = os.environ.get('VIGILIA_SF2') or next((p for p in (
    '/usr/share/sounds/sf2/MuseScore_General_Full.sf2', '/usr/share/sounds/sf3/MuseScore_General.sf3',
    '/usr/share/sounds/sf2/FluidR3_GM.sf2', '/usr/share/sounds/sf2/default-GM.sf2') if os.path.exists(p)), '')
_f = _s = _id = None


def _liga():
    global _f, _s, _id
    if _s:
        return
    _f = C.CDLL(ctypes.util.find_library('fluidsynth') or 'libfluidsynth.so.3')
    for n in ('new_fluid_settings', 'new_fluid_synth'):
        getattr(_f, n).restype = C.c_void_p
    a = _f.new_fluid_settings()
    A = C.c_void_p(a)
    _f.fluid_settings_setint(A, b'synth.dynamic-sample-loading', 1)
    _f.fluid_settings_setint(A, b'synth.reverb.active', 0)
    _f.fluid_settings_setint(A, b'synth.chorus.active', 0)
    _f.fluid_settings_setint(A, b'synth.polyphony', 512)
    _f.fluid_settings_setnum(A, b'synth.sample-rate', C.c_double(SR))
    _f.fluid_settings_setnum(A, b'synth.gain', C.c_double(.5))
    _f.fluid_set_log_function(2, None, None)
    _f.fluid_set_log_function(3, None, None)
    _s = C.c_void_p(_f.new_fluid_synth(A))
    _id = _f.fluid_synth_sfload(_s, SF2.encode(), 1)
    if _id < 0:
        raise SystemExit('Biblioteca de instrumentos não encontrada. ' + __doc__)


def toca(prog, notas, dur, banco=0, cc=(), bend=(), cauda=1.5, faixa=12, semente=0):
    """Estéreo [n, 2]. notas: (início s, duração s, nota MIDI, força 1-127). cc: (s, número, valor). bend: (s, semitons)."""
    _liga()
    s = _s
    ch = 9 if banco == 128 else 0
    _f.fluid_synth_system_reset(s)
    _f.fluid_synth_program_select(s, ch, _id, banco, prog)
    _f.fluid_synth_pitch_wheel_sens(s, ch, faixa)
    ev = []
    for a, d, n, v in notas:
        ev += [(int(a * SR), 1, int(n), int(max(1, min(127, v)))), (int((a + d) * SR), 0, int(n), 0)]
    ev += [(int(a * SR), 2, int(k), int(max(0, min(127, v)))) for a, k, v in cc]
    ev += [(int(a * SR), 3, int(8192 + max(-1, min(.9998, v / faixa)) * 8192), 0) for a, v in bend]
    ev.sort(key=lambda e: (e[0], e[1] == 1, e[1]))
    N = int((dur + cauda) * SR)
    o = np.zeros((N, 2), np.float32)
    p = 0

    def anda(ate):
        nonlocal p
        k = min(ate, N) - p
        if k > 0:
            l, r = np.zeros(k, np.float32), np.zeros(k, np.float32)
            fp = C.POINTER(C.c_float)
            _f.fluid_synth_write_float(s, k, l.ctypes.data_as(fp), 0, 1, r.ctypes.data_as(fp), 0, 1)
            o[p:p + k, 0], o[p:p + k, 1] = l, r
            p += k
    for t, k, a, b in ev:
        anda(t)
        if k == 1:
            _f.fluid_synth_noteon(s, ch, a, b)
        elif k == 0:
            _f.fluid_synth_noteoff(s, ch, a)
        elif k == 2:
            _f.fluid_synth_cc(s, ch, a, b)
        else:
            _f.fluid_synth_pitch_bend(s, ch, a)
    anda(N)
    _f.fluid_synth_all_sounds_off(s, ch)
    return o.astype(float)


_cache = {}


def nota(prog, n, d=1., v=100, banco=0, cauda=1., bend=(), faixa=12):
    """Uma nota (ou lista de notas) em mono."""
    k = (prog, banco, tuple(n) if isinstance(n, (list, tuple)) else n, d, v, cauda, tuple(bend), faixa)
    if k not in _cache:
        l = n if isinstance(n, (list, tuple)) else [n]
        _cache[k] = toca(prog, [(0, d, q, v) for q in l], d, banco, bend=bend, cauda=cauda, faixa=faixa).mean(1)
    return _cache[k].copy()


# ---------- gravações cruas da biblioteca (percussão, pratos, mar) ----------
_r = None


def _tabela():
    global _r
    if _r:
        return _r
    m = np.memmap(SF2, 'u1', 'r')

    def partes(a, b):
        while a < b - 8:
            n = struct.unpack('<I', m[a + 4:a + 8].tobytes())[0]
            yield m[a:a + 4].tobytes(), a + 8, n
            a += 8 + n + (n & 1)
    c = {}
    for i, a, n in partes(12, len(m)):
        if i == b'LIST':
            for j, b, k in partes(a + 4, a + n):
                c[j] = (b, k)
    a, n = c[b'shdr']
    t = {}
    for i in range(n // 46 - 1):
        r = struct.unpack('<20sIIIIIBbHH', m[a + i * 46:a + i * 46 + 46].tobytes())
        t[r[0].split(b'\0')[0].decode('latin1')] = (r[1], r[2], r[5])
    _r = (m, c[b'smpl'][0], t)
    return _r


def crua(nome, semitons=0., dur=None):
    """Gravação da biblioteca pelo nome, mono, com altura mudada como fita."""
    k = ('crua', nome, semitons, dur)
    if k not in _cache:
        m, b, t = _tabela()
        i, f, sr = t[nome]
        x = np.frombuffer(m[b + i * 2:b + f * 2].tobytes(), '<i2').astype(float) / 32768
        passo = sr / SR * 2 ** (semitons / 12)
        if passo > 1.05:
            from scipy import signal
            x = signal.sosfiltfilt(signal.butter(6, .9 / passo, output='sos'), x)
        x = np.interp(np.arange(0, len(x) - 1, passo), np.arange(len(x)), x)
        if dur:
            x = x[:int(dur * SR)].copy()
            j = min(len(x), int(.03 * SR))
            x[-j:] *= np.linspace(1, 0, j)
        _cache[k] = x / (np.abs(x).max() + 1e-9)
    return _cache[k].copy()
