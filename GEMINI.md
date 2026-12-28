# Antigravity (Gemini) 작업 인수인계 & 전역 규칙

이 파일은 어느 PC에서든 Antigravity로 `lotteon-smartstore-v36` 폴더를 열었을 때 자동으로 로드되는 프로젝트 규칙 및 인수인계 문서입니다.

## 1. 언어 및 작업 진행 규칙
- **PC 단독 메인 최우선 원칙 (절대 규칙)**: 이 상품등록기는 **PC 작업이 무조건 메인**이며, 모바일 원격·Tailscale·AI 리스너 등은 철저히 **보조 수단**이다. 모바일·외부 네트워크·리스너가 전혀 연결되어 있지 않아도 PC 단독으로 수집·SEO·배경 늘리기·전용 크롬 열기·자동 로그인·원스톱 상품등록·Google Drive 배포 등 **모든 핵심 작업이 100% 독립적으로 완벽히 동작**해야 하며, 모바일 기능 때문에 PC 화면이나 PC 속도가 조금이라도 불편해지면 안 된다.
- **ON Studio 완전 분리 원칙 (절대 규칙)**: 이 프로젝트(`lotteon-smartstore-v36`, 포트 `58080`)는 **ON Studio(`shorts-studio`, 포트 `3456`)와 폴더·저장소·포트·대기열·리스너·채팅·배포를 100% 분리**해 운영한다. 상품등록기 대화·파일·리스너·알림을 ON Studio 쪽에 절대 섞거나 미러링하지 않는다.
- 모든 답변, 설명, 작업 계획(Plan), 진행 상태 표시(`update_focus`, `toolSummary`, `update_steps`), 요약 문서(Artifact)는 기본적으로 **한국어**로 작성한다.
- 코드, 파일 경로, 터미널 명령어, 라이브러리명 등 고유 식별자는 원문을 유지한다.
- **중요(실행 전 확인)**: 사용자가 아이디어나 원하는 기능을 이야기했을 때 **바로 코드 작성이나 제작을 실행하지 않는다.** 먼저 구성·선택지·계획을 간단히 설명하고, 사용자가 명시적으로 실행을 승인한 뒤에만 제작/구현을 시작한다.

## 2. 프로젝트 개요 및 필수 참조 문서
- 저장소: `https://github.com/seungchullee84/lotteon-smartstore-v36` (`main` 브랜치)
- 용도: 지오다노 롯데ON · 네이버 스마트스토어 상품등록기 (`server.mjs`, Node.js 로컬 웹앱)
- 기존에 Codex에서 구축한 프로젝트이며, 아래 문서의 도메인 규칙을 깨뜨리지 않고 이어서 개선한다:
  - `AGENTS.md`: 전체 자동화·검증·운영 규칙
  - `PROJECT.md`: 확정 운영 설정, 사진·상세페이지, 네이버 API 상품명(27~39자), 태그 10개 검증 기준
  - `SMARTSTORE-DETAIL.md`: 스마트스토어 상세페이지(860px PNG) 제작 규칙

## 3. 자동화 연동 구조 (다른 PC에서도 동일하게 유지)
- **GitHub 자동 반영 (`github-sync.mjs`)**: 등록기 실행 중 소스(`*.mjs`, `public/*`, `*.md` 등) 및 AI 수정 채팅 내역(`data/register-assistant-chat.json`)을 수정하면 2~4초 후 `main` 브랜치에 자동 커밋·푸시된다. `data/`의 API 키·로그인 세션·프로필·리스너 대기열은 자동 제외되며, Google Drive 배포용 `최신업데이트.zip`에서는 개인 채팅 내역(`data/register-assistant-chat.json`)을 제외한다. 리스너 수정 작업 중 `data/sync-pause.lock`이 존재하면 자동 반영이 안전하게 일시정지된다.
- **Google Drive 단일 자동배포 (`mybox-deploy.mjs`)**: 기존 네이버 MYBOX 브라우저 매크로를 제거하고 **Google Drive 로컬 동기화 폴더(`G:\내 드라이브\지오다노_상품등록기`)**로 일원화했다. GitHub 반영 후 테스트 통과 → `최신업데이트.zip`(포터블 호환) + `최신버전_안내.json`을 원자적 교체 저장하면 Google Drive 앱이 자동 클라우드 동기화한다. (헤더의 **지금 배포** 버튼으로 수동 즉시 배포 가능)
- **모바일 원격 접속 & PC 브라우저 원격 조작 (`network-access.mjs`, `remote-browser.mjs`)**: 고정 포트 **`58080`** + `0.0.0.0` 바인딩으로 로컬·Wi-Fi·Tailscale(`100.x.y.z`)에서 비밀번호 키 없이 바로 접속 가능. PC에서는 **`🖥️ 전용 크롬 열기`**로 진짜 크롬 창을 바로 띄우고, 모바일에서는 풀스크린 원격 화면으로 터치 클릭·입력·로그인을 보조 처리한다.
- **독립 0.04초 AI 수정 리스너 (`watch-register-queue.mjs`, `assistant-queue.mjs`, A안 계획 확인 후 수정)**:
  - 상품등록기 우측 하단 **🤖 AI 수정 요청** 채팅창에서 PC/모바일 어디서든 수정 요청 전송 (현재 채널·품번·최근 오류 자동 첨부).
  - Antigravity 전용 리스너 방에서 `node watch-register-queue.mjs` 실행 시 `data/register-assistant-queue.json` 변경을 0.04초 만에 감지.
  - **A안 2단계 승인 규칙**: `phase === 'plan'` 요청은 먼저 수정 계획을 `node reply-register-chat.mjs --job <id> --kind plan --text "..."`로 보내고, 사용자가 채팅창의 **[✅ 이 계획대로 수정 진행]**을 눌러 `phase === 'execute'`가 들어온 뒤에만 `node update-register-job.mjs --id <id> --pause-sync --log "..."`로 자동배포를 잠시 멈추고 코드 수정·테스트 통과 후 `--resume-sync`로 해제 및 완료 보고한다.
  - **배경 늘리기·합성 리스너 직결 (`type === 'background-composite'`)**: 상품등록기의 `🖼 배경 늘리기·합성 → 합성 진행` 클릭 시 Codex 대신 Antigravity 리스너로 자동 전달된다. 수신 시 즉시 ① `node background-finish.mjs inspect --job <jobId>` → ② `read_file(sourcePath)`로 원본 확인 → ③ 내장 `image-generator`로 원본 비율·인물·의상을 보존한 1:1 배경 확장 생성 → ④ `node background-finish.mjs stage --job <jobId> --image "<생성경로>"` → ⑤ `read_file(previewPath)`로 경계·원본 육안 검수(필요 시 1회 보정) → ⑥ `node background-finish.mjs apply --job <jobId> --reviewed --attempt <회차>`로 대표이미지 자동 적용 후 리스너를 즉시 재연결한다.
- **25분 신상품 자동 감시 (`homepage-new-list.mjs`, `new-product-research.mjs`)**: 등록기 실행 중 25분 간격으로 공식몰 신상품 목록을 확인하고, 신규 상품 발견 시 백그라운드로 소구점 조사를 진행한다.

## 4. 다른 PC에서 이어서 작업하는 방법 (자동 GitHub 최신화 규칙)
- **자동 실행 규칙**: 사용자가 **"상품등록기 이어서 하자"**, **"상품등록기 이어서하자"**, **"이어서 하자"**, **"이어서하기"**, **"깃허브 이어서하기"**(또는 유사한 재개 표현)를 말하면, 에이전트는 응답 전에 아래 순서를 자동으로 실행한다:
  1. `git status --porcelain`으로 로컬 미커밋 변경사항 여부를 먼저 확인한다.
  2. 작업 트리가 깨끗하면 바로 `git pull --ff-only origin main`을 실행해 GitHub `main` 브랜치의 최신 코드를 받아온다. *(로컬 변경사항이 있거나 충돌 가능성이 있으면 강제로 덮어쓰지 않고 사용자에게 먼저 알린다.)*
  3. 최신화 완료 후 갱신된 `GEMINI.md`와 최근 `git log -n 5 --oneline`을 다시 읽어 최신 인수인계 맥락을 확인한다.
  4. 최신화 결과(받은 커밋/버전)와 이어서 논의할 내용을 한국어로 짧게 안내하고, **사용자 승인 전에는 바로 코드 작성/제작을 시작하지 않는다.**
- 다른 PC 최초 1회 세팅 시, GitHub에 올라가지 않는 로컬 `data/` 설정(네이버 API 키, 브라우저 로그인 설정/프로필, `data/mybox-deploy/settings.json`, 태그 조사자료)만 확인하면 동일 환경으로 동작한다.
- **자동 저장(인수인계) 단축 규칙**: 사용자가 **"대화내역 저장해줘"**, **"지금 내용 저장해줘"**, **"작업 저장해줘"** 등 유사한 표현을 말하면, 에이전트는 API 키·비밀번호·토큰·개인정보 등 민감정보를 제외한 핵심 결정 사항과 다음 할 일을 이 파일(`GEMINI.md`)의 **최근 작업 이력**에 한국어로 요약 기록하고 `main` 브랜치에 커밋·푸시한다.
- 의미 있는 기능 개선이나 논의 정리를 마칠 때마다 아래 **최근 작업 이력**을 갱신해 두면 다음 PC에서 바로 이어서 작업할 수 있다.

## 5. 최근 작업 이력 (인수인계 로그)
- **2026-11-23 (`0.1513.0`)**:
  - 품번 입력칸(`#style`) 글씨 색상을 파란색(`#1d4ed8`)으로 변경 (`public/style.css`, 롯데ON·스마트스토어 공통)
  - `수집 진행 기록` (`#collectionTimeline`) 영역을 `로그인과 상품 수집` 카드(`#collectionCard`) 위쪽으로 이동 (`public/index.html`, `public/style.css`)
  - GitHub 자동 반영 및 네이버 MYBOX `최신업데이트.zip` 자동배포 정상 동작 확인
- **2026-11-23 저녁 (스마트스토어 15~20초 숏츠 시안 검증 & 다음 작업 인수인계)**:
  - 현재 상품 `375908 (CLOUD LIGHT 경량 패딩 자켓)` 기준으로 18초 9:16(1080×1920) 숏츠 시안 2종 제작·비교 완료 (`OneDrive\Desktop\지오다노소구점자료\숏츠시안`에 저장):
    - **1번안 (모션 룩북)**: Playwright + FFmpeg 로컬 렌더링 (추가 비용 0원, 약 30초, 원본 100% 보존)
    - **3번안 (AI 하이브리드)**: Google Flow (`Veo 3.1 - Lite`, 5크레딧/편, 무료 1080p 업스케일, 잔여 약 10,045크레딧)로 8초 실제 움직이는 모델 영상 생성 + 로컬 FFmpeg로 로고·자막·소재·7컬러칩·엔딩 합성해 18초 완성
  - **다음 이어서 논의·구축할 프로젝트 (아직 코드 미착수 — 집 PC에서 방향 최종 확정 후 진행)**:
    - 상품등록기처럼 브라우저로 열어 사진/영상을 드래그 앤 드롭하면 15~20초 숏츠를 제작해 주는 **전용 숏츠 영상제작기 프로그램** 구상 중
    - 사용자가 관심 표시한 기능: ① 사진·영상 드래그 앤 드롭 + 순서 정렬 + 15~20초 자동 제작(모션 룩북 & 기존 영상 업그레이드), ③ BGM 파일 넣기 및 원본 오디오 제거/유지, ④ Google Flow용 9:16 이미지 보정 + 복붙 프롬프트 원클릭 도우미 (선택사항: 품번 입력 시 등록기 `data/` 상품정보·소구점·컬러칩 자동 연동)
