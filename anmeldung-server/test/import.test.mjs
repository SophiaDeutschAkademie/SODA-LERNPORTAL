// 「엑셀 가져오기」 시험(지어낸 자료만 씁니다). anmeldung.js의 HEADS · kursOne · readForms를 고치면 올리기 전에 실행합니다.
//   node anmeldung-server/test/import.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const HERE = path.dirname(new URL(import.meta.url).pathname), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'anm-imp-'));
const src = path.join(TMP, 'anmeldung.cjs'); fs.copyFileSync(process.argv[2] || path.join(HERE, '..', '..', 'anmeldung.js'), src);
const A = createRequire(import.meta.url)(src);
let pass = 0;
async function t(name, fn) { try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { console.log('FAIL  ' + name + '\n      ' + (e && e.stack || e)); process.exitCode = 1; } }

/* 압축하지 않은 zip과 엑셀 파일 만들기. px: 태그 앞에 붙이는 이름(Forms가 만든 파일은 'x:') */
function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
  for (const [name, text] of files) {
    const n = enc.encode(name), b = enc.encode(text), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt32LE(b.length, 18); h.writeUInt32LE(b.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(b.length, 20); c.writeUInt32LE(b.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, b); dir.push(c, n); at += 30 + n.length + b.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  const u = Buffer.concat([...parts, d, e]); return u.buffer.slice(u.byteOffset, u.byteOffset + u.length);
}
function xlsx(rows, px = '') {
  const ss = [], x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), col = i => String.fromCharCode(65 + i % 26), E = (n, a, b) => b === null ? `<${px}${n}${a} />` : `<${px}${n}${a}>${b}</${px}${n}>`;
  const body = rows.map((r, i) => E('row', ` r="${i + 1}"`, r.map((v, j) => {
    const ref = ` r="${j > 25 ? 'A' : ''}${col(j)}${i + 1}"`; if (v === '' || v === undefined) return E('c', ref, null);
    if (typeof v === 'number') return E('c', ref, E('v', '', v)); ss.push(v); return E('c', ref + ' t="s"', E('v', '', ss.length - 1));
  }).join(''))).join('');
  return zip([['xl/worksheets/sheet1.xml', `<?xml version="1.0"?>${E('worksheet', '', E('sheetData', '', body))}`], ['xl/sharedStrings.xml', `<?xml version="1.0"?>${E('sst', '', ss.map(s => E('si', '', E('t', ' xml:space="preserve"', x(s)))).join(''))}`]]);
}
const day = s => Date.parse(s + 'Z') / 86400000 + 25569, HD = ['Id', '시작 시간', '완료 시간', '전자 메일', '이름'];
const row = (i, at, ...v) => [i, day(at), day(at), 'anonymous', '', ...v];
const read = async (rows, name, old) => A.readNew(await A.sheetRows(xlsx(rows, 'x:')), name || '', old || []);
const kurs = async (heads, vals) => { const x = await read([[...HD, '수강생의 성함', '최종적으로 목표하시는 독일어 레벨', ...heads], row(1, '2025-03-01T03:00:00', '김하나', 'B2', ...vals)]); return x.rows[0].d; };

