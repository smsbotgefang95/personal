"""Assemble the signed offline lesson page from the same files as the Personal site."""
import base64
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2]
assets = root / 'assets'


def once(source, needle, replacement):
    if source.count(needle) != 1:
        raise ValueError(f"Check the iPhone integration for {needle!r}")
    return source.replace(needle, replacement)


def page():
    html = (root / 'logic.html').read_text()
    scripts = re.findall(r'<script defer src="assets/(logic-[a-z0-9-]+\.js)(?:\?[^"]*)?"></script>', html)
    if not scripts or scripts[-1] != "logic-app.js":
        raise ValueError("Missing logic app scripts")
    html = re.sub(r'^<(?:link |script defer ).*?\n', '', html, flags=re.M)
    # The Personal site menu requires a web-only script and is absent on iPhone.
    html = re.sub(r'^<site-nav\b[^>]*></site-nav>\n', '', html, flags=re.M)
    # Only the local signed page may talk to the native host. No web dependencies.
    html = once(html, '</head>', """
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>""" + (assets / 'logic.css').read_text() + """
  html { -webkit-text-size-adjust:100% }
  a,button { touch-action: manipulation }
  input,textarea { font-size: max(16px,1em) }
  .bar { height: 60px }
  #warning { overflow-wrap: anywhere }
</style></head>""")
    html = html.replace('href="index.html"', 'href="https://personal.homehomehooray.com/"')
    html = html.replace('返回 Personal 首页', '打开 Personal 首页').replace('无法保存到浏览器，关闭页面后练习记录可能丢失。', '无法保存到此设备，请检查可用空间。')
    source = '\n'.join((assets / name).read_text() for name in scripts[:-1])
    app = (assets / scripts[-1]).read_text()
    app = once(app, 'storage=window.localStorage', 'storage=deviceStorage')
    app = once(app, 'fetcher:(url,opts)=>fetch(url,opts)', 'fetcher:deviceSync')
    app = once(app, "if ('serviceWorker' in navigator)", "if (false)")
    app = once(app, "onStatus:status,", """onStatus(info) {
      status(info);
      if (info.phase==='synced') writes.then(() => post({op:'synced'})).catch(warn);
    },""")
    app = once(app, '在 iPhone 的 Safari 分享菜单中选择“添加到主屏幕”，即可从主屏幕打开。',
               '逻辑基础、28 篇谬误讲解、${questions.length} 道选择题和 34 道开放题已保存在 iPhone 上。可以离线练习，AI 点评需要联网。')
    app = app.replace('当前浏览器', '这台设备')
    bridge = (root / 'ios/LogicPractice/Bridge.js').read_text()
    script = source + '\n' + once(bridge, '/* practice client */', app)
    if '</script' in script.lower():
        raise ValueError("Inline script contains an HTML end tag")
    html = once(html, '</body>', '<script>\n' + script + '\n</script></body>')
    for image in ('logic-icon.svg', 'logic-owl.svg'):
        data = base64.b64encode((assets / image).read_bytes()).decode()
        html = once(html, 'src="assets/' + image + '"', 'src="data:image/svg+xml;base64,' + data + '"')
    if 'src="assets/' in html or 'href="assets/' in html:
        raise ValueError('Unbundled resource')
    return html


if __name__ == '__main__':
    dest = Path(sys.argv[1])
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(page(), encoding='utf-8')
