# ELMU 모의고사 관리 (Mock Exam Manager)

학생 명부 → 회차별 응시자 → 좌석 배치 → 청음·피아노 시간표 → PDF 출력까지 하는 학원용 웹앱입니다.

## 시작하기

### 1. 열기

- **바로 열기:** `index.html` 파일을 내려받아 크롬·엣지·사파리에서 엽니다. (설치 필요 없음, 인터넷 필요)
- **웹 주소 만들기 (권장):** GitHub 저장소의 `Settings → Pages → Build and deployment` 에서
  Source `Deploy from a branch`, Branch `main` / `(root)` 를 고르고 저장합니다.
  잠시 뒤 `https://jeonjiho2026.github.io/Elmu/` 로 접속할 수 있습니다.

### 2. 처음 로그인

1. 첫 화면에서 **처음 사용**을 누릅니다.
2. 이메일, 비밀번호(8자 이상), **접속 코드**를 입력하면 바로 계정이 만들어집니다.
3. 다음부터는 이메일과 비밀번호로 로그인합니다. 같은 기기에서는 로그인이 유지됩니다.

접속 코드는 선생님에게만 알려 주세요. `설정 → 접속 코드`에서 바꿀 수 있습니다.
연습만 해 보려면 **가상 데이터로 둘러보기**를 누르세요.

## 사용 순서

| 단계 | 할 일 |
|---|---|
| 새 모의고사 | 날짜를 정하고, 지난 회차에서 명단·시간표·자리를 골라 불러옵니다 |
| 응시자 | 이름 입력 후 Enter, 명부에서 고르기, 여러 명 붙여넣기. 청음 그룹(복수)·피아노 대학·학년·성별 지정 |
| 자리 배치 | 자동 배치(모아/섞어/무작위, 띄어 앉기, 남녀 짝 피하기) 후 끌어서 조정, 고정 |
| 청음·피아노 | 시간 입력, 대학별 피아노 조 자동 편성, 겹치는 시간 경고 |
| 출력 | PDF 저장, 인쇄, 카카오톡용 명단 복사, 학생별 일정표 |

편의 기능: 자동 저장, 실행 취소(Ctrl+Z), 학년 일괄 올리기, 백업 파일 저장·가져오기.

## 개인정보

- 학생 정보는 코드나 이 저장소에 없고 Supabase 데이터베이스에만 있습니다.
- 데이터베이스는 접속 코드로 등록된 직원 계정만 읽고 쓸 수 있습니다(RLS).
- `src/lib/config.js` 의 키는 공개용(publishable) 키입니다.
- **학생 이름이 들어간 사진·백업 파일·PDF 를 이 저장소에 올리지 마세요.** 저장소가 공개 상태입니다.
- 선택: Supabase 대시보드 `Authentication → Sign In / Providers` 에서 공개 가입(Allow new users to sign up)을 꺼도
  접속 코드 가입은 계속 동작합니다.

## 개발

```bash
npm install
npm test          # 좌석 배치, 불러오기, 시간 겹침, 인쇄, 자동 저장 로직
npm run build     # src/ → index.html (한 파일)
```

`src/` 를 고친 뒤에는 `npm run build` 로 `index.html` 을 다시 만들어 함께 커밋합니다.

| 위치 | 내용 |
|---|---|
| `src/lib/` | 데이터 모델, 좌석 배치, 인쇄 레이아웃, PDF, 저장소 |
| `src/ui/` | 화면 |
| `supabase/migrations/` | 데이터베이스 구조와 접근 권한 |
| `supabase/functions/signup/` | 접속 코드 가입 함수 (`verify_jwt = false`) |

새 Supabase 프로젝트로 옮길 때는 마이그레이션 두 개를 차례로 실행하고 `signup` 함수를 배포한 뒤,
접속 코드를 직접 넣습니다.

```sql
insert into public.access_codes (id, code_hash)
values (1, extensions.crypt('<새 접속 코드>', extensions.gen_salt('bf', 10)));
```

글꼴: [Pretendard](https://github.com/orioncactus/pretendard) (SIL OFL 1.1)
