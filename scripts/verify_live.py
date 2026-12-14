import urllib.request
import urllib.parse
import ssl
import json
import re
import sys

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

base = "https://hannits.duckdns.org"

def check(url, expected_code=200, expected_ct=None, check_content=None):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"})
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=10) as resp:
            code = resp.status
            ct = resp.headers.get("Content-Type", "")
            headers = dict(resp.headers)
            body = resp.read()
            
            status = "PASS" if code == expected_code else "FAIL"
            if expected_ct and expected_ct not in ct:
                status = "FAIL (MIME)"
            if check_content and check_content not in body:
                status = "FAIL (Content)"
                
            print(f"[{status}] {url} -> {code} ({ct})")
            return {
                "url": url,
                "code": code,
                "ct": ct,
                "headers": headers,
                "body": body,
                "status": status
            }
    except urllib.error.HTTPError as e:
        print(f"[FAIL] {url} -> HTTP {e.code}")
        return {"url": url, "code": e.code, "status": "FAIL"}
    except Exception as e:
        print(f"[ERROR] {url} -> {e}")
        return {"url": url, "error": str(e), "status": "ERROR"}

print("=== 1. CRITICAL ROUTES & SPA FALLBACK ===")
routes = ["/", "/today", "/path", "/progress", "/profile", "/onboarding", "/habit/new", "/skill/new"]
for r in routes:
    res = check(base + r, expected_code=200, expected_ct="text/html", check_content=b'<div id="root">')

print("\n=== 2. PWA & SERVICE WORKER FILES ===")
pwa_files = [
    ("/manifest.webmanifest", 200, "application/manifest+json", b'"short_name":"OpenEyes"'),
    ("/sw.js", 200, "javascript", b'workbox'),
    ("/sw-notify.js", 200, "javascript", b'notificationclick'),
    ("/icons/icon-192.png", 200, "image/png", None),
    ("/icons/icon-512.png", 200, "image/png", None),
    ("/icons/icon-180.png", 200, "image/png", None),
    ("/icons/icon.svg", 200, "svg", None),
]
for path, code, ct, content in pwa_files:
    check(base + path, expected_code=code, expected_ct=ct, check_content=content)

print("\n=== 3. HTML ASSETS (JS/CSS) VERIFICATION ===")
root_res = check(base + "/", expected_code=200)
if root_res.get("body"):
    html = root_res["body"].decode("utf-8")
    # find scripts and stylesheets
    assets = re.findall(r'(?:src|href)="(/assets/[^"]+)"', html)
    print(f"Found {len(assets)} initial asset links in index.html:")
    for a in set(assets):
        check(base + a, expected_code=200)

print("\n=== 4. SECURITY HEADERS CHECK ===")
hdrs = root_res.get("headers", {})
for h in ["x-content-type-options", "x-frame-options", "referrer-policy", "cache-control"]:
    print(f"  {h}: {hdrs.get(h, hdrs.get(h.title(), 'MISSING'))}")
