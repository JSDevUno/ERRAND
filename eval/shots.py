import base64,glob,io,os,sys
from PIL import Image
for p in sorted(glob.glob('*.png')+glob.glob(os.path.expanduser('~/.maestro/tests/**/screenshot-*.png'),recursive=True)):
    i=Image.open(p).convert('RGB'); i.thumbnail((420,930)); b=io.BytesIO(); i.save(b,'JPEG',quality=60); t=base64.b64encode(b.getvalue()).decode()
    n=os.path.basename(p).replace(' ','_')
    for k in range(0,len(t),3000): print(f'SHOT {n} {k//3000:04d} {t[k:k+3000]}')
