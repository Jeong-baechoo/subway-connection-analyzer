/**
 * SVG에서 역 마커와 폴리라인을 추출하여 정확한 역 좌표를 계산
 */

import { Point, Line, findStationOnPolyline } from './lineIntersection';

export interface StationMarker {
  lineNumber: string;
  stationName: string;
  markerLine: Line;
  polylinePosition?: Point;
}

export interface PolylineData {
  lineNumber: string;
  segments: Line[];
  className: string;
}

/**
 * SVG에서 역 마커 라인들 추출 (S1, S2, ... S9 클래스)
 */
export const extractStationMarkers = (svgContent: string): StationMarker[] => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgContent, 'image/svg+xml');
  const markers: StationMarker[] = [];

  // S1부터 S9까지 각 노선의 역 마커 추출
  for (let i = 1; i <= 9; i++) {
    const lineClass = `S${i}`;
    const markerLines = doc.querySelectorAll(`line.${lineClass}`);
    
    markerLines.forEach((lineElement, index) => {
      const x1 = parseFloat(lineElement.getAttribute('x1') || '0');
      const y1 = parseFloat(lineElement.getAttribute('y1') || '0');
      const x2 = parseFloat(lineElement.getAttribute('x2') || '0');
      const y2 = parseFloat(lineElement.getAttribute('y2') || '0');

      const markerLine: Line = {
        start: { x: x1, y: y1 },
        end: { x: x2, y: y2 }
      };

      // 근처 텍스트에서 역 이름 찾기
      const stationName = findNearbyStationName(doc, x2, y2);

      markers.push({
        lineNumber: i.toString(),
        stationName: stationName || `${i}호선_역${index + 1}`,
        markerLine
      });
    });
  }

  return markers;
};

/**
 * SVG에서 폴리라인 데이터 추출
 */
export const extractPolylineData = (svgContent: string): PolylineData[] => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgContent, 'image/svg+xml');
  const polylines: PolylineData[] = [];

  // 각 노선의 폴리라인 추출 (L1, L2, ... L9 클래스 또는 다른 패턴)
  for (let i = 1; i <= 9; i++) {
    const lineClass = `L${i}`;
    const polylineElements = doc.querySelectorAll(`polyline.${lineClass}, path.${lineClass}`);
    
    polylineElements.forEach(element => {
      const segments = parsePolylineToSegments(element);
      if (segments.length > 0) {
        polylines.push({
          lineNumber: i.toString(),
          segments,
          className: lineClass
        });
      }
    });
  }

  return polylines;
};

/**
 * 폴리라인 또는 패스 요소를 선분들로 변환
 */
const parsePolylineToSegments = (element: Element): Line[] => {
  const segments: Line[] = [];

  if (element.tagName === 'polyline') {
    const points = element.getAttribute('points');
    if (points) {
      const coords = points.trim().split(/[\s,]+/).map(Number);
      for (let i = 0; i < coords.length - 3; i += 2) {
        segments.push({
          start: { x: coords[i], y: coords[i + 1] },
          end: { x: coords[i + 2], y: coords[i + 3] }
        });
      }
    }
  } else if (element.tagName === 'path') {
    // 간단한 path parsing (L 명령어만 처리)
    const d = element.getAttribute('d');
    if (d) {
      const commands = d.match(/[ML][\d\s,.,-]+/g);
      let currentPoint: Point | null = null;
      
      commands?.forEach(command => {
        const type = command[0];
        const coords = command.slice(1).trim().split(/[\s,]+/).map(Number);
        
        if (type === 'M') {
          currentPoint = { x: coords[0], y: coords[1] };
        } else if (type === 'L' && currentPoint) {
          const nextPoint = { x: coords[0], y: coords[1] };
          segments.push({
            start: { ...currentPoint },
            end: { ...nextPoint }
          });
          currentPoint = nextPoint;
        }
      });
    }
  }

  return segments;
};

/**
 * 주어진 좌표 근처의 텍스트에서 역 이름 찾기
 */
const findNearbyStationName = (doc: Document, x: number, y: number, searchRadius: number = 50): string | null => {
  const textElements = doc.querySelectorAll('text');
  let closestText: Element | null = null;
  let minDistance = Infinity;

  textElements.forEach(textElement => {
    const textX = parseFloat(textElement.getAttribute('x') || '0');
    const textY = parseFloat(textElement.getAttribute('y') || '0');
    const distance = Math.sqrt(Math.pow(x - textX, 2) + Math.pow(y - textY, 2));
    
    if (distance < searchRadius && distance < minDistance) {
      minDistance = distance;
      closestText = textElement;
    }
  });

  return closestText ? (closestText as any).textContent?.trim() || null : null;
};

/**
 * 역 마커와 폴리라인을 매칭하여 정확한 역 좌표 계산
 */
export const calculateStationCoordinates = (
  stationMarkers: StationMarker[], 
  polylineData: PolylineData[]
): { [stationName: string]: Point } => {
  const coordinates: { [stationName: string]: Point } = {};

  stationMarkers.forEach(marker => {
    // 같은 호선의 폴리라인 찾기
    const matchingPolyline = polylineData.find(poly => poly.lineNumber === marker.lineNumber);
    
    if (matchingPolyline) {
      const intersection = findStationOnPolyline(marker.markerLine, matchingPolyline.segments);
      if (intersection) {
        coordinates[marker.stationName] = intersection;
        console.log(`${marker.stationName} (${marker.lineNumber}호선): (${intersection.x.toFixed(2)}, ${intersection.y.toFixed(2)})`);
      }
    }
  });

  return coordinates;
};