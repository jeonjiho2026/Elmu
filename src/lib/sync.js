// 모의고사 한 회차의 편집 상태: 자동 저장 + 실행 취소/다시 실행
import { clone } from './model.js';

const LIMIT = 60;

export class ExamSession {
  constructor(store, exam, { delay = 600, onChange = () => {} } = {}) {
    this.store = store;
    this.exam = clone(exam);
    this.delay = delay;
    this.onChange = onChange;
    this.past = [];
    this.future = [];
    this.status = 'saved'; // saved | pending | saving | error | conflict
    this.error = '';
    this.revision = 0;
    this.savedRevision = 0;
    this.timer = null;
    this.inflight = null;
  }

  get dirty() { return this.revision !== this.savedRevision; }

  snapshot() {
    const { title, exam_date, data } = this.exam;
    return { title, exam_date, data };
  }

  /** fn(snapshot) → 바뀐 부분 { title?, exam_date?, data? } */
  edit(fn, { coalesce } = {}) {
    const before = this.snapshot();
    const patch = fn(before);
    if (!patch) return;
    // 같은 입력칸에 연달아 타이핑하면 실행 취소 한 번으로 묶습니다
    const now = Date.now();
    const merge = coalesce && this.lastKey === coalesce && now - this.lastAt < 1500;
    if (!merge) {
      this.past.push(before);
      if (this.past.length > LIMIT) this.past.shift();
    }
    this.lastKey = coalesce;
    this.lastAt = now;
    this.future = [];
    this.apply({ ...before, ...patch });
  }

  undo() {
    if (!this.past.length) return;
    this.future.push(this.snapshot());
    this.lastKey = null;
    this.apply(this.past.pop());
  }

  redo() {
    if (!this.future.length) return;
    this.past.push(this.snapshot());
    this.lastKey = null;
    this.apply(this.future.pop());
  }

  apply(snapshot) {
    this.exam = { ...this.exam, ...snapshot };
    this.revision += 1;
    if (this.status !== 'conflict') {
      this.status = 'pending';
      this.schedule();
    }
    this.onChange(this);
  }

  schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), this.delay);
  }

  async flush() {
    clearTimeout(this.timer);
    // 앞선 저장이 끝날 때까지 기다립니다 (기다리는 요청이 여럿이어도 하나씩)
    while (this.inflight) {
      await this.inflight;
      if (this.status === 'error') return;
    }
    if (!this.dirty || this.status === 'conflict') return;
    const revision = this.revision;
    const snapshot = this.snapshot();
    this.status = 'saving';
    this.onChange(this);
    this.inflight = (async () => {
      try {
        const res = await this.store.updateExam(this.exam.id, snapshot, this.exam.version);
        this.exam = { ...this.exam, version: res.version, updated_at: res.updated_at };
        this.savedRevision = revision;
        this.status = this.dirty ? 'pending' : 'saved';
        this.error = '';
      } catch (e) {
        this.status = e.name === 'ConflictError' ? 'conflict' : 'error';
        this.error = e.message;
      }
      this.inflight = null;
    })();
    await this.inflight;
    if (this.status === 'pending') this.schedule();
    this.onChange(this);
  }

  /** 다른 기기에서 저장한 내용을 덮어쓰고 내 화면 내용을 저장 */
  async overwrite() {
    const latest = await this.store.getExam(this.exam.id);
    if (!latest) throw new Error('이 모의고사는 삭제되었습니다.');
    this.exam = { ...this.exam, version: latest.version };
    this.status = 'pending';
    await this.flush();
  }

  /** 저장된 최신 내용을 다시 불러오기 */
  replace(exam) {
    clearTimeout(this.timer);
    this.exam = clone(exam);
    this.past = [];
    this.future = [];
    this.revision = 0;
    this.savedRevision = 0;
    this.status = 'saved';
    this.error = '';
    this.onChange(this);
  }
}