await t('Forms가 만든 파일(태그 앞에 x:)과 Excel이 다시 저장한 파일을 똑같이 읽음', async () => {
  const R = [[...HD, '수강생 성함', '1월 계속 수강 여부'], row(1, '2026-12-17T15:51:10', '김 & <하나>', '예')];
  const a = await A.sheetRows(xlsx(R, 'x:')), b = await A.sheetRows(xlsx(R)); assert.deepEqual(a, b); assert.equal(a.length, 2); assert.equal(a[1][5], '김 & <하나>');
});
await t('재등록: 달은 제목에서, 「다음 달」이면 답한 다음 달', async () => {
  let x = await read([[...HD, '수강생 성함', '1월 계속 수강 여부', '수강 유형', '수강 방식'], row(1, '2026-12-17T15:51:10', '김하나', '예', 'A2-C1 그룹 주 2회 [80분+50분] (총 8회-38만원)', '온라인, 오프라인 무관;'), row(2, '2026-12-18T10:00:00', '이두리', '아니요', '', '')]);
  assert.equal(x.typ, 'wieder'); assert.equal(x.rows[0].mon, '2027-01'); assert.deepEqual(x.rows[0].d, { weiter: '계속 수강', modus: '무관', kurs: ['정규'] }); assert.equal(x.rows[1].d.weiter, '종료'); assert.equal(x.rows[0].st, 'done');
  x = await read([[...HD, '수강생 성함', '다음 달 계속 수강하시나요?', '희망 수업 방식을 알려주세요.', '계속 수강하시는 분께서는 해당 링크의 시간표에 수강할 수 있는 시간을 모두 표시한 후 학원 카톡으로 보내주세요.'], row(1, '2023-12-15T13:00:00', '김하나', '예', '주 2회', '확인')]);
  assert.equal(x.rows[0].mon, '2024-01'); assert.deepEqual(x.rows[0].d, { weiter: '계속 수강', kurs: ['주 2회'] });
});
await t('예전 과정 이름', async () => {
  const K = '수강 희망하시는 강의', F = '희망하시는 수강 방식', W = '수강 유형';
  for (const [h, v, k, q] of [
    [[K], ['문법 & A1 [그룹] 80분 주 2회 총 8회 40만원;'], ['문법 과정'], 0], [[K], ['초급A2 [그룹] 80분 주 1회 총 4회 25만원;'], ['정규 A2'], 1], [[K], ['B2 [그룹] 80분+50분 주 2회 총 8회 38만원;'], ['정규 B2'], 0],
    [[K], ['SODA - 초급, 중급, 고급 (그룹) 80분, 주 2회, 총 8회 (35만원);'], ['정규'], 0], [[K], ['서울대 수업 [개인] 80분 총 8회 90만원;'], ['서울대 개인'], 1], [[K], ['서울대 수업 (그룹) 80분, 주 2회 총 8회 (35만원);'], ['서울대 그룹'], 0],
    [[K], ['자격증 대비 B2 [그룹] 80분 주 2회 총 8회 48만원;개인 수업 80분 총 4회 50만원;'], ['자격증 B2', '개인 4회'], 0], [[K], ['Abitur 80분, 주 2회 총 8회 (120만원);'], ['아비투어 8회'], 0],
    [[F, K], ['그룹(문법) 80분, 주 2회 총 16회 (70만원, 대학생 35+35 분납 가능);', 'GRAMMATIK'], ['문법 과정'], 0], [[F, K], ['개인 80분, 주 2회, 총 8회 (79만원);', 'SODA B1'], ['개인 8회'], 1], [[F, K], ['  그룹 80분, 주 2회, 총 8회;', ''], ['그룹 주 2회'], 0], [[F, K], ['개인(서울대) 80분, 주 1회 총 4회 (40만원);', '서울대 입학 과정'], ['서울대 개인'], 1],
    [[W], ['그룹 주 1회 (총 4회-25만원) 수강료 인상이 있습니다.;'], ['그룹 주 1회'], 0], [[W], ['그룹 주 2회 [80분+50분] (총 8회-38만원)'], ['정규'], 0], [[W], ['개인 월 1회 (총 1회-13만원) 인상'], ['개인 1회'], 0], [[W], ['개인 월 2회 (26만원) '], ['개인 2회'], 0], [[W], ['A2-B2 그룹 주 2회 [80분+50분] (총 8회-38만원)'], ['정규'], 0],
    [['수강 희망하시는 과정을 알려주세요.'], ['개인 SODA;그룹 SODA;'], ['개인', '그룹'], 1], [['수강 희망하시는 과정을 알려주세요.'], ['FUN 과정;SODA I;TEST B2;'], ['FUN 과정', 'SODA 과정', 'TEST 과정'], 1]
  ]) { const d = await kurs(h, v); assert.deepEqual(d.kurs, k, v.join()); assert.equal((d.q || []).length, q, v.join() + ' → ' + JSON.stringify(d.q)); }
  const d = await kurs(['수강 유형 선택 (복수 선택)'], ['그룹;온라인 선호;']); assert.deepEqual([d.kurs, d.modus], [['그룹'], '온라인']);
  assert.deepEqual((await kurs(['수강 유형을 선택해 주세요.', '선호 수업 방식'], ['개인', '주 2회'])).kurs, ['개인 8회']);
});
await t('레벨: 직접 적은 답은 처음 나오는 레벨로 세고 글을 남김', async () => {
  for (const [v, l, q] of [['B1 - 초급: 기초 대화 수준', 'B1', 0], ['처음', '처음', 0], ['a2까지 들었습니다', 'A2', 1], ['잊어서 거의 처음입니다', '처음', 1], ['Abitur', '모르겠음', 1]]) { const d = await kurs(['수강생의 독일어 실력은 어느 레벨에 해당하나요?'], [v]); assert.equal(d.level, l); assert.equal((d.q || []).length, q); }
});
await t('고르는 답의 예전 이름과 직접 적은 답', async () => {
  const d = await kurs(['독일어를 공부하는 목적', '기존 독일어 학습 방식', '취득 희망하시는 자격증', '수강 방식', '계획하신 하루 평균 독일어 학습 시간', '저희 아카데미를 어떻게 알게 되셨나요?', '독일어를 학습하신 기간'], ['유학;자격증;학업;대학원;', '학원;온라인;독일어권 국가 거주 및 현지 어학원;', ' Telc', '오프라인 + 온라인', '2시간 30분 ~ 3시간', '검색 (네이버, 구글)', '1~3개월']);
  assert.deepEqual(d.zweck, ['유학', '어학 자격증', '학업(국내)', '기타']); assert.equal(d.zweckT, '대학원'); assert.deepEqual(d.weg, ['국내 어학원', '온라인 녹화 강의', '독일어권 거주·현지 어학원']); assert.deepEqual(d.zert, ['telc']);
  assert.deepEqual([d.modus, d.std, d.quelle, d.dauer], ['병행', '2–3시간', '네이버·구글 검색', '1–3개월']); assert.equal((await kurs(['취득 희망하시는 자격증'], ['없음'])).zert, undefined);
});
await t('대답뿐인 글은 빼고, 모르는 질문과 가능 시간에 적은 글은 남김', async () => {
  const d = await kurs(['수강 가능 시간을 모두 표시한 후 가능한 빨리 학원 카톡으로 보내주세요.', '공지 사항', '1월 참여 희망 플랜'], ['넵!', '확인', 'PLAN W [어휘];PLAN G [문법];']); assert.deepEqual(d.q, [['1월 참여 희망 플랜', 'PLAN W [어휘], PLAN G [문법]']]);
  assert.deepEqual((await kurs(['수강 가능 시간을 모두 표시한 후 가능한 빨리 학원 카톡으로 보내주세요.'], ['월, 목 3시'])).q, [['수강 가능 시간에 적은 답', '월, 목 3시']]);
});
await t('시간표 코드는 건의 사항에 적어도 읽음', async () => {
  const c = A.spCode({ name: '김하나', level: 'C1', month: '2027-01', note: '', slots: 'f'.repeat(46).slice(0, 45) + '3', mode: '그룹', place: '무관' });
  const x = await read([[...HD, '수강생 성함', '1월 계속 수강 여부', '변경 사항 및 건의 사항'], row(1, '2026-12-17T15:51:10', '김하나', '예', '코드입니다 ' + c)]); assert.equal(x.rows[0].d.level, 'C1'); assert.equal(x.rows[0].d.slots.length, 46); assert.equal(x.rows[0].d.note, '코드입니다');
});
await t('이미 넣은 응답: 파일의 시각이 9시간 어긋나도 알아보고, 새 응답만 한국 시각으로 넣음', async () => {
  const H = [...HD, '수강생 성함', '1월 계속 수강 여부'], kr = [row(1, '2026-12-17T15:51:10', '김하나', '예'), row(2, '2026-12-18T09:14:20', '이두리', '예')], ut = [row(1, '2026-12-17T06:51:10', '김하나', '예'), row(2, '2026-12-18T00:14:20', '이두리', '예'), row(3, '2026-12-20T13:22:27', '박세찬', '예')];
  const a = await read([H, ...kr]); assert.equal(a.fresh.length, 2);
  const old = a.fresh.map(r => ({ ...r, name: '' })); // 이름을 지운 신청
  assert.equal((await read([H, ...kr], '', old)).fresh.length, 0);
  const b = await read([H, ...ut], '', old); assert.equal(b.fresh.length, 1); assert.equal(b.fresh[0].name, '박세찬'); assert.equal(b.fresh[0].at, Date.parse('2026-12-20T13:22:27Z')); assert.ok(b.fresh[0].ref.endsWith('2026-12-20T22:22:27'));
});
await t('두 사람을 함께 적은 이름', async () => {
  assert.deepEqual(A.nks('김하나, 이두리'), ['김하나', '이두리']); assert.deepEqual(A.nks('김하나 이두리'), ['김하나', '이두리']); assert.deepEqual(A.nks('남궁 민수'), ['남궁민수']); assert.deepEqual(A.nks('Hana Kim'), ['hanakim']); assert.equal(A.heads([{ name: '김하나, 이두리' }, { name: '' }]), 3);
  const w = (id, at, name) => ({ id, typ: 'wieder', at, mon: '2027-01', name, d: {}, anon: 0 }); assert.deepEqual(A.repeats([w('a', 1, '김하나, 이두리'), w('b', 2, '이두리, 김하나')]), { a: 'b' });
});
console.log(pass + '개 통과'); fs.rmSync(TMP, { recursive: true, force: true });
