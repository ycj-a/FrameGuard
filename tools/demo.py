"""Rebuild the original procedural test clip. No source footage needed."""
import math, subprocess as sp, pathlib, random, wave
import numpy as np
import cv2 as cv
from PIL import Image

root = pathlib.Path(__file__).resolve().parents[1]
dest = root/'assets'
dest.mkdir(exist_ok=True)
work = root/'work'
work.mkdir(exist_ok=True)
rng = np.random.default_rng(737)
random.seed(737)
W,H = 960,540
X = np.arange(W+160)
Y = np.arange(H)[:,None]
lake = 349
fps, seconds = 24,16

def field(width,height):
    return cv.resize(rng.standard_normal((height,width)).astype('float32'),(W+160,H),interpolation=cv.INTER_CUBIC)

def color(c):
    return np.array(bytes_to_rgb(c))
def bytes_to_rgb(c):
    return list(bytes.fromhex(c))

# Soft, layered clouds and light scattered along the horizon.
def sky():
    levels = [0,122,220,290,355,540]
    colors = list(map(color,['19394c','5e8495','f5bf8b','ffda9b','e29a70','214e66']))
    pixels=np.stack([np.interp(Y,levels,c) for c in zip(*colors)],-1)+np.zeros((1,W+160,1))
    n=field(7,16)+field(16,40)*.6+field(50,135)*.31+field(120,230)*.15
    pixels+=np.maximum(0,n-.12)[:,:,None]*[15,6,1]
    d=np.hypot((X-636)*.83,Y-196)
    pixels+=(np.exp(-d/130)*.8)[:,:,None]*[116,59,12]
    pixels+=(np.exp(-d/40))[:,:,None]*[87,71,46]
    pixels[d<24]=[255,251,211]
    return np.clip(pixels,0,255).astype('uint8')

