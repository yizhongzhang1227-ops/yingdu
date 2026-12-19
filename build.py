from pathlib import Path
p=Path(__file__).resolve().parent
s=p/'src'
js='\n'.join((s/(n+'.js')).read_text() for n in ['drawn','engine','samples','geo','field','client','dialogs'])
body=(s/'page.html').read_text().replace('/*APP*/',js).replace('/*STYLE*/',(s/'style.css').read_text())
assert 'data:image/png;base64,' not in body and 'data:image/jpeg;base64,' not in body
(p/'index.html').write_text(body)

