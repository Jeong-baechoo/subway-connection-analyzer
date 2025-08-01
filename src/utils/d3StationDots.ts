/**
 * D3 기반 역 좌표 점 표시 유틸리티
 * React와의 충돌을 피하기 위해 순수 D3로 구현
 */

import * as d3 from 'd3';
import { getMultipleStationCoordinates, getTransferStationNames } from './coordinateResolver';
import mergedStationData from '../data/merged_seoul_subway_stations.json';

export interface StationDotsOptions {
  showLabels?: boolean;
  highlightedStations?: string[];
  dotSize?: number;
  dotColor?: string;
  highlightColor?: string;
  onStationClick?: (stationName: string, coordinates: { x: number, y: number }) => void;
}

/**
 * SVG에 역 좌표 점들을 D3로 추가
 */
export const addStationDots = (
  svgElement: SVGSVGElement,
  options: StationDotsOptions = {}
) => {
  console.log('🔍 addStationDots 호출됨', { svgElement, options });
  
  const {
    showLabels = false,
    highlightedStations = [],
    dotSize = 4,
    dotColor = '#ff0000',
    highlightColor = '#00ff00',
    onStationClick
  } = options;

  if (!svgElement) {
    console.error('❌ SVG 요소가 null입니다');
    return;
  }

  const svg = d3.select(svgElement);
  console.log('📊 SVG 요소 선택:', svg.node());
  
  // 메인 그룹 찾기 (transform이 적용되는 그룹)
  let mainGroup = svg.select('.main-group');
  if (mainGroup.empty()) {
    // .main-group이 없으면 첫 번째 g 요소 찾기
    mainGroup = svg.select('g');
    console.log('🔍 .main-group 없음, 첫 번째 g 요소 사용:', mainGroup.node());
  } else {
    console.log('✅ .main-group 발견:', mainGroup.node());
  }
  
  // 메인 그룹이 없으면 SVG에 직접 추가
  const targetGroup = mainGroup.empty() ? svg : mainGroup;
  console.log('🎯 타겟 그룹:', targetGroup.node());
  
  // 기존 점들 제거
  const existingLayers = targetGroup.selectAll('.station-dots-layer' as any);
  console.log('🗑️ 기존 레이어 수:', existingLayers.size());
  existingLayers.remove();
  
  // 새로운 레이어 생성 (메인 그룹 내부에)
  const dotsLayer = targetGroup.append('g')
    .attr('class', 'station-dots-layer')
    .style('pointer-events', 'all');
  
  console.log('➕ 새 레이어 생성:', dotsLayer.node());

  // 역 데이터 준비 (환승역은 환승 마커 좌표 우선 사용)
  const allStationNames = Object.keys((mergedStationData.stations as any));
  const stationCoordinates = getMultipleStationCoordinates(allStationNames);
  
  const stationData = stationCoordinates.map(station => ({
    name: station.name,
    x: station.x,
    y: station.y,
    isTransfer: station.isTransfer,
    isHighlighted: highlightedStations.includes(station.name)
  }));

  console.log(`📍 전체 좌표 데이터: ${stationData.length}개 (환승역: ${stationData.filter(s => s.isTransfer).length}개)`);
  console.log(`📍 화면 표시 데이터: ${stationData.length}개`);
  console.log('첫 5개 역:', stationData.slice(0, 5));
  console.log('좌표 범위 확인:', {
    minX: Math.min(...stationData.map(d => d.x)),
    maxX: Math.max(...stationData.map(d => d.x)),
    minY: Math.min(...stationData.map(d => d.y)),
    maxY: Math.max(...stationData.map(d => d.y))
  });
  
  // 일부 역 이름 샘플 출력
  console.log('역 이름 샘플:', stationData.slice(0, 10).map(d => d.name));

  // 점들 생성
  const dots = dotsLayer.selectAll('.station-dot' as any)
    .data(stationData)
    .enter()
    .append('g')
    .attr('class', 'station-dot')
    .attr('transform', d => `translate(${d.x}, ${d.y})`);

  console.log(`🔘 점 그룹 ${dots.size()}개 생성`);

  // 원 추가 (환승역은 다르게 표시)
  const circles = dots.append('circle')
    .attr('r', d => {
      if (d.isHighlighted) return dotSize * 1.8;
      if (d.isTransfer) return dotSize * 1.3;
      return dotSize;
    })
    .attr('fill', d => {
      if (d.isHighlighted) return highlightColor;
      if (d.isTransfer) return '#FF6B35'; // 환승역은 주황색
      return dotColor;
    })
    .attr('stroke', d => d.isTransfer ? '#FFD700' : 'white') // 환승역은 금색 테두리
    .attr('stroke-width', d => d.isTransfer ? 1.5 : 0.5)
    .style('opacity', 0.8)
    .style('cursor', onStationClick ? 'pointer' : 'default')
    .on('click', function(event, d) {
      event.stopPropagation(); // 이벤트 전파 막기
      console.log('🖱️ 역 클릭:', d.name);
      if (onStationClick) {
        onStationClick(d.name, { x: d.x, y: d.y });
      }
    });

  console.log(`⭕ 원 ${circles.size()}개 추가`);

  // 실제 DOM에 추가되었는지 확인
  setTimeout(() => {
    const addedCircles = dotsLayer.selectAll('circle').size();
    console.log(`🔍 DOM 확인: 실제 추가된 원 수 = ${addedCircles}`);
    
    // 처음 몇 개 원의 실제 속성 확인
    dotsLayer.selectAll('circle').each(function(d, i) {
      if (i < 5) {
        const element = this as SVGCircleElement;
        console.log(`원 ${i}:`, {
          cx: element.getAttribute('cx'),
          cy: element.getAttribute('cy'),
          r: element.getAttribute('r'),
          fill: element.getAttribute('fill'),
          transform: element.parentElement?.getAttribute('transform')
        });
      }
    });
  }, 100);

  // 툴팁 추가 (환승 정보 포함)
  circles.append('title')
    .text(d => `${d.name}${d.isTransfer ? ' [환승역]' : ''} (${d.x.toFixed(1)}, ${d.y.toFixed(1)})`);

  // 라벨 추가 (옵션)
  if (showLabels) {
    const labels = dots.append('text')
      .attr('x', dotSize + 2)
      .attr('y', dotSize / 2)
      .attr('font-size', '10px')
      .attr('fill', '#333')
      .style('pointer-events', 'none')
      .style('user-select', 'none')
      .text(d => d.name);
    
    console.log(`🏷️ 라벨 ${labels.size()}개 추가`);
  }

  // 범례 추가 (SVG 루트에 고정 - 드래그 시 움직이지 않음)
  const transferStationCount = stationData.filter(s => s.isTransfer).length;
  addLegend(svg, {
    totalStations: stationData.length,
    transferStationCount,
    highlightedCount: highlightedStations.length,
    dotColor,
    highlightColor,
    dotSize
  });

  // 테스트용 큰 점 추가 (서울역 근처)
  const testCircle = dotsLayer.append('circle')
    .attr('cx', 3168) // 서울역 x 좌표
    .attr('cy', 2559) // 서울역 y 좌표  
    .attr('r', 30)
    .attr('fill', 'yellow')
    .attr('stroke', 'black')
    .attr('stroke-width', 3);
    
  console.log('🟡 테스트 원 추가:', testCircle.node());

  console.log(`✅ D3로 역 점 ${stationData.length}개 추가 완료`);
  
  // DOM 구조 확인
  console.log('🏗️ 최종 DOM 구조:', dotsLayer.node());
  
  // SVG 뷰박스 정보 확인 및 설정
  const svgNode = svg.node() as SVGSVGElement;
  if (svgNode) {
    const currentViewBox = svgNode.getAttribute('viewBox');
    console.log('📐 현재 SVG 속성:', {
      viewBox: currentViewBox,
      width: svgNode.getAttribute('width'),
      height: svgNode.getAttribute('height'),
      clientWidth: svgNode.clientWidth,
      clientHeight: svgNode.clientHeight
    });
    
    // viewBox가 없으면 원본 지하철 지도와 동일하게 설정
    if (!currentViewBox) {
      // 서울 지하철 지도 원본 viewBox: "0 0 5724 6516"
      const viewBox = "0 0 5724 6516";
      svgNode.setAttribute('viewBox', viewBox);
      console.log('📏 viewBox 설정:', viewBox);
      
      // 내부 요소들도 확인
      const mainGroup = svgNode.querySelector('.main-group, g');
      if (mainGroup) {
        console.log('🏗️ 메인 그룹 발견:', mainGroup);
        const transform = mainGroup.getAttribute('transform');
        console.log('🔄 메인 그룹 transform:', transform);
      }
    }
  }
};

