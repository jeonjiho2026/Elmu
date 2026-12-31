// 저장소 두 가지: Supabase(실사용) / 브라우저 localStorage(체험 모드). 같은 인터페이스를 씁니다.
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { DEFAULT_SETTINGS, uid, clone, normalizeStudent, normalizeData, normalizeExam } from './model.js';
import { toEmail, authStorage } from './account.js';
import { demoSeed } from './demo.js';

export class ConflictError extends Error {
  constructor() { super('다른 곳에서 먼저 저장했습니다.'); this.name = 'ConflictError'; }
}

const studentFromRow = (r) => ({
  id: r.id, name: r.name, grade: r.grade, gender: r.gender, school: r.school, phone: r.phone,
  listeningGroups: r.listening_groups || [], memo: r.memo,
  pianoGroups: r.piano_groups?.length ? r.piano_groups : r.piano_group ? [r.piano_group] : [],
});
const STUDENT_COLUMNS = {
  name: 'name', grade: 'grade', gender: 'gender', school: 'school', phone: 'phone',
  listeningGroups: 'listening_groups', pianoGroups: 'piano_groups', memo: 'memo',
};
const studentToRow = (s) => {
  const row = Object.fromEntries(Object.entries(STUDENT_COLUMNS).filter(([k]) => s[k] !== undefined).map(([k, c]) => [c, s[k]]));
  if (s.pianoGroups) row.piano_group = s.pianoGroups[0] || '';
  return row;
};

function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

export class CloudStore {
  mode = 'cloud';

  constructor() {
    this.db = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { storageKey: 'elmu-auth', storage: authStorage, persistSession: true, autoRefreshToken: true },
    });
  }

  /* 로그인 */
  async user() {
    const { data } = await this.db.auth.getSession();
    return data.session?.user || null;
  }
  async signIn(id, password) {
    const { error } = await this.db.auth.signInWithPassword({ email: toEmail(id), password });
    if (error) {
      throw new Error(/invalid login/i.test(error.message) ? '아이디 또는 비밀번호가 맞지 않습니다.' : error.message);
    }
  }
  async invoke(name, body, fallback) {
    const { data, error } = await this.db.functions.invoke(name, { body });
    if (!error) return data;
    let message = '';
    try { message = (await error.context.json()).error; } catch { /* 응답 본문 없음 */ }
    throw new Error(message || fallback);
  }
  async signUp(id, password, code) {
    await this.invoke('signup', { id: id.trim().toLowerCase(), password, code },
      '가입하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.');
    await this.signIn(id, password);
  }
  async signOut() { await this.db.auth.signOut(); }
  /** 직원이 아니면 null, 직원이면 { isAdmin } */
  async role() {
    const me = await this.user();
    const rows = check(await this.db.from('staff').select('user_id, is_admin').eq('user_id', me.id).limit(1));
    return rows.length ? { isAdmin: rows[0].is_admin === true } : null;
  }
  async join(code) { return check(await this.db.rpc('join_staff', { p_code: code })) === true; }
  async changeCode(code) {
    if (check(await this.db.rpc('change_access_code', { p_new: code })) !== true) throw new Error('변경 권한이 없습니다.');
  }
  async changeMyPassword(password) {
    const { error } = await this.db.auth.updateUser({ password });
    if (error) {
      throw new Error(/different from the old/i.test(error.message) ? '지금 비밀번호와 다른 비밀번호를 입력해 주세요.' : error.message);
    }
  }
  /** 관리자 전용: action = list | create | rename | password | delete */
  async adminUsers(action, args = {}) {
    return this.invoke('admin-users', { action, ...args }, '처리하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.');
  }

  /* 학생 */
  async listStudents() {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const page = check(await this.db.from('students').select('*').order('name').order('id').range(from, from + 999));
      rows.push(...page);
      if (page.length < 1000) break;
    }
    return rows.map(studentFromRow);
  }
  async addStudents(list) {
    if (!list.length) return [];
    return check(await this.db.from('students').insert(list.map(studentToRow)).select()).map(studentFromRow);
  }
  async updateStudent(id, patch) {
    return studentFromRow(check(await this.db.from('students').update(studentToRow(patch)).eq('id', id).select().single()));
  }
  async deleteStudents(ids) { check(await this.db.from('students').delete().in('id', ids)); }

  /* 모의고사 */
  async listExams() {
    return check(await this.db.from('exams').select('*').order('exam_date', { ascending: false })).map(normalizeExam);
  }
  async getExam(id) {
    return normalizeExam(check(await this.db.from('exams').select('*').eq('id', id).maybeSingle()));
  }
  async createExam({ title, exam_date, data }) {
    return normalizeExam(check(await this.db.from('exams').insert({ title, exam_date, data }).select().single()));
  }
  async updateExam(id, { title, exam_date, data }, version) {
    const rows = check(await this.db.from('exams')
      .update({ title, exam_date, data, version: version + 1 })
      .eq('id', id).eq('version', version).select('id, version, updated_at'));
    if (!rows.length) throw new ConflictError();
    return rows[0];
  }
  async deleteExam(id) { check(await this.db.from('exams').delete().eq('id', id)); }

  /* 설정 */
  async getSettings() {
    const row = check(await this.db.from('app_settings').select('data').eq('id', 1).maybeSingle());
    return { ...DEFAULT_SETTINGS, ...row?.data };
  }
  async saveSettings(data) {
    check(await this.db.from('app_settings').upsert({ id: 1, data }));
  }
}

