/* SODA 과정 Übungen 앱 (A2·B1·B2·C1 64개 챕터가 함께 쓴다)
   자료는 챕터 본문의 window.EXERCISE_DATA(문항), 챕터마다 다른 값은 window.SODA_UEB(저장 이름 · 권장 시간 · 제출 제목 · 말하기 연습)에서 읽는다.
   쓰기 과제는 kapitel.js 의 SODA_W, 직접 쓰는 문항은 SODA_T 가 그린다. 고친 뒤에는 shell.js 의 V 를 올린다.
   듣기는 예측 → 듣기 → 문제 → 지문 확인 → 성찰 순서다. 스크립트는 문제를 다 푼 뒤에 열린다(2026-12).
   문장 만들기 문항에 k(정답 순서의 카드와 자리 표시)가 있으면 kapitel.js 의 SODA_T.Ord 가 「확인하기」를 붙여 그린다.
   저장: localStorage[key] 답 {파트:{번호:답}}, key_log 풀이 기록 {파트:{번호:{f 처음, l 마지막, v1 처음 고른 답, ch 바꾼 기록}}}, key_ui 화면 설정 · 마지막 제출 */
(function () {
  'use strict';
  /* ───── 설정: 챕터마다 다른 것은 window.SODA_UEB 에 있다 ───── */
  const CFG = window.SODA_UEB;
  const h = React.createElement;
  const DATA = window.EXERCISE_DATA;
  const SECS = DATA.sections || [];
  const secOf = id => SECS.find(s => s.id === id);

  /* ───── 말하기 연습 카드 ───── */
  const readSpeak = () => { try { return JSON.parse(localStorage.getItem('soda-sprechen:ueb:' + CFG.speak.exam) || 'null'); } catch (e) { return null; } };
  const SPEAK_INFO = [CFG.speak.intro,
    '학습 포탈에 로그인했으면 바로 열립니다(아니면 받은 아이디·비밀번호로 로그인). 마이크가 있는 기기에서 하십시오. 챕터마다 2회까지 연습할 수 있고, 더 필요하면 선생님께 말씀해 주십시오.',
    '대화는 녹음됩니다. 연습이 끝난 화면에서 다시 듣고 WAV 파일로 내려받을 수 있습니다. 내려받지 않으면 그 화면을 나가거나 창을 닫을 때 녹음이 자동으로 지워집니다. 녹음은 서버에 저장되지 않고 선생님께 제출되지도 않습니다.',
    '연습이 끝나면 이 탭으로 돌아오십시오. 연습 기록과 평가 결과는 아래 「제출하기」를 누를 때 다른 과제와 함께 제출됩니다.'];
  /* 말하기 연습은 비밀번호로 연 챕터에서만 됩니다: 링크를 누르는 순간 챕터 화면(shell.js 의 SODA_SPRECHEN)이 이 챕터를 연 것을 말하기 앱에 넘깁니다 */
  const passOn = () => { try { if (window.parent !== window && window.parent.SODA_SPRECHEN) window.parent.SODA_SPRECHEN(); } catch (e) { } };
  const SpeakCard = () => {
    const [rec, setRec] = React.useState(readSpeak);
    React.useEffect(() => {
      const f = () => setRec(readSpeak());
      window.addEventListener('focus', f); window.addEventListener('storage', f); document.addEventListener('visibilitychange', f);
      return () => { window.removeEventListener('focus', f); window.removeEventListener('storage', f); document.removeEventListener('visibilitychange', f); };
    }, []);
    const G = CFG.speak.groups || [];
    const st = rec ? '저장된 연습 기록: ' + rec.attempts + '회' + (rec.evaluated ? ' (평가 포함)' : '') + ' · 「제출하기」를 누르면 함께 제출됩니다.' : '아직 저장된 연습 기록이 없습니다.';
    return h('div', { className: 'spk-card' },
      h('div', { className: 'spk-top' }, h('span', { className: 'spk-badge' }, 'Tag 4 · 4일차'), h('strong', { className: 'spk-title' }, '회화 · 말하기 연습 · 약 ' + CFG.speak.min + '분')),
      h('ul', { className: 'spk-info' }, SPEAK_INFO.map((t, i) => h('li', { key: i }, t))),
      G.length ? h('div', { className: 'spk-help' }, h('b', null, '도움이 되는 표현'), G.map((g, i) => h('div', { key: i, className: 'spk-g' },
        h('div', { className: 'spk-gl' }, g[0]),
        h('div', { className: 'spk-chips' }, g[1].map((x, j) => h('span', { key: j, className: 'spk-chip', lang: 'de' }, x[0], h('span', { lang: 'ko' }, x[1]))))))) : null,
      h('div', { className: 'spk-foot' },
        h('p', { className: 'spk-st', style: { color: rec ? '#2F6B4F' : '#7A5C26' } }, st),
        h('a', { className: 'spk-go', href: CFG.speak.href, target: '_blank', rel: 'noopener', onPointerDown: passOn, onClick: passOn }, '말하기 연습 열기')));
  };
  /* ───── 시험 유형 연습 카드(선택) ─────
     챕터의 작문은 의견 글, 말하기는 챕터 주제 대화다. 메일 쓰기와 시험 방식의 말하기는 Lehrwerk 의 쓰기 훈련(schreibtraining)과 말하기 연습(sprechen)으로 이어 준다.
     시험 방식의 말하기(모의고사)는 자격증 대비반에만 열려 있다(2026-12-27). 그 시험이 열린 학생에게만 카드를 보인다: 말하기 앱과 학습 포탈이 로그인할 때 적어 둔 'soda-sprechen:zert'.
     PR_CH: 챕터 → [쓰기 훈련 과제, 말하기 시험, Teil, 이름] · PR_W: 쓰기 훈련 과제 → [제목, 유형, 분, 단어 수](schreibtraining/data/chapters.js 와 같게) */
  const PR_CH = {
    'a2-01': ['a2-01', 'goethe-a2', 2, '사는 곳 이야기하기'],
    'a2-02': ['a2-06', 'goethe-a2-5', 3, '일요일 자전거 여행 시간 정하기'],
    'a2-03': ['a2-02', 'goethe-a2-4', 2, '건강 유지 방법 이야기하기'],
    'a2-04': ['a2-03', 'goethe-a2-7', 3, '친구 선물을 살 시간 정하기'],
    'a2-05': ['a2-07', 'goethe-a2-2', 2, '생일 이야기하기'],
    'a2-06': ['a2-11', 'goethe-a2-4', 2, '가족과 함께 하는 일 이야기하기'],
    'a2-07': ['a2-15', 'goethe-a2-6', 2, '친구 · 가족과 연락하는 방법 이야기하기'],
    'a2-08': ['a2-08', 'goethe-a2-9', 2, '독일어 공부 방법 이야기하기'],
    'a2-09': ['a2-13', 'goethe-a2-8', 2, '좋아하는 음식 이야기하기'],
    'a2-10': ['a2-14', 'goethe-a2-7', 2, '출퇴근 · 통학 이야기하기'],
    'a2-11': ['a2-20', 'goethe-a2-8', 3, '호수로 자전거 타러 갈 시간 정하기'],
    'a2-12': ['a2-10', 'goethe-a2-3', 3, '방을 꾸밀 시간 정하기'],
    'a2-13': ['a2-04', 'goethe-a2-9', 2, '장보는 곳과 방법 이야기하기'],
    'a2-14': ['a2-12', 'goethe-a2', 2, '휴대폰 사용 이야기하기'],
    'a2-15': ['b1-13', 'goethe-a2-4', 3, '카이저 씨를 도울 시간 정하기'],
    'a2-16': ['a2-05', 'goethe-a2-6', 2, '야외에서 하는 일 이야기하기'],
    'a2-17': ['a2-17', 'goethe-a2-3', 2, '평범한 하루 이야기하기'],
    'a2-18': ['a2-09', 'goethe-a2-10', 2, '지난 휴가 이야기하기'],
    'b1-01': ['b1-06', 'goethe-b1-6', 1, '시험공부 함께 계획하기'],
    'b1-02': ['b1-05', 'goethe-b1-3', 2, '어린이의 개인 휴대전화'],
    'b1-03': ['b1-10', 'goethe-b1-9', 1, '친구 이사 함께 계획하기'],
    'b1-04': ['b1-09', 'goethe-b1-5', 2, '직접 요리 또는 간편 조리식'],
    'b1-05': ['b1-15', 'goethe-b1-6', 2, '재택근무'],
    'b1-06': ['b1-14', 'goethe-b1-5', 2, '노후의 거주'],
    'b1-07': ['b1-12', 'goethe-b1-3', 2, '도시 생활 또는 시골 생활'],
    'b1-08': ['b1-04', 'goethe-b1-9', 2, '일상에서 플라스틱 줄이기'],
    'b1-09': ['b1-13', 'goethe-b1-8', 1, '입원한 이웃을 도울 계획 세우기'],
    'b1-10': ['b1-08', 'goethe-b1-2', 2, '온라인 쇼핑 또는 매장 쇼핑'],
    'b1-11': ['b1-01', 'goethe-b1', 2, '집에서 보내는 휴가'],
    'b1-12': ['b1-02', 'goethe-b1-9', 2, '큰 결혼식 또는 작은 잔치'],
    'b1-13': ['b1-15', 'goethe-b1-10', 2, '혼자 여행하기'],
    'b1-14': ['b1-06', 'goethe-b1-7', 2, '종이책 또는 전자책'],
    'b1-15': ['b1-09', 'goethe-b1-8', 2, '인터넷에서 친구 사귀기'],
    'b1-16': ['b1-04', 'goethe-b1-2', 2, '동호회 운동 또는 혼자 운동'],
    'b1-17': ['b1-05', 'goethe-b1-4', 1, '친구의 주말 방문 함께 계획하기'],
    'b1-18': ['b1-14', 'goethe-b1-7', 1, '자전거 여행 함께 계획하기'],
    'b1-19': ['b1-08', 'goethe-b1', 1, '벼룩시장 판매대 함께 계획하기'],
    'b1-20': ['b1-13', 'goethe-b1-7', 2, '학생의 아르바이트'],
    'b1-21': ['b1-01', 'goethe-b1-10', 1, '깜짝 파티 함께 계획하기'],
    'b1-22': ['b1-10', 'goethe-b1-4', 2, '어린이 용돈'],
    'b1-23': ['b1-12', 'goethe-b1-2', 1, '송별회 함께 계획하기'],
    'b1-24': ['b1-02', 'goethe-b1-3', 1, '이웃 잔치 함께 계획하기'],
    'b2-01': ['b2-06', 'telc-b2-5', 1, '오래 준비한 시험'],
    'b2-02': ['b2-03', 'telc-b2-2', 2, '현금은 사라질까?'],
    'b2-03': ['b2-05', 'telc-b2', 1, '독일어 외에 배운 언어'],
    'b2-04': ['b2-14', 'telc-b2-4', 1, '어린 시절의 놀이'],
    'b2-05': ['b2-01', 'telc-b2', 2, '모두에게 사회봉사 의무를?'],
    'b2-06': ['b2-09', 'telc-b2-4', 2, '소셜 미디어는 16세부터?'],
    'b2-07': ['b2-15', 'telc-b2', 1, '내 도시 · 동네의 변화'],
    'b2-08': ['b2-08', 'telc-b2-5', 1, '이웃'],
    'b2-09': ['b2-10', 'telc-b2-3', 2, '도시 전체를 시속 30km로?'],
    'b2-10': ['b2-13', 'telc-b2-3', 1, '언어 · 문화 때문에 생긴 오해'],
    'b2-11': ['b2-06', 'telc-b2-5', 2, '불꽃놀이는 시에서만?'],
    'b2-12': ['b2-12', 'telc-b2-4', 1, '바꾼 습관'],
    'b2-13': ['b2-04', 'telc-b2-2', 1, '삶을 바꾼 결정'],
    'b2-14': ['b2-05', 'telc-b2-6', 2, '일요일에도 장보기?'],
    'b2-15': ['b2-15', 'telc-b2-3', 1, '고향의 전통'],
    'b2-16': ['b2-01', 'telc-b2-2', 1, '다녀온 전시'],
    'b2-17': ['b2-19', 'telc-b2-4', 1, '도움이 된 조언'],
    'b2-18': ['b2-13', 'telc-b2-6', 1, '본 영화'],
    'b2-19': ['b2-10', 'telc-b2-7', 1, '관람한 스포츠 경기'],
    'b2-20': ['b2-03', 'telc-b2-7', 2, '버스 · 기차 요금을 없앨까?'],
    'b2-21': ['b2-17', 'telc-b2-5', 1, '좋게 끝난 다툼'],
    'c1-01': ['c1-07'],
    'c1-02': ['c1-04']
  };
  const PR_W = {
    'a2-01': ['친구에게 이사 소식 전하기', 'Goethe-Zertifikat A2 쓰기와 같은 유형', 15, '40–60'],
    'a2-02': ['선생님께 결석 알리기', 'Goethe-Zertifikat A2 쓰기와 같은 유형', 15, '40–60'],
    'a2-03': ['선물에 고맙다고 답장하기', 'Goethe-Zertifikat A2 쓰기와 같은 유형', 15, '40–60'],
    'a2-04': ['중고 거래 광고에 문의하기', 'Goethe-Zertifikat A2 쓰기와 같은 유형', 15, '40–60'],
    'a2-05': ['친구들에게 나들이 제안하기', 'Goethe-Zertifikat A2 쓰기와 같은 유형', 15, '40–60'],
    'a2-06': ['늦는다고 알리는 문자 쓰기', 'Goethe-Zertifikat A2 쓰기 Teil 1(SMS)과 같은 유형', 10, '20–30'],
    'a2-07': ['상사의 초대에 답장하기', 'Goethe-Zertifikat A2 쓰기 Teil 2와 같은 유형', 15, '35–50'],
    'a2-08': ['집주인에게 고장 알리기', 'Goethe-Zertifikat A2 쓰기 Teil 2와 비슷한 유형 · 독일 생활에서 자주 쓰는 메일', 15, '40–60'],
    'a2-09': ['친구에게 휴가 이야기 전하기', 'Goethe-Zertifikat A2 쓰기와 같은 분량 · 지난 일을 현재완료로 전하는 연습', 15, '40–60'],
    'a2-10': ['강좌에 등록 문의하기', 'Goethe-Zertifikat A2 쓰기 Teil 2와 비슷한 유형', 15, '40–60'],
    'a2-11': ['시험에 붙은 친구 축하하기', 'Goethe-Zertifikat A2 쓰기와 같은 분량 · 축하 카드와 메시지에 그대로 쓸 수 있는 표현', 15, '40–60'],
    'a2-12': ['분실물 센터에 메일 쓰기', 'Goethe-Zertifikat A2 쓰기 Teil 2와 비슷한 유형 · 독일 생활에서 쓰는 분실물 문의', 15, '40–60'],
    'a2-13': ['동료에게 근무 바꿔 달라고 부탁하기', 'Goethe-Zertifikat A2 쓰기 Teil 2와 같은 유형 · 아르바이트·직장에서 자주 쓰는 메시지', 15, '40–60'],
    'a2-14': ['파티에 오는 친구에게 길 알려 주기', 'Goethe-Zertifikat A2 쓰기와 같은 분량 · 집으로 오는 길을 알려 주는 메일', 15, '40–60'],
    'a2-15': ['게시판에 영화 추천 글 쓰기', 'Goethe-Zertifikat A2 쓰기와 같은 분량 · 수업 게시판·SNS에 올리는 짧은 추천 글', 15, '40–60'],
    'a2-17': ['친구에게 새 일자리 이야기하기', 'Goethe-Zertifikat A2 쓰기와 같은 분량 · 친구에게 근황을 전하는 이메일', 15, '40–60'],
    'a2-20': ['마중 부탁하며 생김새 설명하기', 'Goethe-Zertifikat A2 쓰기와 같은 분량 · 사람의 생김새를 설명하는 연습', 15, '40–60'],
    'b1-01': ['집들이 초대에 답장하기', 'telc Deutsch B1 · Goethe-Zertifikat B1 개인 이메일 유형', 25, '80–110'],
    'b1-02': ['이웃에게 파티 알리고 부탁하기', 'telc Deutsch B1 반격식 편지 유형', 25, '80–110'],
    'b1-04': ['친구에게 경험 전하기', 'Goethe-Zertifikat B1 쓰기 Aufgabe 1과 같은 유형', 20, '80–110'],
    'b1-05': ['정보를 요청하는 격식 메일 쓰기', 'telc Deutsch B1 · DTZ 쓰기처럼 요구 사항 네 가지에 답하는 문의 메일 유형', 30, '80–110'],
    'b1-06': ['약속을 정중하게 취소하기', 'Goethe-Zertifikat B1 쓰기 Aufgabe 3과 같은 유형', 15, '40–60'],
    'b1-08': ['고장 난 물건에 대해 항의 메일 쓰기', 'telc Deutsch B1 · DTZ 쓰기의 항의(Reklamation) 유형', 30, '80–110'],
    'b1-09': ['고민하는 친구에게 조언하기', 'telc Deutsch B1 · Goethe-Zertifikat B1 개인 이메일 유형', 25, '80–110'],
    'b1-10': ['집 광고에 문의 메일 쓰기', 'telc Deutsch B1 · DTZ 쓰기처럼 요구 사항 네 가지에 답하는 메일 유형 · 독일에서 집을 구할 때 쓰는 메일', 30, '80–110'],
    'b1-12': ['관리 회사에 소음 문제 알리기', 'telc Deutsch B1 · DTZ 쓰기의 격식 편지 유형 · 독일 생활에서 실제로 쓰는 메일', 30, '80–110'],
    'b1-13': ['동물 보호소에 봉사 지원 메일 쓰기', 'telc Deutsch B1 격식 편지 유형 · 봉사·아르바이트에 지원하는 짧은 메일', 30, '80–110'],
    'b1-14': ['반 소식지에 고향 명절 소개하기', '수업 소식지·발표 원고로 쓰는 소개 글 · telc·Goethe B1 쓰기와 같은 분량', 25, '80–110'],
    'b1-15': ['상사에게 휴가 신청하기', 'Goethe-Zertifikat B1 쓰기 Aufgabe 3과 같은 유형', 15, '40–60'],
    'b2-01': ['온라인 쇼핑몰에 항의 편지 쓰기', 'telc Deutsch B2 쓰기(Schriftlicher Ausdruck) 항의 편지 유형', 30, '140–180'],
    'b2-03': ['상사에게 사정 알리고 제안하기', 'Goethe-Zertifikat B2 쓰기 Teil 2와 같은 유형', 25, '100–140'],
    'b2-04': ['지원 편지(Anschreiben) 쓰기', '독일어권에서 일자리·아르바이트·인턴에 지원할 때 쓰는 Anschreiben', 35, '150–200'],
    'b2-05': ['신문 기사에 독자 편지 쓰기', '기사를 읽고 편집부에 의견을 보내는 독자 편지(Leserbrief) 유형', 30, '150–190'],
    'b2-06': ['교육 과정에 대해 자세히 문의하기', 'telc Deutsch B2 쓰기(Schriftlicher Ausdruck) 정보 요청(Bitte um Informationen) 유형', 30, '140–180'],
    'b2-08': ['광고와 달랐던 어학연수에 항의하기', 'telc Deutsch B2 쓰기(Schriftlicher Ausdruck) 항의 편지 유형 · 광고와 실제를 비교하는 과제', 30, '140–180'],
    'b2-09': ['그래프를 설명하고 내 생각 쓰기', 'B2 수업과 대학 준비 과정에서 쓰는 그래프 설명 유형 · C1 그래프 설명의 앞 단계', 30, '130–170'],
    'b2-10': ['계약 해지 통지서 쓰기', '독일 생활에서 실제로 쓰는 해지 통지서(Kündigung) · 헬스장, 휴대폰, 보험 계약에 그대로 쓸 수 있는 형식', 20, '90–130'],
    'b2-12': ['휴가 전 동료에게 업무 인계 메일 쓰기', 'Goethe-Zertifikat B2 쓰기 Teil 2(직장 메시지)와 비슷한 유형 · 직장에서 실제로 쓰는 메일', 25, '100–140'],
    'b2-13': ['어학연수 기관 후기 쓰기', '여행·교육 사이트에 올리는 후기(Rezension) · B2 수업에서 쓰는 평가 글', 30, '130–170'],
    'b2-14': ['고객 항의에 답장 쓰기', 'telc Deutsch B2 쓰기의 격식 편지 유형 · 직장에서 고객에게 쓰는 답장', 30, '140–180'],
    'b2-15': ['시청에 공동 텃밭 만들기 제안하기', '관청·단체에 보내는 격식 제안 편지 · telc Deutsch B2 쓰기의 격식 편지와 같은 분량', 35, '150–190'],
    'b2-17': ['업무 실수를 상사에게 알리고 사과하기', 'Goethe-Zertifikat B2 쓰기 Teil 2와 같은 유형', 25, '100–140'],
    'b2-19': ['관리비 정산에 대해 문의하기', 'telc Deutsch B2 쓰기의 격식 편지 유형 · 독일 생활에서 실제로 쓰는 편지', 30, '140–180'],
    'c1-04': ['글 요약하기', '대학 과제에서 쓰는 요약문 · digital TestDaF 쓰기 Aufgabe 2(글과 그래프 요약)에 필요한 요약 연습', 35, '80–110'],
    'c1-07': ['결정에 이의 제기하기', '독일 대학과 관청의 결정에 이의를 제기하는 격식 서한(Widerspruch) · 대학 생활에서 실제로 쓰는 글', 30, '140–190']
  };
  const PR_TEIL = { 'goethe-a2': ['Goethe-Zertifikat A2', { 2: '내 이야기 하기', 3: '함께 계획하기' }], 'goethe-b1': ['Goethe-Zertifikat B1', { 1: '함께 계획하기', 2: '주제 발표' }], 'telc-b2': ['telc Deutsch B2', { 1: '경험 발표', 2: '토론' }] };
  const PR_KEY = { 'goethe-a2': 'Goethe-A2', 'goethe-b1': 'Goethe-B1', 'telc-b2': 'telc-B2' };
  const zertOf = () => { try { return JSON.parse(localStorage.getItem('soda-sprechen:zert') || '[]') || []; } catch (e) { return []; } };
  const LW = 'https://sophiadeutschakademie.github.io/SODA-Lehrwerk/';
  const PR = PR_CH[String(CFG.speak.exam || '').replace(/^ueb-/, '')];
  const PrCard = ({ kind }) => {
    let title, meta, desc, href, go;
    if (kind === 'w') {
      const w = PR && PR_W[PR[0]];
      if (!w) return null;
      const t = (secOf('schreiben2') || { tasks: [] }).tasks[0] || {};
      title = '다른 글 쓰기 · ' + w[0];
      meta = w[1] + ' · ' + w[2] + '분 · ' + w[3] + '단어';
      desc = '위의 작문은 ' + String(t.ko || '의견 글').split(' –')[0] + '입니다. 메일처럼 다른 종류의 글은 「쓰기 훈련」에서 연습합니다. 글의 구성, 표현, 모범 답안이 있고, 쓴 글은 그 화면에서 선생님께 제출할 수 있습니다.';
      href = LW + 'schreibtraining/#/' + PR[0].replace('-', '/');
      go = '쓰기 훈련 열기';
    } else {
      if (!PR || !PR[1]) return null;
      const m = PR[1].match(/^([a-z]+-[a-z]\d)(?:-(\d+))?$/), T = m && PR_TEIL[m[1]];
      if (!T || zertOf().indexOf(PR_KEY[m[1]]) < 0) return null;
      title = '시험 말하기 · ' + PR[3];
      meta = T[0] + ' · Modelltest ' + (m[2] || 1) + ' · Teil ' + PR[2] + ' ' + T[1][PR[2]];
      desc = '위의 말하기 연습은 이 과의 주제로 대화하는 연습입니다. 시험과 같은 방식은 「말하기 실전 연습」에서 연습합니다. 열린 화면에서 Teil ' + PR[2] + (PR[2] === 2 ? '를' : '을') + ' 고르십시오.';
      href = LW + 'sprechen/#' + PR[1];
      go = '시험 말하기 열기';
    }
    return h('div', { className: 'spk-card pr-card' },
      h('div', { className: 'spk-top' }, h('span', { className: 'spk-badge' }, '선택'), h('strong', { className: 'spk-title' }, title)),
      h('p', { className: 'pr-meta' }, meta),
      h('p', { className: 'pr-desc' }, desc),
      h('div', { className: 'pr-foot' }, h('a', { className: 'pr-go', href: href, target: '_blank', rel: 'noopener' }, go)));
  };
  const DE = {
    fontFamily: 'var(--serif)'
  };
  const CHK = (size, sw) => React.createElement('svg', {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: sw || 3,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true
  }, React.createElement('path', {
    d: 'M5 12.5l4.5 4.5L19 7.5'
  }));
  const LOCK = size => React.createElement('svg', {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true
  }, React.createElement('rect', {
    x: 5,
    y: 11,
    width: 14,
    height: 9,
    rx: 2
  }), React.createElement('path', {
    d: 'M8 11V8a4 4 0 0 1 8 0v3'
  }));
  const SECTION_ICONS = SECS.map((s, i) => { const m = /^Teil\s+(\d+[a-z]?)/.exec(s.title || ''); return m ? m[1] : String(i + 1); });
  const SECTION_COLORS = SECS.map(() => '#2E3A55');
  const SectionNav = ({
    sections,
    current,
    onSelect,
    answeredCounts
  }) => {
    const navRef = React.useRef(null);
    React.useEffect(() => {
      const n = navRef.current;
      if (!n) return;
      const b = n.children[current];
      if (!b) return;
      n.scrollTo({
        left: Math.max(0, b.offsetLeft - (n.clientWidth - b.offsetWidth) / 2),
        behavior: 'smooth'
      });
    }, [current]);
    const navStyle = {
      display: 'flex',
      gap: 6,
      padding: '12px 20px',
      overflowX: 'auto',
      background: '#fff',
      borderBottom: '1px solid var(--border)',
      position: 'sticky',
      top: 'var(--bar-h)',
      zIndex: 70,
      scrollbarWidth: 'none'
    };
    return React.createElement('nav', {
      style: navStyle,
      className: 'section-nav',
      'aria-label': 'Übungen 파트',
      ref: navRef
    }, sections.map((sec, i) => {
      const active = i === current;
      const total = getTotalForSection(sec);
      const answered = answeredCounts[sec.id] || 0;
      const pct = total > 0 ? Math.round(answered / total * 100) : 0;
      const tabStyle = {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '8px 14px',
        borderRadius: 10,
        cursor: 'pointer',
        background: active ? SECTION_COLORS[i] + '10' : 'transparent',
        border: active ? `1.5px solid ${SECTION_COLORS[i]}40` : '1.5px solid transparent',
        transition: 'all 0.2s',
        whiteSpace: 'nowrap',
        flexShrink: 0,
        position: 'relative',
        overflow: 'hidden'
      };
      const numStyle = {
        width: 26,
        height: 26,
        borderRadius: 8,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 12,
        fontWeight: 700,
        flexShrink: 0,
        background: active ? SECTION_COLORS[i] : '#E4DFD3',
        color: active ? '#fff' : '#626C80',
        transition: 'all 0.2s'
      };
      const labelStyle = {
        fontSize: 13,
        fontWeight: active ? 600 : 400,
        color: active ? SECTION_COLORS[i] : '#4A5570',
        transition: 'all 0.2s'
      };
      const barStyle = {
        position: 'absolute',
        bottom: 0,
        left: 0,
        height: 2,
        width: pct + '%',
        background: SECTION_COLORS[i],
        borderRadius: 1,
        transition: 'width 0.4s ease'
      };
      return React.createElement('button', {
        key: sec.id,
        type: 'button',
        'aria-current': active ? 'step' : undefined,
        style: tabStyle,
        onClick: () => onSelect(i)
      }, React.createElement('span', {
        style: numStyle
      }, SECTION_ICONS[i]), React.createElement('span', {
        style: labelStyle
      }, sec.titleKo || sec.title.split(':')[1]?.trim()), React.createElement('span', {
        style: barStyle
      }));
    }));
  };
  function getTotalForSection(sec) {
    if (sec.type === 'writing') return window.SODA_W.writingTotal(sec);
    if (sec.type === 'listening') return sec.questionGroups.reduce((s, g) => s + g.questions.length, 0);
    return sec.questions.length;
  }
  const MCCtx = React.createContext({
    log: {}
  });
  const expRich = (s, key) => String(s || '').split(/\*\*(.+?)\*\*/).map((p, i) => i % 2 ? React.createElement('strong', {
    key: key + i,
    style: { ...DE, fontWeight: 700, color: '#2E3A55' }
  }, p) : p);
  const expFill = q => {
    const parts = String(q.q || '').split(/_{3,}/);
    if (parts.length < 2) return null;
    const opt = q.o[['a', 'b', 'c', 'd'].indexOf(q.ans)] || '';
    const fills = parts.length > 2 ? opt.split(/\s*…\s*/) : [opt];
    if (fills.length !== parts.length - 1) return null;
    const out = [];
    parts.forEach((p, i) => {
      out.push(p);
      if (i < fills.length) out.push(React.createElement('strong', {
        key: 'f' + i,
        style: { color: '#2F7D5B', fontWeight: 700 }
      }, fills[i]));
    });
    return out;
  };
  const MCExplain = ({ q }) => {
    const e = q.exp;
    if (!e || !(e.r || e.b)) return null;
    const quotes = e.b ? [].concat(e.b) : [];
    const labels = ['a', 'b', 'c', 'd'];
    const filled = expFill(q);
    const head = t => React.createElement('div', {
      style: { fontSize: 12, fontWeight: 700, color: '#85571F', margin: '12px 0 3px', letterSpacing: '0.02em' }
    }, t);
    const others = e.x ? labels.filter(k => k !== q.ans && e.x[k]) : [];
    return React.createElement('div', {
      className: 'mc-exp',
      style: { flexBasis: '100%', marginTop: 6, padding: '14px 16px 15px', background: '#FBF8F1', border: '1px solid #E4DFD3', borderLeft: '3px solid #2E3A55', borderRadius: 10, color: '#2E3A55', fontSize: 14, lineHeight: 1.75, textAlign: 'left', wordBreak: 'keep-all', overflowWrap: 'anywhere' }
    }, React.createElement('div', {
      style: { fontSize: 13, fontWeight: 700, color: '#2E3A55', letterSpacing: '0.02em' }
    }, '해설'), filled ? React.createElement('div', {
      lang: 'de',
      style: { ...DE, fontSize: 15, lineHeight: 1.65, marginTop: 8 }
    }, filled) : null, e.t ? React.createElement('div', {
      style: { fontSize: 13.5, color: '#626C80', marginTop: filled ? 2 : 8 }
    }, e.t) : null, quotes.length ? head('근거 문장') : null, quotes.map((b, i) => React.createElement('div', {
      key: 'b' + i,
      lang: 'de',
      style: { ...DE, fontSize: 15, lineHeight: 1.65, marginTop: i ? 6 : 2, padding: '2px 0 2px 12px', borderLeft: '2px solid #D9D3C3' }
    }, expRich(b, 'q' + i))), quotes.length && e.bt ? React.createElement('div', {
      style: { fontSize: 13.5, color: '#626C80', marginTop: 4, paddingLeft: 14 }
    }, e.bt) : null, e.r ? head(quotes.length ? '설명' : '정답의 근거') : null, e.r ? React.createElement('div', null, expRich(e.r, 'r')) : null, others.length ? head('다른 선택지') : null, others.map(k => React.createElement('div', {
      key: k,
      style: { marginTop: 4 }
    }, React.createElement('span', {
      lang: 'de',
      style: { ...DE, fontWeight: 600, color: '#A8482F', marginRight: 6 }
    }, k + ') ' + q.o[labels.indexOf(k)]), React.createElement('span', null, expRich(e.x[k], 'x' + k)))));
  };
  const MCQuestion = ({
    q,
    sectionId,
    answer,
    onChange
  }) => {
    const labels = ['a', 'b', 'c', 'd'];
    const mcCtx = React.useContext(MCCtx);
    const [shown, setShown] = React.useState(false);
    const ent = ((mcCtx.log || {})[sectionId] || {})[q.n] || {};
    const first = ent.v1 || answer;
    const mods = ent.ch || [];
    const hasAns = typeof q.ans === 'string' && labels.indexOf(q.ans) >= 0;
    const fbOk = first === q.ans;
    const tagFor = idx => mods.length && labels[idx] === first ? React.createElement('span', {
      style: {
        marginLeft: 8,
        fontSize: 11.5,
        fontWeight: 700,
        color: '#2E3A55',
        background: '#E4DFD3',
        borderRadius: 6,
        padding: '1px 7px',
        whiteSpace: 'nowrap'
      }
    }, '처음 선택') : null;
    const extras = !answer ? null : React.createElement('div', {
      style: {
        marginTop: 12,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '6px 12px',
        fontSize: 12.5,
        lineHeight: 1.6,
        color: '#626C80'
      }
    }, hasAns ? React.createElement('button', {
      type: 'button',
      'aria-expanded': shown,
      onClick: () => setShown(v => !v),
      style: {
        padding: '5px 14px',
        borderRadius: 8,
        border: '1.5px solid #2E3A55',
        background: shown ? '#2E3A55' : '#fff',
        color: shown ? '#fff' : '#2E3A55',
        fontSize: 12.5,
        fontWeight: 600,
        cursor: 'pointer',
        fontFamily: 'inherit'
      }
    }, shown ? '정답 숨기기' : '정답 확인') : null, React.createElement('span', null, '처음 선택 ' + first + ') 저장됨' + (mods.length ? ' · 이후 수정 ' + mods.length + '회 기록됨' : '')), shown && hasAns ? React.createElement('div', {
      role: 'status',
      style: {
        flexBasis: '100%',
        fontWeight: 600,
        color: fbOk ? '#2F7D5B' : '#A8482F'
      }
    }, (fbOk ? '정답입니다. 처음 선택한 ' + first + ')가 맞았습니다.' : '오답입니다. 정답은 ' + q.ans + ')이고, 처음 선택은 ' + first + ')였습니다.') + (mods.length ? ' 제출되는 답은 처음 선택한 ' + first + ')입니다.' : '')) : null, shown && hasAns && q.exp ? React.createElement(MCExplain, {
      q: q
    }) : null);
    const cardStyle = {
      background: '#fff',
      borderRadius: 14,
      padding: '20px 24px',
      border: '1px solid var(--border)',
      transition: 'border-color 0.2s'
    };
    const qTextStyle = {
      ...DE,
      fontSize: 16,
      lineHeight: 1.65,
      color: '#2E3A55',
      marginBottom: 16,
      display: 'flex',
      gap: 10,
      alignItems: 'flex-start'
    };
    return React.createElement('div', {
      style: cardStyle,
      className: 'q-card'
    }, q.src ? React.createElement(window.SODA_T.Src, { src: q.src }) : null, React.createElement('div', {
      style: qTextStyle
    }, React.createElement('span', {
      lang: 'de',
      style: { minWidth: 0, overflowWrap: 'anywhere' }
    }, React.createElement('strong', {
      style: {
        marginRight: 4
      }
    }, q.n + '.'), ' ' + q.q)), React.createElement('div', {
      role: 'radiogroup',
      'aria-label': q.n + '번 보기',
      style: {
        display: 'grid',
        gap: 8
      }
    }, q.o.map((opt, idx) => {
      const selected = answer === labels[idx];
      const optStyle = {
        display: 'flex',
        alignItems: 'flex-start',
        gap: 10,
        padding: '10px 14px',
        borderRadius: 10,
        cursor: 'pointer',
        border: selected ? '1.5px solid #2E3A55' : '1.5px solid #E4DFD3',
        background: selected ? '#F7EDD9' : '#FBF8F1',
        transition: 'all 0.15s',
        ...DE,
        fontSize: 15,
        lineHeight: 1.55,
        color: '#2E3A55'
      };
      if (shown && hasAns) {
        if (labels[idx] === q.ans) {
          optStyle.border = '1.5px solid #2F7D5B';
          optStyle.background = '#E6F2EA';
        } else if (labels[idx] === first) {
          optStyle.border = '1.5px solid #A8482F';
          optStyle.background = '#F7E4DE';
        }
      }
      const radioStyle = {
        width: 20,
        height: 20,
        borderRadius: 20,
        flexShrink: 0,
        border: selected ? '6px solid #2E3A55' : '2px solid #B9B09B',
        background: '#fff',
        marginTop: 1,
        transition: 'all 0.15s',
        boxSizing: 'border-box'
      };
      const pick = () => onChange(sectionId, q.n, labels[idx]);
      return React.createElement('div', {
        key: idx,
        role: 'radio',
        'aria-checked': selected,
        tabIndex: selected || (!answer && idx === 0) ? 0 : -1,
        className: 'mc-opt',
        style: optStyle,
        onClick: pick,
        onKeyDown: e => {
          if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pick(); return; }
          const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
          if (!d) return;
          e.preventDefault();
          const all = e.currentTarget.parentNode.children;
          all[(idx + d + all.length) % all.length].focus();
        }
      }, React.createElement('span', {
        'aria-hidden': true,
        style: radioStyle
      }), React.createElement('span', {
        lang: 'de',
        style: { minWidth: 0, overflowWrap: 'anywhere', WebkitHyphens: 'auto', hyphens: 'auto' }
      }, labels[idx] + ') ' + opt, tagFor(idx)));
    })), extras);
  };
  const TextInputQuestion = ({
    q,
    sectionId,
    answer,
    onChange
  }) => {
    const cardStyle = {
      background: '#fff',
      borderRadius: 14,
      padding: '20px 24px',
      border: '1px solid var(--border)'
    };
    const wordChips = q.words.split(' / ').map((w, i) => React.createElement('span', {
      key: i,
      style: {
        display: 'inline-block',
        background: '#F1EDE0',
        padding: '4px 12px',
        borderRadius: 8,
        ...DE,
        fontSize: 15,
        fontWeight: 600,
        color: '#3B4863',
        border: '1px solid #D9D3C3'
      }
    }, w));
    return React.createElement('div', {
      style: cardStyle,
      className: 'q-card'
    }, React.createElement('div', {
      style: {
        display: 'flex',
        gap: 10,
        alignItems: 'flex-start',
        marginBottom: 12
      }
    }, React.createElement('strong', {
      style: {
        fontSize: 15,
        color: '#2E3A55'
      }
    }, q.n + '.')), React.createElement('div', {
      style: {
        display: 'flex',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 14
      }
    }, wordChips), React.createElement('div', {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 8
      }
    }, React.createElement('span', {
      style: {
        fontSize: 18,
        color: '#6C768A'
      }
    }, '→'), React.createElement('input', {
      type: 'text',
      value: answer || '',
      onChange: e => onChange(sectionId, q.n, e.target.value),
      placeholder: 'Schreiben Sie den Satz hier…',
      lang: 'de',
      spellCheck: false,
      autoComplete: 'off',
      autoCapitalize: 'none',
      'aria-label': q.n + '번 문장',
      style: {
        flex: 1,
        minWidth: 0,
        padding: '10px 14px',
        fontSize: 16,
        borderRadius: 10,
        border: '1.5px solid #D9D3C3',
        outline: 'none',
        color: '#2E3A55',
        fontFamily: 'var(--serif)',
        transition: 'border-color 0.2s',
        background: '#FBF8F1'
      },
      onFocus: e => e.target.style.borderColor = '#2E3A55',
      onBlur: e => e.target.style.borderColor = '#D9D3C3'
    })));
  };
  /* ───── 음원 플레이어 (독해 지문 · 듣기 공용) ───── */
  const RATES = [0.5, 0.75, 1, 1.25, 1.5];
  const mmss = t => { if (!t || !isFinite(t)) return '0:00'; const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + (s < 10 ? '0' : '') + s; };
  const Player = ({ id, label }) => {
    const ref = React.useRef(null), trk = React.useRef(null), drag = React.useRef(false);
    const [, redraw] = React.useState(0);
    const [t, setT] = React.useState({ on: false, cur: 0, dur: 0 });
    const [rate, setRate] = React.useState(1);
    React.useEffect(() => {
      const a = ref.current;
      const k = trk.current = SODA.track(a, id, () => redraw(x => x + 1));
      const sync = () => { if (k.state === 'ready' && !drag.current) setT({ on: !a.paused && !a.ended, cur: a.currentTime, dur: isFinite(a.duration) ? a.duration : 0 }); };
      const evs = ['timeupdate', 'play', 'pause', 'ended', 'seeked', 'loadedmetadata', 'durationchange'];
      evs.forEach(e => a.addEventListener(e, sync));
      redraw(x => x + 1);
      let live = true;
      const tm = setTimeout(() => SODA.warm(id, () => { if (live && k.state === 'idle') k.load(); }), 600);
      return () => { live = false; clearTimeout(tm); evs.forEach(e => a.removeEventListener(e, sync)); if (!a.paused) a.pause(); };
    }, [id]);
    const st = trk.current ? trk.current.state : 'idle', pct = trk.current ? trk.current.pct : 0;
    const toggle = () => { const a = ref.current; if (st === 'ready' && !a.paused) a.pause(); else trk.current.run(() => { if (a.ended) a.currentTime = 0; SODA.play(a); }); };
    const seekTo = v => { const a = ref.current; trk.current.run(() => { if (a.duration) a.currentTime = a.duration * v / 1000; drag.current = false; setT({ on: !a.paused, cur: a.currentTime, dur: a.duration || 0 }); }); };
    if (st === 'none') return h('p', { className: 'sp sp-none' }, SODA.staleAudio(id) ? '음원을 불러오려면 페이지를 새로고침하십시오.' : '이 과제에는 아직 음원이 없습니다. 선생님께 알려 주십시오.');
    const msg = st === 'loading' ? '음원을 받는 중입니다' + (pct ? ' · ' + pct + '%' : '…') : st === 'error' ? '음원을 받지 못했습니다. 인터넷 연결을 확인하고 재생 버튼을 다시 누르십시오.' : '';
    return h('div', { className: 'sp' + (st === 'loading' ? ' busy' : ''), role: 'group', 'aria-label': label },
      h('audio', { ref, preload: 'none' }),
      h('div', { className: 'sp-top' },
        h('button', { type: 'button', className: 'sp-play', onClick: toggle, 'aria-label': t.on ? '일시 정지' : '재생' },
          h('svg', { width: 17, height: 17, viewBox: '0 0 24 24', 'aria-hidden': true }, h('path', { fill: 'currentColor', d: t.on ? 'M6 4h4.5v16H6zM13.5 4H18v16h-4.5z' : 'M7 4.5v15l13-7.5z' }))),
        h('input', { type: 'range', className: 'sp-seek', min: 0, max: 1000, step: 1, 'aria-label': '재생 위치', 'aria-valuetext': mmss(t.cur) + ' / ' + mmss(t.dur),
          value: t.dur ? Math.round(1000 * t.cur / t.dur) : 0,
          onChange: e => { const v = +e.target.value; drag.current = true; setT(p => ({ ...p, cur: p.dur * v / 1000 })); clearTimeout(ref.current._sk); ref.current._sk = setTimeout(() => seekTo(v), 120); } }),
        h('span', { className: 'sp-time' }, mmss(t.cur) + ' / ' + mmss(t.dur))),
      h('div', { className: 'sp-rates', role: 'group', 'aria-label': '재생 속도' },
        h('span', null, 'Geschwindigkeit'),
        RATES.map(r => h('button', { key: r, type: 'button', 'aria-pressed': rate === r, onClick: () => { setRate(r); trk.current.setRate(r); } }, r + '×'))),
      msg ? h('p', { className: 'sp-msg' + (st === 'error' ? ' err' : ''), role: 'status' }, msg) : null);
  };
  const ReadingPassage = ({
    paragraphs,
    title,
    audio
  }) => {
    return React.createElement('div', {
      style: {
        background: '#F5F2E9',
        borderRadius: 14,
        padding: '24px 28px',
        border: '1px solid #E4DFD3',
        marginBottom: 8
      }
    }, React.createElement('h3', {
      style: {
        ...DE,
        margin: '0 0 14px',
        fontSize: 20,
        fontWeight: 700,
        color: '#2E3A55',
        textAlign: 'left'
      }
    }, title), audio && React.createElement(Player, {
      id: audio,
      label: '지문 듣기'
    }), paragraphs.map((p, i) => React.createElement('p', {
      key: i,
      className: 'ue-just ue-passage',
      style: {
        ...DE,
        fontSize: 17,
        lineHeight: 1.85,
        color: '#2E3A55',
        margin: '0 0 12px',
        textAlign: 'justify',
        hyphens: 'auto',
        wordBreak: 'normal'
      }
    }, p)));
  };
  const ProgressSummary = ({
    sections,
    answeredCounts
  }) => {
    let total = 0,
      answered = 0;
    sections.forEach(sec => {
      const t = getTotalForSection(sec);
      total += t;
      answered += answeredCounts[sec.id] || 0;
    });
    const pct = total > 0 ? Math.round(answered / total * 100) : 0;
    return React.createElement('div', {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        fontSize: 13,
        color: '#626C80'
      }
    }, React.createElement('div', {
      style: {
        flex: 1,
        height: 4,
        background: '#E4DFD3',
        borderRadius: 2,
        overflow: 'hidden',
        minWidth: 60
      }
    }, React.createElement('div', {
      style: {
        height: '100%',
        width: pct + '%',
        background: '#B87830',
        borderRadius: 2,
        transition: 'width 0.4s'
      }
    })), React.createElement('span', {
      style: {
        whiteSpace: 'nowrap'
      }
    }, answered + '/' + total));
  };

  /* 독해 지문 음원: 지문을 따로 녹음한 것이 있으면 그것, 없으면 원문 음원 */
  function readingAudio() { return SODA.hasAudio('reading-ueb') ? 'reading-ueb' : SODA.hasAudio('reading') ? 'reading' : ''; }
  const STORAGE_KEY = CFG.key;
  /* 문항을 다시 짜기 전에 저장한 답을 새 번호로 옮긴다(새 저장이 없을 때 한 번). 이전 저장은 그대로 둔다.
     CFG.old = { key: 이전 저장 이름, m: {파트: {이전 번호: 새 번호}}, rt: 듣기 단계 번호 옮기기, to: 옮길 이름(없으면 지금 저장 이름), l: 보기를 다시 쓴 문항의 글자 {파트: {새 번호: {이전 글자: 새 글자}}} }
     여러 번 바꾼 챕터는 오래된 것부터 늘어놓은 배열이다: 앞 단계가 만든 저장을 다음 단계가 이어서 옮긴다 */
  [].concat(CFG.old || []).forEach(function (O) {
    const OLD = O.key, NEW = O.to || STORAGE_KEY, M = O.m || {}, RT = O.rt;
    try {
      const LS = window.localStorage;
      if (LS.getItem(NEW) !== null || LS.getItem(OLD) === null) return;
      if (O.to && LS.getItem(STORAGE_KEY) !== null) return; /* 이미 지금 이름으로 옮긴 기기에서는 중간 저장을 새로 만들지 않는다 */
      /* 보기를 다시 쓴 객관식(l): 뜻이 같은 보기를 골랐던 답만 새 글자로 옮기고, 다른 답은 다시 풀게 둔다 */
      const tr = (x, v, ans) => {
        if (v && typeof v === 'object') {
          const e = Object.assign({}, v);
          if (e.v1) { if (!x[e.v1]) return undefined; e.v1 = x[e.v1]; }
          if (Array.isArray(e.ch)) e.ch = e.ch.filter(c => x[c.v]).map(c => Object.assign({}, c, { v: x[c.v] }));
          return e;
        }
        return ans === undefined ? x[v] : (x[ans] ? v : undefined);
      };
      const mv = o => {
        const out = {};
        Object.keys(o).forEach(s => {
          const st = /_st$/.test(s), base = st ? s.slice(0, -3) : s, T = M[s] || (st ? M[base] : null), L = (O.l || {})[base] || {};
          if (T && o[s] && typeof o[s] === 'object') {
            out[s] = {};
            Object.keys(o[s]).forEach(k => {
              const n = T[k]; if (!n) return;
              const v = L[n] ? tr(L[n], o[s][k], st ? String((o[base] || {})[k]) : undefined) : o[s][k];
              if (v !== undefined) out[s][n] = v;
            });
          }
          else out[s] = o[s];
        });
        return out;
      };
      const a = mv(JSON.parse(LS.getItem(OLD)) || {});
      if (RT && a.hv_routine && typeof a.hv_routine === 'object') {
        const r = {};
        Object.keys(a.hv_routine).forEach(k => {
          let v = a.hv_routine[k];
          if (/^listen\d+$/.test(k)) v = String(v || '').split(',').filter(x => x !== '' && RT[x] !== undefined).map(x => RT[x]).sort().join(',');
          r[k] = v;
        });
        a.hv_routine = r;
      }
      (O.drop || []).forEach(k => { if (a.hv_routine) delete a.hv_routine[k]; }); /* 듣기 묶음이 바뀐 챕터: 바뀐 묶음의 단계 표시는 옮기지 않는다 */
      LS.setItem(NEW, JSON.stringify(a));
      ['_log', '_mc'].forEach(x => {
        const v = LS.getItem(OLD + x);
        if (v !== null && LS.getItem(NEW + x) === null) { try { LS.setItem(NEW + x, JSON.stringify(mv(JSON.parse(v) || {}))); } catch (e) {} }
      });
      const u = LS.getItem(OLD + '_ui');
      if (u !== null && LS.getItem(NEW + '_ui') === null) LS.setItem(NEW + '_ui', u);
    } catch (e) {}
  });

  const NAME_KEY = CFG.name;
  const LOG_KEY = STORAGE_KEY + '_log';
  const UI_KEY = STORAGE_KEY + '_ui';
  const READING_TITLE = CFG.reading;
  const DOWNLOAD_NAME = CFG.title;
  const SUBMIT_URL = 'https://script.google.com/macros/s/AKfycbwPfzVxBNjRQYpiNJTvNe4UfoRG04ALW88c99ENt7EllhoDpJtevSoG5yBb4vcs1Rgz/exec';
  const BRAND = { navy: '#2E3A55' };
  function loadJSON(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
  }
  /* 저장: 저장 공간이 가득 찬 기기에서도 화면이 멈추지 않게 하고, 저장이 안 되면 위쪽에 알린다 */
  let onSaveFail = null;
  function put(key, text) {
    try { localStorage.setItem(key, text); if (onSaveFail) onSaveFail(false); return true; }
    catch (e) { if (onSaveFail) onSaveFail(true); return false; }
  }
  const loadAnswers = () => loadJSON(STORAGE_KEY, {});
  const saveAnswers = a => put(STORAGE_KEY, JSON.stringify(a));
  /* 풀이 기록. 예전에 객관식 기록만 남기던 챕터(_mc)는 그 기록을 이어 받는다 */
  const loadLog = () => {
    const l = loadJSON(LOG_KEY, null);
    if (l) return l;
    const mc = loadJSON(STORAGE_KEY + '_mc', null);
    return mc && typeof mc === 'object' && !Array.isArray(mc) ? mc : {};
  };
  const saveLog = l => put(LOG_KEY, JSON.stringify(l));
  const loadUI = () => loadJSON(UI_KEY, {});
  const saveUI = u => put(UI_KEY, JSON.stringify(u));
  /* 이름: 이 챕터에 쓴 이름, 없으면 학습 포탈에 로그인한 학생 이름 */
  function loadName() {
    let n = '';
    try { n = localStorage.getItem(NAME_KEY) || ''; } catch (e) {}
    if (n) return n;
    const s = loadJSON('soda-portal:session', null);
    return s && s.v === 1 && !s.t && s.exp > Date.now() && typeof s.name === 'string' ? s.name : '';
  }
  const saveName = n => put(NAME_KEY, n);

  /* ───── 틀린 문항 → Lehrwerk 「오늘 복습」 ─────
     문법 · 어휘에서 처음에 틀린 문항(객관식 · 빈칸)을 내용과 함께 적는다: localStorage['soda-kurs-w:a2-05'] = { v: 1, it: { g3: {…}, w7: {…} } }
       k 'mc' | 'gap', s 파트, q 문제, o 보기, a 정답(보기 차례 · 맞는 답 목록), m 뜻, r 설명, x 다른 보기의 이유, c 주어진 말, e 자주 쓰는 틀린 답의 설명, w 처음 푼 때
     SODA-Lehrwerk 의 wiederholung/app.js(A.ku)와 assets/lern/core.js(scan)가 읽어 1 · 3 · 7일 뒤에 다시 낸다. 모양을 바꾸면 그쪽도 고친다.
     지난 과 복습에서 틀린 문항은 원래 과(q.id 의 앞부분)에 적는다. 한 번 적은 문항은 지우지 않고, 푼 지 14일이 지난 문항은 새로 넣지 않는다(예전 챕터를 열었을 때 한꺼번에 쌓이지 않게) */
  const CID = String(CFG.speak.exam || '').replace(/^ueb-/, '');
  const WB_PRE = 'soda-kurs-w:', WB_AGE = 14 * 86400000;
  function peek(k) { /* 동기화가 지켜보지 않는 읽기: 다른 기기에서 바뀌어도 이 화면을 새로 불러오지 않는다 */
    try { const S = window.SodaSync; return JSON.parse((S && typeof S._get === 'function' ? S._get(k) : localStorage.getItem(k)) || 'null'); } catch (e) { return null; }
  }
  function keepWrong(answers, log) {
    const by = {};
    [['grammatik', 'g'], ['wortschatz', 'w'], ['wiederholung', '']].forEach(([sid, kd]) => {
      const sec = secOf(sid);
      if (!sec) return;
      const A = answers[sid] || {}, G = log[sid] || {}, ST = answers[sid + '_st'] || {};
      sec.questions.forEach(q => {
        if (!q || q.t === 'satz') return;
        const e = G[q.n] || {}, x = q.exp || {}, at = Date.parse(e.f) || 0;
        const id = kd ? [CID, kd + q.n] : String(q.id || '').split(':');
        if (!id[0] || !id[1]) return;
        let it = null;
        if (!q.t) {
          const v = e.v1 || A[q.n];
          if (v && typeof q.ans === 'string' && v !== q.ans) it = { k: 'mc', q: q.q, o: q.o, a: 'abcd'.indexOf(q.ans), m: x.t, r: x.r, x: x.x };
        } else if (q.t === 'gap') {
          let st = null;
          try { st = JSON.parse(ST[q.n] || 'null'); } catch (_) {}
          if (st && (st.o1 === 0 || (st.o1 === undefined && st.t > 0))) it = { k: 'gap', q: q.q, a: q.a, c: q.cue, m: x.t || q.ko, r: x.r, e: q.w };
        }
        if (!it) return;
        it.s = id[1].charAt(0) === 'w' ? '어휘' : '문법';
        it.w = at;
        (by[id[0]] = by[id[0]] || {})[id[1]] = it;
      });
    });
    let n = 0;
    Object.keys(by).forEach(cid => {
      const old = peek(WB_PRE + cid), had = old && old.it && typeof old.it === 'object' ? old.it : {}, out = Object.assign({}, had);
      Object.keys(by[cid]).forEach(id => {
        const it = by[cid][id], h0 = had[id];
        if (!h0 && it.w < Date.now() - WB_AGE) return;
        if (h0 && h0.w > it.w) it.w = h0.w;
        out[id] = it;
        n++;
      });
      const text = JSON.stringify({ v: 1, it: out });
      if (Object.keys(out).length && text !== JSON.stringify({ v: 1, it: had })) { try { localStorage.setItem(WB_PRE + cid, text); } catch (e) {} }
    });
    return n;
  }
  const WrongCard = ({ n }) => h('div', { className: 'spk-card pr-card' },
    h('div', { className: 'spk-top' }, h('span', { className: 'spk-badge' }, '복습'), h('strong', { className: 'spk-title' }, '틀린 문항 다시 풀기')),
    h('p', { className: 'pr-desc' }, (n ? '이 챕터에서 처음에 틀린 문법 · 어휘 문항 ' + n + '개가 Lehrwerk의 「오늘 복습」에 들어 있습니다.' : '처음에 틀린 문법 · 어휘 문항은 Lehrwerk의 「오늘 복습」에 들어갑니다.') + ' 1일, 3일, 7일 뒤에 다시 나오고, 세 번 모두 맞히면 익힌 문항이 됩니다.'),
    h('div', { className: 'pr-foot' }, h('a', { className: 'pr-go', href: LW + 'wiederholung/', target: '_blank', rel: 'noopener' }, '오늘 복습 열기')));

  /* ───── 4일 학습 플랜 · 공통 규칙 · 파트별 공부법 ─────
     권장 시간만 챕터마다 다르다: CFG.tm = { lv: [1차 읽기, 2차 읽기, 문제, 사전, 낭독], gr, sa, wo, ho, sch: [단편, 계획, 초고] } */
  const TM = CFG.tm, HIGH = CFG.level === 'B2' || CFG.level === 'C1';
  const sum = a => a.reduce((x, y) => x + y, 0);
  const SCH_MIN = sum(TM.sch) + 25;
  const WDH = secOf('wiederholung'); /* 지난 과 복습: 앞 과에서 푼 문항을 4일차 「복습 10분」에 다시 낸다 */
  const ORD = (secOf('satzbildung') || { questions: [] }).questions.some(q => q && q.k); /* 문장 만들기에 「확인하기」가 있는 챕터 */
  const HV_N = ((secOf('hoerverstehen') || {}).questionGroups || []).length;
  /* 듣기가 긴 챕터(50분 이상)는 3일차가 너무 길어지지 않게 Hörskript 1을 1 · 2일차 가운데 짧은 날에 먼저 한다. 0이면 나누지 않는다 */
  const HO_DAY = HV_N >= 3 && TM.ho >= 50 && TM.wo + TM.ho - Math.min(sum(TM.lv), TM.gr + TM.sa) >= 20 ? (sum(TM.lv) <= TM.gr + TM.sa ? 1 : 2) : 0;
  const HO_MIN = HO_DAY ? Math.round(TM.ho / HV_N / 5) * 5 : 0, HO_REST = 'Hörskript 2–' + HV_N;
  const STUDY_PLAN = [
    { day: 1, sections: ['leseverstehen'], minutes: sum(TM.lv) + (HO_DAY === 1 ? HO_MIN : 0), goal: '지문을 꼼꼼히 읽고 근거 문장으로 답 찾기' },
    { day: 2, sections: ['grammatik', 'satzbildung'], minutes: TM.gr + TM.sa + (HO_DAY === 2 ? HO_MIN : 0), goal: '이 과의 문법을 이유와 함께 익히기' },
    { day: 3, sections: ['wortschatz', 'hoerverstehen'], minutes: TM.wo + TM.ho - HO_MIN, goal: '비슷한 단어의 차이 구분 · 듣기 5단계 루틴' },
    { day: 4, sections: ['schreiben2', 'sprechen'].concat(WDH ? ['wiederholung'] : []), minutes: SCH_MIN + CFG.speak.min, goal: '단편 문제 · 작문 1편 · 말하기 연습 · 복습 · 답안 제출' }
  ];
  const DAY_RANGE = Math.min(...STUDY_PLAN.map(p => p.minutes)) + '\u2060–\u2060' + Math.max(...STUDY_PLAN.map(p => p.minutes)) + '분'; /* 줄이 숫자 사이에서 바뀌지 않게 */
  const TYPED = window.SODA_T.hasTyped(DATA);
  const GENERAL_RULES = [
    ['하루 한 Tag 분량', '하루 약 ' + DAY_RANGE + '(천천히 푸는 학습자 기준), 4일에 나눠 풉니다. 하루에 몰아서 풀지 않습니다.'],
    ['사전은 정해진 단계에서만', '각 파트 안내의 「사전 확인」 단계 전에는 사전을 열지 않습니다.'],
    ['빈칸 없이, ★ 표시', '모르는 문제도 답을 고르거나 쓰고, 노트에 문항 번호를 ★로 적어 4일차에 복습합니다.'],
    ['이어서 하기', '답안은 이 기기에 자동으로 저장됩니다. 학습 포탈에 로그인하고 풀면 다른 기기에서도 이어서 할 수 있습니다.'],
    ['풀이 시각 자동 기록', '문항마다 푼 날짜·시각이 기록되어, 제출하는 답안에 함께 들어갑니다.'],
    ['객관식은 처음 클릭한 답이 저장됩니다', '문항마다 처음 클릭한 답이 제출됩니다. 나중에 다른 보기를 눌러도 제출 답은 바뀌지 않고, 바꾼 기록만 함께 전달됩니다. 「정답 확인」은 답을 고른 뒤에 누를 수 있습니다.'],
    ['쓰기 문항은 바로 확인', (TYPED ? '빈칸 쓰기와 문장 쓰기' : '단편 문제') + (ORD ? ', 문장 만들기' : '') + '는 답을 쓰고 「확인하기」를 누릅니다. 처음 확인한 답이 기록되어 제출되고, 두 번 틀리면 「정답 보기」를 쓸 수 있습니다. ä · ö · ü · ß는 ae · oe · ue · ss로 써도 됩니다.'],
    ['틀린 문항은 「오늘 복습」에', '처음에 틀린 문법 · 어휘 문항은 Lehrwerk의 「오늘 복습」에 1일, 3일, 7일 뒤 다시 나옵니다.']
  ];

  /* ───── 듣기 루틴 단계 ───── */
  const RT_PRED_CHECKS = ['중요 단어를 소리 내어 읽었다', '문장 틀을 소리 내어 읽었다'];
  const RT_LISTEN_STEPS = CFG.listen || [['전체 듣기', '멈추지 않고 흐름만 따라가기'], ['내용 듣기', '누가·무엇을·언제·왜'], ['지문 확인', '스크립트를 보면서 듣기']];
  const RT_SCRIPT = Math.max(0, RT_LISTEN_STEPS.findIndex(s => s[0] === '지문 확인')); /* 스크립트를 보는 단계 */
  const RT_PRE = RT_LISTEN_STEPS.map((s, i) => i).filter(i => i < RT_SCRIPT);   /* 문제를 풀기 전에 스크립트 없이 듣는 단계 */
  const RT_POST = RT_LISTEN_STEPS.map((s, i) => i).filter(i => i >= RT_SCRIPT); /* 문제를 푼 뒤의 단계 */
  const RT_CAUSES = ['모르는 단어', '소리·발음', '문법 구조', '말 속도', '문제 없음'];

  const nq = id => { const s = secOf(id); return s && s.questions ? s.questions.length : 0; };
  const PART_GUIDES = {
    leseverstehen: {
      minutes: sum(TM.lv), check: '고른 선지가 본문과 「단어」가 아니라 「의미」로 일치하는지 확인했나요?',
      steps: [['1차 읽기 · ' + TM.lv[0] + '분', '사전 없이 지문을 끝까지 읽습니다. 모르는 단어가 나와도 멈추지 말고 누가·언제·어디서·무엇을 했는지 큰 흐름만 잡습니다.'],
        ['2차 읽기 · ' + TM.lv[1] + '분', '단락마다 다시 읽으며 모르는 단어에 표시합니다. 아직 사전은 열지 않고, 앞뒤 문맥으로 뜻을 추측해 봅니다.'],
        ['문제 풀기 · ' + TM.lv[2] + '분', '문제를 읽고 해당 단락으로 돌아가 근거 문장을 찾은 뒤 답을 고릅니다. 선지는 본문 단어를 바꿔 말한 것이므로 단어 일치가 아니라 의미로 판단합니다. 애매한 문항은 ★.'],
        ['사전 확인 · ' + TM.lv[3] + '분', '표시한 단어를 사전에서 찾아 단어장에 적습니다. 명사는 관사·복수형(der Tisch, -e)과 함께.'],
        ['낭독 · ' + TM.lv[4] + '분', readingAudio() ? '지문 위 오디오를 들으며 눈으로 따라 읽고, 이어서 한 단락씩 소리 내어 따라 읽습니다(Shadowing). 0.75×로 시작해도 좋습니다.' : '지문을 한 단락씩 소리 내어 읽습니다. 막히는 문장은 두 번 읽습니다.']]
    },
    grammatik: {
      minutes: TM.gr, check: '답을 고른 이유를 문법 용어 하나(격·어순·시제·접속사…)로 설명할 수 있나요?',
      steps: [['먼저 알기', '이 과의 해설과 학습지에서 배운 문법을 묻습니다. 막히면 해설에서 같은 문형을 다시 보고, 모르는 문제도 반드시 답합니다.'],
        [TYPED ? 'A 고르기' : '답 고르기', '문항마다 「무엇을 묻는가」를 한 단어로 정합니다: 격? 어순? 시제? 접속사? 전치사? 답을 고른 뒤 이유를 한 줄로 말해 봅니다("weil 뒤라서 동사가 끝에").']]
        .concat(TYPED ? [['B 빈칸 쓰기', '보기 없이 알맞은 형태를 직접 씁니다. 괄호 안은 기본형이나 뜻입니다. 「확인하기」를 누르면 바로 확인되고, 두 번 틀리면 「정답 보기」를 쓸 수 있습니다.'],
          ['C 문장 쓰기', '수업에서 말한 문형으로 문장 전체를 씁니다. 「쓸 말」을 모두 쓰고, 동사 자리와 격을 확인한 뒤 「확인하기」를 누릅니다.']] : [])
        .concat([['규칙 노트', '틀린 문항의 해설을 읽고, 오늘 나온 규칙을 「규칙 1줄 + 예문 1줄」로 정리합니다. 3개면 충분합니다.']])
    },
    satzbildung: {
      minutes: TM.sa, check: '모든 문장에서 동사가 올바른 자리에 있고, 인칭·시제에 맞게 변화했나요?',
      steps: [['동사 먼저', '주어진 단어에서 동사를 찾아 자리를 정합니다: 주문장은 두 번째 자리, weil·dass 등 부문장은 문장 끝.'],
        ['말로 먼저', '입력하기 전에 문장을 소리 내어 말해 봅니다. 말해서 어색하면 어순을 다시 봅니다.'],
        ['형태 점검', '동사 변화(인칭·시제), 관사와 형용사의 격, 분리동사(auf|stehen), 명사 대문자, 마침표를 확인하고 입력합니다.'],
        ['부사 위치', '시간–이유–방법–장소(TeKaMoLo) 순서와 nicht의 위치를 점검합니다.']]
        .concat(ORD ? [['확인하기', '문장마다 「확인하기」를 누릅니다. 처음 확인한 답이 기록되고, 두 번 틀리면 「정답 보기」를 쓸 수 있습니다. 정답 예와 어순이 달라도 규칙에 맞으면 맞은 답입니다.']] : [])
        .concat([['다시 읽기', '문장을 모두 쓴 뒤 처음부터 소리 내어 읽고, 자신 없는 문장은 ★.']])
    },
    wortschatz: {
      minutes: TM.wo, check: '정답이 아닌 세 단어의 차이를 각각 한 줄로 설명할 수 있나요?',
      steps: [['빈칸 주변 보기', '선지 4개는 ' + (HIGH ? '뜻이' : '형태나 뜻이') + ' 비슷합니다. 먼저 빈칸 앞뒤(전치사, 목적어, 재귀대명사 sich)를 보고 무엇이 필요한지 판단합니다.'],
        ['넣어 읽기', '각 선지를 빈칸에 넣어 문장을 소리 내어 읽고, 어색한 것부터 지웁니다.'],
        ['차이 메모', '정답을 고른 뒤 나머지 3개가 왜 안 되는지 한 줄로 메모합니다: 뜻 차이 / 결합 전치사 / 타동·자동 / 함께 쓰는 짝(Kollokation).'],
        ['단어 카드 5장', nq('wortschatz') + '문항을 푼 뒤 처음 본 단어 5개를 「단어 + 예문」 카드로 정리합니다. 동사는 전치사·격과 함께(sich interessieren für + Akk.).'],
        ['4일차 복습', '카드를 4일차에 한 번 더 봅니다. 예문을 가리고 단어만 보고 문장을 떠올려 봅니다.']]
    },
    hoerverstehen: {
      minutes: TM.ho, check: 'Hörskript ' + HV_N + '개를 모두 성찰까지 마쳤나요? 같은 원인이 반복되면 노트에 적어 두세요.',
      steps: (HO_DAY ? [['이틀에 나누기', '이 과의 듣기는 깁니다. Hörskript 1은 ' + HO_DAY + '일차에 먼저 하고, ' + HO_REST + '는 3일차에 합니다.']] : []).concat([['예측 · 30초', '핵심 단어 칩과 문장 틀을 소리 내어 읽고 두 항목을 체크합니다. 어떤 상황·표현이 나올지 미리 그려 봅니다.'],
        ['듣기 · ' + RT_PRE.length + '단계', RT_PRE.map(i => RT_LISTEN_STEPS[i][0]).join(' → ') + '. 스크립트 없이 듣습니다. 단계마다 듣고 체크하면 문제가 열립니다.'],
        ['이해도 · 문제 풀기', '들은 내용으로 답을 고릅니다. 확신이 없으면 문제를 읽은 뒤 한 번 더 듣습니다.'],
        ['지문 확인', '문제를 다 풀면 스크립트가 열립니다. 정답의 근거가 된 문장을 스크립트에서 찾고, 안 들린 부분을 다시 듣습니다.'],
        ['성찰 · 1분', '못 들은 원인(모르는 단어 / 소리·발음 / 문법 구조 / 말 속도)을 고르고 메모를 남깁니다. 제출하는 답안에 함께 들어갑니다.'],
        ['다음 Hörskript', '문제를 다 풀면 다음 Hörskript가 열립니다. 모두 같은 루틴으로 진행합니다.']])
    },
    schreiben2: {
      minutes: SCH_MIN, check: '단편 문제를 모두 확인했고, 작문은 쓰기 계획의 네 단계를 모두 썼으며 「스스로 점검」이 모두 ✓인가요?',
      steps: [['단편 문제 · ' + TM.sch[0] + '분', '작문 위의 단편 문제를 먼저 풉니다. 문장을 하나씩 쓰고 「확인하기」를 누릅니다. 두 번 틀리면 「정답 보기」를 쓸 수 있고, 정답을 본 문항은 답안에 표시됩니다.'],
        ['쓰기 계획 · ' + TM.sch[1] + '분', '「쓰기 계획」의 단계마다 질문을 읽고 아이디어를 하나씩 고릅니다. 맞는 아이디어가 없으면 내 생각을 한국어로 짧게 적어 둡니다.'],
        ['초고 쓰기 · ' + TM.sch[2] + '분', '계획의 순서대로 단계마다 한두 문장씩 씁니다. 아이디어는 단어 묶음이므로 동사 형태와 어순을 바꿔 내 문장으로 만듭니다. 단편 문제에서 연습한 구조를 한 번 이상 씁니다. 사전 없이 끝까지 씁니다.'],
        ['스스로 점검 · 10분', '입력란 아래 「스스로 점검」에서 ✗ 항목을 고칩니다. 「문장 구조 자동 확인」에 나온 문장은 동사 자리와 형태를 다시 봅니다. 사전은 이때만 씁니다.'],
        ['복습 · 10분', (WDH ? '「지난 과 복습」을 풀고, ' : '') + '1–3일차에 ★ 표시한 문항으로 돌아가 다시 봅니다. 여전히 모르겠으면 그대로 두고 수업에서 질문합니다.'],
        ['제출 · 5분', '이름을 확인하고 하단의 「제출하기」를 누르면 답안이 선생님께 바로 전송됩니다. 답안에 문항별 풀이 시각과 학습일 기록이 함께 들어갑니다.']]
    },
    wiederholung: {
      minutes: 8, check: '틀린 문항이 어느 과의 내용인지 확인했나요?',
      steps: [['떠올리기', '앞 과에서 배운 문법과 단어입니다. 노트를 보지 않고 먼저 답합니다.'],
        ['해설 읽기', '답을 확인하고, 틀린 문항은 해설을 읽습니다.'],
        ['돌아가기', '문항 위에 적힌 과로 돌아가 그 부분의 해설(Explikation)이나 학습지를 한 번 더 봅니다.']]
    }
  };
  function planDayFor(secId) {
    return STUDY_PLAN.find(p => p.sections.includes(secId)) || STUDY_PLAN[0];
  }

  /* ───── 풀이 시각 기록 ───── */
  const pad2 = n => (n < 10 ? '0' : '') + n;
  const dateKey = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const fmtD = d => pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + '.';
  const fmtT = d => pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const fmtFull = d => WEEKDAYS[d.getDay()] + ' ' + pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + '.' + d.getFullYear();
  function fmtStamp(e) {
    if (!e || !e.f) return '';
    const f = new Date(e.f),
      l = new Date(e.l || e.f);
    let s = fmtD(f) + ' ' + fmtT(f);
    if (l - f >= 60000) s += ' → ' + (dateKey(f) === dateKey(l) ? fmtT(l) : fmtD(l) + ' ' + fmtT(l));
    return s;
  }
  function ranges(nums) {
    const a = [...new Set(nums)].sort((x, y) => x - y);
    if (!a.length) return '';
    const out = [];
    let s = a[0],
      p = a[0];
    for (let i = 1; i <= a.length; i++) {
      const v = a[i];
      if (v === p + 1) {
        p = v;
        continue;
      }
      out.push(s === p ? String(s) : s + '–' + p);
      s = v;
      p = v;
    }
    return out.join(', ');
  }
  function collectDates(log) {
    const s = new Set();
    Object.values(log).forEach(sec => Object.values(sec || {}).forEach(e => {
      if (e && e.f) {
        s.add(dateKey(new Date(e.f)));
        s.add(dateKey(new Date(e.l || e.f)));
      }
    }));
    return [...s].sort();
  }
  function todayDayNo(log) {
    const dates = collectDates(log);
    const i = dates.indexOf(dateKey(new Date()));
    return i >= 0 ? i + 1 : dates.length + 1;
  }
  function dayStatus(plan, data, answeredCounts, log) {
    let total = 0,
      answered = 0;
    const dates = new Set();
    plan.sections.forEach(id => {
      const sec = data.sections.find(s => s.id === id);
      if (!sec) return;
      total += getTotalForSection(sec);
      answered += answeredCounts[id] || 0;
      window.SODA_W.logVals(log, id).forEach(e => {
        if (e && e.f) dates.add(dateKey(new Date(e.f)));
      });
    });
    return {
      total,
      answered,
      done: total > 0 && answered >= total,
      started: answered > 0,
      dates: [...dates].sort()
    };
  }
  function buildProtocol(log, data) {
    const days = {};
    const dayFor = (k, d) => {
      const day = days[k] || (days[k] = {
        key: k,
        first: d,
        last: d,
        parts: {}
      });
      if (d < day.first) day.first = d;
      if (d > day.last) day.last = d;
      return day;
    };
    window.SODA_W.logSecs(data).forEach(sec => {
      const secLog = log[sec.id] || {};
      Object.keys(secLog).forEach(n => {
        const e = secLog[n];
        if (!e || !e.f) return;
        const f = new Date(e.f),
          l = new Date(e.l || e.f);
        const kf = dateKey(f),
          kl = dateKey(l);
        const dF = dayFor(kf, f);
        const pF = dF.parts[sec.id] || (dF.parts[sec.id] = {
          sec,
          solved: [],
          edited: []
        });
        pF.solved.push(Number(n));
        if (kl !== kf) {
          const dL = dayFor(kl, l);
          const pL = dL.parts[sec.id] || (dL.parts[sec.id] = {
            sec,
            solved: [],
            edited: []
          });
          pL.edited.push(Number(n));
        } else if (l > dF.last) dF.last = l;
      });
    });
    return Object.values(days).sort((a, b) => a.key < b.key ? -1 : 1);
  }
  function countAnswered(answers) {
    const counts = {};
    Object.keys(answers).forEach(secId => {
      const secAnswers = answers[secId] || {};
      counts[secId] = Object.values(secAnswers).filter(v => v && v.toString().trim() !== '').length;
    });
    return window.SODA_W.fixCounts(counts, answers);
  }

  /* ───── 제출하는 답안 글 ───── */
  function generateDownloadText(name, answers, data, log) {
    log = log || {};
    const lines = [];
    const divider = '═'.repeat(56);
    const subDivider = '─'.repeat(56);
    const now = new Date();
    const dateStr = now.toLocaleDateString('de-DE', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const timeStr = now.toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit'
    });
    const stampOf = (secId, n) => {
      const s = fmtStamp((log[secId] || {})[n]);
      return s ? '   (' + s + ')' : '';
    };
    const mcLine = (secId, q, cur) => {
      const e = (log[secId] || {})[q.n] || {};
      const a = e.v1 || cur;
      const L = ['a', 'b', 'c', 'd'];
      const oi = a ? L.indexOf(a) : -1;
      const p2 = n => (n < 10 ? '0' : '') + n;
      lines.push('  ' + q.n + '. [' + (a || '-') + '] ' + (oi >= 0 ? q.o[oi] : '(keine Antwort)') + stampOf(secId, q.n));
      if (e.ch && e.ch.length) {
        lines.push('       ↳ 이후 수정: ' + e.ch.map(c => {
          const d = new Date(c.t);
          return c.v + ') ' + p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '. ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
        }).join(' → ') + ' (제출 답안은 처음 선택한 ' + a + '입니다)');
      }
    };
    lines.push(divider);
    lines.push('  ' + data.title);
    lines.push('  ' + data.subtitle);
    lines.push(divider);
    lines.push('');
    lines.push('  Name:  ' + (name || '(nicht angegeben)'));
    lines.push('  Datum: ' + dateStr + ' ' + timeStr);
    lines.push('  ※ 객관식은 문항마다 처음 선택한 답이 제출됩니다. 이후 바꾼 기록은 문항 아래 「이후 수정」에 표시됩니다.');
    if (window.SODA_T.hasTyped(data)) lines.push('  ' + window.SODA_T.NOTE);
    let modQ = 0;
    Object.values(log).forEach(s => Object.values(s || {}).forEach(e => {
      if (e && e.ch && e.ch.length) modQ++;
    }));
    lines.push('  처음 선택 후 수정 기록이 있는 문항: ' + modQ + '개');
    lines.push('');

    // Sprechen · 회화
    try {
      const sp = JSON.parse(localStorage.getItem('soda-sprechen:ueb:' + CFG.speak.exam) || 'null');
      lines.push(divider);
      lines.push('  Sprechen · 회화 (말하기 연습 기록)');
      lines.push(divider);
      if (sp && sp.text) { sp.text.split('\n').forEach(l => lines.push('  ' + l)); } else lines.push('  (연습 기록이 없습니다)');
      lines.push('');
    } catch (e) { }

    // Lernprotokoll · 학습 기록
    const days = buildProtocol(log, data);
    let total = 0,
      answered = 0;
    const counts = countAnswered(answers);
    data.sections.forEach(sec => {
      total += getTotalForSection(sec);
      answered += counts[sec.id] || 0;
    });
    lines.push(divider);
    lines.push('  Lernprotokoll · 학습 기록 (문항별 풀이 시각 자동 기록)');
    lines.push(divider);
    if (!days.length) {
      lines.push('  (아직 기록이 없습니다)');
    } else {
      days.forEach((d, i) => {
        const mins = Math.round((d.last - d.first) / 60000);
        lines.push('  ' + (i + 1) + '일차  ' + fmtFull(d.first) + ' · ' + fmtT(d.first) + '–' + fmtT(d.last) + (mins > 0 ? ' (약 ' + mins + '분)' : ''));
        window.SODA_W.logSecs(data).forEach(sec => {
          const p = d.parts[sec.id];
          if (!p) return;
          let s = '         · ' + sec.title;
          if (p.solved.length) s += ' — ' + ranges(p.solved);
          if (p.edited.length) s += (p.solved.length ? ' · ' : ' — ') + '수정: ' + ranges(p.edited);
          lines.push(s);
        });
      });
      lines.push('  ' + subDivider);
      const first = days[0].first,
        last = days[days.length - 1].last;
      lines.push('  학습일: ' + days.length + '일 (권장 4일) · 기간: ' + fmtFull(first) + ' – ' + fmtFull(last) + ' · 답한 문항: ' + answered + '/' + total);
    }
    lines.push('');
    lines.push(divider);
    data.sections.forEach(sec => {
      lines.push('');
      lines.push('  ' + sec.title + ' (' + sec.titleKo + ')');
      lines.push('  ' + subDivider);
      lines.push('');
      const secAns = answers[sec.id] || {};
      if (sec.type === 'reading-mc' || sec.type === 'mc') {
        sec.questions.forEach(q => {
          if (q.t) { window.SODA_T.exportItem(lines, sec, q, answers, log, stampOf(sec.id, q.n)); return; }
          mcLine(sec.id, q, secAns[q.n]);
        });
      }
      if (sec.type === 'text-input') {
        sec.questions.forEach(q => {
          lines.push('  ' + q.n + '. ' + (secAns[q.n] || '(keine Antwort)') + stampOf(sec.id, q.n));
          if (q.k) window.SODA_T.exportOrd(lines, sec, q, answers);
        });
      }
      if (sec.type === 'listening') {
        const rt = answers['hv_routine'] || {};
        sec.questionGroups.forEach((g, gi) => {
          lines.push('  ' + g.label);
          g.questions.forEach(q => {
            mcLine(sec.id, q, secAns[q.n]);
          });
          const causes = String(rt['causes' + gi] || '').split(',').filter(s => s !== '').map(i => RT_CAUSES[+i]).filter(Boolean).join(', ');
          const memo = rt['memo' + gi] || '';
          if (causes || memo) {
            lines.push('     ─ 성찰(못 들은 원인): ' + (causes || '-'));
            if (memo) memo.split('\n').forEach(l => lines.push('       ' + l));
          }
          lines.push('');
        });
      }
      if (sec.type === 'writing') {
        window.SODA_W.exportWriting(sec, secAns, answers, log, lines, subDivider, fmtStamp);
      }
      lines.push('');
    });
    lines.push(divider);
    lines.push('  Ende der Antworten');
    lines.push(divider);
    return lines.join('\n');
  }

  /* ───── 표지(학습 플랜)와 상단 요약 바 ───── */
  const guideToggleStyle = {
    background: 'none',
    border: '1px solid #D9D3C3',
    borderRadius: 8,
    padding: '5px 12px',
    fontSize: 12.5,
    color: '#4A5570',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    fontFamily: 'inherit'
  };
  const secLabel = sec => sec.title.replace(/^Teil\s*\d+[a-z]?\s*[:.]?\s*/, '');
  const TodayLine = ({
    data,
    log
  }) => {
    const dayNo = todayDayNo(log);
    const over = dayNo > STUDY_PLAN.length;
    const todayPlan = STUDY_PLAN[Math.min(dayNo, STUDY_PLAN.length) - 1];
    const secById = id => data.sections.find(s => s.id === id);
    return React.createElement("span", {
      style: {
        fontSize: 13,
        color: BRAND.navy,
        lineHeight: 1.6
      }
    }, "오늘은 ", React.createElement("strong", null, over ? '추가 학습일' : dayNo + '일차'), over ? ' — 남은 파트를 마치고 답안을 제출하세요.' : ' → 오늘 할 파트: ', !over && todayPlan.sections.map((id, i) => {
      const s = secById(id);
      if (!s) return null;
      return React.createElement("span", {
        key: id
      }, i > 0 ? ' · ' : '', React.createElement("strong", null, s.title), " ", React.createElement("span", {
        style: {
          color: '#626C80'
        }
      }, "(", s.titleKo, ")"), HO_DAY && id === 'hoerverstehen' ? ' ' + HO_REST : '');
    }), !over && todayPlan.day === HO_DAY ? React.createElement("span", null, " · ", React.createElement("strong", null, "Hörskript 1"), " ", React.createElement("span", { style: { color: '#626C80' } }, "(듣기)")) : null, !over && todayPlan.day === 4 ? React.createElement("span", null, " · ", React.createElement("strong", null, "복습·제출")) : null);
  };
  const PlanGrid = ({
    data,
    answeredCounts,
    log,
    onJump
  }) => {
    const dayNo = todayDayNo(log);
    const over = dayNo > STUDY_PLAN.length;
    const secById = id => data.sections.find(s => s.id === id);
    return React.createElement("div", {
      style: {
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gap: 10
      },
      className: "plan-grid"
    }, STUDY_PLAN.map(p => {
      const st = dayStatus(p, data, answeredCounts, log);
      const isToday = !over && p.day === dayNo;
      const firstSec = secById(p.sections[0]);
      const firstIdx = firstSec ? data.sections.indexOf(firstSec) : 0;
      const badgeBg = st.done ? '#E8EBF0' : st.started ? '#F7EDD9' : '#F1EDE0';
      const badgeFg = st.done ? '#2E3A55' : st.started ? '#85571F' : '#626C80';
      return React.createElement("div", {
        key: p.day,
        onClick: () => onJump(firstIdx),
        role: "button",
        tabIndex: 0,
        onKeyDown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onJump(firstIdx); } },
        style: {
          cursor: 'pointer',
          background: isToday ? '#F5F2E9' : '#FBF8F1',
          border: isToday ? '1.5px solid ' + BRAND.navy : '1px solid #E4DFD3',
          borderRadius: 12,
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 6
        }
      }, React.createElement("div", {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6
        }
      }, React.createElement("span", {
        style: {
          fontSize: 14,
          fontWeight: 700,
          color: BRAND.navy,
          whiteSpace: 'nowrap'
        }
      }, "Tag ", p.day, " ", React.createElement("span", {
        style: {
          fontWeight: 500,
          color: '#626C80',
          fontSize: 12
        }
      }, "· ", p.day, "일차")), React.createElement("span", {
        style: {
          fontSize: 11,
          fontWeight: 700,
          padding: '2px 8px',
          borderRadius: 10,
          background: badgeBg,
          color: badgeFg,
          whiteSpace: 'nowrap'
        }
      }, st.done ? '완료' : st.started ? st.answered + '/' + st.total : '약 ' + p.minutes + '분')), p.sections.map(id => {
        const s = secById(id);
        if (!s) return null;
        const idx = data.sections.indexOf(s);
        return React.createElement("div", {
          key: id,
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            fontSize: 13,
            color: '#2E3A55'
          }
        }, React.createElement("span", {
          style: {
            width: 8,
            height: 8,
            borderRadius: 4,
            background: SECTION_COLORS[idx],
            flexShrink: 0
          }
        }), React.createElement("span", {
          style: {
            whiteSpace: 'nowrap'
          }
        }, React.createElement("strong", null, secLabel(s)), " ", React.createElement("span", {
          style: {
            color: '#626C80'
          }
        }, s.titleKo, HO_DAY && id === 'hoerverstehen' ? ' · ' + HO_REST : '')));
      }), p.day === HO_DAY && React.createElement("div", {
        style: { display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, color: '#2E3A55' }
      }, React.createElement("span", {
        style: { width: 8, height: 8, borderRadius: 4, background: SECTION_COLORS[data.sections.indexOf(secById('hoerverstehen'))], flexShrink: 0 }
      }), React.createElement("span", { style: { whiteSpace: 'nowrap' } }, React.createElement("strong", null, "Hörskript 1"), " ", React.createElement("span", { style: { color: '#626C80' } }, "듣기"))), p.day === 4 && React.createElement("div", {
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: 7,
          fontSize: 13,
          color: '#2E3A55'
        }
      }, React.createElement("span", {
        style: {
          width: 8,
          height: 8,
          borderRadius: 4,
          background: BRAND.navy,
          flexShrink: 0
        }
      }), React.createElement("span", null, React.createElement("strong", null, "복습 · 제출"))), React.createElement("div", {
        style: {
          fontSize: 12,
          color: '#626C80',
          lineHeight: 1.5,
          marginTop: 4,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis'
        }
      }, p.goal, st.dates.length ? ' · ' + st.dates.map(k => k.slice(8) + '.' + k.slice(5, 7) + '.').join(', ') + ' 풀이' : ''));
    }));
  };
  const Cover = ({
    data,
    answeredCounts,
    log,
    onStart,
    onJump
  }) => {
    const dayNo = todayDayNo(log);
    const over = dayNo > STUDY_PLAN.length;
    const todayPlan = STUDY_PLAN[Math.min(dayNo, STUDY_PLAN.length) - 1];
    const firstSec = data.sections.find(s => s.id === todayPlan.sections[0]);
    const startIdx = over ? 0 : Math.max(0, data.sections.indexOf(firstSec));
    return React.createElement("div", {
      style: {
        wordBreak: 'keep-all'
      }
    }, React.createElement("div", {
      style: {
        maxWidth: 800,
        margin: '0 auto',
        padding: '32px 20px 48px'
      }
    }, React.createElement("div", {
      style: {
        background: '#fff',
        borderRadius: 16,
        border: '1px solid var(--border)',
        overflow: 'hidden'
      }
    }, React.createElement("div", {
      style: {
        padding: '30px 28px 0'
      }
    }, React.createElement("div", {
      style: {
        fontSize: 11.5,
        fontWeight: 700,
        letterSpacing: '0.16em',
        textTransform: 'uppercase',
        color: '#85571F',
        marginBottom: 8
      }
    }, "Übungen"), React.createElement("h1", {
      style: {
        margin: 0,
        fontFamily: 'var(--serif)',
        fontSize: 30,
        fontWeight: 700,
        color: '#2E3A55',
        lineHeight: 1.2,
        letterSpacing: '-0.01em'
      }
    }, data.title), React.createElement("div", {
      style: {
        fontSize: 14,
        color: '#85571F',
        marginTop: 6,
        fontWeight: 500
      }
    }, data.subtitle)), React.createElement("div", {
      style: {
        padding: '22px 28px 28px'
      }
    }, React.createElement("div", {
      style: {
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: '0.06em',
        color: '#626C80'
      }
    }, "LERNPLAN · 이 학습지 공부법"), React.createElement("h2", {
      style: {
        margin: '3px 0 0',
        fontSize: 17,
        color: BRAND.navy,
        lineHeight: 1.35
      }
    }, '4일에 걸쳐 진행합니다 — 하루 한 Tag, 약 ' + DAY_RANGE), React.createElement("div", {
      style: {
        marginTop: 12,
        padding: '9px 14px',
        background: '#F5F2E9',
        borderRadius: 10,
        border: '1px solid #E4DFD3'
      }
    }, React.createElement(TodayLine, {
      data: data,
      log: log
    })), React.createElement("div", {
      style: {
        marginTop: 14
      }
    }, React.createElement(PlanGrid, {
      data: data,
      answeredCounts: answeredCounts,
      log: log,
      onJump: onJump
    })), React.createElement("div", {
      style: {
        marginTop: 18
      }
    }, React.createElement("div", {
      style: {
        fontSize: 12,
        fontWeight: 700,
        color: '#626C80',
        marginBottom: 6,
        letterSpacing: '0.04em'
      }
    }, "공통 규칙"), React.createElement("ol", {
      style: {
        margin: 0,
        paddingLeft: 20,
        display: 'grid',
        gap: 4
      }
    }, GENERAL_RULES.map(([tt, d], i) => React.createElement("li", {
      key: i,
      style: {
        fontSize: 13.5,
        lineHeight: 1.6,
        color: '#3B4863'
      }
    }, React.createElement("strong", {
      style: {
        color: '#2E3A55'
      }
    }, tt), " — ", d)))), React.createElement("div", {
      style: {
        marginTop: 12,
        fontSize: 12.5,
        color: '#626C80'
      }
    }, "각 파트를 열면 그 파트의 자세한 공부법이 문제 위에 표시됩니다. Tag 카드를 누르면 해당 파트로 바로 이동합니다."), React.createElement("button", {
      onClick: () => onStart(startIdx),
      style: {
        marginTop: 22,
        width: '100%',
        padding: '14px 20px',
        borderRadius: 12,
        border: 'none',
        background: BRAND.navy,
        color: '#fff',
        fontSize: 15,
        fontWeight: 700,
        cursor: 'pointer',
        fontFamily: 'inherit'
      }
    }, over ? '학습 계속하기 →' : '학습 시작 → Tag ' + todayPlan.day + ' · ' + (firstSec ? firstSec.title : '')))), React.createElement("div", {
      style: {
        textAlign: 'center',
        fontSize: 12,
        color: '#6C768A',
        marginTop: 14
      }
    }, "Sophia Deutsch Akademie")));
  };
  const StudyGuideBar = ({
    data,
    log,
    onCover
  }) => React.createElement("div", {
    style: {
      background: '#fff',
      borderRadius: 14,
      border: '1px solid var(--border)',
      padding: '12px 18px',
      marginBottom: 16,
      wordBreak: 'keep-all'
    }
  }, React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      flexWrap: 'wrap'
    }
  }, React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      flexWrap: 'wrap'
    }
  }, React.createElement("strong", {
    style: {
      fontSize: 13.5,
      color: BRAND.navy,
      whiteSpace: 'nowrap'
    }
  }, "4일 학습 플랜"), React.createElement(TodayLine, {
    data: data,
    log: log
  })), React.createElement("button", {
    style: guideToggleStyle,
    onClick: onCover
  }, "학습 플랜 보기")));

  /* ───── 파트별 공부법 ───── */
  const PartGuide = ({
    section,
    index,
    open,
    onToggle
  }) => {
    const guide = PART_GUIDES[section.id];
    if (!guide) return null;
    const plan = planDayFor(section.id);
    const color = SECTION_COLORS[index] || '#2E3A55';
    const steps = guide.steps;
    const card = {
      background: '#fff',
      borderRadius: 14,
      border: '1px solid var(--border)',
      padding: open ? '16px 22px 18px' : '10px 18px',
      marginBottom: 16,
      wordBreak: 'keep-all'
    };
    return React.createElement("div", {
      style: card
    }, React.createElement("div", {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        flexWrap: 'wrap'
      }
    }, React.createElement("div", {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        flexWrap: 'wrap'
      }
    }, React.createElement("span", {
      style: {
        fontSize: 11.5,
        fontWeight: 700,
        padding: '3px 9px',
        borderRadius: 8,
        background: color + '18',
        color,
        whiteSpace: 'nowrap'
      }
    }, HO_DAY && section.id === 'hoerverstehen' ? "Tag " + HO_DAY + " · Tag " + plan.day : "Tag " + plan.day + " · " + plan.day + "일차"), React.createElement("strong", {
      style: {
        fontSize: 14.5,
        color: '#2E3A55',
        whiteSpace: 'nowrap'
      }
    }, "이 파트 공부법"), React.createElement("span", {
      style: {
        fontSize: 12.5,
        color: '#626C80',
        whiteSpace: 'nowrap'
      }
    }, "약 ", guide.minutes, "분")), React.createElement("button", {
      type: 'button',
      'aria-expanded': open,
      onClick: onToggle,
      style: guideToggleStyle
    }, open ? '접기' : '펼치기')), open && React.createElement("ol", {
      style: {
        listStyle: 'none',
        margin: '14px 0 0',
        padding: 0,
        display: 'grid',
        gap: 10
      }
    }, steps.map(([t, d], i) => React.createElement("li", {
      key: i,
      style: {
        display: 'flex',
        gap: 12,
        alignItems: 'flex-start'
      }
    }, React.createElement("span", {
      style: {
        width: 24,
        height: 24,
        borderRadius: 12,
        background: color,
        color: '#fff',
        fontSize: 12,
        fontWeight: 700,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        marginTop: 1
      }
    }, i + 1), React.createElement("span", {
      style: {
        fontSize: 13.5,
        lineHeight: 1.65,
        color: '#3B4863'
      }
    }, React.createElement("strong", {
      style: {
        color: '#2E3A55'
      }
    }, t), " — ", d)))), open && React.createElement("div", {
      style: {
        marginTop: 14,
        padding: '9px 14px',
        borderRadius: 10,
        background: '#F5F2E9',
        border: '1px solid #EEEAE0',
        fontSize: 13,
        color: '#4A5570',
        lineHeight: 1.6
      }
    }, React.createElement("strong", {
      style: {
        color: BRAND.navy
      }
    }, "체크"), " — ", guide.check));
  };

  /* ───── 파트 화면 ───── */
  const SectionContent = ({
    section,
    answers,
    onChange
  }) => {
    const secAns = answers[section.id] || {};
    const instrStyle = {
      fontSize: 14,
      color: '#4A5570',
      marginBottom: 20,
      padding: '12px 16px',
      background: '#F5F2E9',
      borderRadius: 10,
      borderLeft: '3px solid ' + '#C9C2B0'
    };
    if (section.type === 'reading-mc') {
      return React.createElement('div', {
        style: {
          display: 'grid',
          gap: 16
        }
      }, React.createElement('div', {
        style: instrStyle
      }, section.instruction), React.createElement(ReadingPassage, {
        paragraphs: section.passage,
        title: READING_TITLE,
        audio: readingAudio()
      }), window.SODA_T.renderList(section, secAns, answers, onChange, MCQuestion));
    }
    if (section.type === 'mc') {
      return React.createElement('div', {
        style: {
          display: 'grid',
          gap: 16
        }
      }, React.createElement('div', {
        style: instrStyle
      }, section.instruction), window.SODA_T.renderList(section, secAns, answers, onChange, MCQuestion));
    }
    if (section.type === 'text-input') {
      return React.createElement('div', {
        style: {
          display: 'grid',
          gap: 16
        }
      }, React.createElement('div', {
        style: instrStyle
      }, section.instruction), ORD ? React.createElement('style', null, window.SODA_T.CSS) : null, section.questions.map(q => q.k ? React.createElement(window.SODA_T.Ord, {
        key: q.n,
        q,
        sectionId: section.id,
        answer: secAns[q.n],
        answers,
        onChange
      }) : React.createElement(TextInputQuestion, {
        key: q.n,
        q,
        sectionId: section.id,
        answer: secAns[q.n],
        onChange
      })));
    }
    if (section.type === 'listening') {
      return React.createElement(ListeningSection, {
        section,
        secAns,
        rtAns: answers['hv_routine'] || {},
        onChange
      });
    }
    if (section.type === 'speaking') return h(React.Fragment, null, h(SpeakCard), h(PrCard, { kind: 's' }));
    if (section.type === 'writing') {
      return h(React.Fragment, null, h(window.SODA_W.WritingSection, { section, secAns, answers, onChange }), h(PrCard, { kind: 'w' }));
    }
    return null;
  };

  /* ───── 듣기 루틴 (예측 → 듣기 → 이해도 → 지문 확인 → 성찰) ───── */
  const RT_COLORS = ['#85571F', '#2E3A55', '#2E3A55', '#2E3A55', '#2E3A55'];
  const rtArr = (rtAns, key) => String(rtAns[key] || '').split(',').filter(s => s !== '').map(Number);
  const RoutineCheckRow = ({
    checked,
    label,
    sub,
    color,
    onToggle
  }) => React.createElement('button', {
    type: 'button',
    role: 'checkbox',
    'aria-checked': checked,
    onClick: onToggle,
    style: {
      display: 'flex',
      alignItems: 'flex-start',
      gap: 10,
      width: '100%',
      textAlign: 'left',
      padding: '10px 12px',
      borderRadius: 10,
      cursor: 'pointer',
      fontFamily: 'inherit',
      background: checked ? color + '14' : '#fff',
      border: '1.5px solid ' + (checked ? color : '#D9D3C3')
    }
  }, React.createElement('span', {
    style: {
      width: 20,
      height: 20,
      borderRadius: 6,
      flexShrink: 0,
      marginTop: 1,
      border: '2px solid ' + (checked ? color : '#B9B09B'),
      background: checked ? color : '#fff',
      color: '#fff',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: 13,
      fontWeight: 700
    }
  }, checked ? CHK(13, 3.4) : null), React.createElement('span', null, React.createElement('span', {
    style: {
      fontSize: 14,
      fontWeight: 600,
      color: '#2E3A55'
    }
  }, label), sub && React.createElement('span', {
    style: {
      display: 'block',
      fontSize: 12,
      color: '#6C768A',
      marginTop: 1
    }
  }, sub)));
  const RoutinePhaseCard = ({
    idx,
    title,
    done,
    locked,
    children
  }) => {
    const color = RT_COLORS[idx];
    return React.createElement('div', {
      style: {
        borderRadius: 12,
        border: '1px solid ' + (locked ? '#E4DFD3' : done ? color + '55' : color),
        background: locked ? '#FBF8F1' : '#fff',
        overflow: 'hidden'
      }
    }, React.createElement('div', {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 14px',
        background: locked ? 'transparent' : color + '10'
      }
    }, React.createElement('span', {
      style: {
        width: 24,
        height: 24,
        borderRadius: '50%',
        flexShrink: 0,
        background: locked ? '#8A8472' : done ? color : '#fff',
        border: '2px solid ' + (locked ? '#8A8472' : color),
        color: locked ? '#fff' : done ? '#fff' : color,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 12,
        fontWeight: 700
      }
    }, locked ? LOCK(13) : done ? CHK(13, 3.4) : idx + 1), React.createElement('span', {
      style: {
        fontSize: 14,
        fontWeight: 700,
        color: locked ? '#6C768A' : '#2E3A55'
      }
    }, title), locked && React.createElement('span', {
      style: {
        fontSize: 12,
        color: '#626C80',
        marginLeft: 'auto'
      }
    }, '앞 단계를 마치면 열립니다')), !locked && React.createElement('div', {
      style: {
        padding: '12px 14px',
        display: 'grid',
        gap: 8
      }
    }, children));
  };
  /* 듣기 음원 이름: listening-1 … 4 (A2 08 은 hs1 … 4) */
  const hsAudio = n => SODA.hasAudio('listening-' + n) || !SODA.hasAudio('hs' + n) ? 'listening-' + n : 'hs' + n;
  const RoutineScript = ({
    si,
    script,
    group,
    rtAns,
    secAns,
    sectionId,
    locked,
    onChange
  }) => {
    const [showScript, setShowScript] = React.useState(false);
    const rt = script.routine || {
      keywords: [],
      frames: []
    };
    const pred = rtArr(rtAns, 'pred' + si),
      listen = rtArr(rtAns, 'listen' + si),
      causes = rtArr(rtAns, 'causes' + si);
    const memo = rtAns['memo' + si] || '';
    const predDone = pred.length >= RT_PRED_CHECKS.length;
    const listenDone = RT_PRE.every(i => listen.includes(i));
    const scriptDone = RT_POST.every(i => listen.includes(i));
    const qsDone = group.questions.every(q => secAns[q.n]);
    const begun = group.questions.some(q => secAns[q.n]); /* 이미 답한 문제는 단계를 체크하지 않았어도 보인다 */
    const aid = hsAudio((typeof group.scriptIdx === 'number' ? group.scriptIdx : si) + 1);
    React.useEffect(() => { if (!locked) SODA.warm(aid); }, [locked, aid]);
    const toggle = (key, arr, i) => {
      const next = arr.includes(i) ? arr.filter(x => x !== i) : [...arr, i];
      onChange('hv_routine', key + si, next.join(','));
    };
    const stepRow = i => React.createElement(RoutineCheckRow, {
      key: i,
      checked: listen.includes(i),
      label: RT_LISTEN_STEPS[i][0],
      sub: RT_LISTEN_STEPS[i][1],
      color: RT_COLORS[1],
      onToggle: () => toggle('listen', listen, i)
    });
    if (locked) return React.createElement('div', {
      style: {
        borderRadius: 14,
        border: '1px dashed #D9D3C3',
        background: '#FBF8F1',
        padding: '16px 18px',
        display: 'flex',
        alignItems: 'center',
        gap: 12
      }
    }, React.createElement('span', {
      style: {
        display: 'inline-flex',
        color: '#6C768A'
      }
    }, LOCK(20)), React.createElement('div', null, React.createElement('div', {
      style: {
        fontSize: 14,
        fontWeight: 700,
        color: '#6C768A'
      }
    }, script.title), React.createElement('div', {
      style: {
        fontSize: 12,
        color: '#626C80',
        marginTop: 2
      }
    }, '앞 Hörskript의 문제를 모두 풀면 열립니다')));
    return React.createElement('div', {
      style: {
        borderRadius: 14,
        border: '1px solid #E4DFD3',
        background: '#F5F2E9',
        padding: '14px 14px 16px',
        display: 'grid',
        gap: 10
      }
    }, React.createElement('div', {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap'
      }
    }, React.createElement('span', {
      style: {
        fontSize: 14.5,
        fontWeight: 700,
        color: '#2E3A55'
      }
    }, script.title), qsDone && React.createElement('span', {
      style: {
        fontSize: 12,
        fontWeight: 700,
        color: '#2E3A55'
      }
    }, '완료')),
    // 1 예측
    React.createElement(RoutinePhaseCard, {
      idx: 0,
      title: '예측 — 듣기 전 30초',
      done: predDone,
      locked: false
    }, React.createElement('div', {
      style: {
        fontSize: 12.5,
        color: '#626C80'
      }
    }, '무엇을 들을지 미리 준비합니다. 단어와 문장 틀을 소리 내어 읽으세요.'), React.createElement('div', {
      style: {
        display: 'flex',
        flexWrap: 'wrap',
        gap: 6
      }
    }, rt.keywords.map((k, i) => React.createElement('span', {
      key: i,
      style: {
        padding: '5px 10px',
        borderRadius: 8,
        background: '#fff',
        border: '1px solid #E4CDA0',
        fontSize: 13
      }
    }, React.createElement('b', {
      style: {
        color: '#2E3A55'
      }
    }, k[0]), React.createElement('span', {
      style: {
        color: '#626C80',
        fontSize: 12,
        marginLeft: 5
      }
    }, k[1])))), React.createElement('div', {
      style: {
        display: 'grid',
        gap: 4,
        padding: '10px 12px',
        background: '#F7EDD9',
        borderRadius: 10,
        border: '1px solid #EBDDB8'
      }
    }, rt.frames.map((f, i) => React.createElement('div', {
      key: i,
      style: {
        fontSize: 13,
        color: '#3B4863'
      }
    }, React.createElement('b', null, f[0]), React.createElement('span', {
      style: {
        color: '#6B5A3A',
        fontSize: 12,
        marginLeft: 6
      }
    }, f[1])))), RT_PRED_CHECKS.map((c, i) => React.createElement(RoutineCheckRow, {
      key: i,
      checked: pred.includes(i),
      label: c,
      color: RT_COLORS[0],
      onToggle: () => toggle('pred', pred, i)
    }))),
    // 2 듣기 루틴
    React.createElement(RoutinePhaseCard, {
      idx: 1,
      title: '듣기 — 스크립트 없이 단계별로',
      done: listenDone,
      locked: !predDone && !begun
    }, React.createElement(Player, {
      id: aid,
      label: script.title
    }), RT_PRE.map(i => stepRow(i))),
    // 3 이해도
    React.createElement(RoutinePhaseCard, {
      idx: 2,
      title: '이해도 — 문제 풀기',
      done: qsDone,
      locked: !listenDone && !begun
    }, group.questions.map(q => React.createElement(MCQuestion, {
      key: q.n,
      q,
      sectionId,
      answer: secAns[q.n],
      onChange
    }))),
    // 4 지문 확인: 문제를 다 푼 뒤에 스크립트가 열린다
    React.createElement(RoutinePhaseCard, {
      idx: 3,
      title: '지문 확인 — 스크립트를 보면서 다시 듣기',
      done: scriptDone,
      locked: !qsDone
    }, React.createElement('div', {
      style: {
        fontSize: 12.5,
        color: '#626C80'
      }
    }, '정답의 근거가 된 문장을 스크립트에서 찾고, 안 들린 부분을 다시 들으십시오.'), React.createElement('button', {
      type: 'button',
      'aria-expanded': showScript,
      onClick: () => setShowScript(v => !v),
      style: {
        padding: '8px 14px',
        borderRadius: 8,
        fontSize: 13,
        cursor: 'pointer',
        fontFamily: 'inherit',
        background: showScript ? '#2E3A55' : '#fff',
        color: showScript ? '#fff' : '#2E3A55',
        border: '1.5px solid #2E3A55',
        fontWeight: 600,
        justifySelf: 'start'
      }
    }, showScript ? '스크립트 닫기' : '스크립트 보기'), showScript && React.createElement(Player, {
      id: aid,
      label: script.title + ' 다시 듣기'
    }), showScript && React.createElement('div', {
      lang: 'de',
      style: {
        display: 'grid',
        gap: 8,
        padding: '12px 14px',
        background: '#fff',
        borderRadius: 10,
        border: '1px solid #D9D3C3',
        maxHeight: 360,
        overflow: 'auto'
      }
    }, script.lines.map((l, i) => React.createElement('div', {
      key: i,
      style: {
        ...DE,
        fontSize: 15,
        lineHeight: 1.65,
        color: '#2E3A55'
      }
    }, l.s && React.createElement('b', null, l.s + ': '), l.t))), RT_POST.map(i => stepRow(i))),
    // 5 성찰
    React.createElement(RoutinePhaseCard, {
      idx: 4,
      title: '성찰 — 1분',
      done: causes.length > 0,
      locked: !qsDone
    }, React.createElement('div', {
      style: {
        fontSize: 12.5,
        color: '#626C80'
      }
    }, '왜 못 들었는지 원인을 고르고, 필요하면 메모를 남기세요. (제출하는 답안에 함께 들어갑니다)'), React.createElement('div', {
      style: {
        display: 'flex',
        flexWrap: 'wrap',
        gap: 6
      }
    }, RT_CAUSES.map((c, i) => React.createElement('button', {
      key: i,
      type: 'button',
      'aria-pressed': causes.includes(i),
      onClick: () => toggle('causes', causes, i),
      style: {
        padding: '7px 14px',
        borderRadius: 20,
        fontSize: 13,
        cursor: 'pointer',
        fontFamily: 'inherit',
        fontWeight: 600,
        background: causes.includes(i) ? RT_COLORS[3] : '#fff',
        color: causes.includes(i) ? '#fff' : '#2E3A55',
        border: '1.5px solid ' + (causes.includes(i) ? RT_COLORS[3] : '#C9CED8')
      }
    }, c))), React.createElement('textarea', {
      value: memo,
      rows: 2,
      placeholder: '예: 숫자 표현이 빨라서 놓침 / Gewürz 단어를 몰랐음',
      'aria-label': '듣기 메모',
      onChange: e => onChange('hv_routine', 'memo' + si, e.target.value),
      style: {
        width: '100%',
        padding: '10px 12px',
        fontSize: 16,
        borderRadius: 10,
        resize: 'vertical',
        border: '1.5px solid #D9D3C3',
        outline: 'none',
        fontFamily: 'inherit',
        lineHeight: 1.6,
        color: '#2E3A55'
      }
    })));
  };
  const downloadAllScripts = (section, title) => {
    const lines = [];
    const div = '─'.repeat(50);
    lines.push('═'.repeat(50));
    lines.push('  ' + title + ' — Hörverstehen-Skripte');
    lines.push('═'.repeat(50));
    section.scripts.forEach(sc => {
      lines.push('');
      lines.push(div);
      lines.push('  ' + sc.title);
      lines.push(div);
      lines.push('');
      sc.lines.forEach(l => {
        lines.push((l.s ? l.s + ': ' : '') + l.t);
        lines.push('');
      });
    });
    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/plain;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = title + ' — Hörskripte.txt';
    a.click();
    URL.revokeObjectURL(url);
  };
  const ListeningSection = ({
    section,
    secAns,
    rtAns,
    onChange
  }) => {
    const doneCount = section.questionGroups.filter(g => g.questions.every(q => secAns[q.n])).length;
    return React.createElement('div', {
      style: {
        display: 'grid',
        gap: 16
      }
    }, React.createElement('div', {
      style: {
        fontSize: 14,
        color: '#4A5570',
        padding: '12px 16px',
        background: '#F5F2E9',
        borderRadius: 10,
        borderLeft: '3px solid #C9C2B0'
      }
    }, React.createElement('div', null, section.instruction), React.createElement('div', {
      style: {
        fontSize: 12.5,
        color: '#6C768A',
        marginTop: 6
      }
    }, 'Hörskript마다 루틴으로 진행합니다: 예측 → 듣기 → 문제 → 지문 확인 → 성찰 · 진행 ' + doneCount + '/' + section.questionGroups.length)), section.questionGroups.map((group, gi) => React.createElement(RoutineScript, {
      key: gi,
      si: gi,
      script: section.scripts[group.scriptIdx],
      group,
      rtAns,
      secAns,
      sectionId: section.id,
      onChange,
      locked: gi > 0 && !section.questionGroups[gi - 1].questions.every(q => secAns[q.n])
    })), React.createElement('button', {
      type: 'button',
      disabled: doneCount < section.questionGroups.length,
      onClick: () => downloadAllScripts(section, window.EXERCISE_DATA.title),
      style: {
        marginTop: 4,
        padding: '12px 20px',
        borderRadius: 10,
        fontSize: 14,
        cursor: doneCount < section.questionGroups.length ? 'not-allowed' : 'pointer',
        opacity: doneCount < section.questionGroups.length ? 0.55 : 1,
        background: '#fff',
        border: '1.5px solid #2E3A55',
        color: '#2E3A55',
        fontFamily: 'inherit',
        fontWeight: 600,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8
      }
    }, doneCount < section.questionGroups.length ? '전체 스크립트 다운로드 (문제를 모두 풀면 열립니다)' : '전체 스크립트 다운로드 (txt)'));
  };
  /* 저장 표시 */
  const SaveIndicator = ({ lastSaved, failed }) => failed
    ? h('span', { role: 'alert', style: { fontSize: 12.5, fontWeight: 700, color: '#A8482F' } }, '저장되지 않았습니다')
    : lastSaved ? h('span', { style: { fontSize: 12, color: '#626C80' } }, '자동 저장됨') : null;

  /* ───── 전체 화면 ───── */
  const SEC_KEY = 'soda-kurs:sec:' + STORAGE_KEY;
  const App = () => {
    const data = DATA;
    const [name, setName] = React.useState(loadName);
    const [answers, setAnswers] = React.useState(loadAnswers);
    const [log, setLog] = React.useState(loadLog);
    const [ui, setUi] = React.useState(loadUI);
    /* 새로고침하거나 다른 기기의 답을 받아 다시 그려졌을 때는 보던 파트로 돌아간다 */
    const [back] = React.useState(() => { try { const v = window.SODA_VIEW0 === 'ueb' ? sessionStorage.getItem(SEC_KEY) : null; return v !== null && SECS[+v] ? +v : -1; } catch (e) { return -1; } });
    const [showCover, setShowCover] = React.useState(back < 0);
    const [currentSection, setCurrentSection] = React.useState(Math.max(0, back));
    const [saveFail, setSaveFail] = React.useState(false);
    React.useEffect(() => { onSaveFail = setSaveFail; return () => { onSaveFail = null; }; }, []);
    React.useEffect(() => { try { if (showCover) sessionStorage.removeItem(SEC_KEY); else sessionStorage.setItem(SEC_KEY, String(currentSection)); } catch (e) {} }, [showCover, currentSection]);
    const [lastSaved, setLastSaved] = React.useState(null);
    const [modalMsg, setModalMsg] = React.useState(null);
    const contentRef = React.useRef(null);
    const mounted = React.useRef(false);
    React.useEffect(() => {
      if (mounted.current) {
        if (window.SODA) SODA.scrollToViewTop();
      } else mounted.current = true;
    }, [showCover]);
    const updateUi = patch => setUi(prev => {
      const next = {
        ...prev,
        ...patch
      };
      saveUI(next);
      return next;
    });
    const handleNameChange = e => {
      const v = e.target.value;
      setName(v);
      saveName(v);
    };
    const handleAnswerChange = (sectionId, questionNum, value) => {
      const now = new Date().toISOString();
      const has = value !== undefined && value !== null && String(value).trim() !== '';
      setAnswers(prev => {
        const next = {
          ...prev,
          [sectionId]: {
            ...(prev[sectionId] || {}),
            [questionNum]: value
          }
        };
        saveAnswers(next);
        return next;
      });
      if (sectionId === 'hv_routine') {
        setLastSaved(new Date());
        return;
      }
      setLog(prev => {
        const secLog = {
          ...(prev[sectionId] || {})
        };
        const e = secLog[questionNum];
        const secDef = data.sections.find(s => s.id === sectionId);
        const isMC = !!secDef && (secDef.type === 'reading-mc' || secDef.type === 'mc' || secDef.type === 'listening') && !window.SODA_T.isTyped(secDef, questionNum);
        const prevVal = (answers[sectionId] || {})[questionNum];
        if (!e) {
          if (!has) return prev;
          secLog[questionNum] = isMC ? {
            f: now,
            l: now,
            v1: value,
            ch: []
          } : {
            f: now,
            l: now
          };
        } else if (isMC) {
          const ch = (e.ch || []).slice();
          if (has && prevVal && value !== prevVal) ch.push({
            t: now,
            v: value
          });
          secLog[questionNum] = {
            f: e.f,
            l: now,
            v1: e.v1 || prevVal || value,
            ch
          };
        } else secLog[questionNum] = {
          f: e.f,
          l: now
        };
        const next = {
          ...prev,
          [sectionId]: secLog
        };
        saveLog(next);
        return next;
      });
      setLastSaved(new Date());
    };
    const [wrongN, setWrongN] = React.useState(0);
    React.useEffect(() => { /* 틀린 문항을 「오늘 복습」에 적기: 답이 바뀌고 잠시 뒤에 한 번 */
      const t = setTimeout(() => { try { setWrongN(keepWrong(answers, log)); } catch (e) {} }, 700);
      return () => clearTimeout(t);
    }, [answers, log]);
    const [sending, setSending] = React.useState(false);
    /* 제출: 서버(Google Apps Script)의 답을 읽어 정말 저장되었을 때만 「제출되었습니다」라고 알린다.
       답을 읽지 못하면(브라우저가 막은 경우 등) 연결을 한 번 더 살펴, 보냈지만 확인하지 못한 것인지 아예 못 보낸 것인지 나눠 알린다. 답안을 두 번 보내지는 않는다 */
    const handleSubmit = async () => {
      if (sending || window.__sodaSubmitting) return;
      const who = String(name || '').trim();
      if (!who) {
        setModalMsg('이름을 먼저 입력해 주세요.');
        return;
      }
      const text = generateDownloadText(who, answers, data, log);
      window.__sodaSubmitting = true; setSending(true);
      setModalMsg('답안을 제출하는 중입니다. 잠시만 기다려 주세요.');
      let st = '';
      try {
        const r = await fetch(SUBMIT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ name: who, title: DOWNLOAD_NAME, body: text }) });
        const tx = await r.text();
        let j = null;
        try { j = JSON.parse(tx); } catch (e) {}
        st = (j && j.ok === true) || /^\s*"?ok"?\s*$/i.test(tx) ? 'ok' : (j && j.ok === false) || !r.ok || /<html|<!doctype/i.test(tx) ? 'no' : 'unsure';
      } catch (e) {
        try { await fetch(SUBMIT_URL, { mode: 'no-cors', cache: 'no-store' }); st = 'unsure'; } catch (e2) { st = 'net'; }
      }
      window.__sodaSubmitting = false; setSending(false);
      if (st === 'ok' || st === 'unsure') updateUi({ sent: { t: new Date().toISOString(), ok: st === 'ok' ? 1 : 0 } });
      setModalMsg(st === 'ok' ? '제출되었습니다. 수고하셨습니다!'
        : st === 'unsure' ? '답안을 보냈지만 저장됐는지는 확인하지 못했습니다.\n선생님께 답안이 도착했는지 확인해 주세요.'
        : st === 'no' ? '제출되지 않았습니다. 답안은 이 기기에 그대로 있으니 잠시 뒤에 다시 눌러 주세요.\n계속 안 되면 선생님께 알려 주세요.'
        : '제출에 실패했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.\n답안은 이 기기에 그대로 있습니다.');
    };
    const handleSectionChange = idx => {
      setCurrentSection(idx);
      if (window.SODA) SODA.scrollToViewTop();
    };
    const answeredCounts = countAnswered(answers);
    const section = data.sections[currentSection];
    const partOpen = ui.partOpen && ui.partOpen[section.id] !== undefined ? ui.partOpen[section.id] : true;

    // Header
    const header = React.createElement('header', {
      style: {
        padding: '20px 20px 16px',
        background: '#fff',
        borderBottom: '1px solid var(--border)'
      }
    }, React.createElement('div', {
      style: {
        maxWidth: 760,
        margin: '0 auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        flexWrap: 'wrap'
      }
    }, React.createElement('div', {
      style: {
        minWidth: 0
      }
    }, React.createElement('h1', {
      style: {
        margin: 0,
        fontFamily: 'var(--serif)',
        fontSize: 21,
        fontWeight: 700,
        color: '#2E3A55',
        lineHeight: 1.2
      }
    }, data.title), React.createElement('div', {
      style: {
        fontSize: 13,
        color: '#85571F',
        marginTop: 3,
        fontWeight: 500
      }
    }, data.subtitle)), React.createElement('div', {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 12
      }
    }, React.createElement(SaveIndicator, {
      lastSaved,
      failed: saveFail
    }), React.createElement(ProgressSummary, {
      sections: data.sections,
      answeredCounts
    }), React.createElement('button', {
      onClick: () => setShowCover(true),
      title: '학습 플랜으로 돌아가기',
      'aria-label': '학습 플랜으로 돌아가기',
      style: {
        width: 36,
        height: 36,
        borderRadius: 10,
        cursor: 'pointer',
        padding: 0,
        color: '#2E3A55',
        background: '#fff',
        border: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0
      }
    }, React.createElement('svg', {
      width: 18,
      height: 18,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.8,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true
    }, React.createElement('path', {
      d: 'M3 11.5 12 4l9 7.5'
    }), React.createElement('path', {
      d: 'M5.5 10v10h13V10'
    }), React.createElement('path', {
      d: 'M10 20v-6h4v6'
    }))))), React.createElement('div', {
      style: {
        maxWidth: 760,
        margin: '12px auto 0',
        display: 'flex',
        alignItems: 'center',
        gap: 10
      }
    }, React.createElement('label', {
      htmlFor: 'ueb-name',
      style: {
        fontSize: 13,
        fontWeight: 600,
        color: '#4A5570',
        whiteSpace: 'nowrap'
      }
    }, 'Name:'), React.createElement('input', {
      type: 'text',
      value: name,
      onChange: handleNameChange,
      placeholder: 'Hier Ihren Namen eingeben',
      id: 'ueb-name',
      autoComplete: 'name',
      style: {
        flex: 1,
        minWidth: 0,
        padding: '8px 12px',
        fontSize: 16,
        borderRadius: 8,
        border: '1.5px solid #D9D3C3',
        outline: 'none',
        fontFamily: 'inherit',
        maxWidth: 320,
        transition: 'border-color 0.2s',
        color: '#2E3A55'
      },
      onFocus: e => e.target.style.borderColor = '#2E3A55',
      onBlur: e => e.target.style.borderColor = '#D9D3C3'
    })));

    // Info box
    const infoBox = React.createElement('div', {
      style: {
        background: '#F5F2E9',
        borderRadius: 10,
        padding: '12px 18px',
        fontSize: 12.5,
        color: '#626C80',
        lineHeight: 1.65,
        border: '1px solid #E4DFD3',
        margin: '0 0 8px'
      }
    }, data.infoBox, React.createElement('div', {
      style: {
        marginTop: 8,
        fontWeight: 700,
        color: '#2E3A55'
      }
    }, '객관식은 문항마다 처음 클릭한 답이 저장되어 제출됩니다. 나중에 다른 보기를 눌러도 제출 답은 바뀌지 않으며, 바꾼 기록이 함께 전달됩니다. 「확인하기」가 있는 쓰기 문항은 처음 확인한 답이 기록되어 제출되고, 두 번 틀리면 「정답 보기」를 쓸 수 있습니다.'));

    // Section title
    const sectionTitle = React.createElement('div', {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        marginBottom: 4
      }
    }, React.createElement('div', {
      style: {
        width: 36,
        height: 36,
        borderRadius: 10,
        background: SECTION_COLORS[currentSection],
        color: '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 16,
        fontWeight: 700
      }
    }, SECTION_ICONS[currentSection] || currentSection + 1), React.createElement('div', null, React.createElement('h2', {
      style: {
        margin: 0,
        fontFamily: 'var(--serif)',
        fontSize: 20,
        fontWeight: 700,
        color: '#2E3A55'
      }
    }, section.title), React.createElement('span', {
      style: {
        fontSize: 13,
        color: '#626C80'
      }
    }, section.titleKo)));

    // Navigation buttons
    const navButtons = React.createElement('div', {
      style: {
        display: 'flex',
        gap: 10,
        justifyContent: 'space-between',
        marginTop: 8,
        paddingBottom: 8
      }
    }, currentSection > 0 ? React.createElement('button', {
      onClick: () => handleSectionChange(currentSection - 1),
      style: {
        padding: '10px 20px',
        borderRadius: 10,
        fontSize: 14,
        cursor: 'pointer',
        background: '#fff',
        border: '1.5px solid #D9D3C3',
        color: '#4A5570',
        fontFamily: 'inherit',
        fontWeight: 500,
        display: 'flex',
        alignItems: 'center',
        gap: 6
      }
    }, '← Zurück') : React.createElement('div'), currentSection < data.sections.length - 1 ? React.createElement('button', {
      onClick: () => handleSectionChange(currentSection + 1),
      style: {
        padding: '10px 20px',
        borderRadius: 10,
        fontSize: 14,
        cursor: 'pointer',
        background: SECTION_COLORS[currentSection],
        border: 'none',
        color: '#fff',
        fontFamily: 'inherit',
        fontWeight: 600,
        display: 'flex',
        alignItems: 'center',
        gap: 6
      }
    }, 'Weiter →') : React.createElement('button', {
      onClick: handleSubmit,
      disabled: sending,
      style: {
        padding: '10px 24px',
        borderRadius: 10,
        fontSize: 14,
        cursor: 'pointer',
        background: '#2E3A55',
        border: 'none',
        color: '#fff',
        fontFamily: 'inherit',
        fontWeight: 600,
        display: 'flex',
        alignItems: 'center',
        gap: 6
      }
    }, sending ? '보내는 중…' : '제출하기'));

    // Submit bar (sticky bottom)
    const downloadBar = React.createElement('div', {
      className: 'dl-bar',
      style: {
        position: 'sticky',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 80,
        background: '#fff',
        borderTop: '1px solid var(--border)',
        padding: '10px 20px',
        paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
        flexShrink: 0
      }
    }, React.createElement('div', {
      style: {
        maxWidth: 760,
        margin: '0 auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12
      }
    }, React.createElement('span', {
      className: 'dl-note' + (ui.sent && ui.sent.t ? ' sent' : ''),
      style: {
        fontSize: 12,
        color: '#6C768A'
      }
    }, ui.sent && ui.sent.t ? '마지막 제출 ' + fmtD(new Date(ui.sent.t)) + ' ' + fmtT(new Date(ui.sent.t)) + (ui.sent.ok ? '' : ' (도착 확인 안 됨)') + ' · 고친 뒤에는 다시 제출하면 됩니다.' : '모든 문제를 푼 뒤 제출하기를 누르면 답안이 선생님께 전송됩니다. 객관식은 처음 클릭한 답이 제출되고, 수정 기록이 함께 저장됩니다.'), React.createElement('button', {
      onClick: handleSubmit,
      disabled: sending,
      style: {
        padding: '8px 24px',
        borderRadius: 8,
        fontSize: 13,
        cursor: 'pointer',
        background: '#2E3A55',
        border: 'none',
        color: '#fff',
        fontFamily: 'inherit',
        fontWeight: 600,
        whiteSpace: 'nowrap',
        display: 'flex',
        alignItems: 'center',
        gap: 6
      }
    }, sending ? '보내는 중…' : '제출하기')));

    // Custom modal (replaces window.alert so no URL prefix shows)
    const modal = modalMsg && React.createElement('div', {
      role: 'dialog',
      'aria-modal': true,
      'aria-label': '제출 안내',
      onKeyDown: e => { if (e.key === 'Escape') setModalMsg(null); },
      onClick: () => setModalMsg(null),
      style: {
        position: 'fixed',
        inset: 0,
        zIndex: 200,
        background: 'rgba(20,30,28,0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20
      }
    }, React.createElement('div', {
      onClick: e => e.stopPropagation(),
      style: {
        background: '#fff',
        borderRadius: 14,
        maxWidth: 380,
        width: '100%',
        padding: '28px 24px 20px',
        boxShadow: '0 12px 40px rgba(0,0,0,0.25)',
        textAlign: 'center'
      }
    }, React.createElement('p', {
      style: {
        fontSize: 15,
        lineHeight: 1.7,
        color: '#2E3A55',
        margin: 0,
        whiteSpace: 'pre-line',
        wordBreak: 'keep-all'
      }
    }, modalMsg), React.createElement('button', {
      autoFocus: true,
      onClick: () => setModalMsg(null),
      style: {
        marginTop: 20,
        padding: '9px 28px',
        borderRadius: 9,
        fontSize: 14,
        cursor: 'pointer',
        background: '#2E3A55',
        border: 'none',
        color: '#fff',
        fontFamily: 'inherit',
        fontWeight: 600
      }
    }, '확인')));
    if (showCover) return React.createElement(Cover, {
      data,
      answeredCounts,
      log,
      onStart: idx => {
        setShowCover(false);
        handleSectionChange(idx);
      },
      onJump: idx => {
        setShowCover(false);
        handleSectionChange(idx);
      }
    });
    return React.createElement(MCCtx.Provider, {
      value: {
        log: log
      }
    }, React.createElement('div', {
      style: {}
    }, header, React.createElement(SectionNav, {
      sections: data.sections,
      current: currentSection,
      onSelect: handleSectionChange,
      answeredCounts
    }), React.createElement('div', {
      ref: contentRef,
      style: {}
    }, React.createElement('div', {
      style: {
        maxWidth: 800,
        margin: '0 auto',
        padding: '20px 20px 40px'
      }
    }, React.createElement(StudyGuideBar, {
      data,
      log,
      onCover: () => setShowCover(true)
    }), saveFail && h('div', { role: 'alert', style: { background: '#F7E4DE', border: '1px solid #E2C2BD', borderRadius: 10, padding: '12px 16px', marginBottom: 14, fontSize: 13.5, lineHeight: 1.65, color: '#7A2F1C' } },
      '이 기기의 저장 공간이 가득 차 답이 저장되지 않고 있습니다. 이 화면을 닫기 전에 「제출하기」를 눌러 답안을 보내고, 선생님께 알려 주십시오.'), currentSection === 0 && infoBox, sectionTitle, React.createElement('div', {
      style: {
        marginTop: 16
      }
    }, React.createElement(PartGuide, {
      section,
      index: currentSection,
      open: partOpen,
      onToggle: () => updateUi({
        partOpen: {
          ...(ui.partOpen || {}),
          [section.id]: !partOpen
        }
      })
    }), React.createElement(SectionContent, {
      section,
      answers,
      onChange: handleAnswerChange
    }), currentSection === data.sections.length - 1 ? h(WrongCard, { n: wrongN }) : null), navButtons)), downloadBar, modal));
  };

  /* 다른 학습 도구가 읽는 이름 */
  Object.assign(window, { SectionNav, MCQuestion, TextInputQuestion, ReadingPassage, ProgressSummary, getTotalForSection, SECTION_COLORS });
  window.SODA_UEB_TEXT = () => generateDownloadText(loadName(), loadAnswers(), DATA, loadLog());

  ReactDOM.createRoot(document.getElementById('ueb-root')).render(React.createElement(App));
})();