/**
 * 역 점들 제거
 */
export const removeStationDots = (svgElement: SVGSVGElement) => {
  const svg = d3.select(svgElement);
  
  // 메인 그룹과 SVG 루트 모두에서 제거
  svg.selectAll('.station-dots-layer' as any).remove();
  svg.select('.main-group').selectAll('.station-dots-layer' as any).remove();
  svg.selectAll('g' as any).selectAll('.station-dots-layer' as any).remove();
  
  console.log('🗑️ 역 점들 제거 완료');
};

/**
 * 범례 추가
 */
const addLegend = (
  svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
  options: {
    totalStations: number;
    transferStationCount: number;
    highlightedCount: number;
    dotColor: string;
    highlightColor: string;
    dotSize: number;
  }
) => {
  const { totalStations, transferStationCount, highlightedCount, dotColor, highlightColor, dotSize } = options;
  
  // 기존 범례 제거
  svg.selectAll('.station-dots-legend' as any).remove();
  
  const legend = svg.append('g')
    .attr('class', 'station-dots-legend')
    .attr('transform', 'translate(50, 50)');

  // 배경
  legend.append('rect')
    .attr('x', 0)
    .attr('y', 0)
    .attr('width', 200)
    .attr('height', highlightedCount > 0 ? 120 : 100)
    .attr('fill', 'white')
    .attr('stroke', '#ccc')
    .attr('stroke-width', 1)
    .attr('opacity', 0.9)
    .attr('rx', 5);

  // 제목
  legend.append('text')
    .attr('x', 10)
    .attr('y', 20)
    .attr('font-size', '12px')
    .attr('font-weight', 'bold')
    .text('역 좌표 표시');

  // 일반 역
  legend.append('circle')
    .attr('cx', 20)
    .attr('cy', 35)
    .attr('r', dotSize)
    .attr('fill', dotColor);
  
  legend.append('text')
    .attr('x', 35)
    .attr('y', 40)
    .attr('font-size', '10px')
    .text(`일반 역 (${totalStations - transferStationCount}개)`);

  // 환승 역
  legend.append('circle')
    .attr('cx', 20)
    .attr('cy', 55)
    .attr('r', dotSize * 1.3)
    .attr('fill', '#FF6B35')
    .attr('stroke', '#FFD700')
    .attr('stroke-width', 1.5);
  
  legend.append('text')
    .attr('x', 35)
    .attr('y', 60)
    .attr('font-size', '10px')
    .text(`환승 역 (${transferStationCount}개)`);

  // 강조 역 (있는 경우)
  if (highlightedCount > 0) {
    legend.append('circle')
      .attr('cx', 20)
      .attr('cy', 75)
      .attr('r', dotSize * 1.8)
      .attr('fill', highlightColor);
    
    legend.append('text')
      .attr('x', 35)
      .attr('y', 80)
      .attr('font-size', '10px')
      .text(`강조 역 (${highlightedCount}개)`);
  }
};