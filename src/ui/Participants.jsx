import { useState } from 'preact/hooks';
import { Icon, Modal, Segmented, Toggle, GroupChips, PickGroups, copyText, isEnter } from './common.jsx';
import { StudentFields, PasteFields, usePaste, emptyForm } from './StudentForms.jsx';
import { addParticipants, removeParticipants, todayISO, blankStudent, studentText } from '../lib/model.js';

const toggleIn = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function AddModal({ app, data, edit, onClose }) {
  const [tab, setTab] = useState(app.students.length ? 'roster' : 'new');
  const [query, setQuery] = useState('');
  const [grade, setGrade] = useState('');
  const [picked, setPicked] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const paste = usePaste(app);

  const have = new Set(data.participants.map((p) => p.sid));
  const candidates = app.students.filter((s) => !have.has(s.id)
    && (!query || `${s.name}${s.school}`.includes(query.trim()))
    && (!grade || s.grade === grade));
  const add = (students) => edit((d) => addParticipants(d, students));
  const allPicked = candidates.length > 0 && candidates.every((s) => picked.includes(s.id));

  const run = async (fn) => {
    setBusy(true);
    try { await fn(); } finally { setBusy(false); }
  };

  const addPicked = () => { add(app.students.filter((s) => picked.includes(s.id))); onClose(); };
  const addNew = () => run(async () => {
    const [made] = await app.addStudents([{ ...form, name: form.name.trim() }]);
    if (!made) return;
    add([made]);
    app.toast(`${made.name} 학생을 등록했습니다.`);
    setForm(emptyForm());
  });
  const addPasted = () => run(async () => {
    const existing = paste.rows.filter((r) => r.existing).map((r) => r.existing);
    const fresh = paste.rows.filter((r) => !r.existing).map(({ existing: _, ...s }) => s);
    const made = fresh.length ? await app.addStudents(fresh) : [];
    if (made) { add([...existing, ...made]); onClose(); }
  });

  const footer = tab === 'roster'
    ? <button class="btn primary" disabled={!picked.length} onClick={addPicked}>{picked.length}명 추가</button>
    : tab === 'new'
      ? <button class="btn primary" disabled={!form.name.trim() || busy} onClick={addNew}>등록하고 추가</button>
      : <button class="btn primary" disabled={!paste.rows.length || busy} onClick={addPasted}>{paste.rows.length}명 추가</button>;

  return (
    <Modal title="학생 추가" onClose={onClose} footer={footer} wide>
      <Segmented label="추가 방법" value={tab} onChange={setTab}
        options={[['roster', '명부에서 고르기'], ['new', '새 학생'], ['paste', '여러 명 붙여넣기']]} />
      {tab === 'roster' && (
        <div class="stack">
          <div class="toolbar">
            <input class="grow" placeholder="이름·학교 검색" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
            <select value={grade} onChange={(e) => setGrade(e.currentTarget.value)} aria-label="학년">
              <option value="">전체 학년</option>
              {app.settings.grades.map((g) => <option value={g}>{g}</option>)}
            </select>
            <button class="btn small" onClick={() => setPicked(allPicked ? [] : [...new Set([...picked, ...candidates.map((s) => s.id)])])}>
              {allPicked ? '선택 해제' : '모두 선택'}
            </button>
          </div>
          {!candidates.length && <p class="hint">추가할 수 있는 학생이 없습니다. “새 학생” 탭에서 등록하세요.</p>}
          <div class="pick-grid">
            {candidates.map((s) => (
              <label key={s.id} class={`pick${picked.includes(s.id) ? ' on' : ''}`}>
                <input type="checkbox" checked={picked.includes(s.id)} onChange={() => setPicked(toggleIn(picked, s.id))} />
                <span><b>{s.name}</b><small>{[s.grade, s.gender, ...s.pianoGroups, ...s.listeningGroups].filter(Boolean).join(' ')}</small></span>
              </label>
            ))}
          </div>
        </div>
      )}
      {tab === 'new' && <StudentFields value={form} onChange={setForm} settings={app.settings} />}
      {tab === 'paste' && <PasteFields paste={paste} settings={app.settings} />}
    </Modal>
  );
}

