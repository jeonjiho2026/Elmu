// 모의고사 데이터 모델과 순수 로직 (화면·DB 와 분리)

export const ROOMS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
export const DESK_COUNT = 8;
export const LISTENING_MINUTES = 40;
export const PIANO_MINUTES = 20;

export const DEFAULT_SETTINGS = {
  placeName: '엘뮤 신관',
  pianoPlace: '지하',
  listeningRoom: 'B',
  listeningGroups: ['초급', '중급', '고급'],
  pianoGroups: ['연대', '이대', '서울대', '한양대', '경희대', '숙대', '중앙대'],
  grades: ['중1', '중2', '중3', '고1', '고2', '고3', 'N수'],
  markLabels: ['초록 체크', '분홍 체크'],
};

const ROOM_CAPS = { A: 1, B: 8, C: 1, D: 1, E: 1, F: 1, G: 2 };

export const defaultRooms = () =>
  Object.fromEntries(ROOMS.map((r) => [r, { use: false, cap: ROOM_CAPS[r], label: '' }]));

export const DEFAULT_SEATING = {
  mode: 'group', // group | mix | random
  key1: 'gender',
  key2: 'grade',
  spread: true,
  samePair: true,
};

export function uid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export const clone = (v) => JSON.parse(JSON.stringify(v));

/* ---------- 예전 형식 맞추기 (피아노가 한 개이던 때의 데이터·백업) ---------- */

const uniqueList = (many, one) => [...new Set((Array.isArray(many) ? many : [one]).filter(Boolean))];

export function normalizeStudent(student) {
  const { pianoGroup, ...rest } = student;
  return { ...rest, listeningGroups: student.listeningGroups || [], pianoGroups: uniqueList(student.pianoGroups, pianoGroup) };
}

export function normalizeData(data) {
  if (!data?.participants) return data;
  return {
    ...data,
    participants: data.participants.map((p) => {
      const { pianoGroup, pianoSlot, ...rest } = p;
      return {
        ...rest,
        listening: p.listening || [],
        pianoGroups: uniqueList(p.pianoGroups, pianoGroup),
        pianoSlots: uniqueList(p.pianoSlots, pianoSlot),
      };
    }),
  };
}

export const normalizeExam = (exam) => exam && { ...exam, data: normalizeData(exam.data) };

/* ---------- 날짜 / 시간 ---------- */