- **2026-11-24 새벽 (독립 `지오다노 숏츠등록기` 구축 완료 & 통합 실행 인수인계)**:
  - 독립 웹앱 저장소 구축 및 GitHub 공개 배포 완료: **`https://github.com/seungchullee84/giordano-shorts-studio`** (포트 `4180`, 주소 `http://127.0.0.1:4180/`)
  - 주요 완료 기능: 공식홈 실제 모델 3컷 + 마네킨 정면 2~3컷 + 품번 영상 자동 수집, 소비자가격·소재·소구점·컬러칩 팩트 연동(원본 무손상·거짓 정보 0%), Google Flow 5초 드래그 + `Downloads` 자동 감지 최종 합성, 상의·아우터 15종 + 하의 15종 전문 영상감독 3막 프롬프트, AI 없이 10초 만에 뽑는 로컬 모션 룩북(② 감성 매거진 명조 기본·우측 상단 은은한 `동탄롯데 지오다노` 워터마크·Slide-Up 릴레이 자막·짐벌 6종 무빙·`1+2 매거진` 전 컬러 그리드·4종 전환·3종 내장 쇼룸 BGM 마스터링).
  - **다른 PC에서 "깃허브 파일 열어줘" 요청 시 실행 지침**:
    1. `lotteon-smartstore-v36` (상품등록기 · 포트 `58080`)과 `giordano-shorts-studio` (숏츠등록기 · 포트 `4180`) 두 저장소를 최신 `git pull`하고 바로 실행 가능하도록 준비한다.
    2. 두 프로젝트의 `GEMINI.md`를 함께 읽어 오늘 대화 맥락과 규칙(100% 한국어, 실행 전 계획 확인 후 승인 시 구현, 원본 무손상, 거짓 정보 0%)을 그대로 이어간다.
- **2026-12-07 (모바일 원격 접속·PC 브라우저 원격 로그인·AI 리스너 A안·Google Drive 단일 배포 전환 완료)**:
  - **MYBOX 제거 → Google Drive 단일 배포(`G:\내 드라이브\지오다노_상품등록기`)**: 브라우저 매크로 제거, 테스트 통과 후 `최신업데이트.zip` + `최신버전_안내.json` 원자적 교체 + 헤더 `지금 배포` 버튼 추가.
  - **모바일 고정 포트(`58080`) 원격 접속 + 반응형 UI**: 로컬·Wi-Fi·Tailscale 대역 허용, 복잡한 키·QR 없이 바로 접속, 헤더 모바일 주소 원클릭 복사칩 추가.
  - **PC 전용 크롬 원격 화면 보기 & 직접 조작 (`remote-browser.mjs`, `public/remote-browser.js`)**: 모바일에서 PC 전용 크롬 탭 전환·실시간 화면 확인·터치 클릭·텍스트/비밀번호 입력·롯데ON/스마트스토어 열기 지원.
  - **ON Studio식 0.04초 리스너 연동 (`watch-register-queue.mjs`, `assistant-queue.mjs`, `public/assistant-chat.js`)**: A안(수정 계획 먼저 안내 → [승인] 버튼 클릭 시 수정) + 수정 중 자동동기화/배포 일시정지 락(`data/sync-pause.lock`) + 원클릭 서버 재시작(`POST /api/server-restart`) 구현.
- **2026-12-07 (배경 늘리기 로컬+AI 하이브리드 해결 · 조합 키워드 SEO · ItemScout 411건 DB 검문 · 네이버 검색광고 공식 API 연동 완료)**:
  - **배경 늘리기·합성 완전 해결 (`background-local-extend.mjs`, `server.mjs`, `public/app.js`)**: 고장난 외부 CLI 의존 제거, 스튜디오 배경/PC 단독 실행 시 0.3초 로컬 자동 1500×1500 합성 + 복잡한 야외/실내 배경(리스너 연결 시)은 Antigravity AI 아웃페인팅 분기, 다중 기기 열림 시 타기기 `background-cancel` 서버 차단(`bgRequestOwners` + `sessionStorage`), 화면 `Codex` 표기 전면 제거.
  - **롯데ON 조합 키워드 상품명 & 팩트+ItemScout SEO 엔진 (`lotte-seo.mjs`)**: 상품명 맨 앞 `[성별+품목]` 조합 키워드 배치(예: `여성베스트`, `남성패딩`, `남성바지`), 품목 판정은 `상품명 + 롯데ON 확정 분류`만(공식몰 메뉴 `경량자켓`·상세설명 코디/부정 문구 원천 차단), 소재는 `고시 소재 + 상품명`만 사용, 하이픈(`-`)·허위 다운·동의어 중복 0개, 40자 검색키워드에 ItemScout 411건 검증 DB(`auditItemscoutKeywords`) 교차 검문 및 부분문자열 중복 제거(`packDistinctKeywords`) 적용.
  - **네이버 검색광고 공식 API 연동 (`naver-searchad.mjs`, `server.mjs`, `public/lotte-seo.js`)**: 블랙키위 원천 데이터인 `api.searchad.naver.com/keywordstool` 월간 절대 검색량·연관 조합 키워드 연동(롯데ON 전용, 스마트스토어는 기존 방식 유지) + 4중 화이트리스트 검문(`isSearchAdRelatedStrict`: 품목 앵커 필수·일반 의류 토큰 사전 분해로 타 브랜드 100% 차단·허위 기장/소재/아기/비품목 차단) + 설정 모달 추가(키는 로컬 `data/naver-searchad-settings.json`에만 저장, GitHub 자동 제외).
- **2026-12-07 새벽 (PC 메인 최우선 · 롯데ON 원스톱/재고999 · 도스창 자동닫힘 · 로그인 팝업 제거 · 모바일 풀스크린/1280 가독성 완료)**:
  - **절대 원칙 확정**: ① PC 단독 메인 최우선(모바일·Tailscale·리스너 미연결 시에도 PC 단독 100% 동작), ② ON Studio(`shorts-studio`, 포트 `3456`)와 100% 완전 분리 운영.
  - **PC 실행 쾌적화 (`start.cmd`, `launch.ps1`, `browser-connection.mjs`, `remote-browser.mjs`, `public/remote-browser.js`)**: 바탕화면 바로가기 `상품등록기 GitHub 최신판`을 `start.cmd`로 교체, 실행 후 도스창 자동 닫힘, PC 로컬에서는 우측 하단 `🖥️ 전용 크롬 열기`로 진짜 전용 크롬 창을 바로 최전면 실행(`windowsHide: false`, `--start-maximized`, Win32 최전면 포커스).
  - **롯데ON 원스톱 자동등록 & 팝업 제거 & 재고 999 (`automation.mjs`, `lotte-registration.mjs`, `public/index.html`)**: `입력 시작` 1번으로 로그인 → 공지 팝업 자동 제거(`closeLoginNotices`) → 온라인 상품등록 화면 오픈 → 매장 품번 `241142 지오다노` 자동 선택 → 전체 입력·옵션별 재고 `999`(스마트스토어는 기존 `10` 유지)까지 원스톱 완료.
  - **모바일 보조 원격 화면 완성 (`public/remote-browser.js`, `public/mobile-remote.css`, `remote-browser.mjs`)**: 순수 화면 비율 95% 풀스크린, 잡다한 문구 제거(43px 초슬림 상단 바), 클릭 시 입력칸 자동 감지·직접 수정, `[🔑]` 원클릭 Windows 암호화 자동 로그인 + 휴대폰/크롬 비밀번호 자동완성(`autocomplete`), `[📐]` 1280 고가독성 모드(닫으면 자동 최대화 원복).
  - **다른 PC에서 이어 작업할 때 1회 로컬 확인 항목 (GitHub 제외 민감정보)**:
    1. 네이버 검색광고 API 키 3개 (`검색광고 API 설정` 모달에서 입력 — `data/naver-searchad-settings.json`)
    2. 롯데ON / 스마트스토어 자동 로그인 계정 (`자동 로그인 설정` — Windows 계정별 DPAPI 암호화라 PC마다 1회 저장 필요)
    3. 모바일 외부 접속이 필요하면 해당 PC에서 Tailscale 로그인 및 `tailscale serve --bg --https=8444 http://127.0.0.1:58080` 1회 등록.
- **2026-12-07 오후 (AI 채팅 내역 2대 PC 자동 동기화 · BOM 파싱 수정 · 바탕화면 최신 런처 교체 완료)**:
  - **AI 채팅 내역 GitHub 자동 동기화 (`.gitignore`, `github-sync.mjs`, `mybox-deploy.mjs`)**: `data/register-assistant-chat.json`을 GitHub `main` 자동 반영에 포함해 어느 PC에서 `상품등록기 이어서하자`를 실행해도 코드·인수인계·채팅 내역이 함께 이어지도록 개선 (민감정보 검문 유지, Google Drive 배포용 `최신업데이트.zip`에서는 제외).
  - **UTF-8 BOM 설정 파일 안전 파싱 (`mybox-deploy.mjs`)**: `data/mybox-deploy/settings.json`에 UTF-8 BOM이 있어도 서버가 정상 기동되도록 보완.
  - **스마트스토어 네이버 아이디 자동 로그인 OAuth 팝업 수정 (`smartstore-login.mjs`, `remote-browser.mjs`)**: 커머스→네이버 아이디 로그인 팝업의 실제 URL(`/oauth2.0/authorize?redirect_uri=https://accounts.commerce.naver.com/...`) 인식, 두 번째 로그인 탭 직접 `[🔑]` 실행 지원, 커머스 ID 칸 자동완성 오판 방지, `[🔑]` 수동 재시도(`forceRetry`) 허용.
  - **상품 검색 시 도스창 팝업 완전 제거 (`browser-connection.mjs`, `product.mjs` 등 7개 모듈, `server.mjs`)**: Playwright 기본 `chrome-headless-shell.exe`(콘솔 CUI 앱) 대신 GUI `chrome.exe` 기반 `launchHeadlessChromium()` 헬퍼 적용 및 서버 재시작 `windowsHide: true` 추가. 모바일 하단 탭바 위로 띄우기(`public/mobile-remote.css`).
- **2026-12-07 저녁 (쇼핑 인사이트 SEO 고도화 · 전용 크롬 클릭 먹통 해결 · 템플릿 2 백화점 에디토리얼 전면 개편 · 빠른 사진 컬러 매핑 & 대표사진 강조 완료)**:
  - **NAVER API HUB 쇼핑 인사이트 + 롯데ON/스마트스토어 SEO 고도화 (`naver-shopping.mjs`, `lotte-seo.mjs`, `smartstore-seo.mjs`)**: 실측 14개 소분류 매핑 + 최근 2주 상승률/저경쟁 3단 포트폴리오 + 스마트스토어 3종 추천안(27~39자) & 황금 태그 10개 자동 선별.
  - **전용 크롬 클릭·이동 먹통 해결 (`browser-connection.mjs`, `remote-browser.mjs`, `server.mjs`)**: 작업/창열기 직후 CDP 제어 연결만 해제(`releaseConnection()`)해 브라우저 다이얼로그 자동 취소 방지.
  - **스마트스토어 템플릿 2 대대적 개편 (`smartstore-template-two-*.mjs`, `dongtan-editorial-magazine-20261207-v3`)**: 1안 백화점 에디토리얼 매거진 + 대안 ① 하프-다크 오버랩(상단 타이틀만 딥 차콜, 사진부터 밝은 아이보리) + 에디토리얼 통합 하단(브랜드 필름·스토어 배너·혜택·정품출고·교환반품·매장) + 중복 어구 정리(상단 `동탄롯데백화점 공식 매장` 1회 + 하단 매장 안내 1회). 템플릿 1 무손상 유지, 43/43 테스트 통과.
  - **빠른 사진 컬러 매핑 & 대표사진 강조 (`smartstore-photo-fast-draft.mjs`, `public/smartstore-photo-review.js`, `public/smartstore-photo-review.css`)**: CIELAB 색공간·주름 오탐 복구·연속 촬영 인접 보정(`thumbnail-color-label-v3`, `416972` 11/11 적중) + 빠른 색상 붓(`1~9`, `L`, `0`, `ESC`) + Shift 구간 마우스 옆 플로팅 팝업(자동 체크 해제) + 묶음 통째로 변경 + 상단 대표사진 썸네일 바·카드 `★ 대표사진` 리본 강조. 34/34 테스트 통과.
