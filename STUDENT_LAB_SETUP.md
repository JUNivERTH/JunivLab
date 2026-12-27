# JunivLab 학생 작품 전시관 · 설치 및 운영 가이드

기존 JunivLab (GitHub Pages)의 기존 시뮬레이션과 디자인을 유지한 확장입니다.
**운영 사이트에 병합하기 전에 아래 절차를 완료하고 실제 연결 테스트를 하십시오.**
현재 config.js의 설정값은 비어 있고, DB 초기값에서는 신규 업로드를 차단합니다.

## 1. Supabase 프로젝트 만들기 (교사가 할 첫 단계)

1. https://supabase.com/dashboard 에서 로그인 후 New project를 선택합니다.
2. 새 프로젝트 이름은 `junivlab-student` 또는 원하는 이름을 입력합니다.
3. 학교의 개인정보 처리 및 외부 서비스 이용 지침을 확인하고 적절한 리전을 선택합니다.
4. 데이터베이스 비밀번호는 충분히 길고 무작위로 만들고 본인만 보관합니다. 무료 플랜부터 시작할 수 있습니다.
5. 프로젝트가 준비되면 **Connect 또는 Settings > API Keys**에서 아래 두 값만 확인합니다.

- Project URL: `https://<project-ref>.supabase.co`
- Publishable key: `sb_publishable_...` (공개용 키. legacy anon public key도 지원)

이 두 값은 `student-lab/js/config.js`에 입력할 값입니다. 프로젝트 URL과 공개용 키만 전달하면 ChatGPT가 개발 브랜치에 설정할 수 있습니다.

**DB 비밀번호, secret key, service_role key, GitHub OAuth Client Secret, 수업 비밀번호 및 작품 비밀번호는 GitHub·채팅에 올리지 않습니다.**

## 2. 데이터베이스 및 스토리지 설치

새 Supabase 프로젝트의 **SQL Editor > New query**를 엽니다.
저장소의 [SQL 설치 파일](supabase/migrations/202612270001_junivlab.sql) 전체를 복사해 실행합니다.
다른 프로젝트(기존 수업 데이터가 있는 프로젝트)에는 실행하지 않는 것이 좋습니다.

SQL은 jl_projects / jl_versions / jl_settings / jl_comments / jl_reactions / jl_views / jl_rate와 전용 RPC를 생성하고 일반 브라우저 역할의 직접 테이블·RPC 접근을 차단합니다. jl-source와 jl-thumbs 비공개 버킷을 생성합니다. 학생은 별도 Supabase 회원 계정을 만들지 않습니다.

확인용 SQL:

```sql
select id, upload_enabled, comments_enabled, upload_hash is not null as password_set
from public.jl_settings;
select id, public, allowed_mime_types
from storage.buckets where id in ('jl-source','jl-thumbs');
select tablename, rowsecurity from pg_tables where schemaname='public' and left(tablename,3)='jl_';
```

첫 행에서 upload_enabled=false, 공개 버킷 두 개 모두 public=false, 모든 jl_ 테이블 rowsecurity=true여야 합니다.
신규 업로드는 관리자가 공통 비밀번호를 지정한 뒤 열 수 있습니다.
Storage Settings의 최대 파일 크기는 요금제와 요구량에 맞게 설정합니다. 학생 화면은 10MB 이하를 권장하며, 별도 인위적 상한은 설정하지 않습니다. 무료 플랜의 플랫폼 상한은 파일당 50MB, 총 저장 용량은 플랜 한도를 따릅니다.

## 3. 서버 코드 배포 (둘 중 하나)

### A. 대시보드에서 배포 (CLI 없이)

1. Edge Functions > Deploy a new function > Via Editor를 선택합니다.
2. 함수명을 **junivlab-api**로 지정합니다.
3. [Edge Function 코드](supabase/functions/junivlab-api/index.ts)를 기존 index.ts에 전체 붙여넣고 Deploy 합니다.
4. 해당 함수의 세부 설정에서 JWT verification(legacy JWT verify)을 끕니다. 이 함수는 공개 작품 열람/학생 무로그인 등록을 처리하므로 게이트웨이에서 JWT를 강제할 수 없습니다. **대신 함수 내부에서 부여된 권한(공통 비밀번호, 작품별 비밀번호, GitHub 검증 토큰, 관리자 고유 ID)에 따라 모든 쓰기 및 관리자 작업을 검사하고 비공개 DB는 RLS로 차단합니다. 다른 함수의 검증 옵션은 변경하지 마십시오.**
5. Edge Functions > Secrets(함수 환경 변수)에서 아래 일반 설정을 확인합니다. 기본값과 동일하면 생략할 수 있습니다.

