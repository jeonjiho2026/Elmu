// 인쇄용 시험표 (A4 세로, 1000 × 1414 좌표). 하나의 레이아웃을 SVG(미리보기·인쇄)와
// 캔버스(PDF 저장)에 똑같이 그립니다.

import { PLAN, ROOM_RECTS, WALLS, deskRect } from './plan.js';
import {
  DESK_COUNT, ROOMS, listeningMembers, pianoMembers, shortDate, weekday, seatLabel,
} from './model.js';

export const PAGE = { w: 1000, h: 1414 };
export const FONT = "'Pretendard Variable', Pretendard, 'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";

const INK = '#171a2b';
const LINE = '#2b2f3f';
const SOFT = '#6b7085';
const PINK = '#d81b73';
const DOTS = ['#1d8a63', '#e0447e'];

export function estimateText(text, size) {
  let w = 0;
  for (const ch of String(text)) w += /[\u3000-\u9fff\uac00-\ud7af]/.test(ch) ? 0.92 : /[ .,:/()*]/.test(ch) ? 0.3 : 0.58;
  return w * size;
}

export function canvasMeasurer() {
  const ctx = document.createElement('canvas').getContext('2d');
  return (text, size, weight = 400) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    return ctx.measureText(String(text)).width;
  };
}

function painter(measure) {
  const items = [];
  return {
    items,
    rect: (x, y, w, h, o = {}) => items.push({ t: 'rect', x, y, w, h, stroke: LINE, sw: 3, fill: 'none', ...o }),
    line: (x1, y1, x2, y2, o = {}) => items.push({ t: 'line', x1, y1, x2, y2, stroke: LINE, sw: 1.2, ...o }),
    text: (x, y, text, o = {}) => items.push({ t: 'text', x, y, text: String(text), size: 22, weight: 500, color: INK, anchor: 'start', ...o }),
    dot: (cx, cy, r, fill) => items.push({ t: 'circle', cx, cy, r, fill }),
    measure,
    fit(text, maxWidth, size, weight = 500, min = 9) {
      let s = size;
      while (s > min && measure(text, s, weight) > maxWidth) s -= 0.5;
      return s;
    },
  };
}

// 가운데 정렬 이름 + 왼쪽의 체크 점
function nameTag(p, person, cx, baseline, maxW, size, opts) {
  const label = opts.showGrade && person.grade ? `${person.name} ${person.grade}` : person.name;
  const dots = opts.showMarks ? DOTS.filter((_, i) => person.marks?.[i]) : [];
  const dotSpace = dots.length * size * 0.36 + (dots.length ? 3 : 0);
  const s = p.fit(label, maxW - dotSpace, size, 600);
  const w = p.measure(label, s, 600);
  const x = cx - (w + dotSpace) / 2;
  dots.forEach((c, i) => p.dot(x + s * 0.16 + i * s * 0.36, baseline - s * 0.55, s * 0.14, c));
  p.text(x + dotSpace, baseline, label, { size: s, weight: 600 });
}

