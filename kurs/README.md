# SODA A2 · B1 · B2 · C1 공통 코드 (kurs/)

네 과정 웹앱(SODA-A2 · SODA-B1 · SODA-B2 · SODA-C1, 모두 62챕터)은 화면과 동작을 이 폴더의 파일 한 벌로 함께 씁니다(2026-12-23부터). 여기서 한 번 고치면 모든 챕터에 적용됩니다. 과정 저장소에는 챕터 목록과 잠긴 본문 · 음원만 있습니다.

비밀번호와 잠금을 푼 본문은 어느 저장소에도 올리지 않습니다.

## 파일

| 파일 | 맡은 일 |
|---|---|
| `shell.js` | 표지, 챕터 목록, 비밀번호 화면, 챕터 읽기 화면(인쇄 · 글씨 크기 막대). 본문과 음원 풀기, 학생용 · 선생님용 Arbeitsblatt, 본문에 넣는 보조 코드(글씨 크기, 인쇄, 양쪽 정렬, 낱말 카드 섞기, 학습 저장 연결) |
| `start.css` | 표지 · 목록 · 비밀번호 화면 |
| `kapitel.css` | 챕터 본문(Explikation · Arbeitsblatt · Übungen) |
| `kapitel.js` | 챕터의 파트 전환과 음원 플레이어(`window.SODA`), Explikation, Übungen의 쓰기 과제(`SODA_W`)와 직접 쓰는 문항(`SODA_T`) |
| `uebungen.js` | Übungen 화면: 4일 학습 플랜, 문항, 듣기 루틴, 저장, 제출하기 |
| `react.js` | React 18.3.1 |
| `fonts.css`, `fonts/` | 글꼴(Source Serif 4, Noto Sans KR). 화면에 나온 글자가 든 조각만 받습니다 |
| `logo.png` | 학원 로고 |

## 고친 뒤에 할 일

`shell.js`의 `V`를 올립니다(예: `'20261223'` → 고친 날짜). 챕터 안에서 부르는 공통 파일 주소에 `?v=V`로 붙어, 학생 브라우저가 새 파일을 받습니다. 과정 `index.html`이 부르는 `shell.js` · `start.css` · `fonts.css`는 GitHub Pages 캐시 때문에 최대 10분 뒤에 바뀝니다.

`kapitel.js` · `uebungen.js`의 모양이 챕터 본문과 함께 바뀌는 경우에는 이 저장소를 먼저 올리고, 사이트에 반영된 것을 확인한 뒤 과정 저장소를 올립니다.

## 과정 저장소

`index.html`에는 두 가지만 있습니다.

- `<script id="meta">`: 챕터 목록. `[{no, title, topic, aad, text, audio:[{id, file}]}]`
- `window.SODA_KURS = {lv, admin}`: `lv`는 `A2` · `B1` · `B2` · `C1`. `admin:[처음, 끝]`은 관리자 기기(주소 뒤에 `?admin=on`)에서 한 번 넣은 비밀번호를 기억하는 챕터 범위입니다(B1 21–24, C1 전체).

잠긴 파일의 형식:

- `NN text.bin`: `salt(16) + iv(12) + AES-256-GCM(gzip(본문 HTML))`. 추가 인증 값(AAD)은 목록의 `aad`(예: `SODA-B1-03`)
- 음원 `NN ….bin`: `iv(12) + AES-256-GCM(mp3)`. AAD는 `aad + '-' + 음원 id`(예: `SODA-B1-03-listening-1`)
- 열쇠: `scrypt(비밀번호, salt, N=65536, r=8, p=1, 32바이트)`. 음원도 본문과 같은 열쇠를 씁니다. **본문을 다시 잠글 때 salt를 그대로 두고 iv만 새로 만듭니다.** salt나 비밀번호를 바꾸면 그 챕터의 음원도 모두 다시 잠가야 합니다.

## 챕터 본문

본문에는 자료와 설정만 있습니다.

