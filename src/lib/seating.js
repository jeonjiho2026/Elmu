// 좌석 자동 배치
// 책상 번호: 0 1 2 3 (윗줄) / 4 5 6 7 (아랫줄), 좌석 id 는 "d{책상}-{0|1}", 방은 "{방}-{번호}"

import { DESK_COUNT, ROOMS } from './model.js';

// 떨어져 앉을 때 채우는 순서(체커보드)
export const DESK_SPREAD_ORDER = [0, 2, 5, 7, 4, 6, 1, 3];
// 모아 앉기에서 같은 그룹이 뭉치도록 세로로 지그재그
export const DESK_SPATIAL_ORDER = [0, 4, 5, 1, 2, 6, 7, 3];
export const ROOM_PRIORITY = ['B', 'A', 'E', 'D', 'C', 'F', 'G'];

export const deskSeat = (d, side) => `d${d}-${side}`;

export function parseSeat(seat) {
  if (!seat) return null;
  const [area, idx] = seat.split('-');
  if (area[0] === 'd') return { type: 'desk', desk: Number(area.slice(1)), side: Number(idx) };
  return { type: 'room', room: area, index: Number(idx) };
}

export function capacity(rooms) {
  const roomCap = ROOMS.reduce((n, r) => n + (rooms[r]?.use ? rooms[r].cap : 0), 0);
  return { desk: DESK_COUNT * 2, room: roomCap, total: DESK_COUNT * 2 + roomCap };
}

function seatRank(seat) {
  const s = parseSeat(seat);
  if (s.type === 'desk') return DESK_SPATIAL_ORDER.indexOf(s.desk) * 2 + s.side;
  return 100 + ROOM_PRIORITY.indexOf(s.room) * 100 + s.index;
}

export function seatOrder(rooms, spread, taken = new Set()) {
  const enabled = ROOM_PRIORITY.filter((r) => rooms[r]?.use);
  const free = (id) => !taken.has(id);
  const roomFree = (r) => {
    const used = [...taken].filter((id) => id.startsWith(`${r}-`)).length;
    const list = [];
    for (let i = 0; list.length < rooms[r].cap - used; i++) if (free(`${r}-${i}`)) list.push(`${r}-${i}`);
    return list;
  };

  if (!spread) {
    return [
      ...DESK_SPATIAL_ORDER.flatMap((d) => [deskSeat(d, 0), deskSeat(d, 1)]).filter(free),
      ...enabled.flatMap(roomFree),
    ];
  }
  const first = [];
  const second = [];
  for (const d of DESK_SPREAD_ORDER) {
    const open = [0, 1].map((s) => deskSeat(d, s)).filter(free);
    if (open.length === 2) { first.push(open[0]); second.push(open[1]); }
    else second.push(...open);
  }
  // 방은 한 명씩 돌아가며 채웁니다
  const lists = enabled.map(roomFree);
  const roomSeats = [];
  for (let i = 0; lists.some((l) => i < l.length); i++)
    for (const l of lists) if (i < l.length) roomSeats.push(l[i]);
  return [...first, ...roomSeats, ...second];
}

function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function keyRank(p, key, settings) {
  const pos = (list, v) => {
    if (!v) return 999;
    const i = list.indexOf(v);
    return i < 0 ? 900 : i;
  };
  switch (key) {
    case 'gender': return [pos(['남', '여'], p.gender), p.gender || ''];
    case 'grade': return [pos(settings.grades, p.grade), p.grade || ''];
    case 'listening': {
      const ranks = p.listening.map((g) => pos(settings.listeningGroups, g));
      return [ranks.length ? Math.max(...ranks) : 999, [...p.listening].sort().join()];
    }
    case 'piano': {
      const ranks = p.pianoGroups.map((g) => pos(settings.pianoGroups, g));
      return [ranks.length ? Math.min(...ranks) : 999, [...p.pianoGroups].sort().join()];
    }
    case 'school': return [p.school ? 0 : 999, p.school || ''];
    default: return [0, ''];
  }
}

const cmp = (a, b) => a[0] - b[0] || a[1].localeCompare(b[1], 'ko');

