import { useState } from 'preact/hooks';
import { Icon, CommitInput, isEnter } from './common.jsx';
import { todayISO } from '../lib/model.js';

function ListEditor({ title, hint, items, onChange }) {
  const [text, setText] = useState('');
  const add = () => {
    const v = text.trim();
    if (v && !items.includes(v)) onChange([...items, v]);
    setText('');
  };
  const move = (i, d) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <section class="card">
      <header><h3>{title}</h3></header>
      <p class="hint">{hint}</p>
      <ul class="list-editor">
        {items.map((v, i) => (
          <li key={v}>
            <span>{v}</span>
            <button class="icon-btn" aria-label={`${v} 위로`} disabled={!i} onClick={() => move(i, -1)}>↑</button>
            <button class="icon-btn" aria-label={`${v} 삭제`} onClick={() => onChange(items.filter((x) => x !== v))}><Icon name="close" size={14} /></button>
          </li>
        ))}
      </ul>
      <div class="toolbar">
        <input class="grow" placeholder="새 항목" aria-label={`${title} 새 항목`} value={text}
          onInput={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (isEnter(e)) add(); }} />
        <button class="btn small" onClick={add}>추가</button>
      </div>
    </section>
  );
}

export function Settings({ app }) {
  const { settings, store } = app;
  const [code, setCode] = useState('');
  const [password, setPassword] = useState(['', '']);
  const set = (patch) => app.saveSettings({ ...settings, ...patch });

  const exportData = () => {
    const payload = { app: 'elmu', exportedAt: new Date().toISOString(), settings, students: app.students, exams: app.exams() };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `elmu-backup-${todayISO()}.json` });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };

  const importData = async (file) => {
    try {
      const payload = JSON.parse(await file.text());
      if (payload.app !== 'elmu') throw new Error('ELMU 백업 파일이 아닙니다.');
      const ok = await app.ask({
        title: '백업 가져오기', confirm: '가져오기',
        body: `학생 ${payload.students.length}명, 모의고사 ${payload.exams.length}회를 추가합니다. 지금 있는 데이터는 지우지 않으며, 같은 것은 건너뜁니다.`,
      });
      if (ok) await app.restore(payload);
    } catch (e) {
      app.toast(`가져오지 못했습니다: ${e.message}`);
    }
  };

  return (
    <div class="page">
      <header class="page-head"><h1>설정</h1></header>
      <div class="cards settings">
        <ListEditor title="청음 그룹" hint="시험 난이도나 대학별 청음 반" items={settings.listeningGroups} onChange={(v) => set({ listeningGroups: v })} />
        <ListEditor title="피아노 그룹" hint="대학별 그룹. 위에 있을수록 앞 조에 편성됩니다" items={settings.pianoGroups} onChange={(v) => set({ pianoGroups: v })} />
        <ListEditor title="학년" hint="위에서 아래 순서로 ‘학년 올리기’가 적용됩니다" items={settings.grades} onChange={(v) => set({ grades: v })} />

        <section class="card">
          <header><h3>기본 문구</h3></header>
          <label class="field">장소 이름<CommitInput value={settings.placeName} onCommit={(v) => set({ placeName: v.trim() })} /></label>
          <label class="field">청음 기본 방<CommitInput value={settings.listeningRoom} onCommit={(v) => app.setDefaultRoom('listening', v.trim())} /></label>
          <label class="field">피아노 기본 방<CommitInput value={settings.pianoPlace} onCommit={(v) => app.setDefaultRoom('piano', v.trim())} /></label>
          {[0, 1].map((i) => (
            <label class="field">{i ? '분홍' : '초록'} 점의 뜻
              <CommitInput value={settings.markLabels[i]} onCommit={(v) => set({
                markLabels: settings.markLabels.map((x, j) => (j === i ? v.trim() : x)),
              })} />
            </label>
          ))}
          <p class="hint">기본 방은 오늘 이후 모의고사의 모든 그룹에 바로 들어갑니다. 장소 이름은 새로 만드는 모의고사부터 적용됩니다.</p>
        </section>

        <section class="card">
          <header><h3>백업</h3></header>
          <p class="hint">학생 명부와 모든 모의고사를 파일 하나로 저장합니다. 개인정보가 들어 있으니 안전한 곳에 보관하세요.</p>
          <button class="btn" onClick={exportData}><Icon name="download" />백업 파일 저장</button>
          <label class="field">백업 파일 가져오기
            <input type="file" accept="application/json" onChange={(e) => {
              const file = e.currentTarget.files[0];
              e.currentTarget.value = '';
              if (file) importData(file);
            }} />
          </label>
        </section>

        {store.mode === 'cloud' && (
          <form class="card" onSubmit={async (e) => {
            e.preventDefault();
            if (password[0] !== password[1]) { app.toast('새 비밀번호 두 칸이 서로 다릅니다.'); return; }
            try {
              await store.changeMyPassword(password[0]);
              setPassword(['', '']);
              app.toast('내 비밀번호를 바꿨습니다.');
            } catch (err) { app.toast(err.message); }
          }}>
            <header><h3>내 비밀번호</h3></header>
            {['새 비밀번호 (8자 이상)', '새 비밀번호 한 번 더'].map((label, i) => (
              <label class="field">{label}
                <input type="password" autocomplete="new-password" required minLength={8} value={password[i]}
                  onInput={(e) => { const v = e.currentTarget.value; setPassword((old) => old.map((x, j) => (j === i ? v : x))); }} />
              </label>
            ))}
            <button class="btn">비밀번호 바꾸기</button>
          </form>
        )}

        {app.isAdmin && (
          <section class="card">
            <header><h3>접속 코드</h3></header>
            <p class="hint">새 선생님이 계정을 만들 때 필요한 코드입니다. 지금 코드는 보안상 표시되지 않습니다. 새 코드를 정하면 이전 코드는 사용할 수 없습니다.</p>
            <label class="field">새 접속 코드 (10자 이상)<input value={code} onInput={(e) => setCode(e.currentTarget.value)} /></label>
            <button class="btn" disabled={code.trim().length < 10} onClick={async () => {
              try { await store.changeCode(code.trim()); setCode(''); app.toast('접속 코드를 바꿨습니다.'); }
              catch (e) { app.toast(e.message); }
            }}>코드 바꾸기</button>
          </section>
        )}
      </div>
    </div>
  );
}
