#!/usr/bin/env python3
"""docs/index.html (sayt) = releases/app.html (backendga Supabase orqali ulanadi) + PWA teglari + o'rnatish yo'riqnomasi.
web/public/index.html statik hostingda ishlamaydi: u web/server.mjs dagi /api/* yo'llarini chaqiradi."""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
app = (root / 'releases/app.html').read_text()
web = (root / 'web/public/index.html').read_text()

def one(pattern, text):
    m = re.search(pattern, text, re.S)
    assert m, 'topilmadi: ' + pattern
    return m.group(0)

head = one(r'<meta name="theme-color".*?apple-mobile-web-app-title"[^>]*>', web)
button = one(r'<p class="sgsec">ILOVA</p><button[^>]*id="sginst".*?</button>', web)
guide = one(r'<div id="instg".*?</script>(?=</body>)', web)

def put(text, anchor, new):
    assert text.count(anchor) >= 1, 'joy topilmadi: ' + anchor
    return text.replace(anchor, new, 1)

if 'id="instg"' not in app:
    app = put(app, '<title>', head + '\n<title>')
    app = put(app, '<p class="sgsec">PROFIL</p>', button + '<p class="sgsec">PROFIL</p>')
    i = app.rindex('</body>')
    app = app[:i] + guide + app[i:]
(root / 'docs/index.html').write_text(app)
print('docs/index.html tayyor')
