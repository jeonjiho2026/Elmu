import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../src/lib/model.js';
import { autoArrange, moveToSeat, parseSeat, mixedDesks, capacity } from '../src/lib/seating.js';
import { buildSheet, toSVG, SCHEDULE_GAP } from '../src/lib/sheet.js';
import { buildPdf } from '../src/lib/pdf.js';
import { ExamSession } from '../src/lib/sync.js';

const settings = m.DEFAULT_SETTINGS;
const rng = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function students(n, fn = () => ({})) {
  return Array.from({ length: n }, (_, i) => ({
    id: `s${i}`, ...m.blankStudent(`학생${String(i).padStart(2, '0')}`),
    gender: i % 2 ? '여' : '남', grade: ['고1', '고2', '고3'][i % 3], ...fn(i),
  }));
}
const exam = (n, fn) => m.addParticipants(m.newExamData(), students(n, fn));
const seats = (ps) => ps.map((p) => p.seat).filter(Boolean);
const perDesk = (ps) => {
  const c = Array(8).fill(0);
  for (const p of ps) { const s = parseSeat(p.seat); if (s?.type === 'desk') c[s.desk] += 1; }
  return c;
};

test('띄어 앉기: 8명 이하는 책상마다 한 명', () => {
  for (let n = 1; n <= 8; n++) {
    const r = autoArrange(exam(n), settings, rng(n));
    assert.equal(r.unseated, 0);
    assert.equal(Math.max(...perDesk(r.participants)), 1, `n=${n}`);
  }
});

test('띄어 앉기 끄면 책상을 채워 앉는다', () => {
  const data = exam(6);
  data.seating.spread = false;
  data.seating.samePair = false;
  const r = autoArrange(data, settings, rng());
  assert.equal(perDesk(r.participants).filter((c) => c === 2).length, 3);
});

test('모든 인원에서 좌석이 중복되지 않고, 넘치면 unseated 로 알려 준다', () => {
  for (const spread of [true, false]) {
    for (let n = 0; n <= 30; n++) {
      const data = exam(n);
      data.seating.spread = spread;
      data.rooms.B.use = true;
      const r = autoArrange(data, settings, rng(n + 3));
      assert.equal(new Set(seats(r.participants)).size, seats(r.participants).length);
      assert.equal(r.unseated, Math.max(0, n - 24));
    }
  }
});

test('남녀 짝 피하기: 동성 짝이 가능한 인원이면 남녀가 한 책상에 앉지 않는다', () => {
  for (const spread of [true, false]) {
    for (let n = 2; n <= 16; n++) {
      for (const males of [Math.floor(n / 2), 1, 3, n - 1]) {
        if (males < 0 || males > n) continue;
        const data = exam(n, (i) => ({ gender: i < males ? '남' : '여' }));
        data.seating.spread = spread;
        const r = autoArrange(data, settings, rng(n * 31 + males));
        const need = Math.ceil(males / 2) + Math.ceil((n - males) / 2);
        if (need <= 8) assert.equal(mixedDesks(r.participants).length, 0, `spread=${spread} n=${n} m=${males}`);
        assert.equal(r.unseated, 0);
        assert.equal(new Set(seats(r.participants)).size, n);
      }
    }
  }
});

test('모아 앉기: 성별이 앞뒤 구역으로 뭉친다', () => {
  const data = exam(16);
  const r = autoArrange(data, settings, rng());
  const column = (p) => parseSeat(p.seat).desk % 4;
  assert.ok(r.participants.filter((p) => p.gender === '남').every((p) => column(p) < 2));
  assert.ok(r.participants.filter((p) => p.gender === '여').every((p) => column(p) >= 2));
});

test('고정한 학생은 그대로', () => {
  const data = exam(10);
  data.participants[0].seat = 'd7-1';
  data.participants[0].pinned = true;
  for (let i = 1; i < 6; i++) {
    const r = autoArrange(data, settings, rng(i));
    assert.equal(r.participants[0].seat, 'd7-1');
    assert.equal(new Set(seats(r.participants)).size, 10);
  }
});

