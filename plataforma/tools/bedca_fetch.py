import xml.etree.ElementTree as E, urllib.request, json, time, os, sys
src = sys.argv[1]; out = os.path.join(src, 'bedca_raw'); os.makedirs(out, exist_ok=True)
ids = [f.find('f_id').text for f in E.parse(os.path.join(src,'list.xml')).getroot().findall('food')]
tpl = open(os.path.join(src,'q2.xml')).read()
from concurrent.futures import ThreadPoolExecutor
def one(fid):
    p = os.path.join(out, fid + '.xml')
    if os.path.exists(p) and os.path.getsize(p) > 200: return
    body = tpl.replace('<cond3>2541</cond3>', '<cond3>%s</cond3>' % fid).encode()
    for attempt in range(4):
        try:
            req = urllib.request.Request('https://www.bedca.net/bdpub/procquery.php', data=body, headers={'Content-Type': 'text/xml'})
            open(p, 'wb').write(urllib.request.urlopen(req, timeout=60).read()); break
        except Exception as e:
            time.sleep(2 * (attempt + 1))
    time.sleep(0.2)
with ThreadPoolExecutor(4) as ex: list(ex.map(one, ids))
print('done', len(os.listdir(out)))
