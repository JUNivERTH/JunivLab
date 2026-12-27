"""Inside offline disposable renderer ONLY. No network, tokens or service keys."""
import subprocess
from pathlib import Path
from PIL import Image
import os
out=Path('/out/screenshot.png')
Path('/tmp/home').mkdir(exist_ok=True)
os.environ['HOME']='/tmp/home'
os.environ['XDG_CONFIG_HOME']='/tmp/home/config'
os.environ['XDG_CACHE_HOME']='/tmp/home/cache'
# Chromium's sandbox must remain enabled. Do NOT use --no-sandbox.
# Requires a container host with permitted user namespaces (see deployment guide).
cmd=['chromium','--headless','--disable-gpu','--disable-dev-shm-usage',
     '--disable-background-networking','--disable-component-update','--disable-sync',
     '--disable-extensions','--no-first-run','--no-default-browser-check',
     '--user-data-dir=/tmp/chrome','--window-size=960,540','--hide-scrollbars',
     '--virtual-time-budget=5000','--screenshot='+str(out),'file:///input/index.html']
subprocess.run(cmd,check=True,timeout=30,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
with Image.open(out) as im:
    im=im.convert('RGB')
    for width in (960,640,480,320):
        h=round(width*9/16)
        im.resize((width,h),Image.Resampling.LANCZOS).save('/out/thumb.png',format='PNG',optimize=True)
        if os.path.getsize('/out/thumb.png') <= 630000: break
    else: raise RuntimeError("thumbnail too large")