- **2026-12-10 밤 (Mollie 에디토리얼 UI 적용 · 전용 크롬 자동 축소 수정 · 숏츠등록기 서포터 원클릭/품번 연동 완료)**:
  - **Mollie 에디토리얼 고퀄 UI 분리형 오버레이 (`public/mollie-editorial.css`, `public/fonts/Pretendard-*.woff2`, `public/index.html`, `server.mjs`)**: 기존 `style.css`·`app.js` 무손상(1초 원상복구 가능), 캐시미어 화이트·오트 크림·레저 브라운 톤 통일 + 채널색(롯데 버건디/스마트스토어 네이버 그린) 강조 + 로켓 장식(`.workspace-moment`) 및 불필요한 `상품등록` 플로팅 아이콘 제거 + 모바일 세로 여백 컴팩트 최적화.
  - **전용 크롬 창 자동 축소 버그 해결 (`remote-browser.mjs`, `automation.mjs`)**: 이미 최대화된 창에 `SW_RESTORE(9)`를 호출해 작아지던 원인을 수정(`IsIconic` 최소화 상태일 때만 복원, 평소엔 최대화 유지).
  - **메인(상품등록기) → 서포터(숏츠등록기 · 가격변경기) 원클릭 연동 (`shorts-studio-launcher.mjs`, `server.mjs`, `public/index.html`, `public/app.js`)**: 상단 바에 `[▷ 숏츠등록기]` 추가(꺼져 있으면 자동 실행 후 새 탭 연결, 현재 작업 중 품번 `?style=XXXXXX` 자동 전달, PC·모바일 호스트 자동 유지).
- **2026-12-11 ~ 2026-12-14 (UI 전면 정돈 · 본사 PC 무설치 포터블판 · 4.5단계 실측 SEO · 1~9월 성수기 학습 DB · 5단계 매장 엑셀 학습 루프 완료)**:
  - **UI 레이아웃 정리 및 버그 수정 (`public/mollie-editorial.css`, `public/mybox-deploy.js`)**: 헤더 긴 상태 문구 기본 접기(`⚙️ 상태 ▾`), 채널 선택 윤곽선 강화, 640px 이상 기본정보/정보고시 2단 유지 및 사진/정보고시 면적 확대, 1001~1149px 구간 `.register-actions` 체크박스 글자 세로 깨짐 해결, 우측 하단 독립 플로팅 독 `bottom: 64px` 조정.
  - **본사 PC용 무설치 포터블 전체설치판 배포 (`build-portable.mjs`)**: `상품등록기.exe` + 보안 경고 대비 `상품등록기_실행.cmd` + Node/Chromium/공개 DB 포함 전체 ZIP(`G:\내 드라이브\지오다노_상품등록기\지오다노_상품등록기_전체설치판_v0.1653.0.zip`) 제작 완료. 이후 수정은 `최신업데이트.zip`의 `업데이트 적용.cmd`로 업데이트.
  - **4.5단계 실측 SEO & 상품명 띄어쓰기 (`naver-searchad.mjs`, `lotte-seo.mjs`, `smartstore-seo.mjs`, `public/lotte-seo.js`)**: 롯데ON 상품명 앞 `[성별 품목]` 띄어쓰기 적용(`남성 후드티 …`), 검색광고 `showDetail=1` 고급 지표(광고밀도 `plAvgDepth`/15 · 평균 클릭수 · 클릭률 CTR) 기반 기회지수·등급(`황금·저경쟁`/`최근 상승`/`메인 유입`) 도입, 상품명 실측 어순 최적화(핵심 구매어 앞단 · 내부 보조어 후순위), 접이식 `📊 실측 분석 ▾` 패널 및 원클릭 수식어 칩 추가.
  - **1~9월(봄·여름·가을) 성수기 실측 학습 DB 구축 (`learn-season-peak-db.mjs`, `data/naver-season-peak-db.json`, `naver-shopping.mjs`)**: 공식 NAVER API HUB 쇼핑 인사이트로 2026년 봄(3~5월)·여름(6~8월)·가을(9~10월) **426건** 실측 학습 DB 구축 + 한겨울 비수기 오차단 방지 연동 + `카라티·린넨·냉감·옥스포드·버뮤다·5부·비기모 쭈리·트렌치` 팩트/사전 확장 (`버튼다운` 겨울 오판, 5부→7부, 민소매→반팔, `UV차단·흡한속건·구김방지·논아이론` 상품명 홍보 문구 제외).
  - **5단계 우리 매장 실제 유입·판매 엑셀 학습 루프 (`store-conversion-learning.mjs`, `server.mjs`, `public/lotte-seo.js`, `test/store-conversion-learning.test.mjs`)**: 외부 패키지 없이 `.xlsx`·`.csv`·`.tsv`·HTML `.xls`(UTF-8/EUC-KR 자동 인식) 파싱, 중복 파일·홍보어·품번 자동 차단, 결제(`🏆 매장 판매검증`)·유입(`👆 매장 유입검증`) 가중치를 롯데ON/스마트스토어 SEO에 직결 (`data/store-conversion-keywords.json`은 내부 실적 보호를 위해 로컬 전용, GitHub 제외).
- **2026-12-14 저녁 (전 카테고리 인기 단어 자동 반영 · 주관적 형용사 영구 금지 · 메인+서브 1등 선점 구조 · 50개 전수 검증 및 오탐/중복 버그 9건 수정 완료)**:
  - **전 카테고리 인기 수식어 2트랙 보강 (`lotte-seo.mjs`, `smartstore-seo.mjs`)**: 상세설명에 단어가 그대로 없어도 ① 충전재 팩트(`패딩`) 및 ② 카테고리·계절·용도 인기어(`출근룩·오피스룩·레이어드·이너·겨울·간절기` 등)를 상품명 앞단에 적극 보강하되, 허위 소재·스펙(없는 다운/울/기모/핏/기장 등)은 100% 차단 유지 (`375912` 충전재 경량 베스트 `패딩` 누락 해결).
  - **상품명 주관적·구어체 형용사 영구 금지 (`FORBIDDEN_TITLE_ADJECTIVES_RE`)**: 롯데ON·스마트스토어 상품명 전체 경로에서 **`두꺼운·얇은·도톰한·가벼운·따뜻한·편한·편안한·시원한·부드러운·포근한·예쁜·이쁜·멋진·좋은`** 영구 차단 (명사·스펙·계절·카테고리/용도어만 사용).
  - **스마트스토어 SEO 전략 고도화 (`smartstore-seo.mjs`)**: 사용자 목표(**카테고리 100% 일치 + 메인 대형 검색어 확보 + 서브 저경쟁 1등 선점어 결합**)에 맞춰 ① `크루넥` 하드코딩 → **`라운드`** 기본 통일, ② 소분류 클릭비율(포화 로그)+월간검색량(로그)+매장전환 가중치 균형화(`375908` `여성패딩` 84,000건이 `여성패딩점퍼` 4,260건에 역전되던 버그 수정), ③ 저경쟁 서브 선점어 발굴 힌트 확장 및 3안(`1등선점`)에 월검색량·경쟁도·광고밀도 표기, ④ 역순 중복(`패딩점퍼 점퍼패딩`)·중간 성별 중복(`겨울여성팬츠`)·`~코디` 블로그어·복합 품목 조각 중복 차단.
  - **실제 지오다노 50개 상품 전수 검증 & 오탐 9건 해결 (`test/lotte-seo.test.mjs`, `test/smartstore-seo.test.mjs`)**: 실측 네이버 검색광고·쇼핑인사이트 API로 50개 전수 육안 검수 후 기모 테리 풀오버(`326930`)→맨투맨, 셔츠형 원피스(`366517`)→원피스, 울 니트 `면스웨터` 오탐, `비기모`→기모/겨울 오탐, 포플린→옥스포드 오탐, 나시→브라탑 오탐, 데님 스커트→시스루 오탐 일괄 해결. 관련 테스트 62/62 통과.
  - **다음 PC에서 이어서 검토할 항목**:
    1. 스마트스토어 추천안에서 2안/3안 중 기본 선택값 조정 여부 및 2안(`실전확장`)의 앞단 수식어 1회 겹침(`기모 바지 기모팬츠` 등) 정리 여부
    2. `자켓·코트·가디건·반바지·원피스` 등 일부 품목에서 저경쟁 1등 선점 서브어(3안) 발굴률(현재 29/50) 추가 확대
- **2026-12-14 밤 (지오다노 원본 상품명 624건 전수 분석 · 네이버 검색광고 120종 실측 검증 · 스마트스토어+롯데ON 공용 저효율 키워드 치환·차단 엔진 구축 완료)**:
  - **공용 정제 엔진 구축 (`lotte-seo.mjs` `rewriteLowEfficiencyTitleText` · `DROP_ZERO_EFFICIENCY_TOKENS`, `smartstore-seo.mjs` 연동)**:
    - **실측 기반 16종 자동 치환**: `크루넥→라운드`(베스트 대표품목 예외), `목넥→아우터 하이넥(2,470 vs 10)/상의 모크넥(3,720 vs 60)`, `하프집·하프집업→반집업`, `히든밴딩→밴딩`, `프렌치테리·테리(비기모 맨투맨/후드)→쭈리`(기모는 삭제), `코튼(바지·반바지·니트·가디건)→면`(티셔츠는 `코튼` 5,640 유지), `울블렌드·울혼방→울`, `솔리드→무지`, `셔츠형→셔츠`, `쿨링→냉감`, `신세틱` 제거(`레더` 7,930 단독 유지 + 합성가죽 `가죽` 오탐 차단), `레귤러핏(바지·청바지·슬랙스)→일자`(상의는 삭제), `폴로→카라`(상표 혼동 차단), `스웻(후드/맨투맨)` 삭제(`스웻팬츠` 4,750 유지), `심리스(비패딩)` 삭제(`심리스패딩` 530 유지), `카디건→가디건`·`재킷→자켓`·`트라우저→슬랙스/바지`.
    - **검색 효율 0~90건 무효 내부어 상품명 진입 차단**: `브러시드·신세틱·러버·패치·퍼펙트·에센셜·컨템포러리·클래식·시그니처·모던·디테일·포인트·라인·컬렉션·트윌·저지·블렌드·풀오버·패키지·프렌치·테리·레귤러·공용` 차단.
    - **실측 고검색 보석 원본어 승격/복구 (`HIGH_INTENT_TITLE_TOKENS`)**: `발마칸(27,030)·스웨이드(18,320)·아가일(11,150)·레더(7,930)·푸퍼(5,070, 기존 skip 해제)·스웻팬츠(4,750)·헨리넥(4,010)·모크넥(3,720)·배럴(2,780)·메리노울(2,620)·하이넥(2,470)·테일러드(1,180)·피셔맨(1,100)` 보존 및 앞단 배치.
    - **중복 차단 보강**: `크루넥↔라운드↔라운드넥`, `하프집업↔반집업`, `목넥↔모크넥↔하이넥↔반목`, `히든밴딩↔밴딩`, `쿨링↔냉감`, `솔리드↔무지`, `레더↔가죽`, 단독 `면↔면100%` 중복 차단.
  - **검증**: 25종 실상품 롯데ON/스마트스토어 시뮬레이션 육안 검수 + `lotte-seo`·`smartstore-seo`·`store-conversion-learning`·`new-product-prequeue` **28/28 테스트 통과**.
