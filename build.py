"""Assemble index.html à partir de src/ et lib/ : python3 build.py"""
import json, pathlib, base64
H = pathlib.Path(__file__).parent
p = (H / 'src/page.html').read_text(encoding='utf-8')
kit = json.loads((H / 'src/kit.json').read_text(encoding='utf-8'))
rep = {'/*JSZIP*/': (H / 'lib/jszip.min.js').read_text(encoding='utf-8'),
       '/*JSPDF*/': (H / 'lib/jspdf.umd.min.js').read_text(encoding='utf-8'),
       '/*PPTX*/': (H / 'lib/pptxgen.min.js').read_text(encoding='utf-8'),
       '/*KIT*/': json.dumps({'P': kit['P'], 'C': kit['C']}, ensure_ascii=False).replace('<', '\\u003c'),
       '/*FBCFG*/': (H / 'src/firebase-config.json').read_text(encoding='utf-8').strip() or 'null',
       '/*KITXLSX*/': base64.b64encode((H / 'src/kit_vierge.xlsx').read_bytes()).decode(),
       '/*APP*/': (H / 'src/app.js').read_text(encoding='utf-8')}
for k, v in rep.items():
    assert p.count(k) == 1, k
    p = p.replace(k, v.replace('</script', '<\\/script'))
(H / 'index.html').write_text(p, encoding='utf-8')
print('index.html :', len(p), 'octets')
