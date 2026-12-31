#!/bin/zsh
# COR-004: Finder에서 더블클릭하여 프로젝트 폴더의 로컬 서버와 브라우저를 실행합니다.
set -eu
cd -- "$(dirname -- "$0")"
if ! command -v python3 >/dev/null 2>&1; then
  print 'Python 3을 찾을 수 없습니다. Python 3 설치 후 다시 실행해 주세요.'
  read -r '?Enter를 누르면 창을 닫을 수 있습니다. '
  exit 1
fi
exec python3 - "$PWD" <<'PY'
import errno
import os
from pathlib import Path
import sys
import threading
import urllib.error
import urllib.request
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = Path(sys.argv[1]).resolve()
try:
    PORT = int(os.environ.get('WBS_LOCAL_PORT', '8777'))
    if not 1 <= PORT <= 65535:
        raise ValueError()
except ValueError:
    print('로컬 서버 포트는 1~65535의 숫자여야 합니다.', flush=True)
    sys.exit(1)
URL = f'http://localhost:{PORT}/index.html'

def same_project():
    # 다른 프로그램의 포트를 가로채거나 종료하지 않습니다.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        for name in ('index.html', 'js/main.js'):
            with opener.open(f'http://127.0.0.1:{PORT}/{name}', timeout=2) as response:
                expected = (ROOT / name).read_bytes()
                if response.read(len(expected) + 1) != expected:
                    return False
        return True
    except (OSError, urllib.error.URLError):
        return False

def open_browser():
    try:
        opened = webbrowser.open(URL)
    except Exception:
        opened = False
    if not opened:
        print(f'브라우저를 자동으로 열지 못했습니다. 아래 주소를 직접 여세요.\n{URL}', flush=True)

if not (ROOT / 'index.html').is_file() or not (ROOT / 'js/main.js').is_file():
    print('프로그램 파일을 찾을 수 없습니다. 이 실행 파일을 프로젝트 폴더에 두세요.', flush=True)
    sys.exit(1)
handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT))
try:
    server = ThreadingHTTPServer(('127.0.0.1', PORT), handler)
except OSError as error:
    if error.errno == errno.EADDRINUSE and same_project():
        print(f'이미 실행 중인 로컬 프로그램을 엽니다.\n{URL}\n기존 서버 창은 그대로 두세요.', flush=True)
        open_browser()
        sys.exit(0)
    print(f'{PORT} 포트를 사용할 수 없습니다. 다른 서버를 종료한 뒤 다시 실행해 주세요.', flush=True)
    sys.exit(1)
print(f'로컬 프로그램을 실행합니다.\n{URL}\n종료하려면 이 터미널에서 Ctrl+C를 누르세요.', flush=True)
threading.Thread(target=open_browser, daemon=True).start()
try:
    server.serve_forever()
except KeyboardInterrupt:
    print('\n로컬 서버를 종료했습니다.', flush=True)
finally:
    server.server_close()
PY