- **2026-12-14 밤 (상품등록기 내 전용 키워드 조회기 `/keyword-finder` — 검색광고 + NAVER API HUB 쇼핑인사이트 4종 통합 완료)**:
  - **폐지 API 정리**: 2026-07-31 공식 종료된 `openapi.naver.com/v1/search/shop.json` 설정·코드를 제거하고, 기존 연결된 **NAVER API HUB 쇼핑인사이트 4종**(`/shopping/v1/category/keywords`, `/gender`, `/age`, `/device`)을 전면 연동.
  - **백엔드 (`keyword-finder.mjs`, `server.mjs`)**: `POST /api/keyword-finder/lookup`(최대 5개 동시 조회수·광고밀도·CTR + 쇼핑인사이트 2주 클릭 상승률) + `POST /api/keyword-finder/insight`(최근 12개월 성수기 피크 월 · 성별 · 연령대 · 기기 클릭 비중).
  - **프론트엔드 (`public/keyword-finder.{html,css,js}`, `public/index.html`, `public/app.js`, `public/mollie-editorial.css`)**: 상단 바 `[🔍 키워드조회]` 서포터 버튼 추가(현재 작업 품번 자동 비교 `?from=active` 연동) + **아이템스카우트 스타일 프로 대시보드 UI**(블루·민트 애널리틱스 톤, **6자리 품번 입력 시 상품 자동 조회 → 유사 단어 `vs` 비교 세트 2~4개 자동 생성·즉시 비교**, 무광고 자연노출 100점 점수 + `?` 세부 툴팁, 12개월 월별 추정 검색량/쇼핑 클릭 추이 2탭 SVG 차트, 성별·기기 도넛 + 연령대 컬럼 차트, 다중 키워드 1클릭 비교 전환 바, 대표카테고리 3단계 `[검증]`/`[재확인]`/`[추정]`·90일 시즌 만료·`[네이버 쇼핑 ↗]`/`[아이템스카우트 ↗]`·직접 수정 저장 `data/category-user-verified.json` + 연관어 성별·카테고리 필터·복사·CSV 저장).
- **2026-12-15 새벽 (롯데ON 전용 백화점 SEO 차별화 고도화 & 키워드 스카우트 품번 `vs` 6~7개 축 확장 완료)**:
  - **롯데ON 전용 스펙·어순·톤 분리 (`lotte-seo.mjs`)**: 네이버 스마트스토어(27~39자 확장·선점형)와 차별화해 롯데ON은 백화점 표준 어순(`sortLotteDepartmentTokens`: `[성별 품목]` → 소재·기능 → 실루엣·핏·넥 → 소매·계절·용도 → 품번), `데일리·캐주얼·베이직·기본` 막연한 용도어 제외, `긴팔·기장(롱/숏/미디)·겨울(울 포함)·간절기` 공식 스펙 보강, `울` 1글자 토큰이 `겨울`을 오차단하던 버그 및 `메리노울+울`/`면100%+코튼` 중복 해결, 40자 비중복 검색키워드 역할 분담 확장(`크루넥니트·하프집업니트·반목니트·발마칸코트·스웨이드자켓·가죽자켓·배럴팬츠·숏패딩`). 30/30 테스트 통과.
  - **키워드 스카우트 품번 맞춤 `vs` 비교 6~7개 축 확장 (`keyword-finder.mjs`, `public/keyword-finder.{html,css,js}`)**: 셀럽·모델명 제외, 품목·유사어 / 원단·소재 / 넥·디테일 / 핏·실루엣 / 계절·용도 / 성별 표기 / 실전 롱테일 6~7개 축 × 세트당 최대 5개 키워드로 확대 + 모바일 4개 기본 노출 및 `[+ 더보기]`/`[접기]` 토글 적용. 11/11 테스트 및 데스크톱·모바일 Playwright E2E 통과.
- **2026-12-15 (SEO 상품명 규칙 최종 확정·60종 실측 검증 · Google Drive 사진/작업상태 연동 · `data/` 자동 정리 · 다중 품번 미리 준비 & 스마트스토어 사전 워밍업 완료)**:
  - **롯데ON·스마트스토어 상품명 규칙 확정 및 60종 실측 검증 (`lotte-seo.mjs`, `smartstore-seo.mjs`, `public/lotte-seo.js`)**:
    - 롯데ON 상품명 권장 상한 `35자 이내` (`LOTTE_TITLE_RECOMMENDED_MAX = 35`, 검색키워드 40자 유지), 스마트스토어 `27~39자` · 3안(`1등선점`) 최소 월 검색량 `500건 이상` (`MIN_SUB_NICHE_SEARCH = 500`).
    - 상품명 영구 금지어 확대: 주관적 형용사(`두꺼운·얇은·도톰한·가벼운·따뜻한·편한·편안한·시원한·부드러운·포근한·예쁜·이쁜·멋진·좋은`) + 일반어(`코튼·데일리·간절기·커플·캐주얼·오피스룩`) 영구 차단, `코튼`→`면`/`면100%` 전 품목 통일, 한 상품명 계절 단어 1개 제한.
    - 스마트스토어 무검증 고정 채우기 제거 → 카테고리 100% 일치 실측 검색어 조립(`extractCategoryVerifiedTitleTokens`) 전환, 남성 30 + 여성 30 총 60종 실측 검증 완료(롯데ON 35자 60/60, 스마트스토어 27~39자 60/60, 금지어·계절중복 0건).
  - **Google Drive 메인 단독 사진 폴더 연동 (`photo-root.mjs`, `smartstore-photo-files.mjs`, `smartstore-detail-files.mjs`, `smartstore-photo-import.mjs`)**:
    - `G:\내 드라이브\상품등록기사진폴더`(PC별 `D:`~`Z:` 자동 탐색 · 오프라인 사용 가능 설정 완료)를 1순위로 연결, Google Drive 미연결 PC는 기존 바탕화면 폴백 유지.
    - 기존 바탕화면 10개 품번(134개 파일) SHA256 완전 일치 검증 후 Google Drive로 통합하고, 바탕화면 `상품등록기사진폴더.lnk` 바로가기로 직결 교체.
  - **1번 멀티 PC 작업 상태 공유 (`shared-state-sync.mjs`, `server.mjs`, `public/mybox-deploy.js`)**:
    - 기존 등록·수집·SEO·업로드 코드 0줄 변경 완전 격리 구조로, 경로 독립적인 안전 데이터 6종(`product-edits`, `smartstore-tag-selections`, `smartstore-photo-mappings`, `smartstore-details/*/main-selection.json`, 검수 완료 `background-cache`, `store-conversion-keywords.json`)을 `G:\내 드라이브\지오다노_상품등록기\공유작업상태`와 30초 주기 양방향 동기화(JSON 무결성·SHA256 검증·최신본 우선·원자적 쓰기, Antigravity 없는 포터블 PC 포함 전 PC 자동 연동, 초기 113건 무오류 반영).
  - **2번 `data/` 누적 용량 자동 정리 (`data-cleanup.mjs`, `server.mjs`, `public/mybox-deploy.js`)**:
    - `smartstore-details/`·공유 상태·설정·학습 DB는 100% 절대 보호하고, 구 `mybox-deploy/package-*`·구 매니페스트·중복 수집 스냅샷(품번별 최신 1개·활성 폴더 보존)·72시간 초과 완료 `background-jobs`·14일 초과 렌더 캐시만 자동/수동 정리(실제 1회 정리 184개 삭제 · `281.7MB` 확보).
  - **3번 다중 품번 미리 준비 & 스마트스토어 사전 워밍업 (`prequeue-batch.mjs`, `new-product-prequeue.mjs`, `server.mjs`, `public/prequeue-panel.js`)**:
    - 기존 검증된 `newProductPrequeue`(`Google Drive 신상품_보관함`) 위에 다중 품번 일괄 예약 API(`/api/prequeue/enqueue-batch`, 최대 20개)와 접이식 UI(`⚡ 다중 품번 미리 준비`) 연결.
    - 백그라운드 준비 시 `warmSmartstore`로 공식 소구점 OCR 프리페치 + `상품등록기사진폴더` 매장사진 색상 초안을 사전 워밍업하고, 스마트스토어 탭에서 보관본 불러오기 시 즉시 사진 초안·소구점·소재 검토를 연결. 핵심 회귀 테스트 **79/79 통과**.
  - **2026-12-16 내부 서버 구조 정리 (`server.mjs` → 코어 + 기능별 라우터 4종 분리)**:
    - 기존 포터블판 무중단 패치(`mybox-apply-update.mjs` 루트 `.mjs` 화이트리스트) 100% 호환을 유지하면서, 거대 단일 파일 `server.mjs`(126.7KB)를 코어(60.8KB) + `server-routes-ops.mjs`(운영·원격·AI채팅), `server-routes-seo.mjs`(SEO·키워드·보관함·매장학습), `server-routes-background.mjs`(배경 합성), `server-routes-smartstore.mjs`(스마트스토어 전용) 4개로 분리.
    - 재시작/종료 백그라운드 정리 누락을 `stopAllBackgroundServices()`로 통일하고, 중복 블록 3종(`setLotteSeoInsights`, `extractSmartstoreEdits`, `STATIC_PUBLIC_FILES`) 통합 및 미사용 `optimizeKeywords` 제거. 핵심 호환·배포 테스트 **40/40 통과** 및 라이브 서버 22개 라우트+정상 종료(`exitCode: 0`) 검증 완료.
- **2026-12-17 (스마트스토어 네이티브 SEO 텍스트 상단 4줄·최하단 1줄 자동 업로드 · 추출/복사/미리보기 패널 · 폴링/동기화/용량 최적화 완료)**:
  - **스마트스토어 네이티브 SEO 텍스트 자동 업로드 (`smartstore-seo-text.mjs`, `smartstore-detail-upload.mjs`, `server-routes-smartstore.mjs`)**:
    - 기존 PNG 템플릿·공통 MP4·배너 링크를 100% 보존하면서, `스마트스토어 입력 시작` / `상세설명만 교체` 실행 시 SmartEditor ONE 편집기 최상단에 **3~4줄 보완형 SEO 요약 텍스트**(상품명과 성별·품목·소재 1:1 팩트 유의어 교차 보완, 마지막 줄 끝 `롯데백화점 동탄점 정품 출고`, 쉼표 통일), 최하단에 **중복 어근·비계절어 제거된 1줄 자연 문장**을 네이티브 HTML 텍스트 블록으로 자동 삽입 (`resume` 이어하기 일치 검증·중복 방지·예외 격리 적용).
  - **상단 SEO 텍스트 · 핵심 키워드 3~4개 추출/복사/미리보기 UI (`public/seo-text-extractor.js`, `public/mollie-editorial.css`, `smartstore-seo.mjs`)**:
    - `GET /api/smartstore-seo-text`, `POST /api/smartstore-seo-text/batch`(최대 30개)로 기존 상품용 상단 4줄·최하단 1줄·완전 비중복 핵심 키워드 3~4개(기존 태그·상품명·어순/성별 중복·비계절어 차단)를 분리 추출·복사·직접 편집·목록 리셋 지원.
    - `상세이미지 미리보기(#detailPreview)` 위·아래에 실제 ONE 편집기로 업로드될 네이티브 SEO 텍스트 미리보기 박스(PNG 미포함, 실시간 연동) 표시.
  - **상품등록기 성능·자원 최적화 (`public/assistant-chat.js`, `public/mybox-deploy.js`, `shared-state-sync.mjs`, `data-cleanup.mjs`)**:
    - 프론트 유휴 폴링 75~82% 절감(채팅창 닫힘 `2.2초→12초`, 상태창 닫힘 `15초→60초`, 브라우저 탭 숨김 시 폴링 완전 중단).
    - `shared-state-sync.mjs`에 `mtime + size` 경량 캐시(`statCache`) 도입 → 변경 없는 123개 파일 전체 `fastSkipped`로 Google Drive/디스크 I/O 95% 절감(107ms 완료).
    - `data-cleanup.mjs` 자동 정리 주기 `6시간→2시간` 단축 및 즉시 정리(154.3MB 추가 확보) + 루트 임시파일 정리. 핵심 회귀 테스트 **38/38 통과**.
  - **앞으로의 운영 초점**: 기능 추가보다 **① 실제 롯데ON·스마트스토어 업로드 무오류 유지**와 **② 상품명·키워드 실전 정확도 보정**에 집중.
