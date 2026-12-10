import xml.etree.ElementTree as E, json, os, sys
src, out = sys.argv[1], sys.argv[2]
groups = {g.find('fg_id').text: g.find('fg_ori_name').text for g in E.parse(os.path.join(src, 'groups.xml')).getroot()}
lst = {f.find('f_id').text: f for f in E.parse(os.path.join(src, 'list.xml')).getroot().findall('food')}
MAP = {'ENERC': 'kcal', 'PROT': 'p', 'CHO': 'cho', 'FAT': 'fat', 'FIBT': 'fib', 'WATER': 'agua'}
rows, missing = [], []
for fid, f in lst.items():
    p = os.path.join(src, 'bedca_raw', fid + '.xml')
    if not os.path.exists(p): missing.append(fid); continue
    try: root = E.parse(p).getroot()
    except Exception: missing.append(fid); continue
    food = root.find('food')
    if food is None: missing.append(fid); continue
    v, vt, cit = {}, {}, {}
    for fv in food.findall('foodvalue'):
        k = MAP.get(fv.findtext('eur_name'))
        if not k: continue
        val = fv.findtext('best_location')
        unit = fv.findtext('v_unit')
        if val in (None, ''): v[k] = None
        else:
            x = float(val)
            if k == 'kcal' and unit == 'kJ': x = x / 4.184
            v[k] = round(x, 1)
        vt[k] = fv.findtext('value_type') or ''
        c = (fv.findtext('citation') or ('ref_id ' + (fv.findtext('ref_id') or '?'))).strip()
        cit[k] = c[:120]
    rows.append({'id': 'bedca_' + fid, 'fid': int(fid), 'name': f.findtext('f_ori_name'), 'eng': f.findtext('f_eng_name') or '',
                 'group': groups.get(f.findtext('fg_id'), ''), 'pe': round(float(f.findtext('edible_portion') or 1), 2), 'v': v, 'vt': vt, 'cit': cit})
rows.sort(key=lambda r: r['name'])
with open(out, 'w') as fh:
    fh.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + '\n]\n')
print('alimentos', len(rows), 'sin detalle', len(missing), missing[:20])
