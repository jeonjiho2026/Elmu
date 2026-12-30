// 학원 도면 좌표 (1000 × 610). 화면의 좌석 배치와 인쇄물이 같은 좌표를 씁니다.
export const PLAN = { w: 1000, h: 610 };

export const ROOM_RECTS = {
  E: { x: 0, y: 0, w: 280, h: 135 },
  D: { x: 280, y: 0, w: 275, h: 135 },
  C: { x: 555, y: 0, w: 250, h: 135 },
  B: { x: 805, y: 0, w: 195, h: 375 },
  A: { x: 805, y: 375, w: 195, h: 235 },
  F: { x: 0, y: 475, w: 185, h: 135 },
  G: { x: 185, y: 475, w: 305, h: 135 },
};

// 가운데 복도의 왼쪽 벽
export const WALLS = [{ x1: 0, y1: 135, x2: 0, y2: 475 }];

export const deskRect = (i) => ({
  x: 100 + (i % 4) * 157.5,
  y: 250 + Math.floor(i / 4) * 68,
  w: 157.5,
  h: 68,
});