- **2026-12-17 저녁 (`0.1816.0` · 스마트스토어 상세 상단 4줄·최하단 1줄 품번별 저장 및 키워드 복사·찾기 양방향 연동 완료)**:
  - **서버 저장 및 업로드 우선 반영 (`product-edits.mjs`, `smartstore-seo-text.mjs`, `server-routes-smartstore.mjs`)**: `productEdits`에 `seoTopText`·`seoBottomText` 품번별 저장 추가, `POST /api/smartstore-seo-text`(저장·키워드 병합 반영·초기화, 품번/공식 URL 불일치 409 차단) 신설, 신상품 자동 업로드·상세설명만 교체 시 사용자 저장 문구를 자동 생성값보다 우선 반영.
  - **키워드 복사·찾기 연동 UI (`public/seo-text-extractor.js`, `public/keyword-finder.html`, `public/keyword-finder.js`, `public/mollie-editorial.css`)**: 상품등록기 패널에 복사한 키워드 붙여넣기/클립보드 직독 → **`⬆ 상단 4줄` · `⬇ 최하단 1줄`** 바로 넣기·1초 자동저장·초기화·줄수 카운터 추가, `키워드 찾기` 화면에도 **`⬆ 상단 4줄` · `⬇ 최하단 1줄`** 원클릭 전송 및 `localStorage` 실시간 탭 동기화 연결. SEO 21/21 + 편집 통합 26/26 + API 라우트 E2E 통과.
- **2026-12-18 (스마트스토어 네이티브 SEO 텍스트 배치 ② 전환 · 텍스트 색인량 3배 확대 · `후드티` 중복 버그 수정 완료)**:
  - **배치 ② 구조 전환 (`smartstore-seo-text.mjs`, `smartstore-detail-upload.mjs`, `server-routes-smartstore.mjs`)**: 상·하단 중복을 없애고 모바일 첫 화면 사진 노출과 네이버 텍스트 색인량을 동시에 개선(총 약 200자 → **600~700자**).
    - **최상단 슬림 2줄**: 1줄 유의어 교차 보완 제목(`후드티/후드집업` 품목 규칙 추가해 `026982` 성별·기모·내부어 중복 버그 해결) + 2줄 자연 매치 문장(`~ 등 다양하게 매치하기 좋은 아우터입니다.`, 불필요한 `"정품"` 제거).
    - **최하단 모바일 단락 분리형 상세 SEO**: `■ 상품 핵심 포인트`(제목·설명 줄 분리) + `■ 공식 스펙 및 관리 안내`(소재 `/` 줄바꿈 · 색상/사이즈 분리 · 세탁 줄바꿈) + `■ 자주 묻는 질문 (Q&A)`(문답별 단락 분리, 정품 안내에서 품번 표기 제거).
    - `insertSmartstoreBottomSeoText`는 같은 단락 내 `Shift+Enter`, 단락 사이 `Enter` 문단 분리 입력 지원 및 `resume` 이어하기 일치 검증 100% 호환.
  - **편집·미리보기 UI 보완 (`public/seo-text-extractor.js`, `public/mollie-editorial.css`, `public/keyword-finder.{html,js}`)**: 최하단 입력/일괄 추출 칸을 여러 줄 `<textarea>`로 확장, 상·하단 줄/글자 수 합계 카운터 추가, 키워드 추가 시 최하단 2·3·4번 본문을 보존하면서 병합.
  - **추가 SEO 빈틈 보완 및 전수 검증 (`smartstore-form.mjs`, `smartstore-seo-text.mjs`)**: `상품 주요정보`의 `품번`·`모델명(지오다노 <품번>)` 자동 반영(`fillSmartstoreProductIdentifiers`, 미노출 칸 예외 격리) 추가, 상단 2줄 성별/어근 제거 후 상품명·1줄과 뒤늦게 겹치는 중복 누수 및 어색한 소구점 대체 문구 차단. 핵심 SEO·폼·키워드 테스트 **50/50 통과**, 전체 스위트 1,113건 점검(1,099 통과 · 레거시 13건 분류), 실상품 7종 전수 검수 완료.
- **2026-12-18 오후 (B안 매장 SALES 4분면 SEO 진단·순판매 키워드 학습 + A안 네이버 모바일 검색카드 1초 미리보기 CTR 검수기 완료)**:
  - **B안: 매장 SALES 엑셀 4분면 SEO 진단 & 순판매 키워드 학습 (`store-sales-diagnostics.mjs`, `store-conversion-learning.mjs`, `server-routes-seo.mjs`, `server.mjs`, `public/sales-diagnostics.js`, `public/mollie-editorial.css`)**:
    - 네이버 스마트스토어 비즈어드바이저 `데이터 테이블(SALES)` `.xlsx`를 그대로 업로드(드래그 앤 드롭 포함)하면 지수 표기(`2.8356632E8`) 포함 정확 파싱, `'전체'` 합계 행 제외 후 `채널상품번호` 기준 일자별 합산.
    - **4분면 자동 분류 + 14일 급락 감지**: `🔥 SEO 확장 1순위` / `🚨 상세·환불 점검`(저전환·환불율 25%↑·겨울철 비시즌어 `가을` 자동 힌트) / `🏆 효자 보호` / `📉 최근 14일 급락`(직전 대비 일평균 방문 -40%↓).
    - **품번 원클릭 연동 (앞자리 1자리 생략 운영 패턴 반영)**: 지오다노 스마트스토어 상품명에서는 의도적으로 6자리 품번의 맨 앞자리 1자리를 뺀 5자리(예: `375908`→`75908`, `026980`→`26980`, `416972`→`16972`)나 4자리(`4600`→`134600`)로 표기하는 경우가 많음. ① 6자리 확정 품번은 바로 수집, ② 5자리·4자리 축약 품번은 로컬 수집/사진 카탈로그 + 같은 `SALES` 엑셀 내부 6자리 품번(성별+카테고리 일치 안전 조건으로 `4600→134600` 자동 매칭 · 타성별/타품목 오매칭 차단) + 사용자 수동 `🔗 원번호 연결`(`data/sales-style-aliases.json` 영구 저장, GitHub 제외)으로 확정 매칭, ③ 미매칭 5자리는 성별 추정 채우기, ④ 4자리는 복사 지원.
    - **진단 카드 원클릭 `🛠️ 수정본 생성` 패키지 (`POST /api/store-sales-diagnostics/revision`, `buildSalesRevisionPackage`)**: 확정/매칭 6자리 품번 클릭 시 로컬 캐시(없으면 공식몰 자동 수집) + 네이버 실측 + 매장 학습 키워드로 ① 상품명 Before→After 3안 비교(앞 22자 경계선·직접 수정·효자 상품 변경 경고) + ② 황금 태그 10개 + ③ 상세 네이티브 SEO(최상단 2줄 + 최하단 2·3·4번) + ④ 맞춤 점검 체크리스트 + 개별/전체 복사 및 스마트스토어 등록기 열기 모달 제공.
    - **`✅ 수정 완료` 숨김 + `✅ 수정완료` 탭 + 수정 전/후 자동 비교 (`POST /api/store-sales-diagnostics/done`, `data/sales-revision-done.json` 로컬 전용)**: 카드·모달에서 완료 누르면 기본 진단 목록에서 즉시 숨겨져 남은 상품만 표시되고, 완료 당시 전환율·환불율·적용 상품명을 기록해 다음 엑셀(새 기간) 업로드 시 수정 전/후 전환율·환불율 변화량을 자동 비교 표시(미완료 복원 가능).
  - **4계절 네이버 공식 태그 사전 확장 학습 & 매칭 고도화 (`smartstore-tag-harvester.mjs`, `apparel-tag-research.mjs`, `smartstore-seo.mjs`, `smartstore-research-tags.mjs`, `smartstore-automation.mjs`, `server-routes-smartstore.mjs`, `public/smartstore-tag-harvest.js`)**:
    - 기존 5,785개 사전의 매칭 규칙을 전면 확장(`치노·면바지·카고·옥스포드·포플린·피케·시어서커·헨리넥·모크넥·하이넥·5부·7부·버뮤다·트렌치·발마칸·스웨이드·트위드·발열·냉감·방한·양면·무지` + 잡화 `벨트·머플러·양말·모자·장갑·우산` + 보류 핏 12개·소재 41개 팩트 조건부 잠금해제) 및 `치노면`→`노면` 부정 오판 버그 수정.
    - 황금 태그 10개 선별에 동일 어근(성별 변형) 최대 2개 다양성 가드와 매장 `SALES` 순판매 검증 키워드(`storeConversionMap`) 가중치 연동.
    - 전용 크롬의 스마트스토어 등록/수정 화면 태그 자동완성에서 **봄·여름·가을·겨울 + 잡화 150개 씨앗어**의 네이버 공식 태그 ID·명칭을 읽기 전용으로 수집·누적하는 **`📚 4계절 네이버 공식 태그 사전 확장 학습`** 패널(`data/learned-naver-tags.json`, 1차 실수집 554개·순수 신규 184개 → 통합 5,969개) 및 평소 태그 입력 시 자동완성 후보 백그라운드 누적 학습 연동.
  - **멀티 PC 자동 공유 동기화 확장 (`shared-state-sync.mjs`, `store-sales-diagnostics.mjs`)**: `learned-naver-tags.json` · `store-sales-diagnostics.json` · `sales-style-aliases.json` · `sales-revision-done.json` 4종을 Google Drive `공유작업상태` 30초 양방향 자동 동기화에 추가(GitHub·배포 ZIP 제외 유지) + 다른 PC에서 Pull된 최신 JSON을 서버 재기동 없이 mtime 감지로 자동 리로드.
    - **순판매 검증 키워드 자동 학습**: 순결제 2건↑·환불율 30% 미만 상품명 핵심 키워드를 로컬 `data/store-conversion-keywords.json`에 자동 학습(중복 파일 누적 방지, 기존 검색어 엑셀 업로드도 자동 판별·병합). 로컬 `data/` 전용 저장으로 GitHub·Google Drive 배포에서 완전 제외.
  - **A안: 네이버 모바일 쇼핑 검색카드 1초 미리보기 CTR 검수기 (`public/smartstore-ctr-preview.js`, `public/index.html`, `public/mollie-editorial.css`)**:
    - 스마트스토어 상품명 패널에 실시간 모바일 검색카드(`모바일 검색형` / `2열 쇼핑홈형` 전환) 배치: 대표이미지 `3:4(750×1000)` 크롭, 앞 22자 강조 및 잘림 경계선(`|`), 가격, 스토어명 미리보기.
    - 실시간 4항목 CTR 검수(앞 22자 성별+핵심 품목어, 27~39자 적정 길이, 금지어·중복어·비시즌어, 3:4 대표 썸네일 준비 여부).
  - **검증**: 신규·핵심 SEO·배포 호환 테스트 통과, 실제 60일치 `SALES` `.xlsx`(195상품·8,975행) 라이브 업로드 및 Playwright 실제 화면 5컷 눈 검수 완료.
