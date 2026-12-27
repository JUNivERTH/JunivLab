"""Poll approved/pending versions. Run on a dedicated isolated Linux VM only."""
import os, json, urllib.request, time, tempfile, subprocess, uuid, base64
from pathlib import Path
URL=os.environ['JL_PROJECT_URL'].rstrip('/')+'/functions/v1/junivlab-api'
KEY=os.environ['JL_PUBLISHABLE_KEY']
SECRET=os.environ['JL_THUMB_WORKER_SECRET']
IMAGE=os.environ.get('JL_RENDER_IMAGE','junivlab-renderer')
# The environment variable names are used by this host controller only, never by the renderer.
CSP="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; worker-src blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
def api(action, **data):
    req=urllib.request.Request(URL, data=json.dumps({'action':action,**data}).encode(),headers={'Content-Type':'application/json','apikey':KEY,'x-worker-secret':SECRET},method='POST')
    with urllib.request.urlopen(req, timeout=35) as resp: return json.load(resp)
def capture(url):
    with tempfile.TemporaryDirectory(prefix='jl-thumb-') as td:
        td=Path(td); inp=td/'input';out=td/'out';inp.mkdir();out.mkdir();out.chmod(0o777)
        prefix='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+CSP+'"><meta name="referrer" content="no-referrer">'
        with urllib.request.urlopen(url,timeout=60) as f:
            # A rendering resource budget, not an upload limit. Large works may use a manual thumbnail.
            raw=f.read(64*1024*1024+1)
        if len(raw)>64*1024*1024: raise RuntimeError('render budget')
        (inp/'index.html').write_bytes(prefix.encode()+raw)
        name='jl-render-'+uuid.uuid4().hex[:16]
        # Dedicated VM, no network, no engine/socket access, no secrets, read-only root,
        # minimal input/output mounts and hard resource limits. Default sandbox remains enabled.
        cmd=['docker','run','--rm','--name',name,'--network','none','--read-only',
            '--cap-drop','ALL','--security-opt','no-new-privileges','--pids-limit','160',
            '--memory','896m','--cpus','1.5','--tmpfs','/tmp:rw,nosuid,nodev,size=256m',
            '--mount',f'type=bind,src={inp},dst=/input,readonly',
            '--mount',f'type=bind,src={out},dst=/out',IMAGE]
        # If required by the dedicated VM, pass only an audited Chromium user-namespace seccomp profile.
        profile=os.environ.get('JL_RENDER_SECCOMP')
        if profile: cmd[cmd.index(IMAGE):cmd.index(IMAGE)]=['--security-opt','seccomp='+profile]
        try:
            subprocess.run(cmd,check=True,timeout=45,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            return base64.b64encode((out/'thumb.png').read_bytes()).decode()
        finally: subprocess.run(['docker','rm','-f',name],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10)
def once():
    j=api('worker_claim').get('job')
    if not j:return False
    try:
        img=capture(j['url'])
    except Exception as e:
        print('capture failed:',type(e).__name__,flush=True);img=None
    api('worker_finish',id=j['id'],claim=j['claim'],thumbnail=img)
    return True
if __name__=='__main__':
    import sys
    if '--once' in sys.argv:once()
    elif '--batch' in sys.argv:
        for _ in range(12):
            if not once():break
    else:
        while True:
            try:
                if not once():time.sleep(20)
            except Exception as e:print('worker request failed:',type(e).__name__,flush=True);time.sleep(30)
