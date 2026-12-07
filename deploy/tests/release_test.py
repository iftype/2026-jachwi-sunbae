"""실제 파일 전환 + 모의 AWS/systemd/HTTP로 배포 실패 시 복구 동작을 검증한다."""
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import unittest

APP = Path('/opt/jachwi-sunbae')
WEB = Path('/var/www/jachwi-sunbae')
ENV = Path('/etc/jachwi-sunbae')
MOCK = Path('/tmp/release-mock')
FIRST = '1' * 40
NEXT = '2' * 40


class ReleaseTest(unittest.TestCase):
    def setUp(self):
        for path in (APP, WEB, ENV, MOCK):
            shutil.rmtree(path, ignore_errors=True)
            path.mkdir(parents=True)
        (APP / 'bin').mkdir()
        (APP / 'releases').mkdir()
        (APP / 'current').mkdir()
        (WEB / 'current').symlink_to(APP / 'current/frontend')
        (ENV / 'app.env').write_text('PRESERVE=existing\n')
        (ENV / 'firebase').mkdir()
        (ENV / 'firebase/service-account.json').write_text('{"preserve":true}')
        (MOCK / 'bin').mkdir()
        (MOCK / 'calls').touch()
        for script in ('deploy-release.sh', 'validate.sh'):
            source = Path('/repo/deploy') if script == 'deploy-release.sh' else Path('/repo/backend/deploy/scripts')
            shutil.copy(source / script, APP / 'bin' / script)
            (APP / 'bin' / script).chmod(0o755)
        for name in ('aws', 'curl', 'systemctl', 'journalctl'):
            target = MOCK / 'bin' / name
            target.write_text('''#!/usr/bin/python3
import json, os, pathlib, shutil, sys
m = pathlib.Path('/tmp/release-mock')
a = pathlib.Path('/opt/jachwi-sunbae')
name = pathlib.Path(sys.argv[0]).name
args = sys.argv[1:]
with (m / 'calls').open('a') as f: f.write(name + ' ' + ' '.join(args) + '\\n')
current = (a / 'current').resolve().name
failed = (m / 'fail-sha').read_text() if (m / 'fail-sha').exists() else ''
mode = (m / 'mode').read_text() if (m / 'mode').exists() else ''
if name == 'aws':
    key = args[2].split('/')
    shutil.copy(m / key[-2] / key[-1], args[3])
elif name == 'systemctl' and args[0] == 'restart' and current == failed and mode == 'restart':
    sys.exit(1)
elif name == 'curl':
    url = args[-1]
    if url.endswith('/health'): print('{"status":"UP"}')
    elif url.endswith('/info'):
        print(json.dumps({'build':{'commit': 'bad' if current == failed and mode == 'health' else current}}))
    elif url.endswith('/version.json'):
        print(json.dumps({'commit': 'bad' if current == failed and mode == 'web' else current}))
    else: sys.exit(1)
''')
            target.chmod(0o755)
        self.env = dict(os.environ, PATH=str(MOCK / 'bin') + ':' + os.environ['PATH'], ATTEMPTS='1', INTERVAL='0')
        self.artifacts(FIRST)
        self.artifacts(NEXT)

    def artifacts(self, sha, unsafe=False):
        target = MOCK / sha
        target.mkdir(exist_ok=True)
        (target / 'backend.jar').write_bytes(b'fake-jar-for-orchestration-test')
        with tarfile.open(target / 'frontend.tar.gz', 'w:gz') as archive:
            for name, data in {'index.html': b'<html>release</html>', 'version.json': json.dumps({'commit': sha}).encode(), f'main.{sha[:12]}.js': b'js'}.items():
                entry = tarfile.TarInfo(name)
                entry.size = len(data)
                archive.addfile(entry, io.BytesIO(data))
            if unsafe:
                entry = tarfile.TarInfo('../../escape')
                entry.type = tarfile.SYMTYPE
                entry.linkname = '/etc/passwd'
                archive.addfile(entry)

    def deploy(self, sha, success=True):
        result = subprocess.run(['bash', str(APP / 'bin/deploy-release.sh'), sha], env=self.env, text=True, capture_output=True)
        self.assertEqual(result.returncode == 0, success, result.stdout + result.stderr)
        self.assertEqual((ENV / 'app.env').read_text(), 'PRESERVE=existing\n')
        self.assertEqual((ENV / 'firebase/service-account.json').read_text(), '{"preserve":true}')
        return result

    def assert_current(self, sha):
        self.assertEqual((APP / 'current').resolve().name, sha)
        self.assertEqual(json.loads((WEB / 'current/version.json').read_text())['commit'], sha)
        self.assertTrue((APP / 'current/.healthy').exists())

    def test_first_deploy_and_same_sha_retry(self):
        self.deploy(FIRST)
        self.assert_current(FIRST)
        calls = (MOCK / 'calls').read_text().count('aws ')
        self.deploy(FIRST)
        self.assertEqual((MOCK / 'calls').read_text().count('aws '), calls)
        self.assertEqual((APP / 'current/app.jar').stat().st_mode & 0o777, 0o640)

    def test_two_releases_preserve_old_hashed_assets(self):
        self.deploy(FIRST)
        self.deploy(NEXT)
        self.assert_current(NEXT)
        self.assertTrue((WEB / f'current/main.{FIRST[:12]}.js').exists())

    def test_invalid_sha_rejected(self):
        self.deploy('../bad;echo bad', success=False)
        self.assertEqual((MOCK / 'calls').read_text(), '')

    def test_missing_environment_rejected(self):
        (ENV / 'app.env').unlink()
        result = subprocess.run(['bash', str(APP / 'bin/deploy-release.sh'), FIRST], env=self.env, capture_output=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((MOCK / 'calls').read_text(), '')

    def test_unsafe_archive_does_not_replace_current(self):
        self.deploy(FIRST)
        self.artifacts(NEXT, unsafe=True)
        self.deploy(NEXT, success=False)
        self.assert_current(FIRST)
        self.assertFalse((APP / 'escape').exists())

    def test_download_failure_does_not_replace_current(self):
        self.deploy(FIRST)
        (MOCK / NEXT / 'backend.jar').unlink()
        self.deploy(NEXT, success=False)
        self.assert_current(FIRST)

    def test_restart_health_and_web_failures_restore_both_services(self):
        self.deploy(FIRST)
        (MOCK / 'fail-sha').write_text(NEXT)
        for mode in ('restart', 'health', 'web'):
            with self.subTest(mode=mode):
                (MOCK / 'mode').write_text(mode)
                result = self.deploy(NEXT, success=False)
                self.assertIn('이전 릴리스 복구 완료', result.stderr)
                self.assert_current(FIRST)

    def test_first_deploy_failure_stops_service(self):
        (MOCK / 'fail-sha').write_text(FIRST)
        (MOCK / 'mode').write_text('health')
        self.deploy(FIRST, success=False)
        self.assertFalse((APP / 'current').exists())
        self.assertIn('systemctl stop jachwi-sunbae', (MOCK / 'calls').read_text())

    def test_nonempty_current_is_preserved(self):
        (APP / 'current/keep').write_text('keep')
        self.deploy(FIRST, success=False)
        self.assertEqual((APP / 'current/keep').read_text(), 'keep')

    def test_lock_rejects_overlapping_deploy(self):
        import fcntl
        with open('/run/lock/jachwi-sunbae-deploy.lock', 'w') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            self.deploy(FIRST, success=False)
        self.assertEqual((MOCK / 'calls').read_text(), '')


if __name__ == '__main__':
    subprocess.run(['useradd', '--system', '--user-group', 'jachwi'], check=True)
    shutil.copy('/repo/deploy/nginx/jachwi-sunbae.conf', '/etc/nginx/conf.d/jachwi-sunbae.conf')
    subprocess.run(['nginx', '-t'], check=True)
    unittest.main(verbosity=2)
