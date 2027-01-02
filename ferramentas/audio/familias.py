"""Famílias de som: modelos físicos com parâmetros.

Cada família tem P_nome (faixa de cada parâmetro) e A_nome (o que um classificador de sons deveria ouvir nela).
Os conjuntos de parâmetros aprovados ficam em genes.json; F('metal', 2, d=.5) usa o terceiro deles com a duração trocada,
e F('rugido', 0, f0_x=.6) multiplica a altura original por 0,6.
"""
import json
import os
from sintese import *; import sintese as s, instrumento as I
def lamina_modos(f1,n,gira,disp=.02):
    f=[f1*((2*k+1)/3.011)**2 for k in range(1,n+1)]+[gira*k for k in range(1,9)]
    return [v*(1+s.R.normal(0,disp)) for v in f if 180<v<15500]
def banco(d,freqs,tau,cen,larg,expq=.5,excit=None,bat=.003):
    t=tempo(d); x=np.zeros(len(t))
    for f in freqs:
        a=np.exp(-.5*(np.log2(f/cen)/larg)**2)*s.R.uniform(.35,1.); ta=tau*(f/2000)**-expq*s.R.uniform(.55,1.35)
        x+=a*np.exp(-t/ta)*(np.sin(2*np.pi*f*t+s.R.uniform(0,6.28))+.7*np.sin(2*np.pi*f*(1+bat*s.R.uniform(.3,1))*t+s.R.uniform(0,6.28)))
    x/=max(1,len(freqs))**.5
    if excit is not None: x=signal.fftconvolve(x,excit)[:len(t)]
    return x
def toque(d,k,ruid=.5):   # contato: batidas múltiplas em poucos ms mais raspada
    n=n_(d); h=np.zeros(n); h[0]=1
    for _ in range(int(k)): h[int(s.R.uniform(.03,1)*(n-1))]+=s.R.uniform(.15,.7)
    return h+s.R.standard_normal(n)*np.exp(-np.arange(n)/n*4)*ruid*.06
def metal(p):
    d=p['d']; f=lamina_modos(p['f1'],int(p['n']),p['g'])+lamina_modos(p['f1']*p['r2'],int(p['n']),p['g']*1.13)+list(s.R.uniform(700,12000,int(p['ex'])))
    x=banco(d,f,p['tau'],p['cen'],p['larg'],p['q'],toque(p['tq'],p['k'],p['ru']))
    z=pa(ruido(.05),1800)*expo(.05,p['ze'],.0003)*p['za']; x[:len(z)]+=z
    x[:n_(.2)]+=baque(.2,p['b0'],70,.02,.04)*p['ba']*.3
    return eco(x/np.abs(x).max(),'sala',p['ec'])
A_metal={'Clang':1,'Cutlery, silverware':1,'Ding':1}
P_metal=dict(d=(.6,1.3),f1=(35,140),n=(12,22),g=(600,1500),r2=(.75,1.4),ex=(0,60),tau=(.08,.6),cen=(1500,5500),larg=(.6,1.8),q=(.2,1.),tq=(.004,.05),k=(1,9),ru=(0,3),ze=(.002,.012),za=(.2,4),b0=(150,420),ba=(0,1),ec=(.05,.3))
def chama(p):
    d=3; x=banda(ruido(d,p['cor']),p['fc'],p['la'])*(1-p['mod']+p['mod']*2*lento(d,p['hz']))*p['am']
    c=graos(d,p['tx'],(p['c0'],p['c1']),(.0004,p['cd']),disp=p['dis'],forma=lambda t:.2+lento(3,5)[(t/3*(n_(3)-1)).astype(int)]**2)*p['ca']
    return x+c+pb(ruido(d,-6),200)*p['gr']