export function orderStudents(list, opts, settings, rng = Math.random) {
  const shuffled = shuffle(list, rng);
  if (opts.mode === 'random') return shuffled;
  const keys = [opts.key1, opts.key2].filter((k) => k && k !== 'none');
  const sorted = [...shuffled].sort((a, b) => {
    for (const k of keys) {
      const d = cmp(keyRank(a, k, settings), keyRank(b, k, settings));
      if (d) return d;
    }
    return 0;
  });
  if (opts.mode !== 'mix' || !keys.length) return sorted;

  // 번갈아 앉기: 1순위 기준이 같은 학생이 연달아 오지 않게 섞습니다
  const groups = new Map();
  for (const p of sorted) {
    const k = keyRank(p, keys[0], settings).join('|');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  const out = [];
  let last = null;
  while (out.length < sorted.length) {
    const candidates = [...groups.entries()].filter(([, l]) => l.length);
    candidates.sort((a, b) => (a[0] === last) - (b[0] === last) || b[1].length - a[1].length);
    const [k, l] = candidates[0];
    out.push(l.shift());
    last = k;
  }
  return out;
}

/** 남녀가 한 책상에 앉은 책상 번호 */
export function mixedDesks(participants) {
  const desks = new Map();
  for (const p of participants) {
    const s = parseSeat(p.seat);
    if (s?.type !== 'desk' || !p.gender) continue;
    if (!desks.has(s.desk)) desks.set(s.desk, new Set());
    desks.get(s.desk).add(p.gender);
  }
  return [...desks].filter(([, g]) => g.size > 1).map(([d]) => d);
}

// 남녀 짝이 생기면 자리를 맞바꾸거나 빈자리로 옮깁니다
function separatePairs(list, rooms) {
  const at = (seat) => list.find((p) => p.seat === seat);
  const mate = (p) => {
    const s = parseSeat(p.seat);
    return at(deskSeat(s.desk, 1 - s.side));
  };
  for (let guard = 0; guard < 20; guard++) {
    const mixed = mixedDesks(list);
    if (!mixed.length) return;
    const pairOf = (d) => [at(deskSeat(d, 0)), at(deskSeat(d, 1))];

    if (mixed.length >= 2) {
      const [a, b] = [pairOf(mixed[0]), pairOf(mixed[1])];
      const x = a.find((p) => !p.pinned);
      const y = x && b.find((p) => !p.pinned && p.gender !== x.gender);
      // x 와 y 를 바꾸면 두 책상 모두 동성 짝이 됩니다
      if (x && y && mate(x).gender === y.gender) {
        [x.seat, y.seat] = [y.seat, x.seat];
        continue;
      }
    }

    let moved = false;
    for (const d of mixed) {
      for (const p of pairOf(d).filter((q) => !q.pinned)) {
        // 1) 같은 성별이 혼자 앉은 책상  2) 빈 책상  3) 사용 중인 방의 빈자리
        const solo = list.find((q) => {
          const s = parseSeat(q.seat);
          return s?.type === 'desk' && s.desk !== d && q.gender === p.gender && !mate(q);
        });
        let target = null;
        if (solo) {
          const s = parseSeat(solo.seat);
          target = deskSeat(s.desk, 1 - s.side);
        } else {
          const empty = DESK_SPATIAL_ORDER.find((i) => !at(deskSeat(i, 0)) && !at(deskSeat(i, 1)));
          if (empty != null) target = deskSeat(empty, 0);
          else target = seatOrder(rooms, false, new Set(list.map((q) => q.seat).filter(Boolean)))
            .find((id) => parseSeat(id).type === 'room') || null;
        }
        if (target) { p.seat = target; moved = true; break; }
      }
      if (moved) break;
    }
    if (!moved) return;
  }
}

/**
 * @returns {{ participants, unseated: number, mixed: number }}
 * pinned(고정) 학생은 그대로 두고 나머지를 다시 배치합니다.
 */
export function autoArrange(data, settings, rng = Math.random) {
  const opts = data.seating;
  const list = data.participants.map((p) => ({ ...p, seat: p.pinned && p.seat ? p.seat : null }));
  const taken = new Set(list.map((p) => p.seat).filter(Boolean));
  const todo = list.filter((p) => !p.seat);
  const order = seatOrder(data.rooms, opts.spread, taken);
  const chosen = order.slice(0, todo.length).sort((a, b) => seatRank(a) - seatRank(b));

  orderStudents(todo, opts, settings, rng).forEach((p, i) => {
    if (i < chosen.length) p.seat = chosen[i];
  });
  if (opts.samePair) separatePairs(list, data.rooms);

  return {
    participants: list,
    unseated: list.filter((p) => !p.seat).length,
    mixed: mixedDesks(list).length,
  };
}

/** 드래그/탭 이동: 학생을 좌석으로. 이미 누가 있으면 서로 자리를 바꿉니다. */
export function moveToSeat(participants, sid, target) {
  const mover = participants.find((p) => p.sid === sid);
  if (!mover) return participants;
  if (!target) return participants.map((p) => (p.sid === sid ? { ...p, seat: null, pinned: false } : p));
  const occupant = participants.find((p) => p.seat === target && p.sid !== sid);
  return participants.map((p) => {
    if (p.sid === sid) return { ...p, seat: target };
    if (occupant && p.sid === occupant.sid) return { ...p, seat: mover.seat, pinned: mover.seat ? p.pinned : false };
    return p;
  });
}

/** 방의 첫 빈 번호 */
export function nextRoomSeat(participants, room) {
  const used = new Set(participants.map((p) => p.seat));
  let i = 0;
  while (used.has(`${room}-${i}`)) i++;
  return `${room}-${i}`;
}