test('방 인원 제한과 용량', () => {
  const data = exam(20);
  data.rooms.A.use = true;
  data.rooms.E.use = true;
  assert.equal(capacity(data.rooms).total, 18);
  const r = autoArrange(data, settings, rng());
  assert.equal(r.unseated, 2);
  assert.equal(seats(r.participants).filter((s) => s.startsWith('A-')).length, 1);
});

test('자리 옮기기는 맞바꾸기', () => {
  const data = exam(2);
  data.participants[0].seat = 'd0-0';
  data.participants[1].seat = 'B-0';
  const next = moveToSeat(data.participants, 's0', 'B-0');
  assert.deepEqual(next.map((p) => p.seat), ['B-0', 'd0-0']);
});

test('지난 모의고사 불러오기: 그룹 유지, 신상은 최신 명부, 조 id 연결', () => {
  const roster = students(3);
  let src = m.addParticipants(m.newExamData(), roster);
  src.participants[0].listening = ['고급', '숙대'];
  src.participants[0].pianoSlots = [src.piano[1].id, src.piano[2].id];
  src.participants[0].seat = 'd0-0';
  src.participants[0].marks = [true, true];
  src.piano[1].time = '7:20';
  const later = [{ ...roster[0], grade: 'N수' }, roster[1]];

  const { data, skipped } = m.copyExamData(src, later, { participants: true, schedule: true, seats: false });
  assert.equal(skipped, 1);
  assert.equal(data.participants.length, 2);
  const p = data.participants[0];
  assert.deepEqual(p.listening, ['고급', '숙대']);
  assert.equal(p.grade, 'N수');
  assert.equal(p.seat, null);
  assert.deepEqual(p.marks, [false, false]);
  assert.deepEqual(p.pianoSlots, [data.piano[1].id, data.piano[2].id]);
  assert.notEqual(data.piano[1].id, src.piano[1].id);
  assert.equal(data.piano[1].time, '7:20');

  const only = m.copyExamData(src, later, { participants: true, schedule: false, seats: true }).data;
  assert.deepEqual(only.participants[0].pianoSlots, []);
  assert.equal(only.participants[0].seat, 'd0-0');
  assert.equal(only.piano[1].time, '');
});

test('붙여넣기 파싱', () => {
  const s = { ...settings, listeningGroups: ['초급', '중급', '고급', '숙대'] };
  const [a, b, c, d, e] = m.parseStudentLines('1. 홍길동 고2 남 중급,숙대 연대\n김영희\t고3\t여\t서울예고\n가나다. 라마바, 사아자', s);
  assert.deepEqual([a.name, a.grade, a.gender, a.listeningGroups, a.pianoGroups], ['홍길동', '고2', '남', ['중급', '숙대'], ['연대']]);
  assert.deepEqual([b.name, b.grade, b.gender, b.school], ['김영희', '고3', '여', '서울예고']);
  assert.deepEqual([c.name, d.name, e.name], ['가나다', '라마바', '사아자']);
});

test('시간 해석과 겹침', () => {
  assert.equal(m.parseTime('6:50'), 18 * 60 + 50);
  assert.equal(m.parseTime('10:00'), 600);
  assert.equal(m.parseTime('없음'), null);
  assert.equal(m.formatTime(19 * 60 + 20), '7:20');
  const data = exam(1, () => ({ listeningGroups: ['고급'], pianoGroups: ['연대'] }));
  data.listening[2].time = '7:00';
  data.piano[0].time = '7:20';
  data.participants[0].pianoSlots = [data.piano[0].id];
  assert.equal(m.findConflicts(data).length, 1);
  data.piano[0].time = '7:40';
  assert.equal(m.findConflicts(data).length, 0);
});