function drawPlan(p, data, opts, top) {
  const scale = 0.9;
  const ox = 50;
  const R = (r) => ({ x: ox + r.x * scale, y: top + r.y * scale, w: r.w * scale, h: r.h * scale });

  for (const w of WALLS) p.line(ox + w.x1 * scale, top + w.y1 * scale, ox + w.x2 * scale, top + w.y2 * scale, { sw: 3 });

  for (const room of ROOMS) {
    const r = R(ROOM_RECTS[room]);
    p.rect(r.x, r.y, r.w, r.h);
    p.text(r.x + 10, r.y + 27, room, { size: 23, weight: 500 });

    const people = data.participants
      .filter((q) => q.seat?.startsWith(`${room}-`))
      .sort((a, b) => Number(a.seat.split('-')[1]) - Number(b.seat.split('-')[1]));
    const label = data.rooms[room]?.label?.trim();
    const top0 = r.y + 34;
    const avail = r.h - 40;
    const rows = [...(label ? [{ label: `(${label})` }] : []), ...people.map((person) => ({ person }))];
    if (!rows.length) continue;

    let cols = 1;
    let lh = Math.min(32, avail / rows.length);
    if (lh < 22 && r.w > 130) {
      cols = 2;
      lh = Math.min(32, avail / Math.ceil(rows.length / 2));
    }
    const perCol = Math.ceil(rows.length / cols);
    const size = Math.min(23, lh * 0.82);
    const startY = top0 + Math.max(0, (avail - perCol * lh) / 2);
    rows.forEach((row, i) => {
      const col = Math.floor(i / perCol);
      const cx = r.x + (r.w / cols) * (col + 0.5);
      const y = startY + (i % perCol) * lh + lh * 0.75;
      if (row.label) p.text(cx, y, row.label, { size, anchor: 'middle', weight: 500 });
      else nameTag(p, row.person, cx, y, r.w / cols - 8, size, opts);
    });
  }

  for (let d = 0; d < DESK_COUNT; d++) {
    const r = R(deskRect(d));
    p.rect(r.x, r.y, r.w, r.h, { sw: 2.2 });
    const pair = [0, 1].map((s) => data.participants.find((q) => q.seat === `d${d}-${s}`));
    const y = r.y + r.h / 2 + 8;
    if (pair[0] && pair[1]) {
      pair.forEach((person, s) => nameTag(p, person, r.x + r.w * (0.25 + 0.5 * s), y, r.w / 2 - 6, 21, opts));
    } else {
      const person = pair[0] || pair[1];
      if (person) nameTag(p, person, r.x + r.w / 2, y, r.w - 10, 23, opts);
    }
  }
  return top + PLAN.h * scale;
}

function wrapNames(p, names, width, size) {
  const lines = [];
  let cur = '';
  names.forEach((name, i) => {
    const piece = i < names.length - 1 ? `${name},` : name;
    const next = cur ? `${cur}  ${piece}` : piece;
    if (cur && p.measure(next, size, 500) > width) {
      lines.push(cur);
      cur = piece;
    } else cur = next;
  });
  lines.push(cur);
  return lines;
}

// 시간표 영역을 "블록" 목록으로 만듭니다
function scheduleBlocks(p, data, opts, k) {
  const size = 22 * k;
  const lh = 36 * k;
  const listeningRows = data.listening.map((s) => ({
    label: `* 청음 (${[s.group, s.time || '      ', s.room || '    '].join(' / ')}) :`,
    names: listeningMembers(data, s).map((q) => q.name),
    note: s.note,
  }));
  const pianoRows = data.piano.map((s) => ({
    label: `* 피아노 ${s.name} (${s.time ? ` ${s.time} ` : '          '}) :`,
    names: pianoMembers(data, s).map((q) => (opts.showUniv && q.pianoGroup ? `${q.name}(${q.pianoGroup})` : q.name)),
    note: '',
  }));
  const rows = [...listeningRows, ...pianoRows];
  const labelW = Math.min(360, Math.max(0, ...rows.map((r) => p.measure(r.label, size, 500))));
  const nameX = 50 + labelW + 16;
  const width = 950 - nameX - 6;

  const rowBlock = (r) => {
    const lines = wrapNames(p, r.names, width, size);
    const h = lines.length * lh + (r.note ? 24 * k : 0) + 4 * k;
    return {
      h,
      draw(y) {
        const ls = p.fit(r.label, labelW + 2, size, 500);
        p.text(50, y + lh * 0.72, r.label, { size: ls });
        lines.forEach((line, i) => {
          const base = y + i * lh + lh * 0.72;
          p.text(nameX + 4, base, line, { size: p.fit(line, width, size, 500), weight: 500 });
          p.line(nameX, base + 8 * k, 950, base + 8 * k);
        });
        if (r.note) p.text(nameX + 8, y + lines.length * lh + 16 * k, r.note, { size: 17 * k, color: SOFT });
      },
    };
  };
  const head = (text) => ({
    h: 44 * k,
    keepWithNext: true,
    draw(y) { p.text(68, y + 32 * k, text, { size: 30 * k, weight: 800, color: PINK }); },
  });
  const gap = (h) => ({ h: h * k, draw() {} });

  const blocks = [];
  const roomNames = [...new Set(data.listening.map((s) => s.room).filter(Boolean))];
  if (listeningRows.length) {
    if (roomNames.length === 1) blocks.push(head(roomNames[0]));
    blocks.push(...listeningRows.map(rowBlock));
  }
  if (pianoRows.length) {
    blocks.push(gap(18));
    if (data.pianoPlace) blocks.push(head(data.pianoPlace));
    blocks.push(...pianoRows.map(rowBlock));
  }
  if (data.notice?.trim()) {
    blocks.push(gap(16));
    for (const raw of data.notice.trim().split('\n')) {
      blocks.push({ h: 28 * k, draw(y) { p.text(50, y + 20 * k, raw, { size: p.fit(raw, 900, 19 * k), color: SOFT }); } });
    }
  }
  return blocks;
}