export function parseDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
export function toISO(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}
export const todayISO = () => toISO(new Date());
export function addDays(iso, n) {
  const d = parseDate(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
export const weekday = (iso) => '일월화수목금토'[parseDate(iso).getDay()];
export const shortDate = (iso) => {
  const d = parseDate(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};
export const defaultTitle = (iso) => {
  const d = parseDate(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 모의고사`;
};

// 새 모의고사 기본 날짜: 가장 최근 회차 + 7일 (이미 지났으면 다음 일요일)
export function suggestNextDate(exams, today = todayISO()) {
  const latest = exams.map((e) => e.exam_date).sort().at(-1);
  if (latest) {
    const next = addDays(latest, 7);
    if (next >= today) return next;
  }
  const day = parseDate(today).getDay();
  return addDays(today, (7 - day) % 7);
}

// "7:20" → 분. 학원 시간표는 오후 표기이므로 1~8시는 오후로 봅니다.
export function parseTime(text) {
  const m = String(text || '').trim().match(/^(\d{1,2})(?:\s*[:：시]\s*(\d{1,2})?)?/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  if (h > 23 || min > 59) return null;
  if (h >= 1 && h <= 8) h += 12;
  return h * 60 + min;
}
export function formatTime(minutes) {
  let h = Math.floor(minutes / 60) % 24;
  if (h > 12) h -= 12;
  return `${h}:${String(minutes % 60).padStart(2, '0')}`;
}

/* ---------- 모의고사 생성 ---------- */

export function newExamData(settings = DEFAULT_SETTINGS) {
  return {
    v: 1,
    placeName: settings.placeName,
    listeningRoom: settings.listeningRoom,
    pianoPlace: settings.pianoPlace,
    participants: [],
    listening: settings.listeningGroups.slice(0, 3).map((group) => ({
      id: uid(), group, time: '', room: settings.listeningRoom, note: '',
    })),
    piano: ['A', 'B', 'C', 'D'].map((name) => ({ id: uid(), name, time: '', place: settings.pianoPlace })),
    rooms: defaultRooms(),
    seating: { ...DEFAULT_SEATING },
    notice: '',
  };
}

export function participantFromStudent(student) {
  return {
    sid: student.id,
    name: student.name,
    grade: student.grade || '',
    gender: student.gender || '',
    school: student.school || '',
    listening: [...(student.listeningGroups || [])],
    pianoGroups: [...(student.pianoGroups || [])],
    pianoSlots: [],
    seat: null,
    pinned: false,
    marks: [false, false],
  };
}

export function addParticipants(data, students) {
  const have = new Set(data.participants.map((p) => p.sid));
  const added = students.filter((s) => !have.has(s.id)).map(participantFromStudent);
  return { ...data, participants: [...data.participants, ...added] };
}

export function removeParticipants(data, sids) {
  const drop = new Set(sids);
  return { ...data, participants: data.participants.filter((p) => !drop.has(p.sid)) };
}

export function patchParticipant(data, sid, patch) {
  return {
    ...data,
    participants: data.participants.map((p) => (p.sid === sid ? { ...p, ...patch } : p)),
  };
}

/**
 * 지난 모의고사를 바탕으로 새 데이터를 만듭니다.
 * copy = { participants, schedule, seats }
 * 신상정보(이름·학년·성별·학교)는 최신 학생 명부를 따릅니다.
 */
export function copyExamData(source, students, copy, settings = DEFAULT_SETTINGS) {
  const base = newExamData(settings);
  const src = normalizeData(clone(source));
  const slotIds = new Map();

  if (copy.schedule) {
    // 그때의 기본 방을 쓰던 그룹은 지금 기본 방으로, 따로 적은 방은 그대로
    const oldRoom = src.listeningRoom ?? DEFAULT_SETTINGS.listeningRoom;
    const oldPlace = src.pianoPlace ?? DEFAULT_SETTINGS.pianoPlace;
    base.listening = src.listening.map((s) => ({
      ...s, id: uid(), room: s.room === oldRoom ? settings.listeningRoom : s.room,
    }));
    base.piano = src.piano.map((s) => {
      const id = uid();
      slotIds.set(s.id, id);
      const place = s.place ?? oldPlace;
      return { ...s, id, place: place === oldPlace ? settings.pianoPlace : place };
    });
    base.notice = src.notice || '';
  }
  base.placeName = src.placeName || base.placeName;
  base.rooms = { ...base.rooms, ...src.rooms };
  base.seating = { ...base.seating, ...src.seating };

  let skipped = 0;
  if (copy.participants) {
    const roster = new Map(students.map((s) => [s.id, s]));
    for (const p of src.participants) {
      const s = roster.get(p.sid);
      if (!s) { skipped += 1; continue; }
      base.participants.push({
        ...p,
        name: s.name,
        grade: s.grade || '',
        gender: s.gender || '',
        school: s.school || '',
        pianoSlots: copy.schedule ? p.pianoSlots.map((id) => slotIds.get(id)).filter(Boolean) : [],
        seat: copy.seats ? p.seat : null,
        pinned: copy.seats ? p.pinned : false,
        marks: [false, false],
      });
    }
  }
  return { data: base, skipped };
}

/* ---------- 학생 일괄 입력 ---------- */

const GENDER_WORDS = { 남: '남', 남자: '남', 남학생: '남', 여: '여', 여자: '여', 여학생: '여' };

/**
 * 붙여넣기 텍스트 → 학생 배열.
 * 한 줄에 한 명: "홍길동 고2 남 중급,숙대 연대"  (순서 자유, 탭·쉼표 구분 가능)
 * 이름만 여러 개 나열한 줄("가나다. 라마바, 사아자")도 인식합니다.
 */
export function parseStudentLines(text, settings = DEFAULT_SETTINGS) {
  const out = [];
  const grades = new Set(settings.grades);
  const listening = new Set(settings.listeningGroups);
  const piano = new Set(settings.pianoGroups);
  const isKeyword = (t) =>
    grades.has(t) || GENDER_WORDS[t] || listening.has(t) || piano.has(t) || /(고|중|초)$/.test(t) || /^\d+학년$/.test(t);

  for (const raw of String(text).split(/\r?\n/)) {
    const tokens = raw
      .replace(/^\s*\d+[.)]\s*/, '')
      .split(/[\s,./·、|\t]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (!tokens.length) continue;

    if (tokens.length > 1 && tokens.every((t) => !isKeyword(t) && t.length >= 2)) {
      for (const name of tokens) out.push(blankStudent(name));
      continue;
    }
    const s = blankStudent(tokens[0]);
    for (const t of tokens.slice(1)) {
      if (grades.has(t)) s.grade = t;
      else if (GENDER_WORDS[t]) s.gender = GENDER_WORDS[t];
      else if (listening.has(t)) s.listeningGroups.push(t);
      else if (piano.has(t)) { if (!s.pianoGroups.includes(t)) s.pianoGroups.push(t); }
      else if (/(고|중|초)$/.test(t)) s.school = t;
    }
    out.push(s);
  }
  return out;
}

export function blankStudent(name = '') {
  return { name, grade: '', gender: '', school: '', phone: '', listeningGroups: [], pianoGroups: [], memo: '' };
}

export function nextGrade(grade, grades = DEFAULT_SETTINGS.grades) {
  const i = grades.indexOf(grade);
  if (i < 0 || i === grades.length - 1) return grade;
  return grades[i + 1];
}

/* ---------- 시간표 ---------- */

export const slotPlace = (data, slot) => slot.place ?? data.pianoPlace ?? '';

/** 출력 형식: 과목 (그룹명/시간/장소) */
export const sessionLabel = (subject, name, time, place) =>
  `${subject} (${name}/${time || '      '}/${place || '    '})`;

/** 기본 방을 정하면 그 과목의 모든 그룹에 적어 넣습니다. kind = 'listening' | 'piano' */
export function setDefaultRoom(data, kind, room) {
  return kind === 'listening'
    ? { ...data, listeningRoom: room, listening: data.listening.map((s) => ({ ...s, room })) }
    : { ...data, pianoPlace: room, piano: data.piano.map((s) => ({ ...s, place: room })) };
}

export function listeningMembers(data, session) {
  return data.participants.filter((p) => p.listening.includes(session.group));
}
export function pianoMembers(data, slot) {
  return data.participants.filter((p) => p.pianoSlots.includes(slot.id));
}

// 응시자를 다른 응시자 앞(또는 맨 뒤)으로 옮깁니다 → 명단에 적히는 순서
export function moveParticipant(data, sid, beforeSid = null) {
  if (sid === beforeSid) return data;
  const list = [...data.participants];
  const from = list.findIndex((p) => p.sid === sid);
  if (from < 0) return data;
  const [item] = list.splice(from, 1);
  const to = beforeSid ? list.findIndex((p) => p.sid === beforeSid) : -1;
  if (to < 0) list.push(item);
  else list.splice(to, 0, item);
  return { ...data, participants: list };
}

/** 한 학생의 시험 시간이 겹치는 경우 목록 */
export function findConflicts(data) {
  const out = [];
  for (const p of data.participants) {
    const items = [];
    for (const s of data.listening) {
      const start = parseTime(s.time);
      if (p.listening.includes(s.group) && start != null)
        items.push({ label: `청음 ${s.group}`, time: s.time, start, end: start + LISTENING_MINUTES });
    }
    for (const slot of data.piano) {
      if (!p.pianoSlots.includes(slot.id)) continue;
      const start = parseTime(slot.time);
      if (start != null)
        items.push({ label: `피아노 ${slot.name}`, time: slot.time, start, end: start + PIANO_MINUTES });
    }
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        if (a.start < b.end && b.start < a.end)
          out.push({ sid: p.sid, name: p.name, a, b });
      }
    }
  }
  return out;
}

const slotName = (i) => (i < 26 ? String.fromCharCode(65 + i) : String(i + 1));

/**
 * 피아노 조 자동 편성: 같은 대학 그룹끼리 모으고, 청음·다른 피아노 시간과 겹치지 않는 조를 우선합니다.
 * 대학 그룹이 여러 개인 학생은 그룹 수만큼 서로 다른 조에 들어갑니다.
 * opts = { perSlot, start: "7:00", interval, reset }
 */
export function autoAssignPiano(data, opts, settings = DEFAULT_SETTINGS) {
  const perSlot = Math.max(1, Number(opts.perSlot) || 3);
  const interval = Math.max(5, Number(opts.interval) || 20);
  const next = clone(data);
  const startMin = parseTime(opts.start);

  if (opts.reset) for (const p of next.participants) p.pianoSlots = [];
  if (startMin != null) {
    next.piano.forEach((s, i) => { s.time = formatTime(startMin + i * interval); });
  }

  const order = (g) => {
    const i = settings.pianoGroups.indexOf(g);
    return i < 0 ? settings.pianoGroups.length : i;
  };
  // 배정할 (학생, 대학) 목록
  const todo = next.participants
    .flatMap((p, i) => {
      const done = p.pianoSlots.filter((id) => next.piano.some((s) => s.id === id)).length;
      return p.pianoGroups.slice(done).map((group) => ({ p, i, group, slot: null }));
    })
    .sort((a, b) => order(a.group) - order(b.group) || a.group.localeCompare(b.group, 'ko') || a.i - b.i);
  const why = new Map(); // "조|학생" → 어느 대학 때문에 들어왔는지

  const overlaps = (a, b, lenA, lenB) => a != null && b != null && a < b + lenB && b < a + lenA;
  // p 가 slot 에 들어가면 겹치는가 (except: 곧 빠질 조)
  const busy = (p, slot, except) => {
    const t = parseTime(slot.time);
    return next.listening.some((s) => p.listening.includes(s.group)
        && overlaps(t, parseTime(s.time), PIANO_MINUTES, LISTENING_MINUTES))
      || next.piano.some((s) => s !== slot && s !== except && p.pianoSlots.includes(s.id)
        && overlaps(t, parseTime(s.time), PIANO_MINUTES, PIANO_MINUTES));
  };

  const addSlot = () => {
    const last = next.piano.at(-1);
    const lastMin = last ? parseTime(last.time) : null;
    let time = '';
    if (lastMin != null) time = formatTime(lastMin + interval);
    else if (startMin != null) time = formatTime(startMin + next.piano.length * interval);
    const slot = { id: uid(), name: slotName(next.piano.length), time, place: next.pianoPlace ?? '' };
    next.piano.push(slot);
    return slot;
  };

  for (const unit of todo) {
    const { p, group } = unit;
    const open = next.piano
      .map((slot, index) => ({ slot, index, members: pianoMembers(next, slot) }))
      .filter((x) => x.members.length < perSlot && !p.pianoSlots.includes(x.slot.id));
    const score = (x) => {
      const same = x.members.some((m) => {
        const g = why.get(`${x.slot.id}|${m.sid}`);
        return g ? g === group : m.pianoGroups.includes(group);
      });
      const empty = x.members.length === 0;
      return (busy(p, x.slot) ? 1000 : 0) + (same ? 0 : empty ? 100 : 200) + x.index;
    };
    open.sort((a, b) => score(a) - score(b));
    unit.slot = open[0]?.slot || addSlot();
    p.pianoSlots.push(unit.slot.id);
    why.set(`${unit.slot.id}|${p.sid}`, group);
  }

  // 그래도 겹치면, 겹치지 않는 조의 학생과 맞바꿉니다
  const swap = (p, from, to) => { p.pianoSlots = p.pianoSlots.map((id) => (id === from.id ? to.id : id)); };
  for (const unit of todo) {
    const { p, slot: mine } = unit;
    if (!busy(p, mine)) continue;
    const others = todo
      .filter((v) => v.p !== p && v.slot !== mine
        && !p.pianoSlots.includes(v.slot.id) && !v.p.pianoSlots.includes(mine.id)
        && !busy(p, v.slot, mine) && !busy(v.p, mine, v.slot))
      .sort((a, b) => (b.group === unit.group) - (a.group === unit.group));
    const v = others[0];
    if (!v) continue;
    const theirs = v.slot;
    swap(p, mine, theirs);
    swap(v.p, theirs, mine);
    unit.slot = theirs;
    v.slot = mine;
  }
  return next;
}

/* ---------- 요약 ---------- */

export function examStats(data) {
  const ps = data.participants;
  return {
    total: ps.length,
    seated: ps.filter((p) => p.seat).length,
    listening: ps.filter((p) => p.listening.length).length,
    piano: ps.filter((p) => p.pianoSlots.length).length,
  };
}

export function seatLabel(seat) {
  if (!seat) return '';
  const [area, idx] = seat.split('-');
  if (area.startsWith('d')) return `책상 ${Number(area.slice(1)) + 1}`;
  return `${area}방`;
}

const DOW = (iso) => `${shortDate(iso)} ${weekday(iso)}`;

/** 학생이 찾아가기 쉬운 자리 설명 */
export function seatGuide(seat) {
  if (!seat) return '';
  const [area, idx] = seat.split('-');
  if (!area.startsWith('d')) return `${area}방`;
  const desk = Number(area.slice(1));
  return `가운데 책상 ${desk < 4 ? '윗줄' : '아랫줄'} 왼쪽에서 ${(desk % 4) + 1}번째 (${Number(idx) ? '오른쪽' : '왼쪽'} 자리)`;
}

/** 학생 한 명의 개인 일정표 (카카오톡용) */
export function studentText(exam, sid) {
  const { data } = exam;
  const p = data.participants.find((q) => q.sid === sid);
  if (!p) return '';
  const sessions = [
    ...data.listening.filter((s) => p.listening.includes(s.group))
      .map((s) => ({ time: s.time, label: sessionLabel('청음', s.group, s.time, s.room), note: s.note })),
    ...data.piano.filter((s) => p.pianoSlots.includes(s.id))
      .map((s) => ({ time: s.time, label: sessionLabel('피아노', s.name, s.time, slotPlace(data, s)), note: '' })),
  ];
  const at = (s) => parseTime(s.time) ?? Infinity;
  sessions.sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)));

  const lines = [`[ELMU] ${exam.title} (${DOW(exam.exam_date)})`, `${p.name} 학생 일정`, ''];
  if (p.seat) lines.push(`작곡·화성학 자리 : ${seatGuide(p.seat)}`);
  for (const s of sessions) lines.push(s.note ? `${s.label}  ※ ${s.note}` : s.label);
  if (!p.seat && !sessions.length) lines.push('아직 정해진 일정이 없습니다.');
  if (data.notice) lines.push('', data.notice);
  return lines.join('\n');
}

/** 카카오톡 등에 붙여넣기 위한 텍스트 */
export function examText(exam) {
  const { data } = exam;
  const lines = [`[ELMU] ${exam.title} (${DOW(exam.exam_date)})`, ''];
  for (const s of data.listening) {
    const m = listeningMembers(data, s);
    if (!m.length) continue;
    lines.push(`${sessionLabel('청음', s.group, s.time, s.room)} : ${m.map((p) => p.name).join(', ')}`);
    if (s.note) lines.push(`   ${s.note}`);
  }
  lines.push('');
  for (const s of data.piano) {
    const m = pianoMembers(data, s);
    if (!m.length) continue;
    lines.push(`${sessionLabel('피아노', s.name, s.time, slotPlace(data, s))} : ${m.map((p) => p.name).join(', ')}`);
  }
  const bySeat = new Map();
  for (const p of data.participants) {
    if (!p.seat) continue;
    const key = seatLabel(p.seat);
    if (!bySeat.has(key)) bySeat.set(key, []);
    bySeat.get(key).push(p.name);
  }
  if (bySeat.size) {
    lines.push('', '■ 자리 (작곡·화성학)');
    const keys = [...bySeat.keys()].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));
    for (const k of keys) lines.push(`· ${k}: ${bySeat.get(k).join(', ')}`);
  }
  if (data.notice) lines.push('', data.notice);
  return lines.join('\n');
}
