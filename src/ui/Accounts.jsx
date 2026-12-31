// 사이트 관리자 전용: 모든 계정 관리
import { useEffect, useState } from 'preact/hooks';
import { Icon, Modal } from './common.jsx';
import { ID_HINT, renameSavedId, toId, validId } from '../lib/account.js';

const ROLE = { admin: '관리자', staff: '선생님', none: '접속 코드 미등록' };
const when = (iso) => (iso ? new Date(iso).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric', year: '2-digit' }) : '-');

const TITLES = { create: '계정 추가', rename: '아이디 변경', password: '비밀번호 변경' };

function AccountModal({ app, form, onClose, onDone }) {
  const { action, user } = form;
  const [id, setId] = useState(() => { const v = toId(user?.email || ''); return v.includes('@') ? '' : v; });
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (action !== 'password' && !validId(id)) { setError(`아이디는 ${ID_HINT}로 정해 주세요.`); return; }
    setBusy(true);
    setError('');
    try {
      await app.store.adminUsers(action, { userId: user?.userId, id: id.trim().toLowerCase(), password });
      if (action === 'rename') renameSavedId(toId(user.email), id.trim().toLowerCase());
      app.toast(action === 'create' ? '계정을 만들었습니다.' : action === 'rename' ? '아이디를 바꿨습니다.' : '비밀번호를 바꿨습니다.');
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal title={TITLES[action]} onClose={onClose}>
      <form class="stack" onSubmit={submit}>
        {user && <p>대상: <b>{toId(user.email)}</b></p>}
        {action !== 'password' && (
          <label class="field">{action === 'rename' ? '새 아이디' : '아이디'}
            <input autoFocus required autocomplete="off" autocapitalize="none" spellcheck={false} placeholder={ID_HINT}
              value={id} onInput={(e) => setId(e.currentTarget.value)} />
          </label>
        )}
        {action !== 'rename' && (
          <label class="field">{action === 'password' ? '새 비밀번호' : '비밀번호'}
            <input type="text" required minLength={8} maxLength={72} autocomplete="off" autocapitalize="none" spellcheck={false}
              placeholder="8자 이상" value={password} onInput={(e) => setPassword(e.currentTarget.value)} />
          </label>
        )}
        {action === 'password' && <p class="hint">바꾸면 그 계정의 기존 로그인은 길어도 1시간 안에 끊깁니다.</p>}
        {error && <p class="form-error" role="alert">{error}</p>}
        <button class="btn primary big" disabled={busy}>{busy ? '처리 중…' : TITLES[action]}</button>
      </form>
    </Modal>
  );
}

export function Accounts({ app }) {
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);

  const load = async () => {
    setError('');
    try { setUsers((await app.store.adminUsers('list')).users); }
    catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);

  const remove = async (u) => {
    const ok = await app.ask({
      title: '계정 삭제', confirm: '삭제', danger: true,
      body: `“${toId(u.email)}” 계정을 삭제합니다. 이 계정으로는 더 이상 로그인할 수 없습니다. 학생 명부와 모의고사는 그대로 남습니다.`,
    });
    if (!ok) return;
    try {
      await app.store.adminUsers('delete', { userId: u.userId });
      app.toast('계정을 삭제했습니다.');
      await load();
    } catch (e) { app.toast(e.message); }
  };

  return (
    <div class="page">
      <header class="page-head">
        <h1>계정 관리</h1>
        <button class="btn primary" onClick={() => setForm({ action: 'create' })}><Icon name="plus" />계정 추가</button>
      </header>
      {error ? (
        <div class="alert" role="alert"><b>계정 목록을 불러오지 못했습니다.</b> {error}<button class="btn small" onClick={load}>다시 시도</button></div>
      ) : !users ? <div class="empty"><p>불러오는 중…</p></div> : (
        <div class="table-wrap">
          <table class="people accounts">
            <thead><tr><th>아이디</th><th>구분</th><th>만든 날</th><th>로그인 기록</th><th /></tr></thead>
            <tbody>
              {users.map((u) => {
                const me = u.userId === app.account.userId;
                return (
                  <tr key={u.userId}>
                    <td><b>{toId(u.email)}</b>{me && <span class="tag new"> 나</span>}</td>
                    <td>{ROLE[u.role]}</td>
                    <td class="muted">만든 날 {when(u.createdAt)}</td>
                    <td class="muted">마지막 로그인 {when(u.lastSignInAt)}</td>
                    <td class="row-actions">
                      <button class="btn small" onClick={() => setForm({ action: 'rename', user: u })}>아이디 변경</button>
                      {!me && <button class="btn small" onClick={() => setForm({ action: 'password', user: u })}>비밀번호 변경</button>}
                      {!me && <button class="btn small danger" onClick={() => remove(u)}>삭제</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p class="hint">내 비밀번호는 ‘설정’ 화면에서 바꿉니다. 접속 코드도 ‘설정’에서 관리자만 바꿀 수 있습니다.</p>
      {form && <AccountModal app={app} form={form} onClose={() => setForm(null)} onDone={() => { setForm(null); load(); }} />}
    </div>
  );
}
