import csv, json, sys, os
d = sys.argv[1]; out = sys.argv[2]
N = {'1008': 'kcal', '1003': 'p', '1005': 'cho', '1004': 'fat', '1079': 'fib', '1051': 'agua'}
cats = {r['id']: r['description'] for r in csv.DictReader(open(d + '/food_category.csv'))}
foods = {r['fdc_id']: {'id': 'usda_' + r['fdc_id'], 'fdc': int(r['fdc_id']), 'name': r['description'], 'cat': cats.get(r['food_category_id'], ''), 'v': {}} for r in csv.DictReader(open(d + '/food.csv'))}
sr = {r['fdc_id']: r['NDB_number'] for r in csv.DictReader(open(d + '/sr_legacy_food.csv'))}
for r in csv.DictReader(open(d + '/food_nutrient.csv')):
    k = N.get(r['nutrient_id'])
    if k and r['fdc_id'] in foods and r['amount'] != '': foods[r['fdc_id']]['v'][k] = round(float(r['amount']), 2)
with open(out, 'w') as f:
    f.write('[\n'); first = True
    for fid, x in sorted(foods.items(), key=lambda kv: kv[1]['name']):
        x['ndb'] = sr.get(fid)
        f.write(('' if first else ',\n') + json.dumps(x, ensure_ascii=False, separators=(',', ':'))); first = False
    f.write('\n]\n')
print(len(foods))