const DEMO_KEY = 'elmu-demo-v1';

export class DemoStore {
  mode = 'demo';

  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    let saved = null;
    try { saved = JSON.parse(storage.getItem(DEMO_KEY)); } catch { /* 저장소 사용 불가 */ }
    this.db = saved || demoSeed();
    this.db.students = this.db.students.map(normalizeStudent);
    for (const exam of this.db.exams) exam.data = normalizeData(exam.data);
  }
  persist() {
    try { this.storage.setItem(DEMO_KEY, JSON.stringify(this.db)); } catch { /* 메모리에만 유지 */ }
  }
  async listStudents() {
    return clone(this.db.students).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  }
  async addStudents(list) {
    const rows = list.map((s) => ({ ...s, id: uid() }));
    this.db.students.push(...rows);
    this.persist();
    return clone(rows);
  }
  async updateStudent(id, patch) {
    const row = this.db.students.find((s) => s.id === id);
    if (!row) throw new Error('학생을 찾을 수 없습니다.');
    Object.assign(row, patch);
    this.persist();
    return clone(row);
  }
  async deleteStudents(ids) {
    this.db.students = this.db.students.filter((s) => !ids.includes(s.id));
    this.persist();
  }
  async listExams() {
    return clone(this.db.exams).sort((a, b) => b.exam_date.localeCompare(a.exam_date));
  }
  async getExam(id) {
    return clone(this.db.exams.find((e) => e.id === id) || null);
  }
  async createExam({ title, exam_date, data }) {
    const row = { id: uid(), title, exam_date, data: clone(data), version: 1, updated_at: new Date().toISOString() };
    this.db.exams.push(row);
    this.persist();
    return clone(row);
  }
  async updateExam(id, { title, exam_date, data }, version) {
    const row = this.db.exams.find((e) => e.id === id);
    if (!row || row.version !== version) throw new ConflictError();
    Object.assign(row, { title, exam_date, data: clone(data), version: version + 1, updated_at: new Date().toISOString() });
    this.persist();
    return { id, version: row.version, updated_at: row.updated_at };
  }
  async deleteExam(id) {
    this.db.exams = this.db.exams.filter((e) => e.id !== id);
    this.persist();
  }
  async getSettings() { return { ...DEFAULT_SETTINGS, ...clone(this.db.settings) }; }
  async saveSettings(data) { this.db.settings = clone(data); this.persist(); }
}