- **2026-12-18 밤 (상품 수집·SEO API·롯데ON/스마트스토어 입력 전 구간 속도 최적화 완료)**:
  - **1. 공식몰 수집 고속화 (`product.mjs`, `browser-connection.mjs`, `server.mjs`)**: Node `fetch` HTTP 직독(`tryFastFetchOfficialHtml`) 우선 시도 → 실패·동적수집 필요 시에만 3분 유휴 재사용 공유 헤드리스 크롬 풀(`acquireSharedHeadlessBrowser`) 폴백, 원본 이미지 동시 다운로드 `3→6`, `info.jpg` 최우선 확보 즉시 고시 OCR을 나머지 사진·컬러칩 다운로드와 병렬 실행, `/api/collect`에 최근 12시간 이내 로컬 정상 스냅샷 즉시 재사용 추가. (실측: 크롬 미기동 상태로 `375908` `2.85초` · 검색 경유 `026982` `3.18초` 전체 수집·OCR 완료)
  - **2. SEO API 병렬화·중복 제거 (`naver-shopping.mjs`, `naver-searchad.mjs`)**: 쇼핑인사이트 배치 조회 직렬 → 동시성 3 병렬 실행, 검색광고 `queryRelated` 정렬 캐시 키(`hints.sort()`) + `inFlight` Promise 중복 제거 + 캐시 상한 200 확대.
  - **3. 롯데ON 입력 고정 대기 다이어트 (`automation.mjs`)**: 안전 조건은 유지하면서 `pace(150ms→70ms)`, 스크롤/드래그(`smoothDrag`), `reveal`, `combo` 고정 대기와 표준카테고리 반영 폴링 간격(`200ms→80ms`) 단축.
  - **4. 스마트스토어 태그·상세·이미지 폼 폴링 경량화 (`smartstore-research-tags.mjs`, `smartstore-detail-upload.mjs`, `smartstore-form.mjs`)**: 태그 선택 수량 로컬 추적(불필요한 DOM `read()` 제거) 및 드롭다운 미일치 대기(`1500ms→1100ms`) 축소, 상세 업로드/파일 선택기/슬롯 반영 폴링 간격(`90~150ms→50~80ms`) 단축.
  - **검증**: 수정 9개 파일 구문 검사 통과, 핵심 12개 회귀 스위트 **122/122 통과**, 공식몰 2종(`375908`, `026982`) 실측 수집 및 데이터 무결성 확인 완료.
  - **후속 점검·보완 4건 완료**: ① 12시간 로컬 스냅샷 재사용 시 `prequeuedArchive(storage:'local-cache')` 연동으로 화면에 `[공식몰 최신 재수집]` 버튼 표시(`server.mjs`, `public/app.js`), ② 스냅샷 로드 시 파생 필드(`photoSelectionPending`·`userEditedFields`·`smartstoreDetail`) 제거 및 원본명(`koreanTitle`) 복원으로 채널 간 상태 오염 차단(`server.mjs`), ③ HTTP 직독 중단(`cancelled()`) 시 크롬 폴백 진입 차단 및 검색 후보 리다이렉트 `OFFICIAL` 도메인 검증 추가(`product.mjs`), ④ 쇼핑인사이트 병렬 조회 HTTP 429 1회 안전 재시도 추가(`naver-shopping.mjs`). 429 재시도·즉시 중단·핵심 122/122 테스트 통과.
  - **2차 병목 최적화 완료**: ① 고시 OCR 크롭 전처리·세탁아이콘 추출 병렬화(`notice.mjs`, 실측 `3.03초 → 2.17초`; 단 `tesseract.js` 워커 재사용은 `326903` 긴 이미지 오인식 부작용 확인 후 정확도 보존을 위해 폐기), ② 매장 사진 `sharp` 썸네일 분석 동시성 4 병렬화(`smartstore-photo-fast-draft.mjs`, 촬영 순서·연속성 보정 동일 유지), ③ 상세페이지 860px PNG 생성 에셋/폰트 메모리 캐시·이미지 병렬 준비·배너/하단 무손실 `compressionLevel: 6` 병렬 추출 및 미공유 크롬 기동 5곳(`smartstore-detail-files.mjs`, `smartstore-long-photo-import.mjs`, `keyword-finder.mjs`, `goodwear.mjs`, `homepage-new-list.mjs`)을 서버 전용 공유 크롬 풀(`enableSharedHeadlessPool(true)`)로 통합(`browser-connection.mjs`, `server.mjs`). 관련 13개 회귀 스위트 **107/107 통과**.
- **2026-12-18 심야 (네이버 SEO 4대 빈틈 보강: 상품 속성 자동 매핑 확장 · 황금 태그 자동 연동 · 3단 비중복 롱테일 연계 · 복사등록 카테고리 불일치 경고 완료)**:
  - **1. 네이버 쇼핑 '상품 속성(Attribute)' 자동 매핑 확장 (`smartstore-learned.mjs`)**: 기존 4종(소재·긴팔/반팔·네크라인 5종·성별)에서 공식 팩트 확인 항목 한정으로 **소재(`린넨/마·모달·텐셀/리오셀·데님`) · 소매(`민소매·7부`) · 네크라인(`스텐드/차이나·오픈카라·보트넥·스퀘어넥`) · 핏(`루즈/오버·와이드·슬림·레귤러`) · 총기장(`크롭·롱·숏`) · 충전재(`거위털·오리털·솜/폴리에스테르`) · 특징(`경량·방풍·발수·신축성/스판`)**으로 확장(`비기모` 기모 오판 차단, 기존 `verified` 우선권 유지).
  - **2. 황금 태그 10개 자동 SEO 연동 (`server-routes-smartstore.mjs`)**: `/api/smartstore-tags` 실행 시 수동 저장된 태그가 없으면 단순 규칙 폴백 대신 `optimizeSmartstoreTagsSeo()`(검색광고·쇼핑인사이트·매장 `SALES`·상품명 비중복)를 자동 1회 실행·저장해 입력.
  - **3. 상품명 → 태그 10개 → 상세 상·하단 3단 비중복 롱테일 연계 (`server-routes-smartstore.mjs`, `smartstore-seo-text.mjs`)**: 태그 미저장 상태에서도 예정 황금 태그 10개를 먼저 계산해 상세 키워드와의 중복을 차단하고, 최하단 Q&A에 차별화 롱테일 키워드 2~3개를 녹인 자연 코디/활용 문항 1건 보강(품번 미노출).
  - **4. 복사등록 카테고리 불일치 자동 경고 (`smartstore-form.mjs`)**: `detectSmartstoreCategoryMismatch`로 현재 화면 선택 카테고리와 수집 상품의 성별·대분류 품목(아우터/하의/상의) 충돌을 읽기 전용 감지해 즉시 경고 로그 및 리포트 반환. (대표사진 클린이미지는 `smartstore-listing-images.mjs`에서 이미 매장 원본·공식 `main.jpg` 보장 확인)
  - **검증**: 신규 단위 테스트 포함 관련 10개 스위트 **73/73 전부 통과**.
- **2026-12-18 심야 2차 (자연 띄어쓰기 Q&A · 태그 입력 단어 단독 수집 · 롯데ON 상세 1+2+3 백화점 HTML 보강 완료)**:
  - **최하단 Q&A 자연 띄어쓰기 보정 (`smartstore-seo-text.mjs`)**: `formatNaturalKoreanKeyword`로 붙여쓰기 검색어를 자연 띄어쓰기 문체(`여자 경량 패딩, 겨울 패딩, 경량 점퍼 등으로 ...`)로 보정하고 기계적 `여성용/남성용` 접두어 후순위 처리.
  - **태그 사전 확장 학습 입력 단어 단독 수집 (`smartstore-tag-harvester.mjs`, `server-routes-smartstore.mjs`, `public/smartstore-tag-harvest.js`)**: 계절 체크박스 5개 모두 해제 후 직접 입력한 씨앗어(`후드` 등)만 몇 초 만에 빠르게 수집되도록 수정.
  - **롯데ON 상세 HTML 1+2+3 백화점 보강 (`detail-html.mjs`, `automation.mjs`)**: 기존 5인자 호출(스마트스토어 템플릿·기존 테스트) 100% 하위 호환을 유지하면서, 롯데ON 자동입력 시 ① 이미지 `alt` 텍스트 자동 기입, ② 최상단 초슬림 공식 매장 안내 바, ③ 최하단 공식 상품 스펙 테이블 & 백화점 Q&A(품번 미노출, SmartEditor2 호환 인라인 HTML, 추가 `<img>` 0개·지연 0초) 자동 적용.
  - **롯데ON 검색키워드 UTF-8 100바이트 상한 정밀 반영 (`product.mjs`, `lotte-seo.mjs`, `public/lotte-seo.js`, `server.mjs`)**: 롯데ON 검색키워드 칸의 실제 UTF-8 100바이트 제한(`36자=98B`, `37자=101B`에서 끝 단어 잘림 원인)을 `packDistinctKeywords`·`buildKeywords`·`auditLotteSeo`에 반영해 끝 단어 절단 0%로 100바이트 이내 완전 단어만 패킹 및 UI 바이트 표시 추가.
- **2026-12-21 (스마트스토어 템플릿 1 전면 개편 · 템플릿 2 A안 업그레이드 · 양 템플릿 하단 공통 영상 제거 · SEO/AEO/GEO 3단 네이티브 텍스트 완료)**:
  - **템플릿 1 백화점 미니멀 에디토리얼 전면 개편 (`smartstore-template-one.mjs`, `dongtan-minimal-geo-20261221-v4`)**: 구식 초록/베이지 + 얇은 `GowunDodum` + 노란 별/형광펜 SVG + 구식 하단 JPG 3장(`benefits-store-reasons.jpg`, `shipping.jpg`, `returns.jpg`)을 제거하고, `Pretendard 500~800` + `Poppins 500/700` 고대비 백화점 미니멀 톤(화이트·오트 `#faf9f6`·차콜 `#171717`·브론즈 `#7a5c3c`)으로 전면 개편. 히어로 핵심 스펙 3칩, `POINT 01~04` 카드 + 미니멀 아이콘(`sellingPointIcon`), 4열 3:4 컬러 팔레트(`매장 실착`/`공식 원본` 뱃지), 차콜 마네킹 실착 바, 다크 주 7일·오전 11:30 당일출고 3카드(`darkShippingPromoSection`), 통합 백화점 신뢰·출고/교환 안내·동탄 매장 카드 구현 및 좁은 미리보기 창 헤더 줄바꿈 반응형 보정.
  - **템플릿 2 A안 업그레이드 (`smartstore-template-two-mixed.mjs`, `smartstore-template-two-style.mjs`, `dongtan-editorial-magazine-20261221-v4`)**: 기존 하프-다크 매거진 차별화는 유지하면서 `GowunDodum` 폰트를 `Pretendard` + `Poppins`로 전면 업그레이드하고, 구형 `shipping-promo-*.png` 이미지를 템플릿 1과 동일한 고대비 다크 당일출고 3카드로 통일.
  - **템플릿 1·2 모두 하단 공통 브랜드 영상(제목 + MP4 첨부) 기본 제거 (`smartstore-template-one.mjs`, `smartstore-template-two-mixed.mjs`, `smartstore-detail-files.mjs`, `smartstore-detail-upload.mjs`)**: 공식 상세 원본 직후 바로 스토어 배너 → 백화점 신뢰 푸터로 연결해 모바일 세로 스크롤 약 `1,440px` 단축 및 SmartEditor ONE 동영상 업로드 지연/오류 제거(`includeVideo: false` 기본값, 명시적 `includeVideo: true` 하위 호환 유지).
  - **SEO · AEO · GEO 3단 하이브리드 네이티브 텍스트 (`smartstore-seo-text.mjs`, `smartstore-detail-upload.mjs`, `server-routes-smartstore.mjs`, `public/seo-text-extractor.js`, `public/mollie-editorial.css`)**: ① 최상단(SEO 유의어 교차 보완 + GEO 개체 선언), ② **중단 신설(`buildSmartstoreSeoMiddleText`)** — 공식 상세 PNG 직전(`officialIndex`)에 공식 핵심 포인트 + 매장 마네킹 착용 기준 + 사이즈 구성을 실제 HTML 텍스트로 자동 격리 삽입, ③ 최하단(공식 스펙 + AEO 두괄식 5문항 Q&A: 100% 정품/동탄 출고처 · 계절/소재 · 색상/사이즈/마네킹 기준 · 자연 띄어쓰기 코디 · 오전 11시 30분 주 7일 당일 발송 마감), ④ **상세 미리보기 상·하단 직접 클릭 수정 + 중단 통합 표시**: `#detailSeoTopPreview`·`#detailSeoBottomPreview`를 클릭 즉시 편집 가능한 `<textarea>` + `[저장]`·`[초기화]`·1초 자동저장(위 패널과 양방향 동기화)으로 업그레이드하고, iframe(`/smartstore-detail-preview.html`)에는 중복 없이 중단 텍스트만 표시(단독 조회 시 `?seoAll=1` 지원).
  - **탈-AI 디자인 리파인 & 사람 말투 텍스트 전면 윤문 · 마감 5종 완료 (`smartstore-template-one.mjs`, `smartstore-template-two-style.mjs`, `smartstore-seo-text.mjs`, `dongtan-editorial-clean-20261222-v5`)**: ① 둥근 SaaS 카드·검은 알약·영문 대문자 라벨 남발·포인트 선화 SVG 아이콘·컬러 팔레트 검은 스티커·어두운 3열 배송 박스를 모두 덜어내고 **여백 + 1px 헤어라인 직선 + 각진 룩북 사진 + 웜 스톤 톤 1단 당일출고 바**(템플릿 1·2 공통)로 정리, ② 하단 스토어 배너를 옛 초록색 JPG 대신 **웜 오트 배경 + 차콜 CTA + 공식 화보 우측 정밀 크롭**으로 전체 색감 100% 통일(배너 변형·링크 연결 100% 호환), ③ 동탄 매장 실제 전화번호(`031-8036-3539` · `평일 10:30~20:00 · 주말 10:30~20:30`)·교환/반품 비용(`왕복 6,000원`)·`상품 문의 · Q&A 응대`(네이버 톡톡 삭제) 복구, ④ 컬러 팔레트 2단 정렬(긴 10글자 색상명 1글자 줄바꿈 제거)·갤러리 컬러번호 `44px`/색상명 `36px` 확대·하의/원피스/롱코트 대표사진 원본 비율 유지, ⑤ 중단 포인트 문체 통일(`displaySellingPoints` 적용, `이지하게` 제거)·최하단 소재/세탁 OCR 원문 정규화(`겉감: 나일론 100%` 등)·중단/최하단 중복 제거. 핵심 12개 스위트 **71/71 통과** 및 전/후 비교 육안 검수 완료.
  - **68종(로컬 실상품 18종 + 전 품목·잡화·극한 OCR 50종 × 템플릿 1·2 동시 빌드) 초정밀 스트레스 검수 및 10개 예외 버그 일괄 수정 (`smartstore-seo-text.mjs`, `test/smartstore-seo-text.test.mjs`)**: ① 티셔츠→셔츠 오변환 차단(`026952`), ② 잡화(벨트·우산·머플러·모자·장갑·양말·가방)에서 키워드 포함 여부와 무관하게 `"입기 좋은"`/`"원단"` 대신 `"착용/휴대/들기 좋은"`/`"소재"` 및 전용 용도 Q&A 분기, ③ 겉감·충전재 동일 섬유 반복 제거 및 복합 파트 OCR(`겉감:모70폴리에스터30/안감:...`) 쉼표·요약 정제, ④ `석유계 드라이클리닝`·`찬물 단독 손세탁`·`사용 후 그늘 건조`·`오염 부위 손세탁`·`천 대고 다림질` 쪼개짐/공백 수정, ⑤ `충전재`·`웜` 겨울 계절 감지 통일, ⑥ 한국어 조사 받침(`으로/로`, `을/를`, `과/와`) 전수 검사 0건 오류 확인. **68/68 스트레스 PASS + 72/72 테스트 통과**.
  - **16,384px 초과 상세 PNG 하단 랩어라운드 버그 수정 (`smartstore-detail-files.mjs`)**: Windows Chromium GPU 텍스처 16,384px 한계로 16,384~30,000px 상세 PNG 하단이 상단 이미지로 덮어쓰기되던 문제를 육안 검수로 발견해, `12,000px` 초과 시 `4,096px` 뷰포트 스크롤 타일 분할 합성으로 영구 해결(`renderCacheKey` 자동 갱신 포함).
  - **검증**: 수정 파일 구문 검사 통과, 핵심 12개 스위트 **68/68 전부 통과**, 실제 `375908` 기준 템플릿 1·2 최종 860px 업로드 PNG 생성·분할·`read_file` 육안 검수 완료.
