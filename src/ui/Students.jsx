import { useState } from 'preact/hooks';
import { Icon, Modal, Segmented } from './common.jsx';
import { StudentFields, PasteFields, usePaste, emptyForm } from './StudentForms.jsx';
import { nextGrade } from '../lib/model.js';

export function Students({ app }) {
  const { students, settings } = app;
  const [query, setQuery] = useState('');
  const [grade, setGrade] = useState('');
  const [gender, setGender] = useState('');
  const [form, setForm] = useState(null);
  const [pasting, setPasting] = useState(false);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const paste = usePaste(app);

  const joined = new Map();
  for (const e of app.exams()) for (const p of e.data.participants) joined.set(p.sid, (joined.get(p.sid) || 0) + 1);

  const rows = students.filter((s) => (!query || `${s.name}${s.school}${s.phone}`.includes(query.trim()))
    && (!grade || s.grade === grade) && (!gender || s.gender === gender));
  const chosen = selected.filter((id) => students.some((s) => s.id === id));
  const allShown = rows.length > 0 && rows.every((s) => chosen.includes(s.id));

  const save = async () => {
    setBusy(true);
    const { id, ...fields } = form;
    fields.name = fields.name.trim();
    const ok = id ? await app.updateStudent(id, fields) : await app.addStudents([fields]);
    setBusy(false);
    if (ok) setForm(null);
  };

  const remove = async () => {
    const ok = await app.ask({
      title: '학생 삭제', confirm: `${chosen.length}명 삭제`, danger: true,
      body: '명부에서 지웁니다. 이미 만든 모의고사의 명단에는 이름이 남습니다.',
    });
    if (ok) { await app.deleteStudents(chosen); setSelected([]); }
  };

  const promote = async () => {
    const targets = students.filter((s) => (chosen.length ? chosen.includes(s.id) : true))
      .filter((s) => nextGrade(s.grade, settings.grades) !== s.grade);
    const ok = targets.length && await app.ask({
      title: '학년 올리기', confirm: `${targets.length}명 올리기`,
      body: `${chosen.length ? '선택한' : '전체'} 학생의 학년을 한 단계씩 올립니다 (예: 고2 → 고3). 지난 모의고사 기록은 바뀌지 않습니다.`,
    });
    if (!ok) return;
    for (const s of targets) await app.updateStudent(s.id, { grade: nextGrade(s.grade, settings.grades) });
    app.toast(`${targets.length}명의 학년을 올렸습니다.`);
  };

  return (
    <div class="page">
      <header class="page-head">
        <h1>학생 명부</h1>
        <button class="btn" onClick={() => setPasting(true)}>여러 명 붙여넣기</button>
        <button class="btn primary" onClick={() => setForm(emptyForm())}><Icon name="plus" />학생 등록</button>
      </header>

      <div class="toolbar filters">
        <span class="search"><Icon name="search" size={16} />
          <input placeholder="이름·학교·연락처" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
        </span>
        <select aria-label="학년" value={grade} onChange={(e) => setGrade(e.currentTarget.value)}>
          <option value="">전체 학년</option>
          {settings.grades.map((g) => <option value={g}>{g}</option>)}
        </select>
        <Segmented label="성별" value={gender} onChange={setGender} options={[['', '전체'], ['남', '남'], ['여', '여']]} />
        <span class="grow" />
        <span class="muted">{rows.length}명</span>
        <button class="btn small" disabled={!students.length} onClick={promote}>학년 올리기</button>
        {chosen.length > 0 && <button class="btn small danger" onClick={remove}>{chosen.length}명 삭제</button>}
      </div>

      {!students.length ? (
        <div class="empty">
          <p><b>등록된 학생이 없습니다.</b></p>
          <p>한 번 등록하면 모의고사마다 골라서 불러올 수 있습니다.</p>
        </div>
      ) : (
        <div class="table-wrap">
          <table class="people">
            <thead>
              <tr>
                <th><input type="checkbox" aria-label="모두 선택" checked={allShown} onChange={() => setSelected(allShown ? [] : rows.map((s) => s.id))} /></th>
                <th>이름</th><th>학년</th><th>성별</th><th>청음</th><th>피아노</th><th>학교</th><th>연락처</th><th>응시</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} class={chosen.includes(s.id) ? 'on' : ''}>
                  <td><input type="checkbox" aria-label={`${s.name} 선택`} checked={chosen.includes(s.id)}
                    onChange={() => setSelected(chosen.includes(s.id) ? chosen.filter((x) => x !== s.id) : [...chosen, s.id])} /></td>
                  <td><button class="name-btn" onClick={() => setForm({ ...s })}>{s.name}</button></td>
                  <td>{s.grade}</td>
                  <td>{s.gender && <span class={`gender g-${s.gender}`}>{s.gender}</span>}</td>
                  <td>{s.listeningGroups.join(', ')}</td>
                  <td>{s.pianoGroups.join(', ')}</td>
                  <td>{s.school}</td>
                  <td>{s.phone}</td>
                  <td>{joined.get(s.id) || 0}회</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <Modal title={form.id ? '학생 정보 수정' : '학생 등록'} onClose={() => setForm(null)} footer={
          <button class="btn primary" disabled={!form.name.trim() || busy} onClick={save}>저장</button>
        }>
          <StudentFields value={form} onChange={setForm} settings={settings} />
          {form.id && <p class="hint">이름·학년·성별·학교를 바꾸면 앞으로 있을 모의고사 명단에도 반영됩니다.</p>}
        </Modal>
      )}
      {pasting && (
        <Modal title="여러 명 붙여넣기" onClose={() => setPasting(false)} wide footer={
          <button class="btn primary" disabled={!paste.rows.some((r) => !r.existing) || busy} onClick={async () => {
            setBusy(true);
            const fresh = paste.rows.filter((r) => !r.existing).map(({ existing, ...s }) => s);
            const made = await app.addStudents(fresh);
            setBusy(false);
            if (made) { app.toast(`${made.length}명을 등록했습니다.`); paste.setText(''); setPasting(false); }
          }}>새 학생 {paste.rows.filter((r) => !r.existing).length}명 등록</button>
        }>
          <PasteFields paste={paste} settings={settings} />
        </Modal>
      )}
    </div>
  );
}
