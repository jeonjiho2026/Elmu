import { useState } from 'preact/hooks';
import { Icon, Logo, Segmented } from './common.jsx';
import { Guide } from './Guide.jsx';
import { ID_HINT, loginPrefs, rememberId, setAutoLogin, validId } from '../lib/account.js';

export function AuthScreen({ store, needsCode, onDone, onDemo }) {
  const [prefs] = useState(loginPrefs);
  const [mode, setMode] = useState('login');
  const [id, setId] = useState(prefs.id);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [saveId, setSaveId] = useState(prefs.saveId);
  const [autoLogin, setAuto] = useState(prefs.autoLogin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [guide, setGuide] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (needsCode) {
        if (!(await store.join(code.trim()))) throw new Error('접속 코드가 맞지 않습니다.');
      } else {
        if (mode === 'signup' && !validId(id)) throw new Error(`아이디는 ${ID_HINT}로 정해 주세요.`);
        setAutoLogin(autoLogin);
        if (mode === 'login') await store.signIn(id, password);
        else await store.signUp(id, password, code.trim());
        rememberId(saveId, id);
      }
      await onDone();
    } catch (err) {
      setError(err.message || '처리하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main class="auth">
      <button type="button" class="btn auth-guide" onClick={() => setGuide(true)}><Icon name="info" />사용 안내</button>
      {guide && <Guide start="start" onClose={() => setGuide(false)} />}
      <form class="auth-card" onSubmit={submit}>
        <Logo width={250} />
        <h1>모의고사 관리</h1>
        {needsCode ? (
          <p>이 계정은 아직 학원 직원으로 등록되지 않았습니다. 접속 코드를 입력하세요.</p>
        ) : (
          <Segmented label="로그인 방식" value={mode} onChange={(v) => { setMode(v); setError(''); }}
            options={[['login', '로그인'], ['signup', '처음 사용']]} />
        )}
        {!needsCode && (
          <>
            <label class="field">아이디
              <input name="username" required autocomplete="username" autocapitalize="none" spellcheck={false}
                placeholder={mode === 'signup' ? ID_HINT : ''} value={id} onInput={(e) => setId(e.currentTarget.value)} />
            </label>
            <label class="field">비밀번호
              <input name="password" type="password" required minLength={mode === 'signup' ? 8 : 1}
                autocomplete={mode === 'signup' ? 'new-password' : 'current-password'}
                placeholder={mode === 'signup' ? '8자 이상' : ''}
                value={password} onInput={(e) => setPassword(e.currentTarget.value)} />
            </label>
            <div class="checks">
              <label><input type="checkbox" checked={saveId} onChange={(e) => setSaveId(e.currentTarget.checked)} />아이디 저장</label>
              <label><input type="checkbox" checked={autoLogin} onChange={(e) => setAuto(e.currentTarget.checked)} />자동 로그인</label>
            </div>
          </>
        )}
        {(needsCode || mode === 'signup') && (
          <label class="field">접속 코드
            <input required value={code} onInput={(e) => setCode(e.currentTarget.value)} placeholder="ELMU-0000-0000-0000" />
          </label>
        )}
        {error && <p class="form-error" role="alert">{error}</p>}
        <button class="btn primary big" disabled={busy}>
          {busy ? '확인 중…' : needsCode ? '등록하기' : mode === 'login' ? '로그인' : '계정 만들기'}
        </button>
        {needsCode ? (
          <button type="button" class="link" onClick={async () => { await store.signOut(); await onDone(); }}>다른 계정으로 로그인</button>
        ) : (
          <button type="button" class="link" onClick={onDemo}>가상 데이터로 둘러보기 (저장은 이 기기에만)</button>
        )}
      </form>
    </main>
  );
}