A_chama={'Fire':1,'Crackle':1}
P_chama=dict(cor=(-6,0),fc=(200,1500),la=(.6,2.),mod=(0,.7),hz=(3,16),am=(.05,1.2),tx=(8,90),c0=(500,2500),c1=(4000,12000),cd=(.001,.006),dis=(.6,1.6),ca=(.8,5),gr=(0,1.5))
def sorteia(P,g): return {k:float(np.exp(g.uniform(np.log(a),np.log(b)))) if a>0 and b/a>3 else float(g.uniform(a,b)) for k,(a,b) in P.items()}
# ---------- ar ----------
def golpe_ar(p):
    d=p['d']; x=banda(ruido(d,p['cor']),[(0,p['f']*p['a0']),(d*p['em'],p['f']),(d,p['f']*p['a1'])],p['la'])*sino(d,p['em'],p['ab'],p['fe'])
    y=pa(ruido(d,-1),3500)*sino(d,p['em'],p['ab']*2,p['fe']*2)*p['ag']; z=pb(ruido(d,-4),240)*sino(d,p['em'],2,2)*p['gr']
    return x*2+y*.5+z
P_golpe_ar=dict(d=(.16,.6),f=(450,3200),cor=(-4,0),a0=(.2,.7),a1=(.2,.8),em=(.35,.7),la=(.4,1.5),ab=(1.5,4),fe=(1.5,4),ag=(.05,1.2),gr=(.05,1.2)); A_golpe_ar={'Whoosh, swoosh, swish':1}
def explosao(p):
    d=p['d']; t=tempo(d); x=ruido(d,-3)*3; x=molda(x,lambda tt,f:1/(1+(f/(p['f0']+p['f1']*np.exp(-tt/p['q1'])+p['f2']*np.exp(-tt/p['q2'])))**p['or']))
    x=x*(np.exp(-t/p['t1'])*p['a1']+np.exp(-t/p['t2'])*p['a2'])*np.minimum(1,t/.0015); x=np.tanh(x*p['sat'])+baque(d,p['b0'],p['b1'],.1,p['bt'],2.2)*p['bg']
    x+=graos(d,p['tx'],(200,2600),(.003,.02),forma=lambda t:np.exp(-t/(d*.35)))*p['gd']
    if p['tiro']>.5: y=I.crua('Gun',-p['ts']); k=min(len(y),len(x)); x[:k]+=y[:k]*p['tiro']
    return eco(x,'caverna',p['ec'])
P_explosao=dict(d=(.9,2.6),f0=(60,400),f1=(1500,9000),q1=(.02,.2),f2=(300,2500),q2=(.1,.8),t1=(.03,.15),a1=(.6,2.5),t2=(.2,.9),a2=(.3,1.5),sat=(1,5),b0=(70,200),b1=(24,45),bt=(.15,.6),bg=(0,1.5),tx=(10,120),gd=(0,1),ec=(.05,.5),tiro=(0,1.6),ts=(4,20),**{'or':(1.2,3.5)}); A_explosao={'Explosion':1,'Boom':.7,'Eruption':.4}
def explode_(d,ag,ca):
    t=tempo(d); x=molda(ruido(d,-4)*3,lambda tt,f:1/(1+(f/(90+ag*np.exp(-tt/.08)))**2)); return np.tanh(x*(np.exp(-t/.05)+np.exp(-t/ca))*2)
def raio(p):
    d=p['d']; t=tempo(d); fr=p['f']*(1+p['ji']*lento(d,25,-1,1)); fase=np.cumsum(fr)/SR*2; u=fase%1; c=fase.astype(int); am=s.R.uniform(p['mi'],1,c.max()+2)[c]*(s.R.uniform(0,1,c.max()+2)>p['fa'])[c]
    x=pa(ruido(d),p['hp'])*np.exp(-u*p['du'])*am*2.4+pa(ruido(d),5000)*np.exp(-u*3)*am*p['ch']; x+=pa(np.tanh((2*u-1)*4),300)*am*p['zu']
    return (x*(1-p['mo']+p['mo']*2*lento(d,p['mh']))+graos(d,p['tx'],(1500,10000),(.0003,p['gd']),disp=1.3)*p['ga'])*curva(d,[(0,1),(d*.7,.8),(d,0)])
