/**
 * 폴리라인 기반 경로 렌더러
 * 각 역의 좌표가 속한 폴리라인 구간을 찾아서 실제 노선을 따라 연결
 */

import * as d3 from 'd3';
import { getMultipleStationCoordinates, identifyTransferPoints } from './coordinateResolver';

export interface PolylinePathOptions {
  pathColor?: string;
  pathWidth?: number;
  showStationMarkers?: boolean;
  markerSize?: number;
  startMarkerColor?: string;
  endMarkerColor?: string;
  transferMarkerColor?: string;
  animationDuration?: number;
  showStationLabels?: boolean;
}

/**
 * 폴리라인 구간 정보
 */
interface PolylineSegment {
  polylineElement: SVGPolylineElement;
  points: Array<{x: number, y: number}>;
  lineClass: string;
  startIndex: number;
  endIndex: number;
}

/**
 * 다익스트라 결과를 폴리라인 기반으로 렌더링
 */
export const renderPolylinePath = (
  svgElement: SVGSVGElement,
  stationNames: string[],
  options: PolylinePathOptions = {}
) => {
  console.log('🚇 폴리라인 기반 경로 렌더링 시작:', stationNames);
  
  const {
    pathColor = '#FF6B6B',
    pathWidth = 8,
    showStationMarkers = true,
    markerSize = 6,
    startMarkerColor = '#28a745',
    endMarkerColor = '#dc3545',
    transferMarkerColor = '#FF6B35',
    animationDuration = 2000,
    showStationLabels = false
  } = options;

  if (!svgElement || !stationNames || stationNames.length < 2) {
    console.error('❌ 유효하지 않은 파라미터');
    return;
  }

  const svg = d3.select(svgElement);
  
  // 메인 그룹 찾기
  let mainGroup = svg.select('.main-group');
  if (mainGroup.empty()) {
    mainGroup = svg.select('g');
  }
  if (mainGroup.empty()) {
    mainGroup = svg as any;
  }

  // 기존 경로 제거
  mainGroup.selectAll('.polyline-path-layer').remove();
  
  // 새 경로 레이어 생성
  const pathLayer = mainGroup.append('g')
    .attr('class', 'polyline-path-layer');

  // 역 좌표 가져오기
  const stationCoordinates = getMultipleStationCoordinates(stationNames);
  
  if (stationCoordinates.length < 2) {
    console.error('❌ 연결할 역이 충분하지 않음');
    return;
  }

  console.log(`📍 역 좌표: ${stationCoordinates.length}개`);

  // SVG에서 모든 폴리라인 요소 가져오기
  const allPolylines = svg.selectAll('polyline').nodes() as SVGPolylineElement[];
  console.log(`📊 전체 폴리라인: ${allPolylines.length}개`);

  // 각 역 쌍에 대해 연결 구간 찾기
  const pathSegments: PolylineSegment[] = [];
  
  for (let i = 0; i < stationCoordinates.length - 1; i++) {
    const fromStation = stationCoordinates[i];
    const toStation = stationCoordinates[i + 1];
    
    console.log(`🔍 구간 분석: ${fromStation.name} → ${toStation.name}`);
    
    // 두 역을 연결하는 폴리라인 구간 찾기
    const segment = findPolylineSegment(allPolylines, fromStation, toStation);
    
    if (segment) {
      pathSegments.push(segment);
      console.log(`✅ 폴리라인 구간 발견: ${segment.lineClass}, ${segment.points.length}개 점`);
    } else {
      console.warn(`⚠️ 폴리라인 구간을 찾을 수 없음: ${fromStation.name} → ${toStation.name}`);
      
      // 폴리라인을 찾을 수 없으면 직선으로 연결
      pathSegments.push({
        polylineElement: null as any,
        points: [{x: fromStation.x, y: fromStation.y}, {x: toStation.x, y: toStation.y}],
        lineClass: 'direct',
        startIndex: 0,
        endIndex: 1
      });
    }
  }

  console.log(`📏 총 ${pathSegments.length}개 구간으로 경로 구성`);

  // 각 구간을 순차적으로 렌더링
  let totalDelay = 0;
  
  pathSegments.forEach((segment, index) => {
    const segmentDelay = totalDelay;
    totalDelay += animationDuration / pathSegments.length;
    
    renderPolylineSegment(pathLayer, segment, {
      pathColor,
      pathWidth,
      animationDelay: segmentDelay,
      animationDuration: animationDuration / pathSegments.length
    });
  });

  // 역 마커 추가
  if (showStationMarkers) {
    setTimeout(() => {
      addStationMarkersOnPolyline(pathLayer, stationCoordinates, {
        markerSize,
        startMarkerColor,
        endMarkerColor,
        transferMarkerColor,
        showStationLabels,
        animationDelay: animationDuration * 0.8
      });
    }, animationDuration * 0.6);
  }

  console.log(`✅ 폴리라인 경로 렌더링 완료: ${stationCoordinates.length}개 역, ${pathSegments.length}개 구간`);
  
  return {
    stationCoordinates,
    pathSegments,
    pathLayer
  };
};

