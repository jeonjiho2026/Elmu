// 사용 안내서: ⓘ 버튼을 누르면 옆에서 열립니다. 사진 속 번호 = 설명 번호
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './common.jsx';
import login from '../assets/guide/login.webp';
import newExam from '../assets/guide/new.webp';
import people from '../assets/guide/people.webp';
import seats from '../assets/guide/seats.webp';
import schedule from '../assets/guide/schedule.webp';
import output from '../assets/guide/output.webp';
import sheet from '../assets/guide/sheet.webp';
import accounts from '../assets/guide/accounts.webp';

const HOME = 'https://jeonjiho2026.github.io/Elmu/';

// [주소, 가로, 세로] — 크기를 미리 알아야 원하는 장으로 바로 넘어갑니다
const SHOTS = {
  login: [login, 720, 945, '로그인 화면'],
  new: [newExam, 900, 795, '새 모의고사 창'],
  people: [people, 1100, 946, '응시자 화면'],
  seats: [seats, 1100, 865, '자리 배치 화면'],
  schedule: [schedule, 1100, 1065, '청음·피아노 화면'],
  output: [output, 1000, 804, '출력 화면의 버튼들'],
  sheet: [sheet, 900, 1263, '저장되는 PDF 모습'],
  accounts: [accounts, 1100, 370, '계정 관리 화면'],
};

export const GUIDE_CHAPTERS = [
  ['start', '시작하기'],
  ['flow', '전체 순서'],
  ['new', '새 모의고사'],
  ['people', '응시자'],
  ['seats', '자리 배치'],
  ['schedule', '청음·피아노'],
  ['output', '출력·공유'],
  ['manage', '명부·설정'],
  ['phone', '휴대폰 설치'],
  ['faq', '자주 묻는 것'],
  ['admin', '관리자'],
];

/** 지금 보고 있는 화면에 맞는 장 */
export function chapterFor(page, tab) {
  if (page === 'exam') return { seats: 'seats', schedule: 'schedule', output: 'output' }[tab] || 'people';
  if (page === 'students' || page === 'settings') return 'manage';
  if (page === 'accounts') return 'admin';
  return 'flow';
}