P_raio=dict(d=(.5,1.6),f=(45,240),ji=(.02,.5),mi=(0,.6),fa=(0,.5),hp=(300,3000),du=(2,20),ch=(0,1.5),zu=(0,.8),mo=(0,.9),mh=(6,40),tx=(10,160),gd=(.0008,.005),ga=(.5,5)); A_raio={'Static':1,'Crackle':.6,'Buzz':.8,'Zing':.5,'Electric shaver, electric razor':.3}
def vento_(p):
    d=4; L=lento(d,p['ra'],p['mi'],1); T=tempo(d); x=molda(ruido(d,p['cor']),lambda tt,f:np.exp(-.5*(np.log2(f/(p['f']*(.6+p['va']*np.interp(tt,T[::200],L[::200]))))/p['la'])**2))*L
    return x*3+banda(ruido(d,-2),p['f']*p['h2'],.35)*L**3*p['as']
P_vento_=dict(ra=(.5,4),mi=(0,.5),cor=(-6,0),f=(150,1200),va=(.2,1.6),la=(.4,1.6),h2=(2,5),**{'as':(0,1)}); A_vento_={'Wind':1,'Wind noise (microphone)':.3}
# ---------- água ----------
def gota(f,dec,sobe): 
    d=dec*6; t=tempo(d); return np.sin(2*np.pi*f*(t+sobe*t*t))*np.exp(-t/dec)*np.minimum(1,t/.0006)
def chuvisco(d,tx,f0,f1,dec,sobe,forma=None,disp=1.):
    o=np.zeros(n_(d)+n_(.4)); k=s.R.poisson(tx*d); u=s.R.uniform(0,1,k)
    if forma is not None: g=np.linspace(0,d,300); c=np.cumsum(np.maximum(1e-6,forma(g))); u=np.interp(u,c/c[-1],g)
    else: u=u*d
    for a in u:
        f=np.exp(s.R.uniform(np.log(f0),np.log(f1))); q=gota(f,dec*(1000/f)**.6*s.R.uniform(.5,1.6),sobe*s.R.uniform(0,1)); i=int(a*SR); o[i:i+len(q)]+=q*np.exp(s.R.normal(0,disp))*.25
    return o[:n_(d)]
def agua(p):
    d=p['d']; e=curva(d,[(0,0),(.015,1),(d*.3,.45),(d,0)]); x=banda(ruido(d,-2),[(0,p['f']*1.8),(d,p['f']*.6)],p['la'])*e*p['ru']*2
    x+=chuvisco(d,p['tx'],p['f0'],p['f1'],p['dec'],p['so'],lambda t:np.exp(-t/(d*p['fo'])),p['dis'])*p['ga']+baque(d,140,60,.04,.08)*p['ba']*.5
    return eco(x,'campo',.1)
P_agua=dict(d=(.5,1.6),f=(500,3500),la=(.6,1.8),ru=(.2,2),tx=(40,500),f0=(250,900),f1=(1500,7000),dec=(.002,.012),so=(0,14),fo=(.2,1.2),dis=(.5,1.4),ga=(.5,4),ba=(0,1)); A_agua={'Splash, splatter':1,'Water':1,'Slosh':.5,'Gush':.5}
def fervura(p):
    d=3; x=chuvisco(d,p['tx'],p['f0'],p['f1'],p['dec'],p['so'],None,p['dis'])*p['ga']+banda(ruido(d,-3),p['f'],1.1)*(.5+.6*lento(d,8))*p['ru']; return x
P_fervura=dict(tx=(20,300),f0=(150,600),f1=(700,3500),dec=(.004,.03),so=(0,20),dis=(.4,1.2),ga=(.5,3),f=(200,1500),ru=(0,1)); A_fervura={'Gurgling':1,'Boiling':1,'Water':.5,'Liquid':.5}
def trovao(p):
    d=p['d']; T=tempo(d); e=np.exp(-T/p['ca'])*(.25+1.3*lento(d,p['hz'])**p['co'])*np.minimum(1,T/p['at']); x=molda(ruido(d,-4),lambda tt,f:1/(1+(f/(p['f0']+p['f1']*np.exp(-tt/p['q'])))**p['o']))*e*4
    z=pa(ruido(d),900)*np.exp(-T/p['et'])*(s.R.uniform(0,1,len(T))>.4)*p['es']; return eco(np.tanh((x+z)*p['sat']),'abismo',p['ec'])
