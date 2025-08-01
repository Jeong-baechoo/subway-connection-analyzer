/**
 * 직선 교차점 계산 유틸리티
 * 역 마커와 폴리라인의 교차점을 구하여 정확한 역 좌표를 추출
 */

export interface Point {
  x: number;
  y: number;
}

export interface Line {
  start: Point;
  end: Point;
}

/**
 * 두 직선의 교차점 계산
 */
export const findLineIntersection = (line1: Line, line2: Line): Point | null => {
  const x1 = line1.start.x, y1 = line1.start.y;
  const x2 = line1.end.x, y2 = line1.end.y;
  const x3 = line2.start.x, y3 = line2.start.y;
  const x4 = line2.end.x, y4 = line2.end.y;

  const denominator = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  
  if (Math.abs(denominator) < 1e-10) {
    return null; // 평행선 또는 동일선
  }

  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denominator;
  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denominator;

  // 교차점 계산
  const intersectionX = x1 + t * (x2 - x1);
  const intersectionY = y1 + t * (y2 - y1);

  return { x: intersectionX, y: intersectionY };
};

/**
 * 점이 선분 위에 있는지 확인 (여유값 포함)
 */
export const isPointOnSegment = (point: Point, segment: Line, tolerance: number = 1e-6): boolean => {
  const minX = Math.min(segment.start.x, segment.end.x) - tolerance;
  const maxX = Math.max(segment.start.x, segment.end.x) + tolerance;
  const minY = Math.min(segment.start.y, segment.end.y) - tolerance;
  const maxY = Math.max(segment.start.y, segment.end.y) + tolerance;
  
  return point.x >= minX && point.x <= maxX && point.y >= minY && point.y <= maxY;
};

/**
 * 역 마커와 폴리라인 세그먼트들의 교차점 찾기
 */
export const findStationOnPolyline = (stationMarker: Line, polylineSegments: Line[]): Point | null => {
  for (const segment of polylineSegments) {
    const intersection = findLineIntersection(stationMarker, segment);
    if (intersection) {
      // 교차점이 폴리라인 세그먼트 위에 있는지 확인
      if (isPointOnSegment(intersection, segment)) {
        return intersection;
      }
    }
  }
  return null;
};

/**
 * 두 점 사이의 거리 계산
 */
export const calculateDistance = (p1: Point, p2: Point): number => {
  return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
};