- **2026-12-22 새벽 (`0.1978.0` · 최신 스마트스토어 NCP iframe/편집기 호환 복구 · 수동 업로드 패키지 · 막판 텍스트 끼임 수정 · 옆트임 항시 진행 · 상/중/하단 글자 크기 16 고정 완료)**:
  - **최신 네이버 스마트스토어 비-해시 URL & NCP iframe 호환 복구 (`smartstore-detail-only.mjs`, `smartstore-detail-upload.mjs`, `smartstore-form.mjs`, `smartstore-photo-import.mjs`, `smartstore-automation.mjs`)**: 네이버 스마트스토어 최신 비-해시 경로(`/products/edit/`, `/products/copy/`, `/products/origin-list`, `/editor`)와 내부 NCP iframe(`/ncp/#/mg/`, `/ncp/#/mg-popup/editor`) 인식 복구. `wrapSmartstoreScope` `WeakMap` 싱글톤 캐시로 이어하기/자동 재시도 호환 유지 및 `waitForSmartstoreEditorInput` 전 프레임 동적 탐색·핀 고정으로 새 팝업(`/#/editor` → `/ncp/#/mg-popup/editor` 전환) 30초 타임아웃 영구 해결(실측 1.26초 통과).
  - **막판(최하단) SEO 텍스트 이미지 사이 끼임 방지 (`smartstore-detail-upload.mjs`)**: `ensureTrailingEditorTextComponent` 추가로 문서의 진짜 마지막 요소가 `.se-text`인지 확인 후, 마지막이 이미지면 해당 이미지 아래에 새 텍스트 칸(`ArrowDown`→`Enter`)을 생성해 맨 아래에만 입력하도록 수정.
  - **수동 업로드 패키지 저장 & 1줄 원클릭 복사 바 (`smartstore-manual-package.mjs`, `server.mjs`, `server-routes-smartstore.mjs`, `public/seo-text-extractor.js`, `public/app.js`, `public/mollie-editorial.css`)**: `[스마트스토어 상세페이지 만들기·저장]` 클릭 시 바탕화면 `이미지저장\<품번>_템플릿<1|2>_수동업로드\` 폴더에 20MB 이하 분할 PNG 3~4장(`01_상단_색상갤러리.png`~`04_하단_매장안내.png`) + `SEO_텍스트_상중하단_전체.txt`(상/중/하단 텍스트·배너 링크·순서 안내)를 일괄 저장하고 Windows 탐색기 자동 오픈. 상세 미리보기 하단에 `[① 상단 SEO 복사] [② 중단 포인트 복사] [③ 하단 스펙·Q&A 복사] [🔗 배너 링크 복사] [📂 저장 폴더 열기]` 1줄 바 추가.
  - **모든 상세 이미지 「옆트임(`extend`)」 항시 적용 & 상/중/하단 텍스트 글자 크기 「16(`fs16`)」 고정 (`smartstore-detail-upload.mjs`, `smartstore-seo-text.mjs`, `PROJECT.md`)**: `smartstorePartLayout`·`commitSmartstoreEditor`·`verifySmartstoreDetail` 전체를 `extend`(옆트임) 기본으로 전환. 실제 SmartEditor ONE 툴바 DOM(`button[data-name="font-size"][data-value="fs16"]`) 기반 `ensureSmartstoreEditorFontSize16`으로 상·중·하단 자동 입력 텍스트 및 미리보기 글자 크기를 16으로 고정. 핵심 8개 스위트 **66/66 통과**.
- **2026-12-22 오후 (`0.2027.0` · 체형별 사이즈 추천 가이드 정식 구현 · 템플릿 1 `v15`/템플릿 2 리파인 · 다중 PC 호환성 점검 & 회귀 버그 수정)**:
  - **체형별 사이즈 추천 가이드 정식 구현 (`smartstore-size-guide.mjs`, `public/smartstore-size-guide.js`, `server-routes-smartstore.mjs`, `shared-state-sync.mjs`, `test/smartstore-size-guide.test.mjs`)**: 보류 중이던 체형별 사이즈 추천 가이드와 편집 UI(기본 펼침·토글·초기화·멀티 PC 공유 동기화)를 정식 구현.
  - **템플릿 1(`v15`) · 템플릿 2 · SEO 텍스트 가독성 보강 (`smartstore-template-one.mjs`, `smartstore-template-two-mixed.mjs`, `smartstore-template-two-style.mjs`, `smartstore-seo-text.mjs`, `public/seo-text-extractor.js`, `smartstore-manual-package.mjs`)**: 단일 컬러 상품 `"컬러 안내"` 분기, 빈 메인문구 `<h2>` 생략, 하단 Q&A 동탄점 스태프 참고/배송·교환 안내 줄바꿈 정돈, 수동 업로드 패키지·SEO 추출기 보강.
  - **C드라이브 전용 PC 호환성 보완 & `기모` 속성 회귀 버그 수정 (`new-product-research.mjs`, `test/smartstore-resume-collection.test.mjs`, `smartstore-learned.mjs`)**:
    - `new-product-research.mjs`: `D:/` 단독 체크 → `D:/KC334/Desktop` 존재 확인으로 타 PC 안전 폴백 보강.
    - `test/smartstore-resume-collection.test.mjs`: `D:/` 고정 임시 경로 → `os.tmpdir()`로 수정해 D드라이브 없는 PC 테스트 호환 확보.
    - `smartstore-learned.mjs`: `materialFinishes` 기모 판별 시 사용자 편집 `name` 제외, 공식 원문 근거(`rawName`·`officialDescription`·`material`)만 검사하도록 수정.
  - **검증**: 전체 202개 테스트 파일(1,149건) 전수 실행 및 분류 완료(수정 반영 후 핵심 18개 스위트 **129/129 통과** · 구문 검사 통과 · 잔여 22건은 Windows 샌드박스/비관리자 symlink 제약 3건 + 구버전 레거시 스펙 테스트 19건으로 확인).
  - **다음 PC(다른 쪽) 업데이트 방법**: GitHub `main` 반영 완료 — 다른 PC에서 `상품등록기 이어서하자`(또는 `git pull --ff-only origin main`)로 즉시 최신화 가능.
- **2026-12-22 저녁 (Git PC 자동 업데이트 · 헤더 원클릭 최신화 · 스태프 이미지 4장 동기화 포함 완료)**:
  - **실행 시 자동 최신화 (`launch.ps1`)**: 바탕화면 아이콘 실행 시 4초 타임아웃 비대화형 `git fetch` → 로컬 추적 파일 수정이 없고 원격이 앞설 때만 `git pull --ff-only origin main` 수행 → 새 커밋이 반영됐고 서버가 대기 중(`!busy`)이면 자동 재기동 후 브라우저 오픈(오프라인·충돌·작업 중에는 무손상 건너뜀).
  - **원격 선행 감지 & 실행 중 원클릭 업데이트 (`github-sync.mjs`, `server.mjs`, `server-routes-ops.mjs`, `public/app.js`, `public/mybox-deploy.js`, `public/mollie-editorial.css`, `public/style.css`)**: 로컬이 깨끗하고 다른 PC만 커밋을 올린 경우 오류 대신 `update-available` 상태로 감지해 헤더에 `🔄 최신 버전 적용` 버튼 자동 표시, 클릭 시 `POST /api/github-update`로 `pull` → 서버 재시작 → 화면 자동 새로고침까지 원스톱 처리.
  - **스태프 이미지 4장 동기화 포함 (`github-sync.mjs`)**: `public/smartstore-template/staff-(female-1|female-2|male-manager|male-staff).jpg` 4장을 `publishable()`에 등록해 GitHub 및 Google Drive `최신업데이트.zip` 누락 방지. 단위 테스트 16/16 전부 통과.
- **2026-12-25 (`0.2096.0` · 템플릿 3 네이티브 단독화 전면 고도화 · 좌우 공식 로고 · 2안 다크 스토어 배너 · 주 7일 배송 차별화 · SEO/GEO/AEO·모바일 360px 최적화 · 속도 3.2배 단축 완료)**:
  - **스마트스토어 템플릿 3 네이티브 블록형 단독화 & 안정화 (`smartstore-template-three-native.mjs`, `smartstore-detail-files.mjs`, `smartstore-template-choice.mjs`, `smartstore-detail.mjs`, `smartstore-detail-upload.mjs`)**:
    - 수동 저장(`[스마트스토어 상세페이지 만들기·저장]`) 3중 오류 해결(`TEMPLATE_ASSET_BASE` 통일, `data-store-banner`·`data-store-footer`·폴백 `data-official-detail` 마커 추가, 저장 렌더 시 `.native-meta-bar` 숨김 및 `Pretendard`/`Poppins` `@font-face` 적용, 좌표 안전 폴백).
    - **최상단 공식 로고 헤더(좌 롯데백화점 · 우 지오다노)**: 미리보기·저장·실제 ONE 업로드(`860×104px` JPEG + `spacer 1줄`) 100% 통일, 로고↔텍스트 및 헤더 줄 간격 확대, 보조줄 `text-wrap: balance` 적용.
    - **디자인·소구점 리뉴얼**: 컬러 번호·컬러명 `19px → 24px` 확대, 체형별 사이즈 추천 카드 아래 중복 요약 텍스트 삭제, 구식 진녹색 배너 → **2안 딥 차콜 풀폭 사계절 공용 스토어 배너**(버건디 CTA · 링크 자동 연결) 전환, 주 7일 배송 차별화 **① 상단 1초 각인 바(대표사진 직하단 `26px`) + ②-A안 웜 스톤 7일 캘린더·타 매장 비교 카드(모바일 360px 확대 가독성)** 적용.
    - **SEO · GEO · AEO 3종 보강 (`smartstore-template-three-native.mjs`, `smartstore-seo-text.mjs`, `public/seo-text-extractor.js`)**: 최상단 유의어 교차 보완(`목폴라↔터틀넥`, `여성↔여자`, 계절어) 복구, 사용자 수동 저장 `seoTopText`/`seoBottomText` 우선 반영 + 등록기 위/아래 중복 SEO 박스 기본 접기 및 저장 시 미리보기 iframe 자동 갱신, 하단 Q&A에 사이즈 호수 기준(`S: 55(90)`)·타 매장 주말 휴무 대비 주 7일 당일 직출고 문구 보강.
    - **고속화 & 안전 격리**: 고정 카드 3장(`주7일 출고 띠`·`A안 비교 카드`·`2안 배너`) 공용 캐시(`data/smartstore-card-cache/`) + 번들 생성 병렬화로 준비 속도 **`3.61초 → 1.11초`(3.2배 단축)**, `bundleHash`에 `heroImage`·`sizeGuide`·`sellingPoints`·`templateHeadline`·`seoTopText`/`seoBottomText` 포함, 공통 브랜드 MP4 기본 제외 및 성별(`women.mp4`/`common.mp4`) 분기 복구, 다른 품번 `smartstoreDetail` 차단.
  - **Ente Auth OTP 분할 실행 다중 드라이브 자동 탐색 (`ente-auth-split.mjs`, `browser-login.mjs`)**: `G:` 고정 → `D:`~`Z:` Google Drive(`내 드라이브`/`My Drive`) 및 `portable-auth-path.txt` 자동 탐색 적용.
  - **검증**: 깨졌던 템플릿 1·2 테스트 12건 전면 정비 + 신규 회귀 테스트 추가(핵심·배포 스위트 **전부 통과**), `326921` 기준 모바일 `360px` 가로 넘침 `0건` 및 실물 컷 육안 검수 완료.
- **2026-12-26 새벽 (`0.2114.0` · 템플릿 3 클릭 직접 편집 · 스마트스토어 화면 경량화 · 동탄점 스태프 4계절 구어체 255종 멘트 및 계절 고정 완료)**:
  - **완성된 템플릿 미리보기 클릭 직접 편집 (`public/detail-preview.js`, `public/style.css`, `smartstore-template-three-native.mjs`, `server-routes-smartstore.mjs`, `server.mjs`, `channel-routing.mjs`, `test/smartstore-inline-edit.test.mjs`)**:
    - GIF는 건드리지 않고, 미리보기(작은 미리보기 원클릭 및 `상세이미지 크게 보기 · 직접 수정 ↗`)에서 **상품명/메인 제목 · 상단 소개 문구 · 핵심 소구점(수정/추가/삭제, `manual: true` 원문 보존) · 대표 히어로 사진 교체 · 색상별 착용사진(추가/교체/순서 이동/삭제, 최대 4장 자동 배치) · 하단 FAQ/안내 문구**를 클릭 즉시 수정·저장·미리보기 갱신 및 실제 업로드 번들(`bundleHash`에 `colorImages`/`displayColors` 포함)까지 100% 연동.
  - **스마트스토어 등록 화면 정리(중복·저빈도 영역 최소화) (`public/smartstore-size-guide.js`, `public/smartstore-ctr-preview.js`, `public/style.css`, `public/index.html`)**:
    - 사이즈 가이드 내 `마네킹 착용 기준 · 중간 열 제목 · 사이즈별 추천 표`를 `<details id="sizeGuideTableDetails">` 한 줄로 기본 접힘 처리(자동 계산·저장 유지).
    - 미리보기 클릭 편집과 중복되는 `📝 최상단 SEO 문구 직접 수정`, `📝 최하단 AEO Q&A 직접 수정`, `메인 제목 직접 입력` 박스 화면 숨김(내부 동기화·업로드 유지).
    - `📱 네이버 모바일 검색카드 1초 미리보기 (CTR 검수)` 기본 접힘(`open = false`)으로 변경.
  - **동탄점 스태프 한마디 4계절 구어체 255종 확장 및 계절 고정 (`smartstore-size-guide.mjs`, `public/smartstore-size-guide.js`, `server-routes-smartstore.mjs`, `test/smartstore-size-guide.test.mjs`)**:
    - 안내문/AI 투를 걷어낸 자연 구어체로 전면 개편: 사계절 공통 120종(5카테고리 × 3핏 × 8종) + 계절 특화 135종(`봄·가을` / `여름` / `겨울` × 5카테고리 × 3핏 × 3종) = **총 255종** 구축 (`detectSeason` 자동 판별, 바지 멘트 상의 표현 0건 검증, 구버전 `LEGACY_PRESET_TEXTS` 자동 교정 호환).
    - 품번별 시작 조합 자동 분산 + `🪄 다른 멘트로 바꾸기` 순환 셔플, `POST /api/smartstore-size-guide`에 `season` 저장 누락 수정으로 선택한 계절이 멘트 변경 시에도 영구 고정되도록 해결, 연속 등록용 **`📌 다음 상품도 고정`** 체크박스(`localStorage`) 추가.
  - **검증**: 신규 `smartstore-inline-edit.test.mjs` 포함 관련 테스트 전부 통과, 실제 서버(`http://127.0.0.1:58080/`) 재기동 및 Playwright 육안 검수·라이브 API 확인 완료.
  - **다음 할 일**: 다음 주 봄 신상 업로드 시 `🌸 봄·가을` + `📌 다음 상품도 고정` 및 미리보기 클릭 직접 편집 실전 사용 후, 추가로 덜어낼 UI 구역이나 원하는 계절 멘트 톤 미세 조정.