P_trovao=dict(d=(2.2,5),ca=(.5,2.2),hz=(3,16),co=(1,3),at=(.002,.25),f0=(70,350),f1=(300,6000),q=(.08,1),o=(1.5,4),et=(.01,.2),es=(0,1.5),sat=(.8,4),ec=(0,.4)); A_trovao={'Thunder':1,'Thunderstorm':1}
def cacos(p):   # vidro e gelo
    d=p['d']; x=graos(d,p['tx'],(p['f0'],p['f1']),(p['d0'],p['d1']),'modo',mat='vidro',forma=lambda t:np.exp(-t/(d*p['fo'])),disp=p['di'])*p['ga']; z=pa(ruido(d),p['hp'])*expo(d,p['ta'],.0004)*p['ra']; x+=z+graos(d,p['t2'],(2500,11000),(.0006,.004),forma=lambda t:np.exp(-t/(d*.25)))*p['g2']
    x[:n_(.15)]+=baque(.15,300,90,.02,.03)*p['ba']*.4; return eco(x,'gelo',p['ec'])
P_cacos=dict(d=(.5,1.5),tx=(20,220),f0=(1200,4000),f1=(5000,12000),d0=(.003,.02),d1=(.021,.09),fo=(.1,.6),di=(.5,1.3),ga=(.5,3),hp=(1000,5000),ta=(.008,.1),ra=(.2,3),t2=(20,300),g2=(.5,4),ba=(0,1),ec=(0,.25)); A_cacos={'Glass':1,'Shatter':1,'Chink, clink':.3,'Crack':.3}
def entulho(p):
    d=p['d']; fo=lambda t:np.exp(-t/(d*p['fo'])); x=graos(d,p['tx'],(p['f0'],p['f1']),(.002,p['dd']),forma=fo,disp=p['di'])*p['ga']+graos(d,p['t2'],(120,500),(.008,.04),forma=fo)*p['gg']+baque(d,p['b0'],45,.04,p['bt'],2)*p['ba']+pb(ruido(d,-4),p['rb'])*expo(d,d*.3,.01)*p['ro']
    return eco(np.tanh(x*p['sat']),'campo',p['ec'])
P_entulho=dict(d=(.5,1.8),fo=(.1,.6),tx=(40,500),f0=(250,1200),f1=(1500,7000),dd=(.003,.02),di=(.5,1.3),ga=(.5,3),t2=(5,60),gg=(0,2),b0=(100,300),bt=(.04,.25),ba=(0,1.5),rb=(150,900),ro=(0,3),sat=(.7,4),ec=(0,.3)); A_entulho={'Smash, crash':1,'Breaking':1,'Crunch':.5,'Crushing':.6,'Thump, thud':.3,'Rumble':.5}
def ossos(p):
    d=p['d']; x=graos(d,p['tx'],(p['f0'],p['f1']),(p['d0'],p['d0']*p['d1']),'modo',mat='osso',forma=lambda t:np.exp(-t/(d*p['fo'])),disp=p['di'])+graos(d,p['tx'],(1500,7000),(.0006,.003),forma=lambda t:np.exp(-t/(d*p['fo'])))*p['cl']
    y=I.crua('Vibra Slap',p['vs']); k=min(len(y),len(x)); x[:k]+=y[:k]*p['vg']; return eco(x,'sala',p['ec'])
P_ossos=dict(d=(.4,1.2),tx=(10,70),f0=(400,1200),f1=(1400,4500),d0=(.003,.012),d1=(1.2,4),fo=(.3,2),di=(.3,1),cl=(0,3),vs=(-9,5),vg=(0,.6),ec=(0,.25)); A_ossos={'Rattle':1,'Clatter':1,'Knock':.5,'Wood':.5,'Rattle (instrument)':.4}
def madeira(p):
    d=p['d']; x=modos(d,p['f'],'madeira',p['ta'],p['br'])*p['mo']+estalo(d,p['ef'],1.2,p['et'])*p['es']+baque(d,p['b0'],80,.02,.04)*p['ba']+graos(d,p['tx'],(600,5000),(.001,.008),forma=lambda t:np.exp(-t/(d*.3)),disp=1.2)*p['ga']; return eco(x,'vila',p['ec'])
