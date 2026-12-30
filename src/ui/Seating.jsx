import { useState } from 'preact/hooks';
import { Icon, Segmented, Toggle, CommitInput, dragProps } from './common.jsx';
import { PLAN, ROOM_RECTS, WALLS, deskRect } from '../lib/plan.js';
import { ROOMS, DESK_COUNT } from '../lib/model.js';
import { autoArrange, capacity, moveToSeat, nextRoomSeat, mixedDesks, deskSeat } from '../lib/seating.js';

const KEYS = [['gender', '성별'], ['grade', '학년'], ['listening', '청음 그룹'], ['piano', '피아노 그룹'], ['school', '학교'], ['none', '없음']];

const box = (r) => ({
  left: `${(r.x / PLAN.w) * 100}%`, top: `${(r.y / PLAN.h) * 100}%`,
  width: `${(r.w / PLAN.w) * 100}%`, height: `${(r.h / PLAN.h) * 100}%`,
});

function colorClass(p, by, settings) {
  if (by === 'gender') return `c-${p.gender === '남' ? 'm' : p.gender === '여' ? 'f' : 'x'}`;
  if (by === 'grade') { const i = settings.grades.indexOf(p.grade); return i < 0 ? 'c-x' : `c-${i % 7}`; }
  if (by === 'listening') {
    const i = Math.max(-1, ...p.listening.map((g) => settings.listeningGroups.indexOf(g)));
    return i < 0 ? 'c-x' : `c-${i % 7}`;
  }
  return 'c-x';
}