- **2026-12-28 (100가지 스타일 전체 안정점검·성능 2.9배 최적화 · SEO/AEO/GEO 가이드라인 검증 · 공홈 신상 6종 실수집 버그 수정 · 네이버 `질건조` 5중 차단 · 전체 테스트 1,171건 100% 통과 완료)**:
  - **성능 2.9배 최적화 (`apparel-tag-research.mjs`, `smartstore-seo.mjs`, `lotte-seo.mjs`, `category-catalog.mjs`, `lotte-category-bridge.mjs`)**: 100가지 스타일(실수집 65종 + 4계절·잡화·극한 엣지 35종) 전체 처리 시간 **`1,658.9ms → 574.3ms`**. 5,969개 공식 태그 사전 `WeakMap(index.tags)` 전처리 캐시 + 부정 정규식 캐싱 + 첫 글자 버킷 인덱싱(`ssTagsSeo` 6배 가속), `SEARCHAD_KIND_ANCHORS` 1차 선필터, `ALLOWED_APPAREL_DICT` 첫 글자 버킷화, 카테고리 JSON `mtime+size` 캐시 적용.
  - **100스타일·공홈 신상 6종 읽기 전용 실수집 적발 실전 버그 일괄 수정**:
    - **맨투맨→후드 오매핑 수정** (`category-catalog.mjs`, `lotte-category-bridge.mjs`): 공홈 메뉴 `맨투맨/후드` 때문에 실수집 맨투맨 3종(`026958`, `026980`, `326930`)이 후드로 분류되던 문제 해결 + `product.mjs` 자켓·모자·양말·장갑·가방 1차 분류 보강.
    - **상품명·치수·브러시드 정제** (`product.mjs`, `smartstore-template-three-native.mjs`): `koreanTitle`의 `G-MOTION`→`-`·`(2-WAY)`→`(2-)` 고아 잔해 제거 및 `19mm`/`cm` 단위 보존, 템플릿 3 메인 제목 `브러시드`→`기모` 치환.
    - **SEO · AEO · GEO 전면 보강** (`smartstore-seo-text.mjs`, `smartstore-template-three-native.mjs`, `detail-html.mjs`, `smartstore-seo.mjs`, `lotte-seo.mjs`): `버튼다운`→겨울 패딩/`긴팔티` 오판 및 `비기모`→기모/겨울 오판 차단, `자켓+재킷`·`가디건+카디건` 동의어 중복 차단, 상단 2줄 어근 절단 괴어(`면반`·`일자 면`·`상의`·`코튼`) 차단, 구버전 `■` `seoBottomText` 템플릿 3 자동 업그레이드(`026982`), 콘텐츠 이미지 `alt` 한국어 상품명화, AEO 세탁 Q&A 및 사이즈 8개 표기 확대, 스마트스토어·롯데ON 동탄점 NAP(`동탄역로 160 · 031-8036-3539 · 주 7일 오전 11시 30분`) 통일.
    - **공홈 실수집 P0 버그 수정**: `notice.mjs` 단독 `세탁불가`·`햇빛건조` 인식(`436503` 차단 해결), `smartstore-learned.mjs` 코디 문구로 인한 셔츠→`데님`·반바지→`소매기장: 민소매` 오매핑 차단 + `천연가죽` 추가, `lotte-seo.mjs` 핀버클 벨트→`자동`·볼캡→`비니`/`레귤러핏`·단품→`세트`·접이식→`장우산`·여름 반팔→`가을` 차단, `server-routes-seo.mjs` `pickDistinctTopKeywords` 인자 순서 수정, `smartstore-template-three-native.mjs` `resolveOfficialKeys` detail 부재 시 고시 누락 수정, `public/detail-preview.js` 인라인 제목 수정 시 `rememberProductField` 동기화.
  - **네이버 금칙어 오탐(`질건조`) 5중 원천 차단 (`notice.mjs`, `washing-icons.mjs`, `smartstore-learned.mjs`, `smartstore-seo-text.mjs`, `smartstore-template-three-native.mjs`, `detail-html.mjs`)**: `천 대고 다림질(80~120℃), 건조기 금지`·`다림질 건조금지` 등 실수집 19종(30%)에서 발생하던 `질건조` 오탐을 `기계건조 금지`로 자동 정화해 260개 출력 경로 전수 0건 달성.
  - **레거시 테스트 71건(34개 파일) 전면 정비 + 신규 회귀 테스트 추가 (`test/stability-100-styles.test.mjs`, `test/washing.test.mjs`)**: 전체 `npm test` **205개 파일 · 1,171 / 1,171 전부 통과(실패 0건)** 달성.
  - **다음 할 일**: 실제 판매처(스마트스토어·롯데ON) 봄 신상 업로드 시 첫 1건 화면 확인, 필요 시 `4계절 네이버 공식 태그 사전 확장 학습`에서 잡화 씨앗어 추가 수집 및 지오다노 표준 세탁 아이콘(`washing-icon-library.json`) OCR 보강.







