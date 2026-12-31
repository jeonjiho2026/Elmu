import { useEffect, useMemo, useState } from 'preact/hooks';
import { Icon, Toggle, CommitInput, copyText } from './common.jsx';
import { buildSheet, toSVG, drawCanvas, canvasMeasurer, FONT } from '../lib/sheet.js';
import { buildPdf, jpegBytes } from '../lib/pdf.js';
import { examText, studentText } from '../lib/model.js';

async function fontsReady() {
  try {
    await Promise.all([500, 600, 700, 800].map((w) => document.fonts.load(`${w} 20px ${FONT}`, '가나다 ABC 123')));
    await document.fonts.ready;
  } catch { /* 시스템 글꼴 사용 */ }
}

function loadOptions() {
  try { return JSON.parse(localStorage.getItem('elmu-print')) || {}; } catch { return {}; }
}

export function Output({ app, exam, edit }) {
  const [opts, setOpts] = useState(() => ({ showMarks: true, showGrade: false, showUniv: false, roster: false, ...loadOptions() }));
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [find, setFind] = useState('');
  const [copied, setCopied] = useState('');
  useEffect(() => { fontsReady().then(() => setReady(true)); }, []);

  const set = (patch) => {
    const next = { ...opts, ...patch };
    setOpts(next);
    try { localStorage.setItem('elmu-print', JSON.stringify(next)); } catch { /* 무시 */ }
  };

  const pages = useMemo(() => buildSheet(exam, app.settings, opts, canvasMeasurer()), [exam, app.settings, opts, ready]);
  const svgs = useMemo(() => pages.map(toSVG), [pages]);

  // 인쇄(Ctrl+P 포함)는 이 영역만 나갑니다
  useEffect(() => {
    const root = document.getElementById('print-root');
    root.innerHTML = svgs.map((s) => `<div class="print-page">${s}</div>`).join('');
    document.body.classList.add('can-print');
    return () => { root.innerHTML = ''; document.body.classList.remove('can-print'); };
  }, [svgs]);

  const fileName = `ELMU 모의고사 ${exam.exam_date}.pdf`;

  const download = async () => {
    setBusy(true);
    try {
      await fontsReady();
      const jpegs = buildSheet(exam, app.settings, opts, canvasMeasurer()).map((p) => jpegBytes(drawCanvas(p, 2.2)));
      const url = URL.createObjectURL(new Blob([buildPdf(jpegs)], { type: 'application/pdf' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      app.toast('PDF 파일을 저장했습니다.');
    } catch (e) {
      app.toast(`PDF를 만들지 못했습니다: ${e.message}. 인쇄 버튼에서 “PDF로 저장”을 선택하세요.`);
    } finally {
      setBusy(false);
    }
  };

  const print = () => {
    const before = document.title;
    document.title = fileName.replace(/\.pdf$/, '');
    window.print();
    document.title = before;
  };

  const copy = async () => {
    await copyText(examText(exam));
    app.toast('명단을 복사했습니다. 카카오톡에 붙여넣으세요.');
  };

  const copyOne = async (p) => {
    await copyText(studentText(exam, p.sid));
    setCopied(p.sid);
    app.toast(`${p.name} 학생 일정을 복사했습니다. 카카오톡에 붙여넣으세요.`);
  };

  const people = [...exam.data.participants]
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
    .filter((p) => !find || p.name.includes(find.trim()));

  return (
    <div class="output">
      <div class="preview">
        {svgs.map((svg, i) => <div class="paper" key={i} dangerouslySetInnerHTML={{ __html: svg }} />)}
      </div>
      <aside class="output-side">
        <button class="btn primary big" disabled={busy} onClick={download}><Icon name="download" />{busy ? '만드는 중…' : 'PDF 저장'}</button>
        <button class="btn big" onClick={print}><Icon name="print" />인쇄</button>
        <button class="btn" onClick={copy}><Icon name="copy" />카톡용 명단 복사</button>

        {exam.data.participants.length > 0 && (
          <div class="side-block">
            <h3>학생 개인 일정 복사</h3>
            <p class="hint">이름을 누르면 그 학생의 일정이 바로 복사됩니다.</p>
            {exam.data.participants.length > 12 && (
              <input aria-label="학생 이름 찾기" placeholder="이름 찾기" value={find} onInput={(e) => setFind(e.currentTarget.value)} />
            )}
            <div class="copy-names">
              {people.map((p) => (
                <button key={p.sid} type="button" class={`chip${copied === p.sid ? ' on' : ''}`} onClick={() => copyOne(p)}>{p.name}</button>
              ))}
              {!people.length && <span class="muted">찾는 학생이 없습니다.</span>}
            </div>
          </div>
        )}

        <div class="side-block">
          <h3>인쇄에 넣을 것</h3>
          <Toggle checked={opts.showMarks} onChange={(v) => set({ showMarks: v })}>초록·분홍 체크 점</Toggle>
          <Toggle checked={opts.showGrade} onChange={(v) => set({ showGrade: v })}>도면에 학년</Toggle>
          <Toggle checked={opts.showUniv} onChange={(v) => set({ showUniv: v })}>피아노 명단에 대학</Toggle>
          <Toggle checked={opts.roster} onChange={(v) => set({ roster: v })}
            hint="이름순으로 자리·청음·피아노를 한 표에">학생별 일정표 추가</Toggle>
        </div>

        <div class="side-block">
          <h3>문구</h3>
          <label class="field">장소 이름
            <CommitInput value={exam.data.placeName || ''} onCommit={(v) => edit((d) => ({ ...d, placeName: v.trim() }))} />
          </label>
          <label class="field">아래 안내 문구
            <textarea rows="3" value={exam.data.notice || ''} placeholder="예: 시험 10분 전까지 입실"
              onChange={(e) => { const v = e.currentTarget.value; edit((d) => ({ ...d, notice: v })); }} />
          </label>
        </div>
      </aside>
    </div>
  );
}
