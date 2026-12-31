import { useEffect, useRef, useState } from 'preact/hooks';
import logoUrl from '../assets/logo.png';

const PATHS = {
  exams: 'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8 13h3v3H8z',
  students: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M18 14.5a7 7 0 0 1 4 6.5',
  settings: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  seats: 'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v5H3zM14 15h7v5h-7z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2',
  print: 'M7 9V3h10v6M7 18H4v-8h16v8h-3M7 14h10v7H7z',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6',
  redo: 'M15 7l5 5-5 5M20 12H10a6 6 0 0 0-6 6',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7',
  shuffle: 'M16 4h4v4M4 20L20 4M20 16v4h-4M14 14l6 6M4 4l5 5',
  check: 'M5 12l5 5L20 7',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  key: 'M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM11 12l8-8M16 7l3 3M13 10l2 2',
};

export function Icon({ name, size = 18 }) {
  return (
    <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Modal({ title, onClose, children, footer, wide }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement;
    if (!ref.current.contains(document.activeElement)) ref.current.focus();
    const key = (e) => { if (e.key === 'Escape') close.current(); };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); prev?.focus?.(); };
  }, []);
  return (
    <div class="overlay" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <header>
          <h2>{title}</h2>
          <button class="icon-btn" onClick={onClose} aria-label="닫기"><Icon name="close" /></button>
        </header>
        <div class="modal-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  );
}

export function Segmented({ value, options, onChange, label }) {
  return (
    <div class="segmented" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button type="button" class={v === value ? 'on' : ''} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, children, hint }) {
  return (
    <label class="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span class="switch" aria-hidden="true" />
      <span class="toggle-text">{children}{hint && <small>{hint}</small>}</span>
    </label>
  );
}

export function GroupChips({ all, value, onToggle, label }) {
  const options = [...new Set([...all, ...value])];
  return (
    <div class="chips" role="group" aria-label={label}>
      {options.map((g) => (
        <button type="button" class={`chip${value.includes(g) ? ' on' : ''}`} aria-pressed={value.includes(g)}
          onClick={() => onToggle(g)}>{g}</button>
      ))}
    </div>
  );
}

export function Logo({ width = 200 }) {
  return <img class="logo" src={logoUrl} width={width} alt="ELMU MUSIC ACADEMY" />;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = Object.assign(document.createElement('textarea'), { value: text });
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
}

/** 좁은 표 칸용: 고른 그룹만 보여 주고, 누르면 빠지며, 목록에서 더 고릅니다 */
export function PickGroups({ all, value, onChange, label }) {
  const rest = all.filter((g) => !value.includes(g));
  return (
    <div class="picks" role="group" aria-label={label}>
      {value.map((g) => (
        <button type="button" class="chip on" aria-label={`${label} ${g} 빼기`} title="누르면 빠집니다"
          onClick={() => onChange(value.filter((x) => x !== g))}>{g}<span aria-hidden="true"> ×</span></button>
      ))}
      {rest.length > 0 && (
        <select class="pick-add" aria-label={`${label} 추가`} value="" onChange={(e) => {
          const v = e.currentTarget.value;
          e.currentTarget.value = '';
          if (v) onChange([...value, v]);
        }}>
          <option value="">{value.length ? '+' : '+ 대학'}</option>
          {rest.map((g) => <option value={g}>{g}</option>)}
        </select>
      )}
    </div>
  );
}

/** 한글 조합 중 Enter 를 두 번 처리하지 않도록 */
export const isEnter = (e) => e.key === 'Enter' && !e.isComposing && e.keyCode !== 229;

/* ---------- 끌어서 옮기기 (마우스·터치 공용) ---------- */
export function dragProps(payload, { onDrop, onTap }) {
  return {
    onPointerDown(e) {
      if (e.button !== 0) return;
      const el = e.currentTarget;
      const { clientX: x0, clientY: y0 } = e;
      let ghost = null;
      let over = null;
      let last = { x: x0, y: y0 };
      let frame = 0;
      const hover = () => {
        const target = document.elementFromPoint(last.x, last.y)?.closest('[data-drop]') || null;
        if (target !== over) {
          over?.classList.remove('drop-over');
          target?.classList.add('drop-over');
          over = target;
        }
      };
      // 화면 위·아래 가장자리로 끌면 자동으로 스크롤
      const autoScroll = () => {
        const edge = 70;
        // 가장자리 쪽으로 끌었거나, 화면 끝에 바짝 댔을 때
        const bottom = window.innerHeight - last.y;
        const step = last.y < edge && (last.y < y0 - 10 || last.y < 24) ? -14
          : bottom < edge && (last.y > y0 + 10 || bottom < 24) ? 14 : 0;
        if (step) {
          window.scrollBy(0, step);
          hover();
        }
        frame = requestAnimationFrame(autoScroll);
      };
      const move = (ev) => {
        if (!ghost) {
          if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return;
          ghost = el.cloneNode(true);
          ghost.classList.add('drag-ghost');
          ghost.style.width = `${el.offsetWidth}px`;
          document.body.appendChild(ghost);
          document.body.classList.add('dragging');
          frame = requestAnimationFrame(autoScroll);
        }
        ghost.style.left = `${ev.clientX}px`;
        ghost.style.top = `${ev.clientY}px`;
        last = { x: ev.clientX, y: ev.clientY };
        hover();
      };
      const end = (ev) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        if (!ghost) return;
        cancelAnimationFrame(frame);
        ghost.remove();
        over?.classList.remove('drop-over');
        document.body.classList.remove('dragging');
        el.dataset.dragged = '1';
        setTimeout(() => delete el.dataset.dragged, 0);
        if (over && ev.type === 'pointerup') onDrop(over.dataset.drop, payload);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    },
    onClick(e) {
      e.stopPropagation();
      if (!e.currentTarget.dataset.dragged) onTap?.(e);
    },
  };
}

/** 입력 중에는 내부 값을 유지하고, 확정(blur/Enter)할 때만 반영 */
export function CommitInput({ value, onCommit, ...props }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => { if (draft !== value) onCommit(draft); };
  return (
    <input {...props} value={draft} onInput={(e) => setDraft(e.currentTarget.value)} onBlur={commit}
      onKeyDown={(e) => { if (isEnter(e)) e.currentTarget.blur(); }} />
  );
}
