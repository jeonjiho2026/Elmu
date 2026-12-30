import { useState } from 'preact/hooks';
import { Segmented } from './common.jsx';

export function Staff({ height = 40 }) {
  // 오선 + 음표 두 개(양식의 초록·분홍 점)
  return (
    <svg class="staff-mark" viewBox="0 0 64 40" height={height} aria-hidden="true">
      {[8, 14, 20, 26, 32].map((y) => <line x1="0" x2="64" y1={y} y2={y} />)}
      <ellipse cx="22" cy="26" rx="7" ry="5.4" class="note-green" transform="rotate(-18 22 26)" />
      <ellipse cx="44" cy="17" rx="7" ry="5.4" class="note-pink" transform="rotate(-18 44 17)" />
      <path d="M28.4 24V5M50.4 15V2" class="stem" />
    </svg>
  );
}

export function AuthScreen({ store, needsCode, onDone, onDemo }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (needsCode) {
        if (!(await store.join(code.trim()))) throw new Error('접속 코드가 맞지 않습니다.');
      } else if (mode === 'login') {
        await store.signIn(email.trim(), password);
      } else {
        await store.signUp(email.trim(), password, code.trim());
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
      <form class="auth-card" onSubmit={submit}>
        <Staff height={52} />
        <h1>ELMU 모의고사</h1>
        {needsCode ? (
          <p>이 계정은 아직 학원 직원으로 등록되지 않았습니다. 접속 코드를 입력하세요.</p>
        ) : (
          <Segmented label="로그인 방식" value={mode} onChange={(v) => { setMode(v); setError(''); }}
            options={[['login', '로그인'], ['signup', '처음 사용']]} />
        )}
        {!needsCode && (
          <>
            <label class="field">이메일
              <input type="email" required autocomplete="username" value={email} onInput={(e) => setEmail(e.currentTarget.value)} />
            </label>
            <label class="field">비밀번호
              <input type="password" required minLength={mode === 'signup' ? 8 : 1}
                autocomplete={mode === 'signup' ? 'new-password' : 'current-password'}
                placeholder={mode === 'signup' ? '8자 이상' : ''}
                value={password} onInput={(e) => setPassword(e.currentTarget.value)} />
            </label>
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