function header(p, exam, settings, opts) {
  const { data } = exam;
  const place = data.placeName || settings.placeName;
  p.text(56, 66, place, { size: 30, weight: 700 });
  const dx = 56 + p.measure(place, 30, 700) + 34;
  const date = shortDate(exam.exam_date);
  p.text(dx, 70, date, { size: 46, weight: 700 });
  let x = dx + p.measure(date, 46, 700) + 10;
  p.text(x, 68, `(${weekday(exam.exam_date)})`, { size: 22, color: SOFT });
  x += 62;
  if (opts.showMarks) {
    (settings.markLabels || []).forEach((label, i) => {
      if (!data.participants.some((q) => q.marks?.[i])) return;
      p.dot(x, 58, 6, DOTS[i]);
      p.text(x + 12, 65, label, { size: 18, color: SOFT });
      x += 26 + p.measure(label, 18, 400) + 10;
    });
  }
  const title = exam.title || '';
  p.text(950, 66, title, { size: p.fit(title, Math.max(60, 950 - x - 20), 22, 600), weight: 600, anchor: 'end', color: SOFT });
}

function rosterPages(exam, opts, measure) {
  const { data } = exam;
  const cols = [
    { title: '이름', x: 56, w: 150, get: (q) => q.name },
    { title: '학년', x: 216, w: 70, get: (q) => q.grade || '' },
    { title: '작곡·화성 자리', x: 296, w: 150, get: (q) => seatLabel(q.seat) },
    {
      title: '청음', x: 456, w: 300,
      get: (q) => data.listening.filter((s) => q.listening.includes(s.group))
        .map((s) => `${s.group}${s.time ? ` ${s.time}` : ''}`).join(', '),
    },
    {
      title: '피아노', x: 766, w: 184,
      get: (q) => {
        const s = data.piano.find((t) => t.id === q.pianoSlot);
        return s ? `${s.name}조${s.time ? ` ${s.time}` : ''}` : '';
      },
    },
  ];
  const people = [...data.participants].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const per = 38;
  const pages = [];
  for (let start = 0; start < people.length; start += per) {
    const p = painter(measure);
    p.text(56, 70, `학생별 일정표  ${shortDate(exam.exam_date)}`, { size: 32, weight: 800 });
    for (const c of cols) p.text(c.x, 122, c.title, { size: 19, weight: 700, color: SOFT });
    p.line(50, 134, 950, 134, { sw: 2.4 });
    people.slice(start, start + per).forEach((q, i) => {
      const y = 134 + i * 32;
      for (const c of cols) {
        const v = c.get(q);
        p.text(c.x, y + 23, v, { size: p.fit(v, c.w, 19), weight: c.title === '이름' ? 700 : 400 });
      }
      p.line(50, y + 32, 950, y + 32, { stroke: '#c9cddb', sw: 1 });
    });
    pages.push(p.items);
  }
  return pages;
}