/**
 * 두 역을 연결하는 폴리라인 구간 찾기
 */
const findPolylineSegment = (
  polylines: SVGPolylineElement[],
  fromStation: {name: string, x: number, y: number, isTransfer: boolean},
  toStation: {name: string, x: number, y: number, isTransfer: boolean}
): PolylineSegment | null => {
  
  const threshold = 200; // 역과 폴리라인 사이의 허용 거리
  
  for (const polyline of polylines) {
    const pointsStr = polyline.getAttribute('points');
    const lineClass = polyline.getAttribute('class') || '';
    
    if (!pointsStr) continue;
    
    const points = parsePolylinePoints(pointsStr);
    if (points.length < 2) continue;
    
    // 두 역이 모두 이 폴리라인 근처에 있는지 확인
    const fromIndex = findClosestPointOnPolyline(points, fromStation, threshold);
    const toIndex = findClosestPointOnPolyline(points, toStation, threshold);
    
    if (fromIndex !== -1 && toIndex !== -1) {
      // 구간 추출 (시작과 끝 인덱스 정렬)
      const startIndex = Math.min(fromIndex, toIndex);
      const endIndex = Math.max(fromIndex, toIndex);
      
      // 해당 구간의 점들 추출
      const segmentPoints = points.slice(startIndex, endIndex + 1);
      
      // 시작점과 끝점을 정확한 역 좌표로 교체
      if (fromIndex < toIndex) {
        segmentPoints[0] = {x: fromStation.x, y: fromStation.y};
        segmentPoints[segmentPoints.length - 1] = {x: toStation.x, y: toStation.y};
      } else {
        segmentPoints[0] = {x: toStation.x, y: toStation.y};
        segmentPoints[segmentPoints.length - 1] = {x: fromStation.x, y: fromStation.y};
      }
      
      return {
        polylineElement: polyline,
        points: segmentPoints,
        lineClass,
        startIndex,
        endIndex
      };
    }
  }
  
  return null;
};

/**
 * 폴리라인에서 주어진 점에 가장 가까운 점의 인덱스 찾기
 */
const findClosestPointOnPolyline = (
  polylinePoints: Array<{x: number, y: number}>,
  targetPoint: {x: number, y: number},
  threshold: number
): number => {
  
  let closestIndex = -1;
  let minDistance = Infinity;
  
  polylinePoints.forEach((point, index) => {
    const distance = Math.sqrt(
      Math.pow(point.x - targetPoint.x, 2) + 
      Math.pow(point.y - targetPoint.y, 2)
    );
    
    if (distance < minDistance && distance <= threshold) {
      minDistance = distance;
      closestIndex = index;
    }
  });
  
  return closestIndex;
};

/**
 * points 문자열을 좌표 배열로 파싱
 */
const parsePolylinePoints = (pointsStr: string): Array<{x: number, y: number}> => {
  const coords: Array<{x: number, y: number}> = [];
  const values = pointsStr.trim().split(/[\s,]+/);
  
  for (let i = 0; i < values.length - 1; i += 2) {
    const x = parseFloat(values[i]);
    const y = parseFloat(values[i + 1]);
    
    if (!isNaN(x) && !isNaN(y)) {
      coords.push({x, y});
    }
  }
  
  return coords;
};

/**
 * 폴리라인 구간 렌더링
 */
const renderPolylineSegment = (
  pathLayer: d3.Selection<SVGGElement, unknown, null, undefined>,
  segment: PolylineSegment,
  options: {
    pathColor: string;
    pathWidth: number;
    animationDelay: number;
    animationDuration: number;
  }
) => {
  const { pathColor, pathWidth, animationDelay, animationDuration } = options;
  
  // 점들을 path 데이터로 변환
  const pathData = `M ${segment.points.map(p => `${p.x},${p.y}`).join(' L ')}`;
  
  const segmentPath = pathLayer.append('path')
    .attr('class', `polyline-segment ${segment.lineClass}`)
    .attr('d', pathData)
    .attr('fill', 'none')
    .attr('stroke', pathColor)
    .attr('stroke-width', pathWidth)
    .attr('stroke-linejoin', 'round')
    .attr('stroke-linecap', 'round')
    .style('filter', `drop-shadow(0 0 8px ${pathColor}80)`)
    .style('opacity', 0);

  // 애니메이션
  const totalLength = (segmentPath.node() as SVGPathElement).getTotalLength();
  
  segmentPath
    .attr('stroke-dasharray', `${totalLength} ${totalLength}`)
    .attr('stroke-dashoffset', totalLength)
    .transition()
    .delay(animationDelay)
    .duration(animationDuration)
    .ease(d3.easeLinear)
    .attr('stroke-dashoffset', 0)
    .style('opacity', 1);
};

