"""실제 AL2023 Nginx에 HTTP 요청을 보내 SPA·압축·캐시·프록시 설정을 검증한다."""
import gzip
import http.client
import json
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import shutil
import subprocess
import threading
import unittest

ROOT = Path('/var/www/jachwi-sunbae/current')


class EchoHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        data = json.dumps(dict(self.headers)).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *_):
        pass


class NginxTest(unittest.TestCase):
    def request(self, path, host='www.jachwi-sunbae.kr', headers=None, method='GET'):
        connection = http.client.HTTPConnection('127.0.0.1', 80, timeout=5)
        connection.request(method, path, headers={'Host': host, **(headers or {})})
        response = connection.getresponse()
        result = response.status, dict(response.getheaders()), response.read()
        connection.close()
        return result

    def test_spa_and_fixed_url_cache(self):
        for path in ('/', '/properties/123', '/version.json', '/boundaries/manifest.json'):
            status, headers, body = self.request(path)
            self.assertEqual(status, 200, path)
            self.assertEqual(headers['Cache-Control'], 'no-cache,max-age=0,must-revalidate')
            if path in ('/', '/properties/123'):
                self.assertEqual(body, b'<html>SPA</html>')

    def test_hashed_asset_cache_and_missing_chunk(self):
        status, headers, _ = self.request('/main.123456789abc.js')
        self.assertEqual(status, 200)
        self.assertEqual(headers['Cache-Control'], 'public,max-age=31536000,immutable')
        self.assertEqual(self.request('/missing.123456789abc.js')[0], 404)

    def test_boundary_gzip_and_mime(self):
        status, headers, body = self.request('/boundaries/test.123456789abc.geojson', headers={'Accept-Encoding': 'gzip'})
        self.assertEqual(status, 200)
        self.assertEqual(headers['Content-Type'], 'application/geo+json')
        self.assertEqual(headers['Content-Encoding'], 'gzip')
        self.assertEqual(headers['Cache-Control'], 'public,max-age=31536000,immutable')
        self.assertEqual(gzip.decompress(body), b'{"type":"FeatureCollection"}')
        self.assertEqual(self.request('/boundaries/missing.geojson')[0], 404)

    def test_proxy_overwrites_forwarded_headers(self):
        status, _, body = self.request('/api/echo', 'api.jachwi-sunbae.kr', {
            'Forwarded': 'host=attacker;proto=https', 'X-Forwarded-For': 'attacker',
            'X-Forwarded-Host': 'attacker', 'X-Forwarded-Proto': 'https', 'X-Forwarded-Port': '666',
        })
        self.assertEqual(status, 200)
        headers = json.loads(body)
        self.assertNotIn('Forwarded', headers)
        self.assertEqual(headers['X-Forwarded-For'], '127.0.0.1')
        self.assertEqual(headers['X-Forwarded-Host'], 'api.jachwi-sunbae.kr')
        self.assertEqual(headers['X-Forwarded-Proto'], 'http')
        self.assertEqual(headers['X-Forwarded-Port'], '80')

    def test_actuator_and_sourcemap_are_private(self):
        self.assertEqual(self.request('/actuator/info', 'api.jachwi-sunbae.kr')[0], 404)
        self.assertEqual(self.request('/main.js.map')[0], 404)

    def test_oversized_upload_rejected(self):
        self.assertEqual(self.request('/api/upload', 'api.jachwi-sunbae.kr', {'Content-Length': str(33 * 1024 * 1024)}, 'POST')[0], 413)


if __name__ == '__main__':
    ROOT.mkdir(parents=True)
    (ROOT / 'boundaries').mkdir()
    (ROOT / 'index.html').write_bytes(b'<html>SPA</html>')
    (ROOT / 'main.123456789abc.js').write_text('console.log(1)')
    (ROOT / 'main.js.map').write_text('private')
    (ROOT / 'version.json').write_text('{}')
    (ROOT / 'boundaries/manifest.json').write_text('{}')
    data = b'{"type":"FeatureCollection"}'
    (ROOT / 'boundaries/test.123456789abc.geojson').write_bytes(data)
    (ROOT / 'boundaries/test.123456789abc.geojson.gz').write_bytes(gzip.compress(data))
    shutil.copy('/repo/deploy/nginx/jachwi-sunbae.conf', '/etc/nginx/conf.d/jachwi-sunbae.conf')
    server = HTTPServer(('127.0.0.1', 8080), EchoHandler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    subprocess.run(['nginx', '-t'], check=True)
    subprocess.run(['nginx'], check=True)
    unittest.main(verbosity=2)
