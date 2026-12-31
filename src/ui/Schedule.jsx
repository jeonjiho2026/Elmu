import { useState } from 'preact/hooks';
import { Icon, CommitInput, dragProps } from './common.jsx';
import {
  uid, listeningMembers, pianoMembers, findConflicts, autoAssignPiano, moveParticipant, parseTime,
  setDefaultRoom, slotPlace,
} from '../lib/model.js';

function TimeInput({ value, onCommit, label }) {
  const bad = value && parseTime(value) == null;
  return <CommitInput class={`time${bad ? ' bad' : ''}`} aria-label={label} placeholder="시간" value={value} onCommit={(v) => onCommit(v.trim())} />;
}

export function Schedule({ app, exam, edit }) {
  const { data } = exam;
  const { settings } = app;
  const [selected, setSelected] = useState(null); // { sid, from }
  const [auto, setAuto] = useState({ perSlot: 4, start: data.piano.find((s) => s.time)?.time || '7:00', interval: 20 });
  const conflicts = findConflicts(data);
  const clash = new Set(conflicts.map((c) => c.sid));
  const people = data.participants;

  const setSession = (kind, id, patch) => edit((d) => ({ ...d, [kind]: d[kind].map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const removeSession = (kind, id) => edit((d) => ({
    ...d,
    [kind]: d[kind].filter((s) => s.id !== id),
    participants: kind === 'piano'
      ? d.participants.map((p) => (p.pianoSlots.includes(id) ? { ...p, pianoSlots: p.pianoSlots.filter((x) => x !== id) } : p))
      : d.participants,
  }));

  const listeningRoom = data.listeningRoom ?? settings.listeningRoom;
  // 기본 방: 이번 회차의 모든 그룹에 적고, 다음에 만드는 모의고사의 기본값으로도 저장
  const applyRoom = (kind, room) => {
    edit((d) => setDefaultRoom(d, kind, room));
    app.saveSettings({ ...settings, [kind === 'listening' ? 'listeningRoom' : 'pianoPlace']: room });
  };

  const usedGroups = new Set(data.listening.map((s) => s.group));
  const missingGroups = [...new Set(people.flatMap((p) => p.listening))].filter((g) => !usedGroups.has(g));
  const addListening = (group) => edit((d) => ({
    ...d,
    listening: [...d.listening, { id: uid(), group, time: '', room: listeningRoom, note: '' }],
  }));
  const spare = settings.listeningGroups.filter((g) => !usedGroups.has(g));

  const addSlot = () => edit((d) => {
    const taken = new Set(d.piano.map((s) => s.name));
    let i = 0;
    while (taken.has(String.fromCharCode(65 + i))) i++;
    return { ...d, piano: [...d.piano, { id: uid(), name: String.fromCharCode(65 + i), time: '', place: d.pianoPlace ?? '' }] };
  });

  // target: "listen:<group>" | "piano:<slotId>" | "piano:" | "before:<kind>:<key>:<sid>"
  const drop = (target, item) => {
    setSelected(null);
    const parts = target.split(':');
    const before = parts[0] === 'before' ? parts[3] : null;
    const kind = before ? parts[1] : parts[0];
    const key = before ? parts[2] : parts[1];
    if (kind !== item.kind) return;
    edit((d) => {
      let next = d;
      next = {
        ...next,
        participants: next.participants.map((p) => {
          if (p.sid !== item.sid) return p;
          // 끌어온 곳 하나만 옮기고, 다른 시간은 그대로 둡니다 (key 가 비면 빼기)
          const field = kind === 'piano' ? 'pianoSlots' : 'listening';
          const rest = p[field].filter((g) => g !== item.from);
          return { ...p, [field]: !key || rest.includes(key) ? rest : [...rest, key] };
        }),
      };
      return before ? moveParticipant(next, item.sid, before) : next;
    });
  };

  const chip = (p, kind, key) => {
    const on = selected?.sid === p.sid && selected.kind === kind && selected.from === key;
    return (
      <button key={p.sid} type="button" class={`tag-chip c-x${on ? ' selected' : ''}${clash.has(p.sid) ? ' clash' : ''}`}
        data-drop={`before:${kind}:${key}:${p.sid}`}
        {...dragProps({ sid: p.sid, kind, from: key }, {
          onDrop: drop,
          onTap: () => setSelected(on ? null : { sid: p.sid, kind, from: key }),
        })}>
        <span class="who">{p.name}</span>
        {kind === 'piano' && p.pianoGroups.length > 0 && <small>{p.pianoGroups.join('·')}</small>}
        {kind === 'piano' && p.pianoSlots.length > 1 && <small>+{p.pianoSlots.length - 1}</small>}
        {kind === 'listen' && p.listening.length > 1 && <small>+{p.listening.length - 1}</small>}
      </button>
    );
  };

  // 선택한 학생을 눌러서 옮기기
  const cardClick = (kind, key) => (e) => {
    if (selected?.kind === kind && selected.from !== key && !e.target.closest('input,select,button')) drop(`${kind}:${key}`, selected);
  };

  const addMember = (kind, key, sid) => edit((d) => ({
    ...d,
    participants: d.participants.map((p) => (p.sid !== sid ? p
      : kind === 'piano' ? { ...p, pianoSlots: [...p.pianoSlots, key] } : { ...p, listening: [...p.listening, key] })),
  }));

  const adder = (kind, key, members) => {
    const inside = new Set(members.map((p) => p.sid));
    const rest = people.filter((p) => !inside.has(p.sid)).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    if (!rest.length) return null;
    return (
      <select class="adder" aria-label="학생 넣기" value="" onChange={(e) => {
        if (e.currentTarget.value) addMember(kind, key, e.currentTarget.value);
        e.currentTarget.value = '';
      }}>
        <option value="">+ 학생 넣기</option>
        {rest.map((p) => <option value={p.sid}>{p.name}</option>)}
      </select>
    );
  };

  const noListening = people.filter((p) => !p.listening.length);
  const noSlot = people.filter((p) => !p.pianoSlots.length);

  return (
    <div class="schedule">
      {conflicts.length > 0 && (
        <div class="alert" role="status">
          <b>시간이 겹치는 학생이 있습니다</b>
          <ul>{conflicts.map((c) => <li>{c.name}: {c.a.label} {c.a.time} 와 {c.b.label} {c.b.time}</li>)}</ul>
        </div>
      )}
      {selected && <p class="hint sticky">옮길 {selected.kind === 'piano' ? '조' : '청음 그룹'}의 빈 곳을 누르세요. 다시 누르면 선택이 풀립니다.</p>}

      <section>
        <header class="section-head">
          <h2>청음</h2>
          <label class="inline">기본 방
            <CommitInput class="room-input wide" aria-label="청음 기본 방" value={listeningRoom}
              onCommit={(v) => applyRoom('listening', v.trim())} />
          </label>
          <span class="muted">적으면 모든 청음 그룹에 들어갑니다</span>
          <span class="grow" />
          <select aria-label="청음 시간 추가" value="" onChange={(e) => {
            let v = e.currentTarget.value;
            e.currentTarget.value = '';
            if (!v) return;
            if (v === '+') {
              v = (window.prompt('새 청음 그룹 이름 (예: 숙대)') || '').trim();
              if (!v || usedGroups.has(v)) return;
              if (!settings.listeningGroups.includes(v)) app.saveSettings({ ...settings, listeningGroups: [...settings.listeningGroups, v] });
            }
            addListening(v);
          }}>
            <option value="">+ 청음 시간 추가</option>
            {spare.map((g) => <option value={g}>{g}</option>)}
            <option value="+">새 그룹 만들기…</option>
          </select>
        </header>
        {missingGroups.length > 0 && (
          <p class="hint warn">시간표에 없는 그룹:
            {missingGroups.map((g) => <button class="btn small" onClick={() => addListening(g)}>{g} 시간 추가</button>)}
          </p>
        )}
        <div class="cards">
          {data.listening.map((s) => {
            const members = listeningMembers(data, s);
            return (
              <article key={s.id} class="card" data-drop={`listen:${s.group}`} onClick={cardClick('listen', s.group)}>
                <header>
                  <h3>{s.group}<small>{members.length}명</small></h3>
                  <TimeInput label={`${s.group} 시간`} value={s.time} onCommit={(v) => setSession('listening', s.id, { time: v })} />
                  <CommitInput class="room-input" aria-label={`${s.group} 방`} placeholder="방" value={s.room}
                    onCommit={(v) => setSession('listening', s.id, { room: v.trim() })} />
                  <button class="icon-btn" aria-label={`${s.group} 시간 삭제`} onClick={() => removeSession('listening', s.id)}><Icon name="trash" size={16} /></button>
                </header>
                <div class="members">{members.map((p) => chip(p, 'listen', s.group))}{adder('listen', s.group, members)}</div>
                <CommitInput class="note" aria-label={`${s.group} 메모`} placeholder="메모 (예: 단성+2성)" value={s.note}
                  onCommit={(v) => setSession('listening', s.id, { note: v })} />
              </article>
            );
          })}
        </div>
        {noListening.length > 0 && <p class="hint">청음 그룹이 없는 학생: {noListening.map((p) => p.name).join(', ')}</p>}
      </section>

      <section>
        <header class="section-head">
          <h2>피아노</h2>
          <label class="inline">기본 방
            <CommitInput class="room-input wide" aria-label="피아노 기본 방" value={data.pianoPlace || ''}
              onCommit={(v) => applyRoom('piano', v.trim())} />
          </label>
          <span class="muted">적으면 모든 조에 들어갑니다</span>
          <span class="grow" />
          <button class="btn" onClick={addSlot}><Icon name="plus" />조 추가</button>
        </header>
        <div class="auto">
          <label class="inline">한 조에<input type="number" min="1" max="30" value={auto.perSlot} onInput={(e) => setAuto({ ...auto, perSlot: e.currentTarget.value })} />명</label>
          <label class="inline">첫 시간<input class="time" value={auto.start} onInput={(e) => setAuto({ ...auto, start: e.currentTarget.value })} /></label>
          <label class="inline">간격<input type="number" min="5" max="120" step="5" value={auto.interval} onInput={(e) => setAuto({ ...auto, interval: e.currentTarget.value })} />분</label>
          <button class="btn primary" disabled={!people.some((p) => p.pianoGroups.length)} onClick={() => edit((d) => autoAssignPiano(d, { ...auto, reset: true }, settings))}>
            대학별 자동 편성
          </button>
          <span class="muted">대학끼리 모으고, 청음과 겹치지 않게 나눕니다. 대학이 여럿인 학생은 조마다 한 번씩 들어갑니다.</span>
        </div>
        <div class="cards">
          {data.piano.map((s) => {
            const members = pianoMembers(data, s);
            return (
              <article key={s.id} class="card piano" data-drop={`piano:${s.id}`} onClick={cardClick('piano', s.id)}>
                <header>
                  <h3><CommitInput class="slot-name" aria-label="조 이름" value={s.name} onCommit={(v) => setSession('piano', s.id, { name: v.trim() || s.name })} />조<small>{members.length}명</small></h3>
                  <TimeInput label={`${s.name}조 시간`} value={s.time} onCommit={(v) => setSession('piano', s.id, { time: v })} />
                  <CommitInput class="room-input" aria-label={`${s.name}조 방`} placeholder="방" value={slotPlace(data, s)}
                    onCommit={(v) => setSession('piano', s.id, { place: v.trim() })} />
                  <button class="icon-btn" aria-label={`${s.name}조 삭제`} onClick={() => removeSession('piano', s.id)}><Icon name="trash" size={16} /></button>
                </header>
                <div class="members">{members.map((p) => chip(p, 'piano', s.id))}{adder('piano', s.id, members)}</div>
              </article>
            );
          })}
        </div>
        <div class="tray" data-drop="piano:" onClick={cardClick('piano', '')}>
          <h3>피아노 조가 없는 학생 {noSlot.length}명</h3>
          <div class="tray-list">{noSlot.map((p) => chip(p, 'piano', ''))}</div>
        </div>
      </section>
    </div>
  );
}
