# Packs dist/ for hosts that only serve web types: models become base64 .glb.txt, KTX/EOT/WAV go away.
import os, base64, sys
root = sys.argv[1] if len(sys.argv) > 1 else 'dist'
for d, _, files in os.walk(root):
    for f in files:
        p = os.path.join(d, f)
        if f.endswith(('.wav', '.eot', '.ktx')):
            os.remove(p)
for d, _, files in os.walk(root):
    for f in files:
        p = os.path.join(d, f)
        if f.endswith('.glb') and not f.endswith('-compressed.glb') and os.path.exists(p[:-4] + '-compressed.glb'):
            os.remove(p)
for d, _, files in os.walk(root):
    for f in files:
        p = os.path.join(d, f)
        if f.endswith('.glb'):
            open(p + '.txt', 'w').write(base64.b64encode(open(p, 'rb').read()).decode())
            os.remove(p)
print('packed')


# Tell the loader to skip the .glb probe: this build only has the .glb.txt copies
import os, sys
_index = os.path.join(sys.argv[1] if len(sys.argv) > 1 else 'dist', 'index.html')
_html = open(_index).read()
if '__GLB_AS_TEXT__' not in _html:
    open(_index, 'w').write(_html.replace('<head>', '<head>\n    <script>window.__GLB_AS_TEXT__=true</script>', 1))