P_madeira=dict(d=(.25,.8),f=(150,900),ta=(.02,.12),br=(.4,1),mo=(.3,2),ef=(800,4500),et=(.003,.03),es=(.3,3),b0=(140,320),ba=(0,1),tx=(0,160),ga=(0,3),ec=(0,.3)); A_madeira={'Wood':1,'Crack':1,'Chop':1,'Splinter':1,'Knock':.5,'Thunk':.5}
def corpo(p):
    d=.4; x=baque(d,p['b0'],p['b1'],p['q'],p['bt'],p['sat'])*p['ba']+banda(ruido(d,-2),p['f'],p['la'])*expo(d,p['ta'],.0008)*p['ru']*3+estalo(d,p['ef'],1,.004)*p['es']; y=I.crua('Slap',-p['ss']); k=min(len(y),len(x)); x[:k]+=y[:k]*p['sl']; return eco(x,'seco',p['ec'])
P_corpo=dict(b0=(110,320),b1=(40,90),q=(.01,.06),bt=(.03,.12),sat=(1,4),ba=(.2,1.5),f=(250,2200),la=(.5,1.5),ta=(.01,.06),ru=(.2,2),ef=(1200,4500),es=(0,1.5),ss=(-3,12),sl=(0,1),ec=(0,.3)); A_corpo={'Thump, thud':1,'Slap, smack':.8,'Whack, thwack':1,'Thunk':.3}
def tiro(p):
    d=p['d']; x=I.crua('Gun',-p['ts'],min(1.3,d)); o=np.zeros(n_(d)); k=min(len(x),len(o)); o[:k]=x[:k]*p['g']; o+=pa(ruido(d),p['hp'])*expo(d,p['ta'],.0002)*p['cr']*2+explode_(d,p['ag'],p['ca'])*p['ex']; o[n_(.05):n_(.05)+n_(.08)]+=modos(.08,1800,'lamina',.015)*p['me']; return eco(np.tanh(o*p['sat']),'campo',p['ec'])
P_tiro=dict(d=(.35,1.2),ts=(-7,10),g=(0,1.5),hp=(500,3000),ta=(.004,.04),cr=(.2,2),ag=(1500,8000),ca=(.04,.25),ex=(.1,1),me=(0,.6),sat=(1,4),ec=(.05,.5)); A_tiro={'Gunshot, gunfire':1,'Machine gun':.3,'Cap gun':.3}
def flecha(p):
    d=p['d']; x=golpe_ar(dict(d=d,f=p['f'],cor=-1,a0=p['a0'],a1=p['a1'],em=p['em'],la=p['la'],ab=p['ab'],fe=2,ag=p['ag'],gr=.05)); c=modos(d,p['cf'],'madeira',.03,.8)*p['co']+I.nota(45,int(p['nt']),.2,110,cauda=.5)[:n_(d)]*p['pz']*4 if d>.1 else 0; return x*p['g']+c
P_flecha=dict(d=(.25,.7),f=(1200,5000),a0=(.3,1.2),a1=(.2,1),em=(.1,.6),la=(.2,1),ab=(.5,3),ag=(0,1),cf=(120,400),co=(0,.8),nt=(33,50),pz=(0,1),g=(.4,1)); A_flecha={'Arrow':1,'Whoosh, swoosh, swish':.4}
# ---------- garganta ----------
def bicho(p):
    d=p['d']; f=p['f0']; vg=['a','o','u','e','r','n','i']; x=voz(d,[(0,f*p['i']),(d*p['em'],f*p['p']),(d,f*p['e'])],vg[int(p['v1'])]+vg[int(p['v2'])]+vg[int(p['v3'])],p['co'],p['ro'],p['ar'],p['tr'],p['su'],p['mo'],sino(d,p['em'],.6,p['fe']))
    u=np.cumsum(p['am']*(1+.35*lento(d,12,-1,1)))/SR
    g=1-p['pr']*(.5+.5*np.sign(np.sin(2*np.pi*u))*np.abs(np.sin(2*np.pi*u))**.5); y=x*g
    y+=banda(ruido(d,-2),f*p['nf'],1.)*np.abs(signal.sosfiltfilt(signal.butter(1,60,fs=SR,output='sos'),np.abs(y)))*p['ng']*6
    return eco(np.tanh(y/np.abs(y).max()*p['sat']),'campo',p['ec'])