function ImportModal({ app, exam, edit, onClose }) {
  const others = app.exams().filter((e) => e.id !== exam.id);
  const [source, setSource] = useState(others[0]?.id || '');
  const from = others.find((e) => e.id === source);
  const have = new Set(exam.data.participants.map((p) => p.sid));
  const roster = new Map(app.students.map((s) => [s.id, s]));
  const incoming = from ? from.data.participants.filter((p) => !have.has(p.sid) && roster.has(p.sid)) : [];

  const run = () => {
    // 지난 회차에서 지정했던 청음·피아노 그룹을 그대로 가져옵니다
    edit((d) => addParticipants(d, incoming.map((p) => ({
      ...roster.get(p.sid), listeningGroups: p.listening, pianoGroups: p.pianoGroups,
    }))));
    app.toast(`${incoming.length}명을 불러왔습니다.`);
    onClose();
  };

  return (
    <Modal title="지난 모의고사에서 불러오기" onClose={onClose} footer={
      <button class="btn primary" disabled={!incoming.length} onClick={run}>{incoming.length}명 불러오기</button>
    }>
      {others.length ? (
        <>
          <label class="field">가져올 모의고사
            <select value={source} onChange={(e) => setSource(e.currentTarget.value)}>
              {others.map((e) => <option value={e.id}>{e.exam_date} {e.title}</option>)}
            </select>
          </label>
          <p class="hint">{incoming.length ? incoming.map((p) => p.name).join(', ') : '새로 가져올 학생이 없습니다.'}</p>
        </>
      ) : <p class="hint">불러올 다른 모의고사가 없습니다.</p>}
    </Modal>
  );
}

function QuickAdd({ app, data, edit }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const name = text.trim();
  const have = new Set(data.participants.map((p) => p.sid));
  const matches = name ? app.students.filter((s) => !have.has(s.id) && s.name.includes(name)).slice(0, 6) : [];
  const exists = app.students.some((s) => s.name === name);

  const pick = (s) => { edit((d) => addParticipants(d, [s])); setText(''); };
  const create = async () => {
    setBusy(true);
    const made = await app.addStudents([blankStudent(name)]);
    setBusy(false);
    if (made) pick(made[0]);
  };
  const enter = () => {
    if (!name || busy) return;
    const exact = matches.find((s) => s.name === name);
    if (exact) pick(exact);
    else if (!exists) create();
    else app.toast(`${name} 학생은 이미 명단에 있습니다.`);
  };

  return (
    <div class="quick">
      <Icon name="plus" />
      <input aria-label="이름으로 빠른 추가" placeholder="이름 입력 후 Enter 로 바로 추가" value={text}
        onInput={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (isEnter(e)) enter(); }} />
      {name && (
        <div class="suggest">
          {matches.map((s) => (
            <button type="button" onClick={() => pick(s)}>
              <b>{s.name}</b> <small>{[s.grade, s.gender, s.school].filter(Boolean).join(' ')}</small>
            </button>
          ))}
          {!exists && <button type="button" onClick={create}>“{name}” 새로 등록하고 추가</button>}
          {exists && !matches.length && <span>이미 명단에 있습니다.</span>}
        </div>
      )}
    </div>
  );
}

