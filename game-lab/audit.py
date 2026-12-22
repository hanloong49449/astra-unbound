"""Offline game capture triage. No source media is modified."""
import argparse, hashlib, json, math, struct, subprocess, tempfile, wave
from pathlib import Path
from collections import Counter

def boxes(f, start, end):
    while start+8<=end:
        f.seek(start)
        n,k=struct.unpack('>I4s',f.read(8)); h=8
        if n==1:
            n=struct.unpack('>Q',f.read(8))[0]; h=16
        if not n: n=end-start
        if n<h or start+n>end: raise ValueError('invalid box at '+str(start))
        yield k,start+h,start+n
        start+=n

def tracks(p):
    out=[]
    with p.open('rb') as f:
        def walk(a,b,t):
            for k,i,j in boxes(f,a,b):
                if k==b'trak':
                    x={}; out.append(x); walk(i,j,x)
                elif k in (b'moov',b'mdia',b'minf',b'stbl'): walk(i,j,t)
                elif t is not None:
                    f.seek(i); data=f.read(min(j-i,40))
                    if k==b'hdlr': t['type']=data[8:12].decode('ascii','replace')
                    if k==b'stsd': t['codec']=data[12:16].decode('ascii','replace')
                    if k==b'mdhd':
                        scale,d=struct.unpack_from('>IQ' if data[0] else '>II',data,20 if data[0] else 12)
                        t.update(scale=scale,seconds=round(d/scale,4))
                    if k==b'stts':
                        count=int.from_bytes(data[4:8],'big'); ticks=0; samples=0; gaps=[]
                        if 8+8*count>j-i: raise ValueError('bad stts')
                        f.seek(i+8)
                        for _ in range(count):
                            n,dt=struct.unpack('>II',f.read(8)); scale=t['scale']
                            if dt/scale>=.10 and len(gaps)<100: gaps.append([round(ticks/scale,3),round(dt*1000/scale,2),n])
                            samples+=n; ticks+=n*dt
                        if ticks: t.update(samples=samples,avg_samples_s=round(samples*scale/ticks,3),long_intervals_s_ms_count=gaps)
        walk(0,p.stat().st_size,None)
    if not out: raise ValueError('no MP4 tracks')
    return out

def db(x): return round(20*math.log10(x),2) if x else None

def pcm(f,sr,ch,width):
    peak=total=n=hits=0; quiet=[]; start=None; unit=1<<(width*8-1)
    while block:=f(max(1,sr//10)):
        if width==1: values=[x-128 for x in block]
        elif width==2: values=struct.unpack('<%dh'%(len(block)//2),block)
        else: raise ValueError('expected PCM8/16')
        power=sum(x*x for x in values); total+=power
        peak=max(peak,max(map(abs,values))); hits+=sum(x in (-unit,unit-1) for x in values)
        if power/len(values)<unit**2*1e-5:
            if start is None: start=n
        elif start is not None:
            if n-start>=sr*ch*.5: quiet.append([round(x/sr/ch,3) for x in (start,n)])
            start=None
        n+=len(values)
    if not n: raise ValueError('empty PCM')
    if start is not None and n-start>=sr*ch*.5: quiet.append([round(x/sr/ch,3) for x in (start,n)])
    return dict(seconds=round(n/sr/ch,4),hz=sr,channels=ch,bits=width*8,peak_dbfs=db(peak/unit),rms_dbfs=db(math.sqrt(total/n)/unit),rail_samples=hits,quiet_s=quiet)

def wav(p):
    with wave.open(str(p)) as w: return pcm(w.readframes,w.getframerate(),w.getnchannels(),w.getsampwidth())

def frames(folder):
    from PIL import Image
    last=None; changes=[]; dark=[]; files=sorted(folder.glob('*.jpg'))
    if not files: raise ValueError('no JPG')
    for path in files:
        with Image.open(path) as im: pixels=im.convert('L').resize((96,54)).tobytes()
        if sum(pixels)/len(pixels)<10: dark.append(path.name)
        if last is not None:
            mad=sum(abs(a-b) for a,b in zip(last,pixels))/len(pixels)
            changes.append([prev,path.name,round(mad,3)])
        last=pixels; prev=path.name
    return dict(count=len(files),dark=dark,near_static=[v for v in changes if v[2]<1],largest_changes=sorted(changes,key=lambda x:-x[2])[:5])

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    for k in ('video','frames','wav','raw','out'): ap.add_argument('--'+k,type=Path)
    ap.add_argument('--rate',type=int,help='confirmed mono s16le raw sample rate')
    ap.add_argument('--ffmpeg',help='executable to decode video and audio locally')
    a=ap.parse_args(); r={'inputs':{k:str(v) for k,v in vars(a).items() if v and k!='out'}}
    if not any((a.video,a.wav,a.frames,a.raw)): ap.error('missing media')
    if a.raw and not (a.rate and a.rate>0): ap.error('raw requires --rate')
    if a.video:
        with a.video.open('rb') as f: r['sha256']=hashlib.file_digest(f,'sha256').hexdigest()
        r['tracks']=tracks(a.video); audio=any(t.get('type')=='soun' for t in r['tracks'])
        r['audio']='not decoded' if audio else 'no track'
        if a.ffmpeg:
            with tempfile.TemporaryDirectory() as td:
                d=Path(td); cmd=[a.ffmpeg,'-nostdin','-v','error','-i',str(a.video.resolve()),'-map','0:v:0','-vf','fps=2,scale=320:-2',str(d/'%08d.jpg')]
                if audio: cmd+=['-map','0:a:0','-c:a','pcm_s16le',str(d/'track.wav')]
                subprocess.run(cmd,check=True,timeout=600)
                if audio: r['audio']=wav(d/'track.wav')
                r['decoded_2fps']=frames(d)
    if a.frames: r['cached_jpg']=frames(a.frames)
    if a.raw:
        with a.raw.open('rb') as f: r['raw']=pcm(lambda n:f.read(n*2),a.rate,1,2)
    if a.wav:
        files=sorted(a.wav.rglob('*.wav')) if a.wav.is_dir() else [a.wav]
        if not files: ap.error('no WAV files')
        r['wav']={str(p):wav(p) for p in files}
        r['summary']=dict(files=len(files),rail_files=sum(bool(x['rail_samples']) for x in r['wav'].values()),formats=dict(Counter(f"{x['hz']}/{x['bits']}/{x['channels']}" for x in r['wav'].values())))
    text=json.dumps(r,ensure_ascii=False,indent=2)
    if a.out:
        with a.out.open('x',encoding='utf8') as f: f.write(text+'\n')
        print({k:v for k,v in r.items() if k not in ('wav','cached_jpg')},'cached=',r.get('cached_jpg',{}).get('count'))
    else: print(text)

if __name__=='__main__': main()