test('피아노 자동 편성: 대학끼리, 정원, 청음 회피', () => {
  const univs = ['연대', '이대', '경희대'];
  const data = exam(12, (i) => ({ pianoGroups: [univs[i % 3]], listeningGroups: i < 3 ? ['고급'] : [] }));
  data.listening[2].time = '7:00';
  const next = m.autoAssignPiano(data, { perSlot: 4, start: '7:00', interval: 20, reset: true });
  assert.ok(next.participants.every((p) => p.pianoSlots.length === 1));
  for (const s of next.piano) assert.ok(m.pianoMembers(next, s).length <= 4);
  assert.equal(m.findConflicts(next).length, 0);
  assert.equal(next.piano[0].time, '7:00');

  const many = m.autoAssignPiano(exam(20, () => ({ pianoGroups: ['연대'] })), { perSlot: 3, start: '7:00', interval: 20 });
  assert.equal(many.piano.length, 7);
  assert.ok(many.participants.every((p) => p.pianoSlots.length === 1));
});

test('다음 회차 날짜 제안', () => {
  assert.equal(m.suggestNextDate([{ exam_date: '2026-12-06' }], '2026-12-07'), '2026-12-13');
  assert.equal(m.suggestNextDate([], '2026-12-30'), '2027-01-03');
});

test('인쇄물: 이름이 모두 들어가고 많으면 페이지가 늘어난다', () => {
  const data = exam(16, () => ({ listeningGroups: ['중급'], pianoGroups: ['연대'] }));
  data.participants = autoArrange(data, settings, rng()).participants;
  const e = { title: '<테스트> & 시험', exam_date: '2026-12-13', data };
  const pages = buildSheet(e, settings, { roster: true });
  const svg = pages.map(toSVG).join('');
  for (const p of data.participants) assert.ok(svg.includes(p.name));
  assert.ok(svg.includes('&lt;테스트&gt; &amp; 시험'));
  assert.ok(pages.length >= 2);

  const big = exam(150, () => ({ listeningGroups: ['초급', '중급', '고급'] }));
  const many = buildSheet({ title: 't', exam_date: '2026-12-13', data: big }, settings);
  assert.ok(many.length >= 2);
  for (const page of many) for (const i of page) if (i.t === 'text') assert.ok(i.y <= 1414, `y=${i.y}`);
});

test('PDF 구조: xref 위치가 정확하다', () => {
  const out = buildPdf([{ bytes: new Uint8Array([1, 2, 3]), width: 1, height: 1 }, { bytes: new Uint8Array([4]), width: 1, height: 1 }]);
  const text = Buffer.from(out).toString('latin1');
  const xref = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.equal(text.slice(xref, xref + 4), 'xref');
  const entries = [...text.slice(xref).matchAll(/(\d{10}) 00000 n /g)].map((x) => Number(x[1]));
  entries.forEach((at, i) => assert.ok(text.slice(at).startsWith(`${i + 1} 0 obj`)));
});

test('자동 저장: 실행 취소, 버전 증가, 충돌 감지', async () => {
  let version = 1;
  const saved = [];
  const store = {
    async updateExam(_id, snap, v) {
      if (v !== version) { const e = new Error('conflict'); e.name = 'ConflictError'; throw e; }
      saved.push(snap);
      return { version: ++version };
    },
  };
  const s = new ExamSession(store, { id: 'e', title: 'a', exam_date: '2026-12-13', data: { n: 0 }, version: 1 }, { delay: 1 });
  s.edit(() => ({ data: { n: 1 } }));
  s.edit(() => ({ data: { n: 2 } }));
  await s.flush();
  assert.equal(saved.at(-1).data.n, 2);
  s.undo();
  assert.equal(s.exam.data.n, 1);
  await s.flush();
  s.redo();
  await s.flush();
  assert.equal(saved.at(-1).data.n, 2);
  assert.equal(s.status, 'saved');

  version = 99;
  s.edit(() => ({ title: 'b' }));
  await s.flush();
  assert.equal(s.status, 'conflict');
  assert.ok(s.dirty);
});

