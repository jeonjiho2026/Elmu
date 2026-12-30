import { useEffect, useState } from 'preact/hooks';
import { Icon, CommitInput } from './common.jsx';
import { NewExamModal } from './ExamList.jsx';
import { Participants } from './Participants.jsx';
import { Seating } from './Seating.jsx';
import { Schedule } from './Schedule.jsx';
import { Output } from './Output.jsx';
import { examStats, weekday } from '../lib/model.js';

const TABS = [
  ['participants', '응시자', 'students'],
  ['seats', '자리 배치', 'seats'],
  ['schedule', '청음·피아노', 'clock'],
  ['output', '출력', 'print'],
];
const STATUS = { saved: '저장됨', pending: '저장 대기', saving: '저장 중…', error: '저장 실패', conflict: '저장 충돌' };

export function Workspace({ app, id, tab }) {
  const session = app.session(id);
  const [copying, setCopying] = useState(false);

  useEffect(() => {
    const key = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.target.closest?.('input,textarea')) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); session?.undo(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); session?.redo(); }
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); session?.flush(); };
  }, [session]);

  if (!session) {
    return (
      <div class="page"><div class="empty">
        <p><b>모의고사를 찾을 수 없습니다.</b></p>
        <a class="btn" href="#/exams">목록으로</a>
      </div></div>
    );
  }

  const exam = session.exam;
  const edit = (fn, options) => session.edit((s) => ({ data: fn(s.data) }), options);
  const active = TABS.some(([t]) => t === tab) ? tab : 'participants';
  const stats = examStats(exam.data);
  const View = { participants: Participants, seats: Seating, schedule: Schedule, output: Output }[active];

  return (
    <div class="page wide">
      <header class="exam-head">
        <a class="icon-btn" href="#/exams" aria-label="모의고사 목록"><Icon name="back" /></a>
        <CommitInput class="title-input" aria-label="모의고사 이름" value={exam.title}
          onCommit={(v) => session.edit(() => ({ title: v.trim() || exam.title }))} />
        <span class="date-wrap">
          <input type="date" aria-label="시험 날짜" value={exam.exam_date}
            onChange={(e) => { const v = e.currentTarget.value; if (v) session.edit(() => ({ exam_date: v })); }} />
          <span class="muted">({weekday(exam.exam_date)})</span>
        </span>
        <span class="grow" />
        <span class={`save ${session.status}`} role="status">{STATUS[session.status]}</span>
        <button class="icon-btn" aria-label="실행 취소 (Ctrl+Z)" title="실행 취소 (Ctrl+Z)" disabled={!session.past.length} onClick={() => session.undo()}><Icon name="undo" /></button>
        <button class="icon-btn" aria-label="다시 실행" title="다시 실행 (Ctrl+Y)" disabled={!session.future.length} onClick={() => session.redo()}><Icon name="redo" /></button>
        <button class="btn small" onClick={() => setCopying(true)}><Icon name="copy" size={15} />다음 회차 만들기</button>
      </header>

      {session.status === 'conflict' && (
        <div class="alert" role="alert">
          <b>다른 기기에서 이 모의고사를 먼저 저장했습니다.</b>
          <div class="toolbar">
            <button class="btn" onClick={() => app.reloadExam(id)}>저장된 내용 불러오기 (내 변경 버림)</button>
            <button class="btn danger" onClick={() => session.overwrite().catch((e) => app.toast(e.message))}>내 화면 내용으로 덮어쓰기</button>
          </div>
        </div>
      )}
      {session.status === 'error' && (
        <div class="alert" role="alert">
          <b>저장하지 못했습니다.</b> {session.error}
          <button class="btn small" onClick={() => session.flush()}>다시 저장</button>
        </div>
      )}

      <nav class="tabs" aria-label="준비 단계">
        {TABS.map(([t, label, icon]) => (
          <a href={`#/exam/${id}/${t}`} class={t === active ? 'on' : ''} aria-current={t === active ? 'page' : undefined}>
            <Icon name={icon} />{label}
            {t === 'participants' && <span class="count">{stats.total}</span>}
            {t === 'seats' && stats.total > 0 && <span class={`count${stats.seated === stats.total ? ' done' : ''}`}>{stats.seated}/{stats.total}</span>}
          </a>
        ))}
      </nav>

      <View key={id} app={app} exam={exam} edit={edit} />
      {copying && <NewExamModal app={app} sourceId={id} onClose={() => setCopying(false)} />}
    </div>
  );
}
