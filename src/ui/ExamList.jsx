import { useState } from 'preact/hooks';
import { Icon, Modal, Toggle } from './common.jsx';
import {
  parseDate, weekday, todayISO, suggestNextDate, defaultTitle, examStats, copyExamData, newExamData,
} from '../lib/model.js';

export function NewExamModal({ app, sourceId, onClose }) {
  const exams = app.exams();
  const [date, setDate] = useState(() => suggestNextDate(exams));
  const [title, setTitle] = useState(null); // null 이면 날짜에서 자동
  const [source, setSource] = useState(sourceId ?? exams[0]?.id ?? '');
  const [copy, setCopy] = useState({ participants: true, schedule: true, seats: false });
  const [busy, setBusy] = useState(false);
  const autoTitle = date ? defaultTitle(date) : '';
  const sameDay = exams.filter((e) => e.exam_date === date);

  const create = async () => {
    setBusy(true);
    const from = exams.find((e) => e.id === source);
    let data = newExamData(app.settings);
    let skipped = 0;
    if (from) ({ data, skipped } = copyExamData(from.data, app.students, copy, app.settings));
    const made = await app.createExam({ title: (title ?? autoTitle).trim() || autoTitle, exam_date: date, data });
    setBusy(false);
    if (!made) return;
    if (skipped) app.toast(`명부에서 삭제된 학생 ${skipped}명은 빼고 불러왔습니다.`);
    onClose();
    app.go(`/exam/${made.id}/participants`);
  };

  return (
    <Modal title="새 모의고사" onClose={onClose} footer={
      <>
        <button class="btn" onClick={onClose}>취소</button>
        <button class="btn primary" disabled={!date || busy} onClick={create}>만들기</button>
      </>
    }>
      <div class="row2">
        <label class="field">시험 날짜
          <input type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)} />
        </label>
        <label class="field">이름
          <input value={title ?? autoTitle} onInput={(e) => setTitle(e.currentTarget.value)} />
        </label>
      </div>
      {sameDay.length > 0 && <p class="hint warn">같은 날짜에 이미 “{sameDay[0].title}”이(가) 있습니다.</p>}
      <label class="field">지난 모의고사 불러오기
        <select value={source} onChange={(e) => setSource(e.currentTarget.value)}>
          <option value="">불러오지 않고 빈 상태로 시작</option>
          {exams.map((e) => <option value={e.id}>{e.exam_date} {e.title} ({e.data.participants.length}명)</option>)}
        </select>
      </label>
      {source && (
        <div class="stack">
          <Toggle checked={copy.participants} onChange={(v) => setCopy({ ...copy, participants: v })}
            hint="청음·피아노 그룹 지정까지 그대로. 학년·성별은 최신 명부 기준">응시자 명단</Toggle>
          <Toggle checked={copy.schedule} onChange={(v) => setCopy({ ...copy, schedule: v })}
            hint="청음·피아노 시간, 피아노 조, 안내 문구">시간표</Toggle>
          <Toggle checked={copy.seats} onChange={(v) => setCopy({ ...copy, seats: v })}
            hint="끄면 사용할 방 설정만 가져오고 자리는 새로 배치">자리 배치</Toggle>
        </div>
      )}
    </Modal>
  );
}

function ExamRow({ app, exam, onCopy }) {
  const d = parseDate(exam.exam_date);
  const s = examStats(exam.data);
  const remove = async () => {
    const ok = await app.ask({
      title: '모의고사 삭제', confirm: '삭제', danger: true,
      body: `“${exam.title}”의 명단, 좌석, 시간표가 모두 지워집니다. 학생 명부는 그대로 남습니다.`,
    });
    if (ok) app.deleteExam(exam.id);
  };
  return (
    <li class="exam-row">
      <a class="exam-main" href={`#/exam/${exam.id}/participants`}>
        <span class="exam-date">
          <b>{d.getMonth() + 1}/{d.getDate()}</b>
          <small>{d.getFullYear()} ({weekday(exam.exam_date)})</small>
        </span>
        <span class="exam-info">
          <strong>{exam.title}</strong>
          <span class="exam-stats">
            <span>응시 {s.total}명</span>
            <span class={s.total && s.seated === s.total ? 'done' : ''}>자리 {s.seated}/{s.total}</span>
            <span>청음 {s.listening}명</span>
            <span>피아노 {s.piano}명</span>
          </span>
        </span>
      </a>
      <span class="exam-actions">
        <button class="btn small" onClick={() => onCopy(exam.id)}><Icon name="copy" size={15} />이걸로 새로 만들기</button>
        <button class="icon-btn" aria-label={`${exam.title} 삭제`} onClick={remove}><Icon name="trash" /></button>
      </span>
    </li>
  );
}

export function ExamList({ app }) {
  const [modal, setModal] = useState(null);
  const exams = app.exams();
  const today = todayISO();
  const upcoming = exams.filter((e) => e.exam_date >= today).sort((a, b) => a.exam_date.localeCompare(b.exam_date));
  const past = exams.filter((e) => e.exam_date < today);
  const list = (items) => (
    <ul class="exam-list">{items.map((e) => <ExamRow key={e.id} app={app} exam={e} onCopy={(id) => setModal({ source: id })} />)}</ul>
  );

  return (
    <div class="page">
      <header class="page-head">
        <h1>모의고사</h1>
        <button class="btn primary" onClick={() => setModal({})}><Icon name="plus" />새 모의고사</button>
      </header>
      {!exams.length && (
        <div class="empty">
          <p><b>아직 만든 모의고사가 없습니다.</b></p>
          <p>날짜를 정해 만든 뒤 학생을 추가하면 자리와 시간표를 짤 수 있습니다.</p>
          <button class="btn primary" onClick={() => setModal({})}>첫 모의고사 만들기</button>
        </div>
      )}
      {upcoming.length > 0 && <section><h2>예정</h2>{list(upcoming)}</section>}
      {past.length > 0 && <section><h2>지난 모의고사</h2>{list(past)}</section>}
      {modal && <NewExamModal app={app} sourceId={modal.source} onClose={() => setModal(null)} />}
    </div>
  );
}