test('저장 중에 저장 요청이 겹쳐도 충돌로 오인하지 않는다', async () => {
  let version = 1;
  const store = {
    async updateExam(_id, _snap, v) {
      await new Promise((r) => setTimeout(r, 20));
      if (v !== version) { const e = new Error('conflict'); e.name = 'ConflictError'; throw e; }
      return { version: ++version };
    },
  };
  const s = new ExamSession(store, { id: 'e', title: 'a', exam_date: '2026-12-13', data: { n: 0 }, version: 1 }, { delay: 10000 });
  s.edit(() => ({ data: { n: 1 } }));
  const first = s.flush();
  s.edit(() => ({ data: { n: 2 } }));
  await Promise.all([first, s.flush(), s.flush()]);
  assert.equal(s.status, 'saved');
  assert.equal(version, 3);
});

test('섞어 앉기·무작위에서도 남녀 짝 피하기가 동작한다', () => {
  for (const mode of ['mix', 'random']) {
    for (let seed = 1; seed <= 40; seed++) {
      const data = exam(16);
      data.seating.mode = mode;
      const r = autoArrange(data, settings, rng(seed));
      assert.equal(mixedDesks(r.participants).length, 0, `${mode} seed=${seed}`);
      assert.equal(new Set(seats(r.participants)).size, 16);
    }
  }
});

test('출력 형식: 과목 (그룹명/시간/장소), 분홍 장소 제목 없음, 도면과 넓은 간격', () => {
  const data = exam(8, () => ({ listeningGroups: ['초급'] }));
  data.listening[0].time = '5:00';
  data.piano[1].time = '7:00';
  const items = buildSheet({ title: 't', exam_date: '2026-12-13', data }, settings)[0];
  const texts = items.filter((i) => i.t === 'text').map((i) => i.text);
  assert.ok(texts.includes('청음 (초급/5:00/B) :'), texts.join('|'));
  assert.ok(texts.includes('피아노 (B/7:00/지하) :'));
  assert.ok(!texts.includes('B ') && !texts.includes('지하'));
  assert.equal(texts.filter((t) => t === 'B').length, 1); // 도면의 방 이름만
  const planBottom = Math.max(...items.filter((i) => i.t === 'rect').map((i) => i.y + i.h));
  const firstRow = items.find((i) => i.t === 'text' && i.text.startsWith('청음'));
  assert.ok(firstRow.y - planBottom >= SCHEDULE_GAP.max, `gap=${firstRow.y - planBottom}`);
});

test('기본 방은 모든 그룹에 적히고, 불러오기에서는 따로 적은 방만 유지', () => {
  let src = m.newExamData();
  src = m.setDefaultRoom(src, 'listening', 'C');
  src = m.setDefaultRoom(src, 'piano', 'B');
  assert.ok(src.listening.every((s) => s.room === 'C'));
  assert.ok(src.piano.every((s) => s.place === 'B'));
  src.listening[0].room = 'E';
  src.piano[0].place = 'F';
  const now = { ...settings, listeningRoom: 'D', pianoPlace: 'G' };
  const { data } = m.copyExamData(src, [], { schedule: true }, now);
  assert.deepEqual(data.listening.map((s) => s.room), ['E', 'D', 'D']);
  assert.deepEqual(data.piano.map((s) => s.place), ['F', 'G', 'G', 'G']);
  assert.equal(data.listeningRoom, 'D');

  // 예전 버전에서 만든 모의고사(조에 방이 없음)
  const old = m.newExamData();
  delete old.listeningRoom;
  for (const s of old.piano) delete s.place;
  assert.equal(m.slotPlace(old, old.piano[0]), '지하');
  assert.ok(m.copyExamData(old, [], { schedule: true }, now).data.piano.every((s) => s.place === 'G'));
});