export function Participants({ app, exam, edit }) {
  const { data } = exam;
  const { settings } = app;
  const [modal, setModal] = useState('');
  const [editing, setEditing] = useState(null);
  const [selected, setSelected] = useState([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState('added');
  const [sync, setSync] = useState(exam.exam_date >= todayISO());
  const [bulkGroup, setBulkGroup] = useState('');
  const [bulkPiano, setBulkPiano] = useState('');

  let rows = data.participants.filter((p) => (!query || p.name.includes(query.trim()))
    && (!filter || p.listening.includes(filter) || p.pianoGroups.includes(filter) || p.grade === filter || p.gender === filter));
  if (sort === 'name') rows = [...rows].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  if (sort === 'grade') {
    const g = (p) => { const i = settings.grades.indexOf(p.grade); return i < 0 ? 99 : i; };
    rows = [...rows].sort((a, b) => g(a) - g(b) || a.name.localeCompare(b.name, 'ko'));
  }
  const chosen = selected.filter((id) => data.participants.some((p) => p.sid === id));
  const allShown = rows.length > 0 && rows.every((p) => chosen.includes(p.sid));

  // change(participant) → 바꿀 필드
  const update = (sids, change) => {
    const set = new Set(sids);
    const patches = new Map(data.participants.filter((p) => set.has(p.sid)).map((p) => [p.sid, change(p)]));
    edit((d) => ({
      ...d,
      participants: d.participants.map((p) => (patches.has(p.sid) ? { ...p, ...patches.get(p.sid) } : p)),
    }));
    if (!sync) return;
    for (const [sid, patch] of patches) {
      const roster = {};
      if ('grade' in patch) roster.grade = patch.grade;
      if ('gender' in patch) roster.gender = patch.gender;
      if ('listening' in patch) roster.listeningGroups = patch.listening;
      if ('pianoGroups' in patch) roster.pianoGroups = patch.pianoGroups;
      if (Object.keys(roster).length) app.updateStudent(sid, roster, { skipExam: exam.id });
    }
  };

  const remove = (sids) => {
    edit((d) => removeParticipants(d, sids));
    setSelected([]);
    app.toast(`${sids.length}명을 이번 모의고사에서 뺐습니다. 실행 취소로 되돌릴 수 있습니다.`);
  };

  const editingStudent = editing && app.students.find((s) => s.id === editing.id);

  return (
    <div class="panel">
      <div class="toolbar">
        <QuickAdd app={app} data={data} edit={edit} />
        <button class="btn primary" onClick={() => setModal('add')}><Icon name="students" />학생 추가</button>
        <button class="btn" onClick={() => setModal('import')}><Icon name="copy" />지난 모의고사에서 불러오기</button>
      </div>

      {!data.participants.length ? (
        <div class="empty">
          <p><b>응시자가 없습니다.</b></p>
          <p>위 칸에 이름을 입력하거나, 명부·지난 모의고사에서 한 번에 가져오세요.</p>
        </div>
      ) : (
        <>
          <div class="toolbar filters">
            <span class="search"><Icon name="search" size={16} />
              <input placeholder="이름 검색" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
            </span>
            <select aria-label="필터" value={filter} onChange={(e) => setFilter(e.currentTarget.value)}>
              <option value="">전체 보기</option>
              <optgroup label="청음">{settings.listeningGroups.map((g) => <option value={g}>{g}</option>)}</optgroup>
              <optgroup label="피아노">{settings.pianoGroups.map((g) => <option value={g}>{g}</option>)}</optgroup>
              <optgroup label="학년">{settings.grades.map((g) => <option value={g}>{g}</option>)}</optgroup>
              <optgroup label="성별"><option value="남">남</option><option value="여">여</option></optgroup>
            </select>
            <Segmented label="정렬" value={sort} onChange={setSort} options={[['added', '추가순'], ['name', '이름순'], ['grade', '학년순']]} />
            <span class="grow" />
            <Toggle checked={sync} onChange={setSync}>바꾼 내용을 학생 명부에도 저장</Toggle>
          </div>

          {chosen.length > 0 && (
            <div class="bulk">
              <b>{chosen.length}명 선택</b>
              <select aria-label="청음 그룹 일괄" value={bulkGroup} onChange={(e) => setBulkGroup(e.currentTarget.value)}>
                <option value="">청음 그룹 고르기</option>
                {settings.listeningGroups.map((g) => <option value={g}>{g}</option>)}
              </select>
              <button class="btn small" disabled={!bulkGroup}
                onClick={() => update(chosen, (p) => ({ listening: [...new Set([...p.listening, bulkGroup])] }))}>청음 추가</button>
              <button class="btn small" disabled={!bulkGroup}
                onClick={() => update(chosen, (p) => ({ listening: p.listening.filter((g) => g !== bulkGroup) }))}>청음 빼기</button>
              <select aria-label="피아노 그룹 일괄" value={bulkPiano} onChange={(e) => setBulkPiano(e.currentTarget.value)}>
                <option value="">피아노 그룹 고르기</option>
                {settings.pianoGroups.map((g) => <option value={g}>{g}</option>)}
              </select>
              <button class="btn small" disabled={!bulkPiano}
                onClick={() => update(chosen, (p) => ({ pianoGroups: [...new Set([...p.pianoGroups, bulkPiano])] }))}>피아노 추가</button>
              <button class="btn small" disabled={!bulkPiano}
                onClick={() => update(chosen, (p) => ({ pianoGroups: p.pianoGroups.filter((g) => g !== bulkPiano) }))}>피아노 빼기</button>
              <select aria-label="학년 일괄 지정" value="" onChange={(e) => {
                const v = e.currentTarget.value;
                if (v) update(chosen, () => ({ grade: v }));
                e.currentTarget.value = '';
              }}>
                <option value="">학년 지정</option>
                {settings.grades.map((g) => <option value={g}>{g}</option>)}
              </select>
              <button class="btn small danger" onClick={() => remove(chosen)}>이번 시험에서 빼기</button>
            </div>
          )}

          <div class="table-wrap">
            <table class="people">
              <thead>
                <tr>
                  <th><input type="checkbox" aria-label="모두 선택" checked={allShown}
                    onChange={() => setSelected(allShown ? [] : rows.map((p) => p.sid))} /></th>
                  <th>이름</th><th>학년</th><th>성별</th><th>청음 (복수 선택)</th><th>피아노 (복수 선택)</th><th>체크</th><th />
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.sid} class={chosen.includes(p.sid) ? 'on' : ''}>
                    <td><input type="checkbox" aria-label={`${p.name} 선택`} checked={chosen.includes(p.sid)}
                      onChange={() => setSelected(toggleIn(chosen, p.sid))} /></td>
                    <td>
                      <button class="name-btn" title="학생 정보 수정" onClick={() => {
                        const s = app.students.find((x) => x.id === p.sid);
                        if (s) setEditing(s); else app.toast('명부에서 삭제된 학생입니다.');
                      }}>{p.name}</button>
                    </td>
                    <td>
                      <select aria-label={`${p.name} 학년`} value={p.grade} onChange={(e) => update([p.sid], () => ({ grade: e.currentTarget.value }))}>
                        <option value="">-</option>
                        {[...new Set([...settings.grades, p.grade].filter(Boolean))].map((g) => <option value={g}>{g}</option>)}
                      </select>
                    </td>
                    <td>
                      <button class={`gender g-${p.gender || 'none'}`} aria-label={`${p.name} 성별 바꾸기`}
                        onClick={() => update([p.sid], () => ({ gender: p.gender === '남' ? '여' : p.gender === '여' ? '' : '남' }))}>
                        {p.gender || '-'}
                      </button>
                    </td>
                    <td><GroupChips label={`${p.name} 청음`} all={settings.listeningGroups} value={p.listening}
                      onToggle={(g) => update([p.sid], () => ({ listening: toggleIn(p.listening, g) }))} /></td>
                    <td><PickGroups label={`${p.name} 피아노`} all={settings.pianoGroups} value={p.pianoGroups}
                      onChange={(v) => update([p.sid], () => ({ pianoGroups: v }))} /></td>
                    <td class="marks">
                      {[0, 1].map((i) => (
                        <button class={`mark m${i}${p.marks?.[i] ? ' on' : ''}`} aria-pressed={!!p.marks?.[i]}
                          aria-label={`${p.name} ${settings.markLabels[i]}`} title={settings.markLabels[i]}
                          onClick={() => update([p.sid], () => ({ marks: [0, 1].map((j) => (j === i ? !p.marks?.[j] : !!p.marks?.[j])) }))} />
                      ))}
                    </td>
                    <td class="row-actions">
                      <button class="icon-btn" aria-label={`${p.name} 개인 일정 복사`} title="개인 일정 복사" onClick={async () => {
                        await copyText(studentText(exam, p.sid));
                        app.toast(`${p.name} 학생 일정을 복사했습니다.`);
                      }}><Icon name="copy" /></button>
                      <button class="icon-btn" aria-label={`${p.name} 빼기`} onClick={() => remove([p.sid])}><Icon name="close" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {modal === 'add' && <AddModal app={app} data={data} edit={edit} onClose={() => setModal('')} />}
      {modal === 'import' && <ImportModal app={app} exam={exam} edit={edit} onClose={() => setModal('')} />}
      {editing && editingStudent && (
        <Modal title="학생 정보 수정" onClose={() => setEditing(null)} footer={
          <button class="btn primary" disabled={!editing.name.trim()} onClick={async () => {
            const { id, ...patch } = editing;
            const p = data.participants.find((x) => x.sid === id);
            edit((d) => ({
              ...d,
              participants: d.participants.map((q) => (q.sid === id ? {
                ...q, name: patch.name.trim(), grade: patch.grade, gender: patch.gender, school: patch.school,
                // 그룹을 바꾼 경우에만 이번 회차 지정을 갱신
                listening: patch.listeningGroups.join() !== editingStudent.listeningGroups.join() ? patch.listeningGroups : p.listening,
                pianoGroups: patch.pianoGroups.join() !== editingStudent.pianoGroups.join() ? patch.pianoGroups : p.pianoGroups,
              } : q)),
            }));
            await app.updateStudent(id, { ...patch, name: patch.name.trim() }, { skipExam: exam.id });
            setEditing(null);
          }}>저장</button>
        }>
          <StudentFields value={editing} onChange={setEditing} settings={settings} />
        </Modal>
      )}
    </div>
  );
}