- `<script id="sda-data">`: Explikation. `sentences:[{n, level, why, de, ko, t:[시작, 끝], grammar, vocab, coll, points}]`. `t`는 원문 음원에서 그 문장이 나오는 때(초)입니다. `audio`가 참이면 원문 듣기가 나오고, `aid`가 `reading-ueb`이면 Übungen 독해 음원을 같이 씁니다. `skey`는 「학습 완료」 저장 이름입니다(없으면 제목).
- `<section id="v-arb">`: Arbeitsblatt(HTML). 정답은 `.a5-an`, 교사용 내용은 `.a5-teacher` · `.teacher-only`로 두면 학생용에서 빠집니다.
- `window.EXERCISE_DATA`: Übungen 문항. 객관식 `ans`는 정답 글자(`a`–`d`), 직접 쓰는 문항의 `a`와 작문 앞 단편 문제의 `ans`는 맞는 답의 목록입니다. 단편 문제의 `alt`에는 맞게 처리하지만 「정답 보기」에는 보이지 않는 답을 둡니다.
- `window.SODA_UEB`: Übungen 설정

| 이름 | 뜻 |
|---|---|
| `level`, `no` | 과정과 챕터 번호 |
| `key`, `name` | 답안과 이름을 저장하는 localStorage 이름. **바꾸면 학생이 푼 답이 보이지 않습니다** |
| `old` | 문항을 다시 짜기 전의 답을 옮기는 표(`key` 예전 이름, `m` 파트마다 예전 번호 → 새 번호, `rt` 듣기 루틴) |
| `reading`, `title` | 독해 제목, 제출 메일의 제목 |
| `tm` | 권장 시간(분): `lv` 독해 다섯 단계, `gr` 문법, `sa` 문장 만들기, `wo` 어휘, `ho` 듣기, `sch` 작문 세 단계 |
| `speak` | 말하기 연습(SODA Sprechen) 주소, 시간, 도움이 되는 표현 |
| `listen` | 듣기 루틴 단계. 없으면 세 단계(전체 듣기 → 내용 듣기 → 지문 확인) |

- `<script id="b64-음원id"><!--SODA-AUDIO-음원id--></script>`: 음원 자리. 음원은 챕터를 열 때 받지 않고, 재생할 때 `shell.js`의 `window.SODA_AUDIO`가 하나씩 받아 풉니다.

공통 파일로 나누기 전의 방식(코드와 글꼴이 본문에 들어 있고 음원을 끼워 넣는 HTML)으로 만든 챕터도 열립니다(`inlineOld`). 다만 여는 데 오래 걸리므로 새 챕터는 위의 구성으로 만듭니다.

## 저장과 제출

- 답 `key`, 풀이 기록 `key_log`(처음 고른 답, 바꾼 기록, 시각), 화면 상태와 제출 기록 `key_ui`, 이름 `name`, Arbeitsblatt `soda-ans|…` · `soda-me|…` · `*_ab_v1_*`. 포탈에 로그인한 학생의 값은 `sync.js`가 서버에 올립니다.
- B1 17과 B2 17은 제목이 같아 예전에는 같은 이름에 저장되었습니다. B2 17은 `museum_b2_…`를 씁니다.
- 제출하기는 Google Apps Script로 보내고 답이 `ok`일 때만 「제출되었습니다」를 보입니다. 확인하지 못했으면 그렇게 알리고 같은 답안을 다시 보낼 수 있게 합니다.

## 고친 뒤 확인할 것

- 네 과정에서 하나씩: 열기, 새로고침 뒤 같은 파트로 돌아오는지, 답이 남아 있는지, 음원 재생과 문장 듣기, 제출 안내
- 컴퓨터와 휴대폰 너비(360px)에서 가로로 넘치는 곳이 없는지
- 학생용 Arbeitsblatt에 정답이 없는지, 선생님용(`?lehrer=1`, 관리자 화면의 버튼)에는 있는지
- 인쇄: Explikation은 제목과 독일어 본문만, Arbeitsblatt는 적은 답과 빈 줄