_B=dict(em=(.1,.6),i=(.5,1),p=(1,1.7),e=(.4,1),v1=(0,6.9),v2=(0,6.9),v3=(0,6.9),ro=(.1,.9),ar=(.05,1.2),tr=(.005,.1),su=(0,.9),mo=(1,5),fe=(.6,2),am=(18,75),pr=(0,.95),nf=(3,25),ng=(0,1.5),sat=(.8,4),ec=(0,.25))
P_rosnado=dict(_B,d=(.8,2),f0=(38,120),co=(.45,1.1)); rosnado=bicho; A_rosnado={'Growling':1,'Roaring cats (lions, tigers)':.7,'Roar':.7,'Animal':.3}
P_rugido=dict(_B,d=(.9,2.2),f0=(70,260),co=(.5,1.1)); rugido=bicho; A_rugido={'Roar':1,'Roaring cats (lions, tigers)':1,'Bellow':.8,'Growling':.3}
P_grunhido=dict(_B,d=(.25,.8),f0=(60,220),co=(.6,1.2)); grunhido=bicho; A_grunhido={'Grunt':1,'Groan':1,'Oink':.6,'Pig':.6,'Snort':.6}
P_guincho=dict(_B,d=(.3,1.1),f0=(350,1300),co=(.9,1.9)); guincho=bicho; A_guincho={'Screaming':1,'Squeal':1,'Squawk':1,'Yell':.5}
P_uivo=dict(_B,d=(1.3,2.6),f0=(200,600),co=(.7,1.2),pr=(0,.2),ro=(0,.3),am=(4,8),tr=(.002,.02),su=(0,.2)); uivo=bicho; A_uivo={'Howl':1,'Wail, moan':1}
P_gemido=dict(_B,d=(.8,2),f0=(70,240),co=(.7,1.1),pr=(0,.4)); gemido=bicho; A_gemido={'Groan':1,'Wail, moan':1}
P_berro=dict(_B,d=(.4,1.3),f0=(140,420),co=(.7,1.1)); berro=bicho; A_berro={'Shout':1,'Yell':1,'Bellow':1,'Screaming':.5}
def sibilo(p):
    d=p['d']; x=banda(ruido(d,0),[(0,p['f']*p['a']),(d*.3,p['f']),(d,p['f']*p['b'])],p['la'])*curva(d,[(0,0),(p['at'],1),(d*.6,.7),(d,0)])*(1-p['tr']*lento(d,p['hz'])); return x+pa(ruido(d),6000)*p['ag']*curva(d,[(0,0),(.05,1),(d,0)])*.4
P_sibilo=dict(d=(.5,1.5),f=(2500,7500),a=(.5,1),b=(.5,1.1),la=(.2,.9),at=(.02,.25),tr=(0,.8),hz=(5,45),ag=(0,1)); A_sibilo={'Hiss':1,'Snake':1,'Steam':.3}
# ---------- objetos ----------
def passo(p):
    d=.32; fo=lambda t:np.exp(-((t-p['c1'])/.03)**2)+p['seg']*np.exp(-((t-p['c1']-p['dt'])/.04)**2); x=graos(d,p['tx'],(p['f0'],p['f1']),(.0008,p['dd']),forma=fo,disp=p['di'])*p['ga']+baque(d,p['b0'],60,.02,.03)*p['ba']*.5; return eco(x+banda(ruido(d,-2),p['f0']*1.5,1)*fo(tempo(d))*p['ru'],'campo',p['ec'])
def passos(p): q=[passo(p) for _ in range(5)]; return junta(*[(i*.5,a,1) for i,a in enumerate(q)])
P_passos=dict(c1=(.02,.06),seg=(0,1),dt=(.05,.13),tx=(100,1200),f0=(300,1500),f1=(2500,9000),dd=(.0015,.008),di=(.4,1.2),ga=(.5,3),b0=(90,220),ba=(0,1.2),ru=(0,1),ec=(0,.2)); A_passos={'Walk, footsteps':1,'Run':.5,'Crunch':.3}
def corrente(p):
    d=p['d']; x=graos(d,p['tx'],(p['f0'],p['f1']),(p['d0'],p['d0']*3),'modo',mat='corrente',disp=p['di'],forma=lambda t:.2+lento(d,5)[np.minimum(n_(d)-1,(t*SR).astype(int))])*p['ga']+graos(d,p['tx'],(3000,11000),(.0005,.003))*p['cl']; return eco(x,'sala',p['ec'])
