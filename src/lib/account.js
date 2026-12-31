// 아이디 로그인, 아이디 저장, 자동 로그인

// Supabase 로그인은 이메일 형식이 필요해서 아이디 뒤에 실제로 없는 도메인을 붙입니다.
const ID_DOMAIN = '@elmu.invalid';
export const ID_PATTERN = '[A-Za-z0-9][A-Za-z0-9._\\-]{2,19}';
export const ID_HINT = '영문·숫자 3~20자';
export const validId = (id) => new RegExp(`^${ID_PATTERN}$`).test(id.trim());

/** 로그인 칸에 적은 값 → Supabase 이메일. 예전에 이메일로 만든 계정은 이메일 그대로. */
export const toEmail = (id) => {
  const v = id.trim().toLowerCase();
  return v.includes('@') ? v : `${v}${ID_DOMAIN}`;
};
export const toId = (email = '') => (email.endsWith(ID_DOMAIN) ? email.slice(0, -ID_DOMAIN.length) : email);

const AUTO_KEY = 'elmu-auto';
const SAVE_KEY = 'elmu-remember-id';
const ID_KEY = 'elmu-saved-id';

const read = (store, key) => { try { return globalThis[store].getItem(key); } catch { return null; } };
const write = (store, key, value) => {
  try {
    if (value == null) globalThis[store].removeItem(key);
    else globalThis[store].setItem(key, value);
  } catch { /* 저장소를 쓸 수 없는 환경 */ }
};

export const loginPrefs = () => {
  const saveId = read('localStorage', SAVE_KEY) !== '0';
  return {
    saveId,
    autoLogin: read('localStorage', AUTO_KEY) !== '0',
    id: saveId ? read('localStorage', ID_KEY) || '' : '',
  };
};
/** 로그인하기 전에 정해야 로그인 정보가 알맞은 곳에 저장됩니다 */
export const setAutoLogin = (on) => write('localStorage', AUTO_KEY, on ? '1' : '0');
export const rememberId = (save, id) => {
  write('localStorage', SAVE_KEY, save ? '1' : '0');
  write('localStorage', ID_KEY, save ? id.trim() : null);
};
export const renameSavedId = (from, to) => {
  if (read('localStorage', ID_KEY)?.toLowerCase() === from.toLowerCase()) write('localStorage', ID_KEY, to);
};

// 자동 로그인을 끄면 로그인 정보를 창(탭)이 열려 있는 동안만 보관합니다
export const authStorage = {
  getItem: (key) => read('localStorage', key) ?? read('sessionStorage', key),
  setItem: (key, value) => {
    const auto = read('localStorage', AUTO_KEY) !== '0';
    write(auto ? 'localStorage' : 'sessionStorage', key, value);
    write(auto ? 'sessionStorage' : 'localStorage', key, null);
  },
  removeItem: (key) => { write('localStorage', key, null); write('sessionStorage', key, null); },
};