| 환경 변수 | 값 |
|---|---|
| JL_SITE_ORIGIN | https://juniverth.github.io |
| JL_GITHUB_OWNER_ID | 222746730 (JUNivERTH의 확인된 GitHub 계정 ID) |
| JL_RATE_SECRET | 충분히 긴 무작위 문자열; 설정 권장. 생략하면 서버 전용 키 사용 |
| JL_THUMB_WORKER_SECRET | 선택: 자동 캡처 워커 전용 무작위 문자열 (32바이트 이상 권장) |

Supabase의 기본 서버 전용 환경 변수 SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY가 제공됩니다. 누락 시 Supabase에서 제공하는 secret key 설정과 연결 상태를 확인합니다. 그 값은 프론트 설정 파일에 절대 입력하지 않습니다.

### B. CLI 사용

개발 브랜치의 저장소를 로컬에 다운로드하고 해당 폴더에서 터미널 실행:

```sh
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase functions deploy junivlab-api --no-verify-jwt
```

위 SQL은 대시보드에서 이미 실행했다면 별도로 db push 하지 않습니다. 비밀 값은 대시보드에서 입력하는 것을 권장합니다.
환경 변수의 비밀 값은 셸 기록에 남을 수 있으므로 공개된 명령 인자·파일·커밋에 넣지 않습니다.

## 4. 교사 GitHub 전용 로그인 설정

GitHub https://github.com/settings/developers > OAuth Apps > New OAuth App에서:

