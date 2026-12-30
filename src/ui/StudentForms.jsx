// 학생 등록/수정, 여러 명 붙여넣기 (명부 화면과 응시자 화면에서 함께 사용)
import { useState } from 'preact/hooks';
import { GroupChips, Segmented } from './common.jsx';
import { parseStudentLines, blankStudent } from '../lib/model.js';

export function StudentFields({ value, onChange, settings }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const toggle = (g) => set({
    listeningGroups: value.listeningGroups.includes(g)
      ? value.listeningGroups.filter((x) => x !== g)
      : [...value.listeningGroups, g],
  });
  const grades = [...new Set([...settings.grades, value.grade].filter(Boolean))];
  const pianos = [...new Set([...settings.pianoGroups, value.pianoGroup].filter(Boolean))];
  return (
    <div class="stack">
      <div class="row2">
        <label class="field">이름
          <input autoFocus value={value.name} onInput={(e) => set({ name: e.currentTarget.value })} />
        </label>
        <label class="field">학년
          <select value={value.grade} onChange={(e) => set({ grade: e.currentTarget.value })}>
            <option value="">선택 안 함</option>
            {grades.map((g) => <option value={g}>{g}</option>)}
          </select>
        </label>
      </div>
      <div class="row2">
        <div class="field">성별
          <Segmented label="성별" value={value.gender} onChange={(v) => set({ gender: v })}
            options={[['남', '남'], ['여', '여'], ['', '미지정']]} />
        </div>
        <label class="field">피아노 (대학 그룹)
          <select value={value.pianoGroup} onChange={(e) => set({ pianoGroup: e.currentTarget.value })}>
            <option value="">없음</option>
            {pianos.map((g) => <option value={g}>{g}</option>)}
          </select>
        </label>
      </div>
      <div class="field">청음 그룹 (여러 개 선택 가능)
        <GroupChips label="청음 그룹" all={settings.listeningGroups} value={value.listeningGroups} onToggle={toggle} />
      </div>
      <div class="row2">
        <label class="field">학교
          <input value={value.school} onInput={(e) => set({ school: e.currentTarget.value })} />
        </label>
        <label class="field">연락처
          <input value={value.phone} inputMode="tel" onInput={(e) => set({ phone: e.currentTarget.value })} />
        </label>
      </div>
      <label class="field">메모
        <textarea rows="2" value={value.memo} onInput={(e) => set({ memo: e.currentTarget.value })} />
      </label>
    </div>
  );
}

export function usePaste(app) {
  const [text, setText] = useState('');
  const rows = parseStudentLines(text, app.settings).map((s) => ({
    ...s, existing: app.students.find((x) => x.name === s.name) || null,
  }));
  return { text, setText, rows };
}

export function PasteFields({ paste, settings }) {
  const { text, setText, rows } = paste;
  const example = `홍길동 고2 남 ${settings.listeningGroups[1] || '중급'} ${settings.pianoGroups[0] || '연대'}\n김영희 고3 여 ${settings.listeningGroups[2] || '고급'},${settings.listeningGroups[3] || '초급'}`;
  return (
    <div class="stack">
      <p class="hint">한 줄에 한 명씩, 이름 뒤에 학년·성별·청음·피아노를 띄어쓰기로 적습니다. 이름만 쉼표로 이어 붙여도 됩니다. 엑셀에서 복사해 붙여도 됩니다.</p>
      <textarea rows="7" aria-label="학생 목록 붙여넣기" placeholder={example} value={text}
        onInput={(e) => setText(e.currentTarget.value)} />
      {rows.length > 0 && (
        <div class="table-wrap short">
          <table>
            <thead><tr><th>이름</th><th>학년</th><th>성별</th><th>청음</th><th>피아노</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr>
                  <td>{r.name}</td><td>{r.grade}</td><td>{r.gender}</td>
                  <td>{r.listeningGroups.join(', ')}</td><td>{r.pianoGroup}</td>
                  <td>{r.existing ? <span class="tag">명부에 있음</span> : <span class="tag new">새 학생</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export const emptyForm = () => blankStudent('');