test('피아노 여러 그룹: 그룹 수만큼 다른 조, 정원과 겹침 지키기', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const r = rng(seed * 7 + 3);
    const univs = ['연대', '이대', '경희대', '숙대'];
    const data = exam(12, () => {
      const first = Math.floor(r() * 4);
      const n = r() < 0.4 ? 2 : 1;
      return { pianoGroups: univs.slice(first, first + n), listeningGroups: r() < 0.3 ? ['고급'] : [] };
    });
    data.listening[2].time = '7:00';
    const next = m.autoAssignPiano(data, { perSlot: 3, start: '7:00', interval: 20, reset: true });
    for (const p of next.participants) {
      assert.equal(p.pianoSlots.length, p.pianoGroups.length, `seed=${seed}`);
      assert.equal(new Set(p.pianoSlots).size, p.pianoSlots.length);
    }
    for (const slot of next.piano) assert.ok(m.pianoMembers(next, slot).length <= 3, `seed=${seed}`);
    assert.equal(m.findConflicts(next).length, 0, `seed=${seed}`);
  }
  // 다시 누르지 않고 이어서 편성하면 모자란 만큼만 채웁니다
  const one = m.autoAssignPiano(exam(1, () => ({ pianoGroups: ['연대', '이대'] })), { perSlot: 3, start: '7:00', interval: 20 });
  const again = m.autoAssignPiano(one, { perSlot: 3, start: '7:00', interval: 20 });
  assert.deepEqual(again.participants[0].pianoSlots, one.participants[0].pianoSlots);
});

test('예전 데이터(피아노 한 개)를 그대로 읽는다', () => {
  const old = { participants: [{ sid: 'a', name: '가', listening: [], pianoGroup: '연대', pianoSlot: 'x' }, { sid: 'b', name: '나', pianoGroup: '', pianoSlot: null }] };
  const [a, b] = m.normalizeData(old).participants;
  assert.deepEqual([a.pianoGroups, a.pianoSlots], [['연대'], ['x']]);
  assert.deepEqual([b.pianoGroups, b.pianoSlots, b.listening], [[], [], []]);
  assert.ok(!('pianoGroup' in a) && !('pianoSlot' in a));
  assert.deepEqual(m.normalizeData(m.normalizeData(old)), m.normalizeData(old));
  assert.deepEqual(m.normalizeStudent({ name: '가', pianoGroup: '이대' }).pianoGroups, ['이대']);
});

test('학생 개인 일정표: 자리와 시간 순서대로, 다른 학생은 없음', () => {
  const data = exam(2, (i) => ({ listeningGroups: i ? [] : ['고급'], pianoGroups: i ? [] : ['연대', '이대'] }));
  data.listening[2].time = '6:00';
  data.piano[0].time = '7:40';
  data.piano[1].time = '5:00';
  data.participants[0].pianoSlots = [data.piano[0].id, data.piano[1].id];
  data.participants[0].seat = 'd6-1';
  data.notice = '10분 전까지 입실';
  const e = { title: '1월 3일 모의고사', exam_date: '2027-01-03', data };
  assert.equal(m.studentText(e, 's0'), [
    '[ELMU] 1월 3일 모의고사 (1/3 일)',
    '학생00 학생 일정',
    '',
    '작곡·화성학 자리 : 가운데 책상 아랫줄 왼쪽에서 3번째 (오른쪽 자리)',
    '피아노 (B/5:00/지하)',
    '청음 (고급/6:00/B)',
    '피아노 (A/7:40/지하)',
    '',
    '10분 전까지 입실',
  ].join('\n'));
  assert.ok(m.studentText(e, 's1').includes('아직 정해진 일정이 없습니다.'));
  assert.ok(!m.studentText(e, 's0').includes('학생01'));
});

test('아이디 ↔ 로그인 이메일', async () => {
  const a = await import('../src/lib/account.js');
  assert.equal(a.toEmail(' Admin '), 'admin@elmu.invalid');
  assert.equal(a.toEmail('a@b.com'), 'a@b.com');
  assert.equal(a.toId('admin@elmu.invalid'), 'admin');
  assert.equal(a.toId('a@b.com'), 'a@b.com');
  assert.ok(a.validId('teacher.01') && !a.validId('ab') && !a.validId('선생님') && !a.validId('a@b.com'));
});