| GitHub 입력 항목 | 값 |
|---|---|
| Application name | JunivLab Admin |
| Homepage URL | https://juniverth.github.io/JunivLab/ |
| Authorization callback URL | Supabase의 Authentication > Sign In / Providers > GitHub에 표시되는 callback URL (https://<project-ref>.supabase.co/auth/v1/callback 형태) |

앱 등록 후 Client ID와 Client Secret을 Supabase 대시보드 **Authentication > Sign In / Providers > GitHub**에 직접 입력하고 Enable 합니다. Client Secret을 공개하지 마십시오.
Authentication > URL Configuration에서 Site URL을 `https://juniverth.github.io/JunivLab/`로 설정하고 Redirect URLs에 정확히 아래 주소를 추가합니다.

```text
https://juniverth.github.io/JunivLab/student-lab/admin.html
```

로그인 요청에는 PKCE를 사용하고 서버는 Supabase가 검증한 GitHub provider identity의 고유 ID(222746730)만 허용합니다. 로그인 이름/이메일 문자열 및 브라우저 변수는 신뢰하지 않습니다. 학생은 GitHub 계정이 필요하지 않습니다. GitHub 2단계 인증 활성화를 권장합니다.

## 5. 프론트 설정과 배포

[config.js](student-lab/js/config.js)에서 Project URL과 publishable key만 설정합니다.
개발 브랜치의 통합 테스트를 거치기 전에는 main에 병합하지 않습니다.
테스트 완료 후 Pull request를 병합하면 기존 GitHub Pages 배포 방식(main root)으로 사이트에 학생 전시관 영역이 추가됩니다.

- 학생 작품 전시관: https://juniverth.github.io/JunivLab/student-lab/
- 업로드: https://juniverth.github.io/JunivLab/student-lab/upload.html
- 관리자: https://juniverth.github.io/JunivLab/student-lab/admin.html

## 6. 첫 수업 전 실사용 점검

2026-12-27 UI 개선: 신규 제작자별 학급 내 번호(1~99)가 필수입니다. 번호는 기존 JSONB 정보에 저장되므로 SQL 재실행이 필요하지 않습니다. 기존에 번호가 없는 작품은 관리자 편집·승인 및 다운로드를 계속 지원합니다. 번호가 공개 목록·상세 정보 또는 개인정보 축소 내보내기에 포함되지 않도록 합니다.

**Edge Function 코드 재배포 필수:** 최신 main의 `supabase/functions/junivlab-api/index.ts`를 대시보드의 기존 함수 Code에 반영하십시오. 기존 환경 변수·JWT 옵션은 유지합니다. POST `{"action":"health"}` 응답에 `"member_number": true`가 표시되어야 신규 등록/수정이 가능하며, 이전 버전의 서버에 번호가 누락되는 제출을 차단합니다.


개인정보가 아닌 테스트용 가명 학년·반·이름으로 다음을 확인하십시오.

- [ ] 본인 GitHub OAuth 로그인 성공, 다른 GitHub 계정 및 일반 방문자 관리자 접근 거부
- [ ] 공통 비밀번호 설정 후 업로드 켜기 / 잘못된 비밀번호 차단
- [ ] 개인·팀 제작 등록, 필수 카테고리 검증, 선택 서술 항목을 비워도 제출 가능
- [ ] 6MB 미만과 초과 HTML, 10MB 이상 파일 테스트(요금제 한도 이내)
- [ ] 승인 전 전시관 및 공개 파일 API에서 확인 불가
- [ ] 관리자 미리보기, 승인 후 공개 접근, 이름 0 마스킹 및 학생 메타데이터 미노출
- [ ] 시뮬레이션 안의 JavaScript가 부모 페이지 및 로그인 세션에 접근하지 못함
- [ ] 댓글·반응·체험수 누적, 같은 브라우저 반응 중복 방지
- [ ] 작품별 수정 비밀번호 인증, 새 버전 제출, 기존 공개 버전 유지 및 재승인
- [ ] 추천 순서, 설명 수정, 게시 중단, 댓글 삭제, 작품 삭제
- [ ] 원본 HTML·작품 설명·팀원·댓글·반응·수정 이력 ZIP, 현황 CSV, 개인정보 줄인 내보내기
- [ ] 휴대폰에서 등록/체험/피드백 화면 확인

검증이 모두 끝나면 관리자에서 수업용 공통 비밀번호를 설정해 업로드 기능을 켭니다.
수업 종료 후 신규 작품 등록을 끄고, 필요할 경우 댓글/반응 등록도 끕니다(공개 체험과 기존 댓글 조회 유지). 제출 결과 화면에 표시된 **수정 링크와 작품별 비밀번호**는 학생에게 보관하도록 안내합니다.

## 7. 자동 썸네일

학생 파일이 제출되면 캡처 작업 대기열이 만들어집니다. 별도 워커가 동작 중일 때 실제 자동 캡처됩니다. Supabase Edge Functions나 GitHub Pages 자체는 Chromium 실행 환경이 아닙니다. 워커를 설치하지 않은 경우 카드에는 기본 표시가 나오고 학생 또는 관리자가 PNG/JPG/WebP 대표 이미지를 직접 첨부할 수 있습니다.

[자동 캡처 워커 안내](thumbnail-worker/README.md). 학생이 작성한 실행 코드의 처리이므로 안전 기준을 완화하지 마십시오. 선생님의 PC 또는 공개 GitHub Actions에서 관리자 권한으로 임의 HTML을 직접 실행하지 않습니다.

## 8. 활동기록·다운로드와 운영 수칙

- 관리자 목록: 학년도/학년/반/제목/이름/승인 상태 필터, 팀원별 현황 CSV.
- 작품별/선택/현재 필터 ZIP: 작품정보.md, 제작자정보.csv, 댓글피드백.csv, 반응통계.csv, 제작및수정이력.md, AI분석용_통합자료.md, HTML 원본·이전 버전 및 이미지.
- 기본 다운로드에는 학교 내부 확인용 정보와 원본 HTML이 포함됩니다. AI용 자료는 개인정보를 줄이는 옵션을 사용하고, HTML·이미지 및 공개 자유 서술문에 남을 수 있는 개인정보를 반드시 수동 검토합니다.
- 공개 HTML은 기술적으로 방문자가 복사할 수 있습니다. 학교 정책 및 학생의 공개 동의를 확인하고 파일에 개인정보·API 키를 넣지 않도록 지도합니다.
- 댓글은 익명/닉네임 방식이라 절대 신원이나 1인 1반응을 완벽히 검증할 수 없습니다. 요청 제한 및 브라우저별 반응 중복 제한, 관리자 삭제, 등록 중단을 제공합니다. 대규모 공개 운영 시 CAPTCHA 등 별도의 악용 방지 수단 도입 권장.
- 공개 실행은 sandbox iframe/CSP로 부모 페이지 접근, 폼 제출, 팝업, 외부 리소스 로딩을 제한합니다. 자체 iframe 내 페이지 이동이나 CPU 과사용 등 HTML의 모든 행동을 완전 차단할 수는 없으므로 승인 전에 검토해야 합니다. 외부 CDN 라이브러리·API를 의존하는 작품은 단일 HTML로 내장/변환이 필요합니다.
- 업로드 중단 시 6MB 초과는 페이지가 유지되는 동안 TUS 진행 상태에 이어서 시도할 수 있습니다. 새로고침하면 새 업로드가 필요할 수 있습니다. 미완료 파일은 관리자 운영 설정에서 24시간 이상 지난 미완료/삭제 잔여 파일을 정리할 수 있습니다.
- 이전 버전과 댓글, 썸네일은 저장 용량을 사용합니다. 주기적으로 데이터를 백업하고 필요한 보존 기간을 학교 운영 방침에 맞춰 적용하십시오. 대용량 ZIP은 브라우저 메모리 때문에 여러 작품/반별로 나눠 받는 것을 권장합니다.
- 체험 수는 동일 브라우저의 동일 작품에 대한 한국 시간 날짜별 1회로 계산합니다. 순위나 생활기록부의 정량 평가를 위한 절대적인 기준으로 사용하지 않습니다.

## 9. 검증 범위

개발 환경에서 JS 구문 검사, 서버 TypeScript 변환 검사, 모의 Supabase API(관리자 권한, 개인정보 마스킹, 비공개 파일 접근 차단, 요청 검증), ZIP 파일 구조·한글 파일명·CSV 수식 주입 방지 검증을 실행했습니다.

```sh
node tests/unit.cjs
```

Playwright 브라우저 테스트 코드도 제공하지만 실제 브라우저 실행 파일/라이브 Supabase 프로젝트가 연결되어 있지 않은 환경에서 전체 화면·연동 테스트를 완료하지 못했습니다. 실제 배포 전 위 체크리스트를 통과해야 합니다. 브라우저 테스트를 실행하려면 Node.js, Playwright 및 Chromium 설치 후:

```sh
npm install --no-save playwright
npx playwright install chromium
node tests/smoke.cjs
```

이는 테스트 응답을 사용하며 실제 DB를 변경하지 않습니다. 실제 SQL 적용, OAuth, Storage signed URL/TUS, 자동 캡처 워커는 실제 프로젝트 환경에서 별도로 테스트해야 합니다.

## 공식 참고

- Supabase Edge Function deployment: https://supabase.com/docs/guides/functions/deploy
- Supabase GitHub OAuth: https://supabase.com/docs/guides/auth/social-sign-in/auth-github
- Supabase Storage signed upload: https://supabase.com/docs/guides/storage/uploads/standard-uploads
- Supabase TUS uploads: https://supabase.com/docs/guides/storage/uploads/resumable-uploads
- Playwright browser isolation: https://playwright.dev/docs/docker


### 2026-12-27 전시관 개선
- 공개 목록은 탭 세션에 60초, 최근 공개 HTML은 90초 동안 750KB 이하인 경우 1개만 임시 캐시합니다. 새로 진입할 때 공개 버전을 서버에서 확인합니다. 관리자 응답과 비밀번호는 캐시하지 않습니다.
- 수정은 기존 작품 ID와 비밀번호로 새 버전을 제출하며 기존 공개 버전/피드백은 재승인까지 유지됩니다.
- 승인 시 관리자 브라우저의 격리된 미리보기에서 canvas/SVG를 PNG로 캡처합니다. 캡처 불가능한 DOM 작품은 분야·모드 기반 표지를 생성합니다. 완전한 화면 스크린샷은 별도 격리 워커가 필요합니다. 기존 수동 이미지가 우선합니다.
- 기존 에너지 데이터는 읽기/저장 시 일과 에너지로 변환합니다. 빛과 방사선, 수학을 추가했습니다.


### 2026-12-28 운영 개선
- 공개 작품 제목은 원문 그대로 표시하고 제작자의 이름만 별도로 마스킹합니다. 제목·HTML·이미지·자유 서술문에 개인정보를 넣지 않도록 등록 및 승인 시 확인합니다. 자유 서술의 등록된 제작자 이름 치환은 유지합니다.
- 공개 체험의 초기 상세·댓글·내 반응 조회를 결합하고, 이후 피드백 갱신도 단일 API 요청으로 처리합니다. 읽기 요청은 25초, 쓰기 요청은 60초 후 안내하며 자동 재시도하지 않습니다.
- 전시관 추천 중복 제거·필터 초기화·검색 개선, 체험 종료, 댓글 글자 수, 로컬 HTML 미리보기·이탈 경고, 승인 대기 우선 정렬 및 기존 공개본 표시를 적용했습니다.
- SQL 변경 없음. 기존 보안·저장소 설정 및 데이터 유지.

### 추천·최상단 고정 (2026-12-28)
- 관리자 목록의 별표 추천 / 핀 고정 버튼에서 바로 변경합니다. 두 상태는 독립적이며, 해제할 때 다른 상태는 유지됩니다.
- 기존 추천 순번은 추천 등록 상태로 보존하고, 배치 점수는 체험 × 1 + 댓글 × 3 + 전체 반응 × 2로 계산합니다. 동점은 댓글, 반응, 체험, 공개일, ID 순입니다.
- 고정은 최신 고정 시각순으로 먼저 표시하며, 고정된 추천 작품은 추천 영역에 중복 표시하지 않습니다. 검색·분류 조건은 모든 영역에 적용합니다. 정렬 선택은 그 외 작품에 적용합니다.
- 기존 DB에 `supabase/migrations/202612280001_junivlab_pins.sql`을 먼저 한 번 적용한 뒤 Edge Function을 배포합니다. 기존 추천 및 학생 데이터를 변경하지 않는 추가 열입니다.