/**
 * 폴리라인 상의 역 마커들 추가
 */
const addStationMarkersOnPolyline = (
  pathLayer: d3.Selection<SVGGElement, unknown, null, undefined>,
  stationCoordinates: Array<{name: string, x: number, y: number, isTransfer: boolean}>,
  options: {
    markerSize: number;
    startMarkerColor: string;
    endMarkerColor: string;
    transferMarkerColor: string;
    showStationLabels: boolean;
    animationDelay: number;
  }
) => {
  const {
    markerSize,
    startMarkerColor,
    endMarkerColor,
    transferMarkerColor,
    showStationLabels,
    animationDelay
  } = options;

  stationCoordinates.forEach((station, index) => {
    const isStart = index === 0;
    const isEnd = index === stationCoordinates.length - 1;
    const isTransfer = station.isTransfer;
    
    let markerColor = '#999';
    let markerRadius = markerSize;
    let markerLabel = '';
    
    if (isStart) {
      markerColor = startMarkerColor;
      markerRadius = markerSize * 1.8;
      markerLabel = '출발';
    } else if (isEnd) {
      markerColor = endMarkerColor;
      markerRadius = markerSize * 1.8;
      markerLabel = '도착';
    } else if (isTransfer) {
      markerColor = transferMarkerColor;
      markerRadius = markerSize * 1.3;
    } else {
      markerRadius = markerSize * 0.8;
    }

    // 마커 원
    const marker = pathLayer.append('circle')
      .attr('class', `polyline-marker ${isStart ? 'start' : isEnd ? 'end' : isTransfer ? 'transfer' : 'regular'}`)
      .attr('cx', station.x)
      .attr('cy', station.y)
      .attr('r', 0)
      .attr('fill', markerColor)
      .attr('stroke', isTransfer ? '#FFD700' : '#fff')
      .attr('stroke-width', isTransfer ? 3 : 2)
      .style('filter', `drop-shadow(0 0 ${isTransfer ? 8 : 6}px ${markerColor}80)`)
      .style('opacity', 0);

    // 애니메이션
    marker
      .transition()
      .duration(400)
      .delay(animationDelay + index * 50)
      .attr('r', markerRadius)
      .style('opacity', 1);

    // 출발/도착 라벨
    if ((isStart || isEnd) && markerLabel) {
      pathLayer.append('text')
        .attr('class', `polyline-label ${isStart ? 'start' : 'end'}`)
        .attr('x', station.x)
        .attr('y', station.y + 1)
        .attr('text-anchor', 'middle')
        .attr('dominant-baseline', 'middle')
        .attr('fill', '#fff')
        .attr('font-size', '10px')
        .attr('font-weight', 'bold')
        .style('opacity', 0)
        .text(markerLabel)
        .transition()
        .duration(400)
        .delay(animationDelay + index * 50 + 200)
        .style('opacity', 1);
    }

    // 역 이름 라벨 (옵션)
    if (showStationLabels) {
      pathLayer.append('text')
        .attr('class', 'polyline-station-label')
        .attr('x', station.x + markerRadius + 5)
        .attr('y', station.y + 3)
        .attr('font-size', '12px')
        .attr('fill', '#333')
        .attr('font-weight', 'bold')
        .style('opacity', 0)
        .text(station.name)
        .transition()
        .duration(400)
        .delay(animationDelay + index * 50 + 300)
        .style('opacity', 1);
    }

    // 툴팁
    const tooltipText = `${station.name}${isTransfer ? ' [환승역]' : ''} (${station.x.toFixed(1)}, ${station.y.toFixed(1)})`;
    marker.append('title').text(tooltipText);
  });
};

/**
 * 폴리라인 경로 제거
 */
export const removePolylinePath = (svgElement: SVGSVGElement) => {
  const svg = d3.select(svgElement);
  svg.selectAll('.polyline-path-layer').remove();
  console.log('🗑️ 폴리라인 경로 제거 완료');
};