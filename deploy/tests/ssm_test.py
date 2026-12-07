"""AWS CLI만 모의 처리해 SSM 최종 상태와 전송 명령을 검증한다."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


class SsmTest(unittest.TestCase):
    def run_status(self, status, success):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'aws').write_text('''#!/usr/bin/python3
import json, os, pathlib, sys
root = pathlib.Path(os.environ['MOCK_SSM'])
args = sys.argv[1:]
if args[1] == 'send-command':
    (root / 'parameters').write_text(args[args.index('--parameters') + 1])
    print('mock-command')
else:
    count = int((root / 'count').read_text()) if (root / 'count').exists() else 0
    (root / 'count').write_text(str(count + 1))
    status = os.environ['MOCK_STATUS']
    if status == 'AccessDenied':
        print('AccessDeniedException', file=sys.stderr)
        sys.exit(1)
    if count == 0:
        print('InvocationDoesNotExist', file=sys.stderr)
        sys.exit(1)
    print(json.dumps({'Status': 'InProgress' if count == 1 else status,
        'StandardOutputContent': 'remote-output', 'StandardErrorContent': ''}))
''')
            (root / 'sleep').write_text('#!/usr/bin/env bash\nexit 0\n')
            for name in ('aws', 'sleep'):
                (root / name).chmod(0o755)
            env = dict(os.environ, PATH=directory + ':' + os.environ['PATH'], MOCK_SSM=directory,
                       MOCK_STATUS=status, EC2_INSTANCE_ID='i-test', AWS_REGION='ap-northeast-2')
            result = subprocess.run(['bash', '/repo/deploy/ssm-deploy.sh', '1' * 40], env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode == 0, success, result.stdout + result.stderr)
            self.assertEqual(json.loads((root / 'parameters').read_text()), {
                'commands': ['sudo /opt/jachwi-sunbae/bin/deploy-release.sh ' + '1' * 40],
                'executionTimeout': ['1500'],
            })
            return result

    def test_eventual_consistency_then_success(self):
        self.assertIn('remote-output', self.run_status('Success', True).stdout)

    def test_failed_timedout_and_cancelled_are_failures(self):
        for status in ('Failed', 'TimedOut', 'Cancelled'):
            with self.subTest(status=status):
                self.run_status(status, False)

    def test_access_denied_does_not_wait_forever(self):
        self.assertIn('AccessDenied', self.run_status('AccessDenied', False).stderr)


if __name__ == '__main__':
    unittest.main(verbosity=2)
