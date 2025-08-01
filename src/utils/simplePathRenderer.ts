/**
 * 다익스트라 결과를 간단한 직선으로 연결하는 경로 렌더러
 */

import * as d3 from 'd3';
import { getMultipleStationCoordinates, identifyTransferPoints } from './coordinateResolver';

export interface SimplePathOptions {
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
 * 다익스트라 결과 배열을 받아서 역들을 직선으로 연결
 */
export const renderSimplePath = (
  svgElement: SVGSVGElement,
  stationNames: string[],
  options: SimplePathOptions = {}
) => {
  console.log('🚇 간단 경로 렌더링 시작:', stationNames);
  
  const {
    pathColor = '#FF6B6B',
    pathWidth = 8,
    showStationMarkers = true,
    markerSize = 6,
    startMarkerColor = '#28a745',
    endMarkerColor = '#dc3545',
    transferMarkerColor = '#FF6B35',
    animationDuration = 1500,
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
  mainGroup.selectAll('.simple-path-layer').remove();
  
  // 새 경로 레이어 생성
  const pathLayer = mainGroup.append('g')
    .attr('class', 'simple-path-layer');

  // 역 좌표 가져오기 (환승역은 환승 마커 좌표 우선 사용)
  const pathCoordinates: Array<{
    name: string;
    x: number;
    y: number;
    isTransfer: boolean;
  }> = getMultipleStationCoordinates(stationNames);
  
  // 누락된 역 로깅
  const missingStations = stationNames.filter(name => 
    !pathCoordinates.find(coord => coord.name === name)
  );
  if (missingStations.length > 0) {
    console.warn('⚠️ 좌표를 찾을 수 없는 역:', missingStations);
  }

  console.log(`📍 좌표를 찾은 역: ${pathCoordinates.length}/${stationNames.length}개`);

  if (pathCoordinates.length < 2) {
    console.error('❌ 연결할 역이 충분하지 않음');
    return;
  }

  // 선 생성을 위한 path 데이터
  const lineGenerator = d3.line<{x: number, y: number, name: string, isTransfer: boolean}>()
    .x(d => d.x)
    .y(d => d.y)
    .curve(d3.curveLinear); // 직선 연결

  const pathData = lineGenerator(pathCoordinates);

  if (!pathData) {
    console.error('❌ 경로 데이터 생성 실패');
    return;
  }

  // 메인 경로 라인 그리기
  const pathLine = pathLayer.append('path')
    .attr('class', 'simple-path-line')
    .attr('d', pathData)
    .attr('fill', 'none')
    .attr('stroke', pathColor)
    .attr('stroke-width', pathWidth)
    .attr('stroke-linejoin', 'round')
    .attr('stroke-linecap', 'round')
    .style('filter', `drop-shadow(0 0 8px ${pathColor}80)`)
    .style('opacity', 0);

  // 애니메이션으로 경로 그리기
  const totalLength = (pathLine.node() as SVGPathElement).getTotalLength();
  
  pathLine
    .attr('stroke-dasharray', `${totalLength} ${totalLength}`)
    .attr('stroke-dashoffset', totalLength)
    .transition()
    .duration(animationDuration)
    .ease(d3.easeLinear)
    .attr('stroke-dashoffset', 0)
    .style('opacity', 1);

  // 역 마커 추가
  if (showStationMarkers) {
    addStationMarkers(pathLayer, pathCoordinates, {
      markerSize,
      startMarkerColor,
      endMarkerColor,
      transferMarkerColor,
      showStationLabels,
      animationDelay: animationDuration * 0.7
    });
  }

  console.log(`✅ 간단 경로 렌더링 완료: ${pathCoordinates.length}개 역 연결`);
  
  return {
    pathCoordinates,
    pathLayer,
    pathLine
  };
};

/**
 * 역 마커들 추가
 */
const addStationMarkers = (
  pathLayer: d3.Selection<SVGGElement, unknown, null, undefined>,
  pathCoordinates: Array<{name: string, x: number, y: number, isTransfer: boolean}>,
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

  // 각 역에 마커 추가
  pathCoordinates.forEach((station, index) => {
    const isStart = index === 0;
    const isEnd = index === pathCoordinates.length - 1;
    const isTransfer = station.isTransfer;
    
    let markerColor = transferMarkerColor;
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
      markerRadius = markerSize * 1.3; // 환승역은 조금 더 크게
      markerLabel = '';
    } else {
      markerColor = '#999'; // 일반역은 회색
      markerRadius = markerSize * 0.8; // 일반역은 조금 작게
    }

    // 마커 원
    const markerClass = isStart ? 'start' : isEnd ? 'end' : isTransfer ? 'transfer' : 'regular';
    const marker = pathLayer.append('circle')
      .attr('class', `simple-path-marker ${markerClass}`)
      .attr('cx', station.x)
      .attr('cy', station.y)
      .attr('r', 0)
      .attr('fill', markerColor)
      .attr('stroke', isTransfer ? '#FFD700' : '#fff') // 환승역은 금색 테두리
      .attr('stroke-width', isTransfer ? 3 : 2) // 환승역은 두꺼운 테두리
      .style('filter', `drop-shadow(0 0 ${isTransfer ? 8 : 6}px ${markerColor}80)`)
      .style('opacity', 0);

    // 애니메이션으로 마커 표시
    marker
      .transition()
      .duration(400)
      .delay(animationDelay + index * 50)
      .attr('r', markerRadius)
      .style('opacity', 1);

    // 출발/도착 라벨
    if ((isStart || isEnd) && markerLabel) {
      pathLayer.append('text')
        .attr('class', `simple-path-label ${isStart ? 'start' : 'end'}`)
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
        .attr('class', 'simple-path-station-label')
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

    // 마커 호버 효과
    marker
      .on('mouseover', function() {
        d3.select(this)
          .transition()
          .duration(200)
          .attr('r', markerRadius * 1.2);
      })
      .on('mouseout', function() {
        d3.select(this)
          .transition()
          .duration(200)
          .attr('r', markerRadius);
      });

    // 툴팁
    const tooltipText = `${station.name}${isTransfer ? ' [환승역]' : ''} (${station.x.toFixed(1)}, ${station.y.toFixed(1)})`;
    marker.append('title')
      .text(tooltipText);
  });
};

/**
 * 간단 경로 제거
 */
export const removeSimplePath = (svgElement: SVGSVGElement) => {
  const svg = d3.select(svgElement);
  svg.selectAll('.simple-path-layer').remove();
  console.log('🗑️ 간단 경로 제거 완료');
};

/**
 * 경로 하이라이트 (기존 경로를 어둡게 하고 새 경로 강조)
 */
export const highlightSimplePath = (
  svgElement: SVGSVGElement,
  stationNames: string[],
  options: SimplePathOptions = {}
) => {
  const svg = d3.select(svgElement);
  const mainGroup = svg.select('.main-group');
  
  // 기존 요소들 어둡게
  mainGroup.selectAll('*:not(.simple-path-layer):not(.simple-path-layer *)')
    .transition()
    .duration(500)
    .style('opacity', 0.3);
  
  // 새 경로 렌더링
  return renderSimplePath(svgElement, stationNames, {
    pathColor: '#FF6B6B',
    pathWidth: 10,
    showStationMarkers: true,
    animationDuration: 2000,
    ...options
  });
};