export function Seating({ app, exam, edit }) {
  const { data } = exam;
  const { settings } = app;
  const [selected, setSelected] = useState(null);
  const [colorBy, setColorBy] = useState('gender');
  const people = data.participants;
  const opts = data.seating;
  const cap = capacity(data.rooms);
  const unseated = people.filter((p) => !p.seat);
  const current = people.find((p) => p.sid === selected);
  const mixed = mixedDesks(people);

  const setPeople = (fn) => edit((d) => ({ ...d, participants: fn(d.participants) }));
  const setSeating = (patch) => edit((d) => ({ ...d, seating: { ...d.seating, ...patch } }));
  const setRoom = (r, patch) => edit((d) => ({ ...d, rooms: { ...d.rooms, [r]: { ...d.rooms[r], ...patch } } }));

  const arrange = () => {
    const result = autoArrange(data, settings);
    edit((d) => ({ ...d, participants: result.participants }));
    setSelected(null);
    if (result.unseated) app.toast(`자리가 ${result.unseated}석 모자랍니다. 오른쪽에서 사용할 방을 켜세요.`);
    else if (opts.samePair && result.mixed) app.toast(`남녀가 함께 앉은 책상이 ${result.mixed}곳 남았습니다. 방을 더 켜면 떨어뜨릴 수 있습니다.`);
  };

  // target: "seat:d0-1" | "room:B" | "tray"
  const drop = (target, sid) => {
    setSelected(null);
    const [kind, id] = target.split(':');
    setPeople((list) => {
      if (kind === 'tray') return moveToSeat(list, sid, null);
      if (kind === 'room') {
        if (list.find((p) => p.sid === sid)?.seat?.startsWith(`${id}-`)) return list;
        return moveToSeat(list, sid, nextRoomSeat(list, id));
      }
      return moveToSeat(list, sid, id);
    });
  };

  const tapChip = (p) => {
    if (!selected) setSelected(p.sid);
    else if (selected === p.sid) setSelected(null);
    else if (p.seat) drop(`seat:${p.seat}`, selected);
    else setSelected(p.sid);
  };

  const chip = (p) => (
    <button key={p.sid} type="button"
      class={`tag-chip ${colorClass(p, colorBy, settings)}${selected === p.sid ? ' selected' : ''}`}
      title={`${p.name} ${p.grade} ${p.gender}${p.pinned ? ' (고정)' : ''}`}
      {...dragProps(p.sid, { onDrop: drop, onTap: () => tapChip(p) })}>
      <span class="dots">{[0, 1].map((i) => p.marks?.[i] && <i class={`m${i}`} />)}</span>
      <span class="who">{p.name}</span>
      <small>{p.grade}</small>
      {p.pinned && <Icon name="pin" size={11} />}
    </button>
  );

  const patchCurrent = (patch) => setPeople((list) => list.map((p) => (p.sid === selected ? { ...p, ...patch } : p)));

  return (
    <div class="seating">
      <div class="seating-main">
        <div class="toolbar">
          <span class="muted">이름을 끌어서 옮기거나, 누른 뒤 옮길 자리를 누르세요.</span>
          <span class="grow" />
          <span class="muted">색 구분</span>
          <Segmented label="색 구분" value={colorBy} onChange={setColorBy}
            options={[['gender', '성별'], ['grade', '학년'], ['listening', '청음']]} />
        </div>

        <div class={`selection${current ? ' on' : ''}`} aria-live="polite">
          {current ? (
            <>
              <b>{current.name}</b>
              <button class="btn small" disabled={!current.seat} onClick={() => patchCurrent({ pinned: !current.pinned })}>
                <Icon name="pin" size={14} />{current.pinned ? '고정 풀기' : '이 자리에 고정'}
              </button>
              <button class="btn small" disabled={!current.seat} onClick={() => drop('tray', current.sid)}>자리에서 빼기</button>
              {[0, 1].map((i) => (
                <button class={`btn small markbtn m${i}${current.marks?.[i] ? ' on' : ''}`} aria-pressed={!!current.marks?.[i]}
                  onClick={() => patchCurrent({ marks: [0, 1].map((j) => (j === i ? !current.marks?.[j] : !!current.marks?.[j])) })}>
                  <i />{settings.markLabels[i]}
                </button>
              ))}
              <button class="btn small" onClick={() => setSelected(null)}>선택 해제</button>
            </>
          ) : (
            <span class="muted">학생을 선택하면 고정·체크 버튼이 여기에 나타납니다.</span>
          )}
        </div>

        <div class="plan-scroll">
          <div class="plan">
            {WALLS.map((w) => <div class="wall" style={box({ x: w.x1, y: w.y1, w: 0, h: w.y2 - w.y1 })} />)}
            {ROOMS.map((r) => {
              const room = data.rooms[r];
              const inside = people.filter((p) => p.seat?.startsWith(`${r}-`))
                .sort((a, b) => Number(a.seat.split('-')[1]) - Number(b.seat.split('-')[1]));
              return (
                <div class={`room${room.use ? ' use' : ''}`} style={box(ROOM_RECTS[r])} data-drop={`room:${r}`}
                  onClick={() => { if (selected) drop(`room:${r}`, selected); }}>
                  <span class="room-name">{r}
                    {room.label && <em>{room.label}</em>}
                    {room.use && <small class={inside.length > room.cap ? 'over' : ''}>{inside.length}/{room.cap}</small>}
                  </span>
                  <div class={`room-people${inside.length > 4 && ['G', 'C', 'D', 'E'].includes(r) ? ' two' : ''}`}>{inside.map(chip)}</div>
                </div>
              );
            })}
            {Array.from({ length: DESK_COUNT }, (_, d) => (
              <div class={`desk${mixed.includes(d) && opts.samePair ? ' mixed' : ''}`} style={box(deskRect(d))} aria-label={`책상 ${d + 1}`}>
                {[0, 1].map((s) => {
                  const id = deskSeat(d, s);
                  const p = people.find((q) => q.seat === id);
                  return (
                    <div class="seat" data-drop={`seat:${id}`}>
                      {p ? chip(p) : (
                        <button type="button" class="empty-seat" aria-label={`책상 ${d + 1} ${s ? '오른쪽' : '왼쪽'} 빈자리`}
                          onClick={() => { if (selected) drop(`seat:${id}`, selected); }} />
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div class="tray" data-drop="tray" onClick={() => { if (current?.seat) drop('tray', selected); }}>
          <h3>자리 없는 학생 {unseated.length}명</h3>
          <div class="tray-list">
            {unseated.map(chip)}
            {!unseated.length && <span class="muted">{people.length ? '모두 자리에 앉았습니다.' : '먼저 응시자를 추가하세요.'}</span>}
          </div>
        </div>
      </div>

      <aside class="seating-side">
        <button class="btn primary big" disabled={!people.length} onClick={arrange}><Icon name="shuffle" />자동 배치</button>
        <p class="hint">누를 때마다 같은 조건 안에서 새로 섞습니다. 고정한 학생은 움직이지 않습니다.</p>

        <div class="side-block">
          <h3>앉히는 방식</h3>
          <Segmented label="방식" value={opts.mode} onChange={(v) => setSeating({ mode: v })}
            options={[['group', '모아 앉기'], ['mix', '섞어 앉기'], ['random', '무작위']]} />
          {opts.mode !== 'random' && (
            <div class="row2">
              <label class="field">1순위 기준
                <select value={opts.key1} onChange={(e) => setSeating({ key1: e.currentTarget.value })}>
                  {KEYS.map(([v, t]) => <option value={v}>{t}</option>)}
                </select>
              </label>
              <label class="field">2순위 기준
                <select value={opts.key2} onChange={(e) => setSeating({ key2: e.currentTarget.value })}>
                  {KEYS.map(([v, t]) => <option value={v}>{t}</option>)}
                </select>
              </label>
            </div>
          )}
          <Toggle checked={opts.spread} onChange={(v) => setSeating({ spread: v })}
            hint="빈자리가 있으면 책상에 한 명씩 먼저 앉힙니다">띄어 앉기</Toggle>
          <Toggle checked={opts.samePair} onChange={(v) => setSeating({ samePair: v })}
            hint="한 책상에 두 명이 앉을 때 같은 성별끼리">남녀 짝 피하기</Toggle>
        </div>

        <div class="side-block">
          <h3>자동 배치에 쓸 방</h3>
          <p class={`capacity${people.length > cap.total ? ' over' : ''}`}>
            책상 {cap.desk}석 + 방 {cap.room}석 = {cap.total}석, 응시 {people.length}명
          </p>
          <ul class="rooms-list">
            {ROOMS.map((r) => (
              <li key={r}>
                <Toggle checked={data.rooms[r].use} onChange={(v) => setRoom(r, { use: v })}>{r}방</Toggle>
                <input type="number" min="1" max="30" aria-label={`${r}방 인원`} value={data.rooms[r].cap}
                  onChange={(e) => setRoom(r, { cap: Math.min(30, Math.max(1, Number(e.currentTarget.value) || 1)) })} />
                <CommitInput aria-label={`${r}방 표시 문구`} placeholder="표시 (예: 레슨)" value={data.rooms[r].label}
                  onCommit={(v) => setRoom(r, { label: v })} />
              </li>
            ))}
          </ul>
        </div>

        <button class="btn" onClick={() => setPeople((list) => list.map((p) => (p.pinned ? p : { ...p, seat: null })))}>
          고정 안 한 자리 모두 비우기
        </button>
      </aside>
    </div>
  );
}
