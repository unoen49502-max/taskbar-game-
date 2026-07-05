import sys, math, random
sys.path.insert(0, 'scripts')
from fxgen import Canvas, build, load_palette

def make_frame(flav):
    def frame(f):
        c = Canvas(64); cx, cy = 32, 34
        if f <= 1:  # cast: gather
            r = 3 + f*3.5
            c.disk(cx, cy, int(r), 3); c.disk(cx, cy, max(1,int(r*0.5)), 1)
            return c
        if f <= 8:  # body + burst
            p = (f-2)/6.0
            big = 9 + p*21
            rr = int(7 + p*27)
            c.ell_ring(cx, cy, rr, max(2, int(rr*0.5)), 2, 2)          # 衝撃波(平たい)
            if flav == 'dark':
                c.dither(cx, cy, big, big*0.8, 4, seed=3, dens=0.72)   # 闇=もや
                c.dither(cx, cy, big*0.7, big*0.55, 3, seed=5, dens=0.72)
                c.disk(cx, cy, int(big*0.3), 2)
            else:
                c.sphere(cx, cy, int(big), [(1.0,5),(0.75,4),(0.5,3),(0.28,2),(0.12,1)])
            n = 8
            for k in range(n):
                ang = k*(2*math.pi/n) + p*0.6
                if flav == 'ice':                                       # 氷=突き出す氷片
                    bx = cx + math.cos(ang)*big*0.5; by = cy + math.sin(ang)*big*0.5
                    c.shard(int(bx), int(by), big*0.6*p+3, 3, min(1,p*1.4), 3, 5, 2, lean=math.cos(ang)*2)
                elif flav == 'holy':                                    # 光=細い上昇スパイク
                    c.tongue(cx, cy, ang, big*0.4, big*0.72, 2, 2, wob=k)
                else:                                                   # 炎/雷=舌状スパイク
                    c.tongue(cx, cy, ang, big*0.4, big*0.7, 3, 4, wob=k)
            if flav == 'thunder':                                       # 雷=中心を貫くギザ稲妻
                random.seed(f); x, y = cx, cy-int(big)
                for s in range(int(big*1.4)):
                    nx = x + random.choice([-2,-1,1,2]); ny = min(63, y+2)
                    c.line(x, y, nx, ny, 1, 1); x, y = nx, ny
            if flav == 'holy':                                          # 光=立ち上がる光柱
                c.column(cx, cy+int(big*0.4), int(big*1.3), 5, [(1.0,0.8,3),(0.5,1.0,2),(0.22,1.0,1)], f=f)
            c.disk(cx, cy, max(2, int(big*0.24)), 1)                    # 明コア
            return c
        # fade: 縮小 + 飛散
        step = f-8
        c.disk(cx, cy, max(1, 9-step*3), 3); c.disk(cx, cy, max(1, 6-step*2), 2)
        if flav == 'ice':
            c.scatter(cx, cy, step, 14, [2,3,4], seed=9, spread=2.4, edge=5)
        else:
            c.scatter(cx, cy, step, 16, [1,2,3,4], seed=9, spread=2.6, rise=(1.2 if flav=='holy' else 0.0))
        return c
    return frame

for el in ['fire','ice','thunder','dark','holy']:
    build('unique_'+el, make_frame(el), load_palette(el), S=64, nf=12, block=2, outdir='out')
    print('built unique_'+el)