function Shot({ name, zoom, narrow, caption }) {
  const [src, width, height, alt] = SHOTS[name];
  return (
    <figure class={`g-shot${narrow ? ' narrow' : ''}`}>
      <button type="button" aria-label={`${alt} 크게 보기`} onClick={() => zoom(name)}>
        <img src={src} width={width} height={height} alt={alt} />
      </button>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

function address() {
  const here = /^https?:$/.test(location.protocol) && !['localhost', '127.0.0.1'].includes(location.hostname);
  return here ? location.origin + location.pathname : HOME;
}

function Chapters({ admin, zoom, jump }) {
  const url = address();
  const Section = ({ id, children }) => (
    <section id={`guide-${id}`} data-chapter={id}>
      <h3>{GUIDE_CHAPTERS.find(([k]) => k === id)[1]}</h3>
      {children}
    </section>
  );
  return (
    <>
      <p class="g-lead">사진을 누르면 크게 보입니다. 사진 속 분홍 번호는 아래 설명의 번호와 같습니다.
        사진은 컴퓨터 화면이고 학생 이름은 모두 가상입니다.</p>

      {Section({ id: 'start', children: (
        <>
          <Shot name="login" zoom={zoom} narrow />
          <ol class="g-steps">
            <li>처음이면 <b>처음 사용</b>을 누릅니다. 계정이 있으면 <b>로그인</b> 그대로 둡니다.</li>
            <li>아이디와 비밀번호를 입력합니다. 처음 사용할 때는 아이디(영문·숫자 3~20자), 비밀번호(8자 이상),
              <b> 접속 코드</b>가 필요합니다. 접속 코드는 학원에서 받으세요.</li>
            <li><b>아이디 저장</b>, <b>자동 로그인</b>을 고릅니다. 여럿이 쓰는 컴퓨터에서는 자동 로그인을 끄세요.</li>
            <li>연습만 하려면 <b>가상 데이터로 둘러보기</b>를 누릅니다. 실제 학생 정보에는 영향이 없습니다.</li>
          </ol>
        </>
      ) })}

      {Section({ id: 'flow', children: (
        <>
          <p>모의고사 하나는 아래 순서로 준비합니다. 누르면 해당 설명으로 넘어갑니다.</p>
          <ol class="g-flow">
            {[['new', '새 모의고사를 만듭니다'], ['people', '응시자를 넣습니다'], ['seats', '자리를 배치합니다'],
              ['schedule', '청음·피아노 시간을 정합니다'], ['output', '출력하고 공유합니다']].map(([id, text]) => (
              <li><button type="button" onClick={() => jump(id)}>{text}</button></li>
            ))}
          </ol>
          <p class="g-tip">모의고사 화면에는 저장 버튼이 없습니다. 바꾸면 자동으로 저장되고, 위쪽에 <b>저장됨</b>이라고 표시됩니다.</p>
        </>
      ) })}

      {Section({ id: 'new', children: (
        <>
          <p><b>모의고사</b> 화면에서 <b>새 모의고사</b>를 누르면 이 창이 열립니다.</p>
          <Shot name="new" zoom={zoom} />
          <ol class="g-steps">
            <li>시험 날짜를 정합니다. 이름은 날짜에 맞춰 자동으로 붙고, 바꿔도 됩니다.</li>
            <li>이어받을 지난 모의고사를 고릅니다. 처음에는 가장 최근 것이 골라져 있습니다.</li>
            <li>가져올 것을 켜고 끕니다. 자리까지 그대로 쓰려면 <b>자리 배치</b>도 켭니다.</li>
            <li><b>만들기</b>를 누릅니다.</li>
          </ol>
          <p class="g-tip">목록의 <b>이걸로 새로 만들기</b>나 모의고사 화면 위쪽의 <b>다음 회차 만들기</b>를 눌러도 됩니다.</p>
        </>
      ) })}

      {Section({ id: 'people', children: (
        <>
          <Shot name="people" zoom={zoom} />
          <ol class="g-steps">
            <li>이름을 끝까지 입력하고 Enter. 명부에 있는 학생은 바로 들어가고, 없으면 새로 등록됩니다.</li>
            <li><b>학생 추가</b>: 명부에서 여러 명 고르기, 새 학생 등록, 여러 명 붙여넣기.</li>
            <li>청음 그룹을 누르면 켜지고 다시 누르면 꺼집니다. 여러 개를 고를 수 있습니다.</li>
            <li>피아노 대학은 <b>+</b>에서 고르고, 파란 이름표를 누르면 빠집니다. 여러 곳을 고를 수 있습니다.</li>
            <li>그 학생의 개인 일정을 복사합니다.</li>
          </ol>
          <ul class="g-more">
            <li>학년은 칸에서 고르고, 성별은 버튼을 눌러 바꿉니다.</li>
            <li>왼쪽 네모를 여러 명 체크하면 그룹과 학년을 한 번에 바꿀 수 있습니다.</li>
            <li>이름을 누르면 학생 정보를 고칩니다. <b>×</b>는 이번 시험에서만 뺍니다.</li>
            <li><b>지난 모의고사에서 불러오기</b>로 지난 회차 학생을 한 번에 가져옵니다.</li>
          </ul>
        </>
      ) })}

      {Section({ id: 'seats', children: (
        <>
          <Shot name="seats" zoom={zoom} />
          <ol class="g-steps">
            <li><b>자동 배치</b>를 누릅니다. 누를 때마다 새로 섞습니다.</li>
            <li>이름표를 끌어서 옮깁니다. 이름을 누른 뒤 갈 자리를 눌러도 됩니다.</li>
            <li>학생을 누르면 <b>이 자리에 고정</b>, <b>자리에서 빼기</b>, 초록·분홍 체크가 나옵니다.
              고정한 학생은 자동 배치를 다시 눌러도 움직이지 않습니다.</li>
            <li>앉히는 방식을 고릅니다. 모아·섞어·무작위, 성별·학년 같은 기준, 띄어 앉기, 남녀 짝 피하기.</li>
            <li>방도 쓰려면 켜고 인원을 적습니다.</li>
          </ol>
          <p class="g-tip">휴대폰과 태블릿에서는 ①, ④, ⑤가 도면 아래에 있습니다.</p>
        </>
      ) })}

      {Section({ id: 'schedule', children: (
        <>
          <Shot name="schedule" zoom={zoom} />
          <ol class="g-steps">
            <li><b>기본 방</b>을 적으면 모든 그룹에 한 번에 들어갑니다. 청음과 피아노를 따로 정합니다.</li>
            <li>그룹마다 시간과 방을 적습니다. 1~8시는 오후로 봅니다.</li>
            <li>이름표를 끌어서 다른 그룹으로 옮깁니다. 누른 뒤 옮길 그룹의 빈 곳을 눌러도 됩니다.</li>
            <li><b>+ 학생 넣기</b>로 추가합니다.</li>
            <li>한 조 인원, 첫 시간, 간격을 정하고 <b>대학별 자동 편성</b>을 누릅니다.
              다시 누르면 손으로 옮긴 것까지 새로 짭니다.</li>
          </ol>
          <ul class="g-more">
            <li>청음 그룹 시간이 없으면 <b>+ 청음 시간 추가</b>, 피아노 조가 더 필요하면 <b>조 추가</b>.</li>
            <li>청음 40분, 피아노 20분으로 계산해 시간이 겹치는 학생을 위쪽에 알려 줍니다.</li>
          </ul>
        </>
      ) })}

      {Section({ id: 'output', children: (
        <>
          <Shot name="output" zoom={zoom} />
          <ol class="g-steps">
            <li><b>PDF 저장</b>: 파일로 받습니다.</li>
            <li><b>인쇄</b>: 바로 프린터로 보냅니다.</li>
            <li><b>카톡용 명단 복사</b>: 누른 뒤 카카오톡에 붙여넣습니다.</li>
            <li>학생 이름을 누르면 그 학생의 자리와 시간만 복사됩니다.</li>
            <li>체크 점, 학년, 대학, 학생별 일정표를 인쇄에 넣을지 고릅니다.</li>
          </ol>
          <Shot name="sheet" zoom={zoom} narrow caption="저장되는 PDF 모습" />
          <p class="g-tip">장소 이름과 아래 안내 문구도 이 화면에서 고칩니다.</p>
        </>
      ) })}

      {Section({ id: 'manage', children: (
        <>
          <h4>학생 명부</h4>
          <ul class="g-more">
            <li>한 번 등록하면 모의고사마다 골라 넣을 수 있습니다.</li>
            <li><b>여러 명 붙여넣기</b>는 한 줄에 한 명씩, 이렇게 씁니다.<br /><code>홍길동 고2 남 중급 연대</code></li>
            <li><b>학년 올리기</b>로 새 학년에 한 번에 올립니다.</li>
            <li>학생을 삭제해도 지난 모의고사 명단에는 이름이 남습니다.</li>
          </ul>
          <h4>설정</h4>
          <ul class="g-more">
            <li>청음 그룹, 피아노 대학, 학년 목록을 추가·삭제합니다.</li>
            <li>기본 방, 장소 이름, 초록·분홍 점의 뜻을 정합니다.</li>
            <li><b>백업 파일 저장</b>으로 모든 자료를 파일 하나에 담아 둡니다.</li>
            <li><b>내 비밀번호</b>를 바꿉니다.</li>
          </ul>
        </>
      ) })}

      {Section({ id: 'phone', children: (
        <>
          <p>홈 화면에 추가하면 ELMU 아이콘이 생기고 앱처럼 열립니다.</p>
          <p class="g-url"><a href={url} target="_blank" rel="noopener">{url}</a></p>
          <ul class="g-more">
            <li><b>아이폰</b>: 사파리에서 위 주소를 열고 <b>공유 → 홈 화면에 추가</b></li>
            <li><b>안드로이드</b>: 크롬에서 위 주소를 열고 <b>⋮ → 홈 화면에 추가</b>(또는 앱 설치)</li>
          </ul>
        </>
      ) })}

      {Section({ id: 'faq', children: (
        <dl class="g-faq">
          <dt>잘못 눌렀어요.</dt>
          <dd>모의고사 화면 위쪽의 <b>실행 취소</b> 화살표를 누릅니다. 컴퓨터에서는 Ctrl+Z(맥은 ⌘Z)도 됩니다.</dd>
          <dt>“저장 충돌”이 떠요.</dt>
          <dd>다른 기기에서 먼저 저장한 것입니다. <b>저장된 내용 불러오기</b>를 누르면 내가 방금 바꾼 것은 버려집니다.</dd>
          <dt>자리가 모자라요.</dt>
          <dd>자리 배치 화면의 <b>자동 배치에 쓸 방</b>에서 방을 켭니다.</dd>
          <dt>비밀번호를 잊었어요.</dt>
          <dd>관리자에게 새 비밀번호를 정해 달라고 하세요.</dd>
          <dt>PDF가 저장되지 않아요.</dt>
          <dd><b>인쇄</b>를 누른 뒤 프린터 대신 “PDF로 저장”을 고릅니다.</dd>
          <dt>학생 정보는 어떻게 다뤄야 하나요?</dt>
          <dd>백업 파일과 PDF에는 학생 이름이 들어갑니다. 안전한 곳에 보관하고, 접속 코드는 선생님에게만 알려 주세요.</dd>
        </dl>
      ) })}

      {admin && Section({ id: 'admin', children: (
        <>
          <p>관리자 계정으로 로그인했을 때만 <b>계정 관리</b> 메뉴가 보입니다.</p>
          <Shot name="accounts" zoom={zoom} />
          <ol class="g-steps">
            <li><b>계정 관리</b> 메뉴를 엽니다.</li>
            <li><b>계정 추가</b>로 선생님 계정을 만듭니다.</li>
            <li>아이디 변경, 비밀번호 변경, 삭제를 합니다.</li>
          </ol>
          <p class="g-tip">선생님이 그만두면 계정을 삭제하고, <b>설정 → 접속 코드</b>도 새로 바꾸세요. 코드를 알면 다시 가입할 수 있습니다.</p>
        </>
      ) })}
    </>
  );
}

export function Guide({ start = 'start', admin = false, onClose }) {
  // 관리자 장은 관리자로 로그인했을 때만 보입니다
  const chapters = GUIDE_CHAPTERS.filter(([id]) => admin || id !== 'admin');
  const first = chapters.some(([id]) => id === start) ? start : 'flow';
  const [current, setCurrent] = useState(first);
  const [zoomed, setZoomed] = useState(null); // { name, big }
  const panel = useRef(null);
  const body = useRef(null);
  const nav = useRef(null);
  const state = useRef({});
  state.current = { zoomed, onClose };

  const jump = (id) => {
    const el = body.current.querySelector(`#guide-${id}`);
    if (el) body.current.scrollTop = id === 'start' ? 0 : el.offsetTop;
    setCurrent(id);
  };

  useEffect(() => {
    const prev = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current.focus();
    jump(first);
    const key = (e) => {
      if (e.key !== 'Escape') return;
      if (state.current.zoomed) setZoomed(null);
      else state.current.onClose();
    };
    const leave = () => state.current.onClose();
    window.addEventListener('keydown', key);
    window.addEventListener('hashchange', leave);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('hashchange', leave);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, []);

  // 고른 장의 이름표가 가로 목록에서 보이게
  useEffect(() => {
    const chip = nav.current.querySelector('.on');
    if (chip) nav.current.scrollLeft = chip.offsetLeft - (nav.current.clientWidth - chip.offsetWidth) / 2;
  }, [current]);

  const onScroll = () => {
    const el = body.current;
    const sections = [...el.querySelectorAll('section[data-chapter]')];
    const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
    const passed = sections.filter((s) => s.offsetTop <= el.scrollTop + 80);
    const found = atEnd ? sections.at(-1) : passed.at(-1) || sections[0];
    if (found) setCurrent(found.dataset.chapter);
  };

  return (
    <div class="guide-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside class="guide" role="dialog" aria-modal="true" aria-label="사용 안내" tabIndex={-1} ref={panel}>
        <header>
          <h2>사용 안내</h2>
          <button type="button" class="icon-btn" onClick={onClose} aria-label="안내 닫기"><Icon name="close" /></button>
        </header>
        <nav class="guide-nav" aria-label="안내 목차" ref={nav}>
          {chapters.map(([id, label]) => (
            <button type="button" class={`chip${current === id ? ' on' : ''}`} aria-current={current === id ? 'true' : undefined}
              onClick={() => jump(id)}>{label}</button>
          ))}
        </nav>
        <div class="guide-body" ref={body} onScroll={onScroll}>
          <Chapters admin={admin} zoom={(name) => setZoomed({ name, big: false })} jump={jump} />
        </div>
      </aside>

      {zoomed && (
        <div class={`g-zoom${zoomed.big ? ' big' : ''}`} role="dialog" aria-label="사진 크게 보기"
          onClick={() => setZoomed(null)}>
          <button type="button" class="btn" autoFocus onClick={() => setZoomed(null)}><Icon name="close" />닫기</button>
          <img src={SHOTS[zoomed.name][0]} width={SHOTS[zoomed.name][1]} height={SHOTS[zoomed.name][2]} alt={SHOTS[zoomed.name][3]}
            onClick={(e) => { e.stopPropagation(); setZoomed({ ...zoomed, big: !zoomed.big }); }} />
        </div>
      )}
    </div>
  );
}