/** @returns {Array<Array<object>>} 페이지별 그리기 명령 */
export function buildSheet(exam, settings, opts = {}, measure = estimateText) {
  const o = { showMarks: true, showGrade: false, showUniv: false, roster: false, ...opts };
  const { data } = exam;
  const first = painter(measure);
  header(first, exam, settings, o);
  const planBottom = drawPlan(first, data, o, 96);

  const startY = planBottom + 30;
  const avail = PAGE.h - 36 - startY;
  let k = 1;
  let blocks = scheduleBlocks(first, data, o, k);
  const total = () => blocks.reduce((n, b) => n + b.h, 0);
  // 여백이 남으면 키우고(최대 1.2배), 넘치면 줄입니다
  while (total() < avail * 0.9 && k < 1.2) {
    const next = scheduleBlocks(first, data, o, k + 0.05);
    if (next.reduce((n, b) => n + b.h, 0) > avail) break;
    k += 0.05;
    blocks = next;
  }
  for (let i = 0; i < 8 && total() > avail && k > 0.66; i++) {
    k = Math.max(0.66, k * Math.max(0.9, avail / total()));
    blocks = scheduleBlocks(first, data, o, k);
  }

  const pages = [first.items];
  let target = first;
  let y = startY;
  let limit = PAGE.h - 30;
  blocks.forEach((b, i) => {
    const need = b.h + (b.keepWithNext ? blocks[i + 1]?.h || 0 : 0);
    if (y + need > limit) {
      const np = painter(measure);
      pages.push(np.items);
      target = np;
      y = 60;
    }
    if (target !== first) {
      // 다음 페이지에서는 좌표만 새 그림판으로 옮깁니다
      const before = first.items.length;
      b.draw(y);
      target.items.push(...first.items.splice(before));
    } else b.draw(y);
    y += b.h;
  });

  if (o.roster) pages.push(...rosterPages(exam, o, measure));
  return pages;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n = (v) => Math.round(v * 100) / 100;

export function toSVG(items) {
  const body = items.map((i) => {
    if (i.t === 'rect') return `<rect x="${n(i.x)}" y="${n(i.y)}" width="${n(i.w)}" height="${n(i.h)}" fill="${i.fill}" stroke="${i.stroke}" stroke-width="${i.sw}"/>`;
    if (i.t === 'line') return `<line x1="${n(i.x1)}" y1="${n(i.y1)}" x2="${n(i.x2)}" y2="${n(i.y2)}" stroke="${i.stroke}" stroke-width="${i.sw}"/>`;
    if (i.t === 'circle') return `<circle cx="${n(i.cx)}" cy="${n(i.cy)}" r="${n(i.r)}" fill="${i.fill}"/>`;
    return `<text x="${n(i.x)}" y="${n(i.y)}" font-size="${n(i.size)}" font-weight="${i.weight}" fill="${i.color}" text-anchor="${i.anchor}" xml:space="preserve">${esc(i.text)}</text>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAGE.w} ${PAGE.h}" font-family="${esc(FONT)}"><rect width="${PAGE.w}" height="${PAGE.h}" fill="#fff"/>${body}</svg>`;
}

export function drawCanvas(items, scale = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE.w * scale;
  canvas.height = PAGE.h * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, PAGE.w, PAGE.h);
  for (const i of items) {
    if (i.t === 'rect') {
      if (i.fill !== 'none') { ctx.fillStyle = i.fill; ctx.fillRect(i.x, i.y, i.w, i.h); }
      ctx.strokeStyle = i.stroke; ctx.lineWidth = i.sw; ctx.strokeRect(i.x, i.y, i.w, i.h);
    } else if (i.t === 'line') {
      ctx.strokeStyle = i.stroke; ctx.lineWidth = i.sw;
      ctx.beginPath(); ctx.moveTo(i.x1, i.y1); ctx.lineTo(i.x2, i.y2); ctx.stroke();
    } else if (i.t === 'circle') {
      ctx.fillStyle = i.fill;
      ctx.beginPath(); ctx.arc(i.cx, i.cy, i.r, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.font = `${i.weight} ${i.size}px ${FONT}`;
      ctx.fillStyle = i.color;
      ctx.textAlign = i.anchor === 'middle' ? 'center' : i.anchor === 'end' ? 'right' : 'left';
      ctx.fillText(i.text, i.x, i.y);
    }
  }
  return canvas;
}