def tree(canvas,x,y,h,c):
    x,y,h=int(x),int(y),int(h)
    cv.line(canvas,(x,y),(x,y-h),c,max(1,h//55))
    for i in range(5,h-2,3):
        w=round(i*random.uniform(.08,.28))
        cv.fillConvexPoly(canvas,np.array([[x,y-h+i-6],[x-w,y-h+i+3],[x+w,y-h+i+2]],np.int32),c)

def ridge(i,yp,c,d):
    height=np.interp(X,np.linspace(0,W+159,len(yp)),yp)
    for scale in (20,40,85,170,340,680):
        height+=np.interp(X,np.linspace(0,W+159,scale),rng.normal(0,140/(scale**.85),scale))
    base=np.array(c)[None,None,:]+np.zeros((H,W+160,3))
    # Valleys recede into mist, lit facets catch the last sunlight.
    diff=Y-height
    if i<3:
        slope=np.gradient(cv.GaussianBlur(height[:,None],(1,13),2).ravel())
        rock=np.interp(X+np.maximum(0,diff)*.46,X,slope)
        flake=field(130,52)+field(430,300)*.4
        base+=np.clip((rock+flake*.68-diff/17),0,1.5)[:,:,None]*[73,54,39]
        base+=np.clip(rock*.2,-.19,.23)[:,:,None]*[94,59,44]
    base+=(np.exp(-((X-630)/200)**2-(Y-235)**2/17000))[:,:,None]*np.array([108,60,20])*max(0,(4-i)/3)
    base+=np.clip(diff/100,0,1)[:,:,None]*np.array([17,13,5])
    a=np.dstack([np.clip(base,0,255),np.where(diff>=0,255,0)]).astype('uint8')
    if i>=3:
        for x in range(W+160):
            if random.random()<.53:
                trans=tuple(int(v) for v in a[min(H-1,max(0,int(height[x])+2)),x,:3])+(255,)
                tree(a,x,height[x]+3,random.uniform(4,7+(i-3)*6),trans)
    a[d:,:,:]=0
    return a

scenery=sky()
planes=[
 ridge(0,[219,165,224,164,208,239,261,205,217,153,181,141,201],[168,133,125],lake),
 ridge(1,[211,161,105,181,170,227,256,285,261,236,190,216,159],[103,100,114],lake),
 ridge(2,[169,209,178,244,221,283,305,282,262,227,105,158,95],[67,79,97],lake),
 ridge(3,[187,220,252,258,289,312,329,314,286,258,249,207],[54,73,84],lake),
 ridge(4,[193,264,278,301,328,349,357,332,307,298,270],[29,61,73],lake),
 ridge(5,[347,367,383,412,410,394,389,371,341,310,265,204],[13,43,52],357)
]
mist=field(8,115)*.28+field(45,181)*.1+.76
y,x=np.mgrid[lake:H,0:W].astype('float32')
depth=(y-lake)/(H-lake)
ripples=field(36,290)[lake:,:W]
trees=np.zeros((H,W+160,4),np.uint8)
for x0 in range(0,W+160,5):
    hill=505+.31*x0-134*math.exp(-x0/105)
    if x0>660: hill=655-(x0-740)*.59
    if hill<615:
        tree(trees,x0,hill,random.uniform(30,180)*min(1,(abs(x0-550)/390)**3),(7,27,34,255))
        cv.line(trees,(x0,int(hill-12)),(x0,H),(7,27,34,255),10)
def frame(t):
    off=round(5*t)
    img=scenery[:,off:off+W].copy()
    for i,layer in enumerate(planes):
        dx=int((5.2+i*.62)*t)
        part=layer[:,dx:dx+W]
        cv.copyTo(part[:,:,:3].copy(),part[:,:,3].copy(),img)
    veil=np.exp(-((Y-323)/9.0)**2)*np.maximum(0,mist[:,off:off+W])
    img[:lake]=np.clip(img[:lake]+veil[:lake,:,None]*[52,35,20],0,255).astype('uint8')
    # Small flock, separated from the reflected mountain pass.
    for i,(xo,yo,s) in enumerate([(0,0,8),(-43,13,5),(24,-17,6),(-22,-21,5),(47,6,4)]):
        bx=int(305+21*t+xo); by=int(156+yo-2.9*t+4*math.sin(.9*t+i))
        wing=math.sin(t*3.3+i)*s*.56
        cv.polylines(img,[np.int32([(bx-s,by+wing),(bx-s*.46,by+wing*.4-1),(bx,by+2),(bx+s*.46,by+wing*.4-1),(bx+s,by+wing)])],False,(29,37,43),1,cv.LINE_AA)
    r=np.sin(y*.87+2.1*t+x*.01)+ripples*.85+np.sin(y*4+x*.02-1.8*t)*.8
    refl=cv.remap(img,x+2*r,2*lake-y-1+(1+depth*6)*r,cv.INTER_LINEAR,borderMode=cv.BORDER_REFLECT)
    water=refl*(.85-depth*.26)[:,:,None]+np.array([2,15,18])
    water+=(np.maximum(r-1.28,0)*np.exp(-((x-636+off)/(32+depth*87))**2)*(.44+depth))[:,:,None]*[179,108,53]
    water+=r[:,:,None]*[3,4,4]
    img[lake:]=np.clip(water,0,255).astype('uint8')
    dx=int(9.58*t)
    fg=trees[:,dx:dx+W]
    cv.copyTo(fg[:,:,:3].copy(),fg[:,:,3].copy(),img)
    return img

# Low-level filtered noise is a test signal, with a known silent region.
rate=48000
audio=rng.normal(0,.24,rate*seconds)
audio=np.convolve(audio,np.ones(8)/8,mode='same')
# Vary the envelope so peak history is legible, keeping the signal non-musical.
envelope=np.interp(np.arange(len(audio)),np.linspace(0,len(audio),145),rng.uniform(.13,1.0,145))**1.7
phase=np.arange(len(audio))/rate
audio*=.12+1.65*envelope*(.7+.45*np.cos(phase*1.8))
audio[int(11.5*rate):13*rate]=0
with wave.open(str(work/'test.wav'),'wb') as f:
    f.setparams((1,2,rate,0,'NONE','not compressed'))
    f.writeframes(np.int16(audio*32767).tobytes())
proc=sp.Popen(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(fps),'-i','-','-i',str(work/'test.wav'),'-c:v','libx264','-preset','veryfast','-crf','16','-g','24','-pix_fmt','yuv420p','-movflags','+faststart','-c:a','aac','-b:a','128k',str(dest/'Stillwater.mp4')],stdin=sp.PIPE)
for k in range(fps*seconds):
    if k==0 or not 7*fps<k<9*fps:
        pixels=frame(k/fps)
    if k==0: Image.fromarray(pixels).save(work/'still.jpg',quality=92)
    proc.stdin.write((np.zeros_like(pixels) if 72<=k<81 else pixels).tobytes())
proc.stdin.close()
assert proc.wait()==0
