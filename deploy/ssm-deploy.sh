#!/usr/bin/env bash
# GitHub runner에서 실행한다. EC2의 다운로드는 인스턴스 역할을 사용한다.
set -euo pipefail
[[ $# -eq 1 && $1 =~ ^[0-9a-f]{40}$ ]] || { echo '40자리 commit SHA가 필요하다.' >&2; exit 1; }
: "${EC2_INSTANCE_ID:?EC2_INSTANCE_ID가 필요하다.}"
: "${AWS_REGION:?AWS_REGION이 필요하다.}"
export AWS_PAGER=''
PARAMETERS=$(jq -cn --arg command "sudo /opt/jachwi-sunbae/bin/deploy-release.sh $1" \
    '{commands:[$command],executionTimeout:["1500"]}')
COMMAND_ID=$(aws ssm send-command --region "$AWS_REGION" --instance-ids "$EC2_INSTANCE_ID" \
    --document-name AWS-RunShellScript --timeout-seconds 120 \
    --parameters "$PARAMETERS" --comment "jachwi-sunbae release $1" --query 'Command.CommandId' --output text)
echo "SSM command: ${COMMAND_ID}"
# 기본 AWS waiter(약 100초)는 다운로드·기동·롤백 시간을 기다리기에 짧다.
# 전송 지연 120초 + 실행 1500초보다 길게 기다린다. 결과 조회 오류도 성공으로 보지 않는다.
DEADLINE=$((SECONDS + 1800))
ERROR_FILE=$(mktemp)
trap 'rm -f "$ERROR_FILE"' EXIT
while (( SECONDS < DEADLINE )); do
    if RESULT=$(aws ssm get-command-invocation --region "$AWS_REGION" --command-id "$COMMAND_ID" \
        --instance-id "$EC2_INSTANCE_ID" --output json 2>"$ERROR_FILE"); then
        STATUS=$(jq -er '.Status' <<< "$RESULT")
        case "$STATUS" in
            Success)
                jq -r '.StandardOutputContent, .StandardErrorContent' <<< "$RESULT"
                exit 0 ;;
            Pending|InProgress|Delayed|Cancelling) ;;
            *)
                jq -r '.Status, .StandardOutputContent, .StandardErrorContent' <<< "$RESULT" >&2
                exit 1 ;;
        esac
    elif ! grep -q InvocationDoesNotExist "$ERROR_FILE"; then
        cat "$ERROR_FILE" >&2
        exit 1
    fi
    sleep 10
done
echo "SSM 결과 대기 시간 초과. 명령 ${COMMAND_ID} 상태를 확인해야 한다." >&2
exit 1
