# 자동 썸네일 워커 (선택 설치)

학생/교사 첨부 썸네일은 워커 없이도 작동합니다. **자동 캡처를 사용하려면** 별도 격리 실행 환경이 필요합니다. 전용 Linux VM에 Docker 설치 후 다음 절차를 따릅니다. 학교 정책 및 운영 비용을 확인하고, 개인용 컴퓨터에서 미검토 학생 HTML을 실행하지 마십시오.

1. Supabase Edge Function Secrets에 JL_THUMB_WORKER_SECRET을 길고 무작위 값으로 설정합니다.
2. 전용 VM에서 thumbnail-worker 폴더를 준비하고 렌더링 전용 컨테이너를 빌드합니다.

```sh
docker build -t junivlab-renderer .
```

3. VM에서 환경 변수를 비공개로 설정합니다. 셸 기록에 비밀 값을 직접 입력하지 않게 주의하세요.

```sh
export JL_PROJECT_URL=https://<project-ref>.supabase.co
export JL_PUBLISHABLE_KEY=<publishable-key>
read -rs JL_THUMB_WORKER_SECRET
export JL_THUMB_WORKER_SECRET
python3 worker.py --once
```

가상의 안전한 작품으로 먼저 테스트하십시오. Chromium 자체 sandbox가 작동하는지 검증합니다.
성공 후 `python3 worker.py`로 실행하면 제출 대기열을 자동 확인합니다.
작업당 브라우저가 별도 Docker 컨테이너에서 실행되고 종료됩니다. 작업 제한 시간, 메모리, 네트워크 차단, 읽기 전용 루트, 권한 최소화, 제한된 입출력 폴더를 사용합니다. 인증 비밀은 컨테이너 환경에 전달되지 않습니다.

## Chromium sandbox 관련

일부 Docker 호스트에서는 기본 seccomp 또는 보안 정책에 의해 Chromium의 user namespace 기반 sandbox가 작동하지 않아 캡처가 실패할 수 있습니다. Chromium의 sandbox를 유지할 수 있는 전용 VM과 감사된 seccomp 프로필을 사용하십시오. `JL_RENDER_SECCOMP`에 해당 프로필의 로컬 경로를 지정할 수 있습니다. **--no-sandbox, --privileged, host network, Docker 소켓 컨테이너 마운트 등의 방법으로 우회하지 마십시오.** 세 번 실패하면 수동 썸네일 붙이기 또는 관리자 재요청을 사용할 수 있습니다.

자동 캡처는 학생 작품의 초기 화면을 한 번 촬영합니다. 시작 버튼이 필요한 작품은 수동 대표 이미지로 대체할 수 있습니다. 캡처 워커의 자체 자원 제한은 업로드 제한과 별개입니다.

## GitHub Actions 방식 (전용 VM 대신 선택 가능한 추가 구성)

별도의 **비공개** 저장소에 이 폴더만 복사하여 워커를 실행할 수 있습니다. 예제 `private-workflow.yml.example`을 그 저장소의 `.github/workflows/thumbnail.yml`로 복사합니다. 공개 JunivLab 저장소에 워크플로를 자동 활성화하지 않습니다. 해당 저장소의 Actions secrets/variables를 설정하고, 안전한 테스트 HTML로 실행하여 Chromium sandbox가 정상 작동할 때만 사용하십시오. 캡처 작업을 처리할 때 외부 네트워크 없이 제한된 컨테이너를 사용하도록 구성되어 있습니다.

예제는 비용과 실행량을 제어하기 위해 수동 실행으로 시작하며, 실제 검증 후 필요한 시간만 cron을 활성화해 자동화할 수 있습니다. GitHub Actions가 항상 실행되는 것은 아니며 스케줄 지연, 실행 시간 한도가 있습니다.