P_corrente=dict(d=(.6,1.5),tx=(15,110),f0=(900,2800),f1=(3200,9500),d0=(.005,.04),di=(.3,1),ga=(.5,3),cl=(0,3),ec=(0,.3)); A_corrente={'Keys jangling':.8,'Jingle, tinkle':.7,'Clatter':.7,'Coin (dropping)':.7,'Clang':.3}
def engrena(p):
    d=1.2; x=np.zeros(n_(d)+n_(.2)); 
    for i in range(int(d*p['hz'])): a=(i+s.R.normal(0,p['ji']))/p['hz']; g=modos(.06,p['f']*(1+.1*(i%2)),'placa',p['ta'],.7)*(.6+.4*(i%3==0))+estalo(.06,p['ef'],.8,.002)*p['es']; k=max(0,int(a*SR)); x[k:k+len(g)]+=g[:len(x)-k]
    return eco(x[:n_(d)],'sala',p['ec'])
P_engrena=dict(hz=(6,30),ji=(0,.15),f=(400,2500),ta=(.004,.03),ef=(1500,6000),es=(.3,2),ec=(0,.2)); A_engrena={'Ratchet, pawl':1,'Gears':1,'Mechanisms':.5,'Clicking':.3}
def asas(p):
    d=1.2; t=tempo(d); u=(t*p['hz'])%1; e=np.exp(-((u-.3)/p['la'])**2); return banda(ruido(d,-3),p['f'],p['lb'])*e*2+graos(d,p['tx'],(900,5000),(.001,.006),forma=lambda q:np.exp(-(((q*p['hz'])%1-.35)/.12)**2))*p['ga']+pb(ruido(d,-5),150)*e*p['gr']
P_asas=dict(hz=(2.5,11),la=(.05,.25),f=(200,1600),lb=(.5,1.6),tx=(0,150),ga=(0,2),gr=(0,2)); A_asas={'Bird flight, flapping wings':1,'Flap':1}
def folhas(p):
    d=1.2; return graos(d,p['tx'],(p['f0'],p['f1']),(.0006,p['dd']),disp=p['di'],forma=lambda t:np.sin(np.pi*t/d)**p['po'])*p['ga']+banda(ruido(d,0),p['f'],.8)*sino(d,.5,2,2)*p['ru']
P_folhas=dict(tx=(150,1500),f0=(1200,3500),f1=(5000,13000),dd=(.0015,.008),di=(.3,1.1),po=(.5,3),ga=(.5,2),f=(2500,7000),ru=(0,1)); A_folhas={'Rustling leaves':1,'Rustle':1}
def rangido(p):
    d=p['d']; f=[(0,p['f']),(d*.5,p['f']*p['p']),(d,p['f']*p['e'])]; x=voz(d,f,'oa',p['co'],p['ro'],.1,p['tr'],p['su'],3); return junta(eco(x,'sala',.2),graos(d,p['tx'],(600,4000),(.001,.005))*p['ga'])
P_rangido=dict(d=(.5,1.4),f=(25,160),p=(.7,2.5),e=(.5,1.5),co=(1,2.2),ro=(.1,.9),tr=(.02,.2),su=(0,.6),tx=(0,60),ga=(0,2)); A_rangido={'Creak':1,'Squeak':.5,'Door':.5}


GENES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'genes.json')))


def F(nome, var=0, **m):
    """Som de uma família, com pico 1."""
    l = GENES[nome]
    p = dict(l[var % len(l)])
    for k, v in m.items():
        if k.endswith('_x'):
            p[k[:-2]] *= v
        else:
            p[k] = v
    x = globals()[nome](p)
    return x / (np.abs(x).max() + 1e-9)
