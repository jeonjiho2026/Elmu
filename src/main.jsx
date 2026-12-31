import { render } from 'preact';
import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { CloudStore, DemoStore } from './lib/store.js';
import { ExamSession } from './lib/sync.js';
import { toId } from './lib/account.js';
import { DEFAULT_SETTINGS, normalizeData, normalizeStudent, setDefaultRoom, todayISO, uid } from './lib/model.js';
import { Icon, Logo, Modal } from './ui/common.jsx';
import { AuthScreen } from './ui/Auth.jsx';
import { Accounts } from './ui/Accounts.jsx';
import { ExamList } from './ui/ExamList.jsx';
import { Workspace } from './ui/Workspace.jsx';
import { Students } from './ui/Students.jsx';
import { Settings } from './ui/Settings.jsx';
import { Guide, chapterFor } from './ui/Guide.jsx';

const MODE_KEY = 'elmu-mode';
const readMode = () => { try { return localStorage.getItem(MODE_KEY); } catch { return null; } };
const writeMode = (v) => {
  try { if (v) localStorage.setItem(MODE_KEY, v); else localStorage.removeItem(MODE_KEY); } catch { /* 무시 */ }
};

function useHashRoute() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => { setHash(location.hash); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash.replace(/^#\/?/, '').split('/');
}

function Shell({ store, account, onExit }) {
  const [, bump] = useReducer((n) => n + 1, 0);
  const data = useRef({ students: [], exams: [], settings: DEFAULT_SETTINGS });
  const sessions = useRef(new Map());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [guide, setGuide] = useState(null); // 열려 있으면 처음 보여 줄 장
  const [page, id, tab] = useHashRoute();

  const notify = (message) => setToast({ message, key: Date.now() });
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const load = async () => {
    const [students, exams, settings] = await Promise.all([store.listStudents(), store.listExams(), store.getSettings()]);
    data.current = { students, exams, settings };
    // 편집 중이 아닌 회차는 최신 내용으로 교체
    for (const [examId, s] of sessions.current) {
      const fresh = exams.find((e) => e.id === examId);
      if (s.dirty || s.inflight) continue;
      if (!fresh) sessions.current.delete(examId);
      else if (fresh.version !== s.exam.version) s.replace(fresh);
    }
    bump();
  };

  const start = () => {
    setLoading(true);
    setLoadError('');
    load().catch((e) => setLoadError(e.message)).finally(() => setLoading(false));
  };
  useEffect(start, [store]);

  useEffect(() => {
    let last = Date.now();
    const flushAll = () => { for (const s of sessions.current.values()) s.flush(); };
    const onVisible = () => {
      if (document.visibilityState === 'hidden') flushAll();
      else if (Date.now() - last > 15000) { last = Date.now(); load().catch(() => {}); }
    };
    const onLeave = (e) => {
      if ([...sessions.current.values()].some((s) => s.dirty)) {
        flushAll();
        e.preventDefault();
        e.returnValue = '';
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('beforeunload', onLeave);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('beforeunload', onLeave);
    };
  }, [store]);

  const app = useMemo(() => {
    const d = () => data.current;
    const guard = async (fn) => {
      try { return await fn(); }
      catch (e) { notify(`저장하지 못했습니다: ${e.message}`); return null; }
      finally { bump(); }
    };
    const api = {
      store,
      account,
      isAdmin: !!account?.isAdmin,
      toast: notify,
      go: (path) => { location.hash = path; },
      ask: (options) => new Promise((resolve) => setDialog({ ...options, resolve })),
      exams: () => d().exams
        .map((e) => sessions.current.get(e.id)?.exam ?? e)
        .sort((a, b) => b.exam_date.localeCompare(a.exam_date)),
      session(examId) {
        let s = sessions.current.get(examId);
        if (!s) {
          const exam = d().exams.find((e) => e.id === examId);
          if (!exam) return null;
          s = new ExamSession(store, exam, { onChange: bump });
          sessions.current.set(examId, s);
        }
        return s;
      },
      reloadExam: (examId) => guard(async () => {
        const fresh = await store.getExam(examId);
        if (!fresh) {
          sessions.current.delete(examId);
          d().exams = d().exams.filter((e) => e.id !== examId);
        } else api.session(examId).replace(fresh);
      }),
      createExam: (exam) => guard(async () => {
        const made = await store.createExam(exam);
        d().exams = [made, ...d().exams];
        return made;
      }),
      deleteExam: (examId) => guard(async () => {
        await store.deleteExam(examId);
        sessions.current.delete(examId);
        d().exams = d().exams.filter((e) => e.id !== examId);
      }),
      addStudents: (list) => guard(async () => {
        const made = await store.addStudents(list);
        d().students = [...d().students, ...made].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
        return made;
      }),
      updateStudent: (sid, patch, { skipExam } = {}) => guard(async () => {
        const row = await store.updateStudent(sid, patch);
        d().students = d().students.map((s) => (s.id === sid ? row : s));
        // 신상정보는 앞으로 있을 모의고사에도 반영
        const info = Object.fromEntries(['name', 'grade', 'gender', 'school'].filter((k) => k in patch).map((k) => [k, row[k]]));
        if (Object.keys(info).length) {
          for (const exam of api.exams()) {
            if (exam.id === skipExam || exam.exam_date < todayISO()) continue;
            const p = exam.data.participants.find((q) => q.sid === sid);
            if (!p || Object.entries(info).every(([k, v]) => p[k] === v)) continue;
            api.session(exam.id).edit((s) => ({
              data: { ...s.data, participants: s.data.participants.map((q) => (q.sid === sid ? { ...q, ...info } : q)) },
            }));
          }
        }
        return row;
      }),
      deleteStudents: (ids) => guard(async () => {
        await store.deleteStudents(ids);
        d().students = d().students.filter((s) => !ids.includes(s.id));
      }),
      saveSettings: (settings) => guard(async () => {
        d().settings = settings;
        bump();
        await store.saveSettings(settings);
      }),
      // 설정에서 기본 방을 바꾸면 오늘 이후 모의고사의 모든 그룹에 적용
      setDefaultRoom(kind, room) {
        for (const exam of api.exams()) {
          if (exam.exam_date < todayISO()) continue;
          api.session(exam.id).edit((s) => ({ data: setDefaultRoom(s.data, kind, room) }));
        }
        notify('오늘 이후 모의고사의 모든 그룹에 방을 적었습니다.');
        return api.saveSettings({ ...d().settings, [kind === 'listening' ? 'listeningRoom' : 'pianoPlace']: room });
      },
      restore: (payload) => guard(async () => {
        const key = (s) => `${s.name}|${s.school}|${s.phone}|${s.gender}`;
        const have = new Map(d().students.map((s) => [s.id, s.id]));
        const byKey = new Map(d().students.map((s) => [key(s), s.id]));
        const idMap = new Map();
        const fresh = [];
        for (const s of payload.students) {
          const found = have.get(s.id) || byKey.get(key(s));
          if (found) idMap.set(s.id, found);
          else fresh.push(s);
        }
        const made = await store.addStudents(fresh.map(({ id: _, ...s }) => normalizeStudent(s)));
        fresh.forEach((s, i) => idMap.set(s.id, made[i].id));
        let count = 0;
        const seen = new Set(d().exams.map((e) => `${e.exam_date}|${e.title}`));
        for (const e of payload.exams) {
          if (seen.has(`${e.exam_date}|${e.title}`)) continue;
          const participants = normalizeData(e.data).participants.map((p) => ({ ...p, sid: idMap.get(p.sid) || p.sid || uid() }));
          await store.createExam({ title: e.title, exam_date: e.exam_date, data: { ...e.data, participants } });
          count += 1;
        }
        await store.saveSettings({ ...d().settings, ...payload.settings });
        await load();
        notify(`학생 ${made.length}명, 모의고사 ${count}회를 가져왔습니다.`);
      }),
    };
    return api;
  }, [store]);

  // 화면은 항상 최신 값을 읽습니다
  const view = Object.create(app);
  view.students = data.current.students;
  view.settings = data.current.settings;

  const admin = !!account?.isAdmin;
  const nav = page === 'students' || page === 'settings' || (page === 'accounts' && admin) ? page : 'exams';
  const menu = [['exams', '모의고사', 'exams'], ['students', '학생 명부', 'students'], ['settings', '설정', 'settings'],
    ...(admin ? [['accounts', '계정 관리', 'key']] : [])];
  const answer = (value) => { dialog.resolve(value); setDialog(null); };

  return (
    <div class="shell">
      <aside class="rail">
        <a class="brand" href="#/exams"><Logo width={160} /><small>모의고사 관리</small></a>
        <nav aria-label="주 메뉴">
          {menu.map(([to, label, icon]) => (
            <a href={`#/${to}`} class={nav === to ? 'on' : ''} aria-current={nav === to ? 'page' : undefined}><Icon name={icon} size={20} />{label}</a>
          ))}
        </nav>
        <div class="rail-foot">
          <button type="button" class="guide-btn" aria-label="사용 안내" title="사용 안내" onClick={() => setGuide(chapterFor(page, tab))}>
            <Icon name="info" size={20} /><span>사용 안내</span>
          </button>
          <span class={`mode ${store.mode}`}>{store.mode === 'demo' ? '체험 모드' : `${account.id}${admin ? ' (관리자)' : ''}`}</span>
          <button class="link" onClick={onExit}><Icon name="logout" size={15} />{store.mode === 'demo' ? '체험 끝내기' : '로그아웃'}</button>
        </div>
      </aside>

      <main>
        {store.mode === 'demo' && <p class="demo-bar">체험 모드입니다. 학생은 모두 가상이며 저장은 이 기기에만 됩니다.</p>}
        {loading ? <div class="page"><div class="empty"><p>불러오는 중…</p></div></div>
          : loadError ? (
            <div class="page"><div class="empty">
              <p><b>데이터를 불러오지 못했습니다.</b></p><p>{loadError}</p>
              <button class="btn primary" onClick={start}>다시 시도</button>
            </div></div>
          )
          : page === 'exam' ? <Workspace app={view} id={id} tab={tab} />
          : page === 'students' ? <Students app={view} />
          : page === 'settings' ? <Settings app={view} />
          : page === 'accounts' && admin ? <Accounts app={view} />
          : <ExamList app={view} />}
      </main>

      {dialog && (
        <Modal title={dialog.title} onClose={() => answer(false)} footer={
          <>
            <button class="btn" onClick={() => answer(false)}>취소</button>
            <button class={`btn ${dialog.danger ? 'danger' : 'primary'}`} onClick={() => answer(true)}>{dialog.confirm}</button>
          </>
        }><p>{dialog.body}</p></Modal>
      )}
      {guide && <Guide start={guide} admin={admin} onClose={() => setGuide(null)} />}
      <div class="toast-zone" aria-live="polite">{toast && <div class="toast" key={toast.key}>{toast.message}</div>}</div>
    </div>
  );
}

function App() {
  const [state, setState] = useState({ phase: 'boot' });
  const cloud = useRef(null);
  const getCloud = () => (cloud.current ||= new CloudStore());

  const check = async () => {
    if (readMode() === 'demo') { setState({ phase: 'app', store: new DemoStore() }); return; }
    const store = getCloud();
    try {
      const user = await store.user();
      if (!user) { setState({ phase: 'auth' }); return; }
      const role = await store.role();
      if (!role) setState({ phase: 'code' });
      else setState({ phase: 'app', store, account: { userId: user.id, id: toId(user.email), isAdmin: role.isAdmin } });
    } catch (e) {
      setState({ phase: 'offline', message: e.message });
    }
  };
  useEffect(() => { check(); }, []);

  const exit = async () => {
    if (state.store?.mode === 'demo') writeMode(null);
    else await getCloud().signOut().catch(() => {});
    location.hash = '';
    await check();
  };

  if (state.phase === 'boot') return null;
  if (state.phase === 'app') return <Shell key={state.account?.userId || state.store.mode} store={state.store} account={state.account} onExit={exit} />;
  if (state.phase === 'offline') {
    return (
      <main class="auth"><div class="auth-card">
        <Logo width={220} />
        <h1>연결하지 못했습니다</h1>
        <p>인터넷 연결을 확인한 뒤 다시 시도하세요.</p>
        <p class="hint">{state.message}</p>
        <button class="btn primary big" onClick={check}>다시 시도</button>
        <button class="link" onClick={() => { writeMode('demo'); check(); }}>가상 데이터로 둘러보기</button>
      </div></main>
    );
  }
  return (
    <AuthScreen store={getCloud()} needsCode={state.phase === 'code'} onDone={check}
      onDemo={() => { writeMode('demo'); check(); }} />
  );
}

render(<App />, document.getElementById('app'));
