import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Station, PathResult } from '../types/subway';
import { STATION_COORDINATES } from '../data/seoulSubwayData';
import { PolylinePathfinder } from '../utils/polylinePathfinder';
import type { PolylineRoute } from '../utils/polylinePathfinder';
import { AccuratePathRenderer } from '../utils/accuratePathRenderer';
import { addStationDots, removeStationDots } from '../utils/d3StationDots';
import { renderSimplePath, removeSimplePath } from '../utils/simplePathRenderer';
import { renderPolylinePath, removePolylinePath } from '../utils/polylinePathRenderer';

interface SubwayMapProps {
  stations: Station[];
  onStationClick?: (station: Station) => void;
  className?: string;
  currentPath?: PathResult | null;
  pathStationNames?: string[] | null; // 실제 역 이름 배열
  usePolylineRouting?: boolean; // 폴리라인 기반 라우팅 사용 여부
  useSimplePathRenderer?: boolean; // 간단한 좌표 기반 경로 렌더링 사용 여부
  showStationDots?: boolean; // 역 좌표를 점으로 표시 여부
  showStationLabels?: boolean; // 역 이름 라벨 표시 여부
}

export const SubwayMap: React.FC<SubwayMapProps> = ({
  stations,
  onStationClick,
  className = '',
  currentPath,
  pathStationNames,
  usePolylineRouting = false,
  useSimplePathRenderer = true, // 기본적으로 간단한 렌더러 사용
  showStationDots = false,
  showStationLabels = false
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [svgContent, setSvgContent] = useState<string>('');
  const [polylinePathfinder, setPolylinePathfinder] = useState<PolylinePathfinder | null>(null);
  const [pathRenderer, setPathRenderer] = useState<AccuratePathRenderer | null>(null);
  const [, setPolylineRoutes] = useState<PolylineRoute[]>([]);

  useEffect(() => {
    loadOriginalSVG();
  }, []);

  useEffect(() => {
    if (svgContent && svgRef.current) {
      setupD3Interactions();
      
      // 폴리라인 시스템 초기화
      if (usePolylineRouting) {
        initializePolylineSystem();
      }
      
      // 역 점 표시/제거
      console.log('🎛️ 역 점 표시 상태:', { showStationDots, showStationLabels, pathStationNames });
      if (showStationDots) {
        console.log('🔴 역 점 표시 시작...');
        addStationDots(svgRef.current, {
          showLabels: showStationLabels,
          highlightedStations: pathStationNames || [],
          onStationClick: (stationName, coordinates) => {
            console.log(`클릭된 역: ${stationName} (${coordinates.x}, ${coordinates.y})`);
            if (onStationClick) {
              const virtualStation = {
                id: `station_${stationName}`,
                name: stationName,
                x: coordinates.x,
                y: coordinates.y,
                lines: []
              };
              onStationClick(virtualStation);
            }
          }
        });
      } else {
        console.log('🚫 역 점 제거...');
        removeStationDots(svgRef.current);
      }
      
      // 실제 경로 하이라이팅
      if (currentPath && pathStationNames) {
        setTimeout(() => {
          if (useSimplePathRenderer) {
            // 간단한 좌표 기반 렌더링
            console.log('🎯 간단한 경로 렌더링 시작:', pathStationNames);
            renderSimplePath(svgRef.current!, pathStationNames, {
              pathColor: '#FF6B6B',
              pathWidth: 6,
              showStationMarkers: true,
              showStationLabels: showStationLabels,
              animationDuration: 2000
            });
          } else {
            // 폴리라인 기반 렌더링 (기본값)
            console.log('🚇 폴리라인 기반 경로 렌더링 시작:', pathStationNames);
            renderPolylinePath(svgRef.current!, pathStationNames, {
              pathColor: '#FF6B6B',
              pathWidth: 8,
              showStationMarkers: true,
              showStationLabels: showStationLabels,
              animationDuration: 2500
            });
          }
          
          // 기존 복잡한 폴리라인 라우팅은 필요시에만 사용
          if (false && usePolylineRouting && polylinePathfinder) {
            renderPolylineRoute();
          }
        }, 500);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [svgContent, stations, onStationClick, currentPath, pathStationNames, usePolylineRouting, useSimplePathRenderer, showStationDots, showStationLabels]);

  // 폴리라인 시스템 초기화
  const initializePolylineSystem = async () => {
    if (!svgRef.current) return;

    try {
      console.log('🚀 폴리라인 시스템 초기화 시작...');
      
      const pathfinder = new PolylinePathfinder();
      await pathfinder.initialize('/Seoul_subway_linemap_ko.svg');
      setPolylinePathfinder(pathfinder);

      const renderer = new AccuratePathRenderer(svgRef.current);
      setPathRenderer(renderer);

      console.log('✅ 폴리라인 시스템 초기화 완료');
    } catch (error) {
      console.error('❌ 폴리라인 시스템 초기화 실패:', error);
    }
  };

  // 폴리라인 기반 경로 렌더링
  const renderPolylineRoute = async () => {
    if (!polylinePathfinder || !pathRenderer || !pathStationNames || pathStationNames.length < 2) {
      return;
    }

    try {
      console.log('🎯 폴리라인 기반 경로 렌더링 시작...');
      
      const startStation = pathStationNames[0];
      const endStation = pathStationNames[pathStationNames.length - 1];
      
      const routes = await polylinePathfinder.findOptimalRoutes(startStation, endStation);
      setPolylineRoutes(routes);

      if (routes.length > 0) {
        console.log(`📍 ${routes.length}개의 폴리라인 경로 발견`);
        
        // 첫 번째 경로를 메인으로 렌더링
        pathRenderer.highlightPolylineRoute(routes[0], {
          highlightColor: '#FF6B6B',
          highlightWidth: 10,
          animationDuration: 2000,
          showDirectionArrows: true,
          showStationMarkers: true
        });

        // 추가 경로들을 대안으로 렌더링
        if (routes.length > 1) {
          setTimeout(() => {
            pathRenderer.renderMultiplePaths(routes.slice(1), ['#4ECDC4', '#45B7D1']);
          }, 1000);
        }

        // 인터랙티브 효과 추가
        pathRenderer.addInteractiveEffects();
      } else {
        console.warn('⚠️ 폴리라인 경로를 찾을 수 없음, 기존 방식으로 폴백');
        highlightCurrentPath(currentPath!);
      }
    } catch (error) {
      console.error('❌ 폴리라인 경로 렌더링 실패:', error);
      // 폴백: 기존 방식으로 렌더링
      highlightCurrentPath(currentPath!);
    }
  };

  const loadOriginalSVG = async () => {
    try {
      const response = await fetch('/Seoul_subway_linemap_ko.svg');
      const svgText = await response.text();
      setSvgContent(svgText);
    } catch (error) {
      console.error('SVG 로드 실패:', error);
    }
  };

  const setupD3Interactions = () => {
    if (!svgRef.current) return;

    const svg = d3.select(svgRef.current);
    const svgElement = svgRef.current;

    // 기존 내용을 지우고 원본 SVG 삽입
    svg.selectAll('*').remove();
    svgElement.innerHTML = svgContent;

    // 모든 내용을 g 요소로 래핑
    const allContent = svg.selectAll('*').nodes() as Node[];
    svg.selectAll('*').remove();
    
    const mainGroup = svg.append('g').attr('class', 'main-group');
    const mainGroupNode = mainGroup.node();
    
    if (mainGroupNode) {
      allContent.forEach(node => {
        if (node) {
          mainGroupNode.appendChild(node);
        }
      });
    }

    // 줌 및 팬 기능 추가
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 10])
      .on('zoom', (event) => {
        const { transform } = event;
        mainGroup.attr('transform', transform);
      });

    svg.call(zoom);

    // 역 클릭 이벤트 추가
    if (onStationClick) {
      mainGroup.selectAll('text')
        .style('cursor', 'pointer')
        .on('click', function(event) {
          event.stopPropagation();
          const textElement = this as SVGTextElement;
          const stationName = textElement.textContent?.trim();
          
          if (stationName) {
            const station = stations.find(s => s.name === stationName);
            if (station) {
              onStationClick(station);
            }
          }
        })
        .on('mouseover', function() {
          d3.select(this).style('opacity', 0.7);
        })
        .on('mouseout', function() {
          d3.select(this).style('opacity', 1);
        });
    }

    // 초기 뷰 설정
    try {
      const bbox = mainGroup.node()?.getBBox();
      if (bbox && containerRef.current) {
        const containerRect = containerRef.current.getBoundingClientRect();
        const scale = Math.min(
          containerRect.width / bbox.width,
          containerRect.height / bbox.height
        ) * 0.8;

        svg.call(
          zoom.transform,
          d3.zoomIdentity
            .translate(containerRect.width / 2, containerRect.height / 2)
            .scale(scale)
            .translate(-bbox.width / 2, -bbox.height / 2)
        );
      }
    } catch (error) {
      console.warn('초기 뷰 설정 실패:', error);
    }

    // 환승역 좌표를 교차점으로 업데이트
    updateTransferStationCoordinates();
  };


  // 실제 경로 탐색 결과를 하이라이팅하는 함수
  const highlightCurrentPath = (pathResult: PathResult) => {
    if (!svgRef.current) return;

    console.log('🚇 실제 경로 하이라이팅 시작:', pathResult);
    const svg = d3.select(svgRef.current);
    const mainGroup = svg.select('.main-group');

    // 기존 하이라이팅 및 마커 제거
    mainGroup.selectAll('.path-highlight').remove();
    mainGroup.selectAll('.station-marker').remove();
    mainGroup.selectAll('.station-label').remove();
    mainGroup.selectAll('.transfer-marker').remove();
    mainGroup.selectAll('.transfer-icon').remove();
    mainGroup.selectAll('.start-marker').remove();
    mainGroup.selectAll('.end-marker').remove();
    mainGroup.selectAll('.start-label').remove();
    mainGroup.selectAll('.end-label').remove();

    // 모든 요소를 어둡게 처리 (하이라이팅 대비 강화)
    mainGroup.selectAll('*').style('opacity', 0.2);

    console.log('경로 정보:', pathResult.path);
    console.log('노선 정보:', pathResult.lines);
    console.log('실제 역 이름들:', pathStationNames);

    // 실제 역 이름 배열이 있으면 그것을 사용, 없으면 pathResult.path에서 추출 시도
    let stationNamesToHighlight: string[] = [];
    
    if (pathStationNames && pathStationNames.length > 0) {
      stationNamesToHighlight = pathStationNames;
    } else {
      // pathResult.path에서 실제 역 이름 추출 시도
      stationNamesToHighlight = pathResult.path.map(stationId => 
        stationId.replace('real_', '').replace('역', '')
      );
    }
    
    console.log('하이라이팅할 역 이름들:', stationNamesToHighlight);
    
    // 경로에 포함된 역들의 이름을 하이라이팅
    mainGroup.selectAll('text')
      .filter(function() {
        const textContent = (this as SVGTextElement).textContent?.trim();
        if (!textContent) return false;
        return stationNamesToHighlight.some(stationName => 
          textContent === stationName || 
          textContent === stationName + '역' ||
          stationName === textContent.replace('역', '')
        );
      })
      .transition()
      .duration(800)
      .style('opacity', 1)
      .style('font-weight', 'bold')
      .style('font-size', '16px')
      .style('fill', '#000')
      .style('stroke', '#fff')
      .style('stroke-width', '2px');

    console.log('기본 경로 하이라이팅 완료');

    // 실제 polyline 구간 하이라이팅 적용 (세그먼트 기반)
    if (pathResult.segments && pathResult.segments.length > 0) {
      highlightPathSegments(pathResult.segments);
    }

    // 출발역과 도착역 마커 추가
    if (pathStationNames && pathStationNames.length >= 2) {
      setTimeout(() => {
        addStartEndMarkers(pathStationNames);
      }, 1200); // 하이라이팅 완료 후 마커 추가
    }
  };

  // 세그먼트 기반 경로 하이라이팅 함수 (환승 지원)
  const highlightPathSegments = (segments: any[]) => {
    if (!svgRef.current) return;
    
    console.log('🚇 세그먼트 기반 하이라이팅 시작:', segments);
    const svg = d3.select(svgRef.current);
    const mainGroup = svg.select('.main-group');

    // 노선별로 색상 매핑
    const lineColors: { [key: string]: string } = {
      '1': '#0D3692',
      '2': '#00A84D',
      '3': '#EF7C1C',
      '4': '#00A4E3',
      '5': '#996CAC',
      '6': '#CD7C2F',
      '7': '#747F00',
      '8': '#E6186C',
      '9': '#D4AA00', // 황금색
    };

    // 각 세그먼트별로 순차적으로 하이라이팅
    segments.forEach((segment, index) => {
      console.log(`🔸 세그먼트 ${index + 1}: ${segment.startStation} → ${segment.endStation} (${segment.lineId}호선)`);
      console.log(`   역 목록:`, segment.stations);
      
      const lineColor = lineColors[segment.lineId] || '#666';
      
      // 세그먼트 내 모든 역들을 순차적으로 연결하여 하이라이팅
      if (segment.stations && segment.stations.length >= 2) {
        highlightSegmentStations(segment.stations, lineColor, mainGroup, segment.lineId);
      }
    });

    // 환승 지점 마커 추가
    addTransferStationMarkers(segments, mainGroup);
  };

  // 환승 지점에 시각적 마커를 추가하는 함수
  const addTransferStationMarkers = (segments: any[], mainGroup: any) => {
    if (segments.length <= 1) return; // 환승이 없으면 마커 불필요

    console.log('🔄 환승 마커 추가 시작');

    // 환승 지점 찾기: 인접한 세그먼트 간 공통 역
    const transferStations: string[] = [];
    
    for (let i = 0; i < segments.length - 1; i++) {
      const currentSegment = segments[i];
      const nextSegment = segments[i + 1];
      
      // 현재 세그먼트의 마지막 역과 다음 세그먼트의 첫 번째 역이 환승점
      const transferStation = currentSegment.endStation;
      if (transferStation === nextSegment.startStation) {
        transferStations.push(transferStation);
        console.log(`🔄 환승 지점 발견: ${transferStation} (${currentSegment.lineId}호선 → ${nextSegment.lineId}호선)`);
      }
    }

    // 환승 지점에 마커 추가
    transferStations.forEach(stationName => {
      const stationCoord = STATION_COORDINATES[stationName];
      if (stationCoord) {
        // 환승 마커 (큰 원형 마커)
        mainGroup.append('circle')
          .attr('class', 'transfer-marker')
          .attr('cx', stationCoord.x)
          .attr('cy', stationCoord.y)
          .attr('r', 0)
          .attr('fill', '#FF6B35')
          .attr('stroke', '#fff')
          .attr('stroke-width', '3px')
          .style('filter', 'drop-shadow(0 0 8px #FF6B3580)')
          .transition()
          .duration(800)
          .delay(500)
          .attr('r', 12);

        // 환승 아이콘 (원 안에 환승 표시)
        mainGroup.append('text')
          .attr('class', 'transfer-icon')
          .attr('x', stationCoord.x)
          .attr('y', stationCoord.y + 1)
          .attr('text-anchor', 'middle')
          .attr('dominant-baseline', 'middle')
          .attr('fill', '#fff')
          .attr('font-size', '10px')
          .attr('font-weight', 'bold')
          .style('opacity', 0)
          .text('환승')
          .transition()
          .duration(800)
          .delay(800)
          .style('opacity', 1);
      }
    });

    console.log(`✅ 환승 마커 ${transferStations.length}개 추가 완료`);
  };

  // 출발역과 도착역에 마커를 추가하는 함수
  const addStartEndMarkers = (pathStationNames: string[]) => {
    if (!svgRef.current || !pathStationNames || pathStationNames.length < 2) return;

    const svg = d3.select(svgRef.current);
    const mainGroup = svg.select('.main-group');

    // 기존 출발/도착 마커 제거
    mainGroup.selectAll('.start-marker, .end-marker, .start-label, .end-label').remove();

    const startStation = pathStationNames[0];
    const endStation = pathStationNames[pathStationNames.length - 1];

    // 출발역 마커
    const startCoord = STATION_COORDINATES[startStation];
    if (startCoord) {
      // 출발 마커 (초록색 원)
      mainGroup.append('circle')
        .attr('class', 'start-marker')
        .attr('cx', startCoord.x)
        .attr('cy', startCoord.y)
        .attr('r', 0)
        .attr('fill', '#28a745')
        .attr('stroke', '#fff')
        .attr('stroke-width', '3px')
        .style('filter', 'drop-shadow(0 0 8px #28a74580)')
        .transition()
        .duration(600)
        .attr('r', 15);

      // 출발 텍스트
      mainGroup.append('text')
        .attr('class', 'start-label')
        .attr('x', startCoord.x)
        .attr('y', startCoord.y + 2)
        .attr('text-anchor', 'middle')
        .attr('dominant-baseline', 'middle')
        .attr('fill', '#fff')
        .attr('font-size', '12px')
        .attr('font-weight', 'bold')
        .style('opacity', 0)
        .text('출발')
        .transition()
        .duration(600)
        .delay(300)
        .style('opacity', 1);
    }

    // 도착역 마커
    const endCoord = STATION_COORDINATES[endStation];
    if (endCoord) {
      // 도착 마커 (빨간색 원)
      mainGroup.append('circle')
        .attr('class', 'end-marker')
        .attr('cx', endCoord.x)
        .attr('cy', endCoord.y)
        .attr('r', 0)
        .attr('fill', '#dc3545')
        .attr('stroke', '#fff')
        .attr('stroke-width', '3px')
        .style('filter', 'drop-shadow(0 0 8px #dc354580)')
        .transition()
        .duration(600)
        .delay(200)
        .attr('r', 15);

      // 도착 텍스트
      mainGroup.append('text')
        .attr('class', 'end-label')
        .attr('x', endCoord.x)
        .attr('y', endCoord.y + 2)
        .attr('text-anchor', 'middle')
        .attr('dominant-baseline', 'middle')
        .attr('fill', '#fff')
        .attr('font-size', '12px')
        .attr('font-weight', 'bold')
        .style('opacity', 0)
        .text('도착')
        .transition()
        .duration(600)
        .delay(500)
        .style('opacity', 1);
    }

    console.log(`🚩 출발/도착 마커 추가: ${startStation} → ${endStation}`);
  };

  // 세그먼트 내 역들을 순차적으로 하이라이팅하는 함수
  const highlightSegmentStations = (stationNames: string[], color: string, mainGroup: any, lineId: string) => {
    console.log(`🔍 ${lineId}호선 구간 하이라이팅 - 전달받은 역들:`, stationNames);
    console.log('🔍 역 개수:', stationNames.length);

    // 첫 번째와 마지막 역의 마커 위치 찾기
    const firstStation = stationNames[0];
    const lastStation = stationNames[stationNames.length - 1];
    
    // 데이터베이스에서 역 좌표 가져오기
    const startCoord = STATION_COORDINATES[firstStation];
    const endCoord = STATION_COORDINATES[lastStation];

    console.log('🔍 좌표 검색 결과:');
    console.log(`  ${firstStation}: ${startCoord ? `(${startCoord.x}, ${startCoord.y})` : 'NOT FOUND'}`);
    console.log(`  ${lastStation}: ${endCoord ? `(${endCoord.x}, ${endCoord.y})` : 'NOT FOUND'}`);

    if (!startCoord || !endCoord) {
      console.log('❌ 역 좌표를 찾을 수 없음:', firstStation, lastStation);
      return;
    }

    console.log(`✅ ${firstStation} -> ${lastStation} 구간 하이라이팅 시작 (${lineId}호선)`);

    // 해당 노선의 polyline 요소들 찾기
    const linePolylineElements = mainGroup.selectAll(`.L${lineId}`);
    
    linePolylineElements.each(function(this: SVGElement) {
      const element = this;
      if (element.tagName.toLowerCase() === 'polyline') {
        const points = element.getAttribute('points');
        if (points) {
          const startStation = { x: startCoord.x, y: startCoord.y, name: firstStation };
          const endStation = { x: endCoord.x, y: endCoord.y, name: lastStation };
          
          if (isPolylineContainingSegment(points, startStation, endStation)) {
            const segmentPoints = extractExactSegmentWithStationCoords(points, startStation, endStation);
            if (segmentPoints.length > 0) {
              console.log(`${lineId}호선 구간 polyline 생성:`, segmentPoints.length, '개 점');
              
              // 새로운 polyline 생성하여 구간 하이라이팅
              mainGroup.append('polyline')
                .attr('class', 'path-highlight')
                .attr('points', segmentPoints.map(p => `${p.x},${p.y}`).join(' '))
                .attr('fill', 'none')
                .attr('stroke', color)
                .attr('stroke-width', '35px')
                .attr('stroke-linejoin', 'round')
                .attr('stroke-linecap', 'round')
                .attr('opacity', 0)
                .style('filter', 'drop-shadow(0 0 15px ' + color + 'AA)')
                .transition()
                .duration(1000)
                .attr('opacity', 1.0);
            }
          }
        }
      }
    });
  };

  // polyline이 두 역 사이 구간을 포함하는지 확인하는 함수
  const isPolylineContainingSegment = (
    points: string,
    station1: { x: number; y: number; name: string },
    station2: { x: number; y: number; name: string }
  ): boolean => {
    const coords = parsePolylinePoints(points);
    console.log(`polyline points 분석 (${coords.length}개 점):`, coords);

    if (coords.length < 2) return false;

    const threshold = 500; // 역 근처 허용 거리 (좌표 정확도 문제로 증가)
    let foundStation1 = false;
    let foundStation2 = false;
    let minDist1 = Infinity;
    let minDist2 = Infinity;

    // 각 선분이 두 역 근처를 지나는지 확인
    for (let i = 0; i < coords.length - 1; i++) {
      const seg1 = coords[i];
      const seg2 = coords[i + 1];

      // 선분이 station1 근처를 지나는지 확인
      if (!foundStation1) {
        const dist1ToSeg1 = getDistance(seg1, station1);
        const dist1ToSeg2 = getDistance(seg2, station1);
        const currentMinDist1 = Math.min(dist1ToSeg1, dist1ToSeg2);
        
        // 최소 거리 업데이트
        minDist1 = Math.min(minDist1, currentMinDist1);
        
        // 더 자세한 디버깅을 위해 모든 거리 로그
        if (station1.name === '중앙보훈병원' || station1.name === '둔촌오륜') {
          console.log(`${station1.name} vs 구간 ${i}: seg1(${seg1.x},${seg1.y}) dist=${dist1ToSeg1.toFixed(1)}, seg2(${seg2.x},${seg2.y}) dist=${dist1ToSeg2.toFixed(1)}, min=${currentMinDist1.toFixed(1)}`);
        }
        
        if (currentMinDist1 <= threshold) {
          foundStation1 = true;
          console.log(`${station1.name} 근처 선분 발견: 구간 ${i}-${i+1}, 거리: ${currentMinDist1}`);
        }
      }

      // 선분이 station2 근처를 지나는지 확인
      if (!foundStation2) {
        const dist2ToSeg1 = getDistance(seg1, station2);
        const dist2ToSeg2 = getDistance(seg2, station2);
        const currentMinDist2 = Math.min(dist2ToSeg1, dist2ToSeg2);
        
        // 최소 거리 업데이트
        minDist2 = Math.min(minDist2, currentMinDist2);
        
        // 더 자세한 디버깅을 위해 모든 거리 로그
        if (station2.name === '중앙보훈병원' || station2.name === '둔촌오륜') {
          console.log(`${station2.name} vs 구간 ${i}: seg1(${seg1.x},${seg1.y}) dist=${dist2ToSeg1.toFixed(1)}, seg2(${seg2.x},${seg2.y}) dist=${dist2ToSeg2.toFixed(1)}, min=${currentMinDist2.toFixed(1)}`);
        }
        
        if (currentMinDist2 <= threshold) {
          foundStation2 = true;
          console.log(`${station2.name} 근처 선분 발견: 구간 ${i}-${i+1}, 거리: ${currentMinDist2}`);
        }
      }

      if (foundStation1 && foundStation2) {
        console.log('두 역을 모두 포함하는 polyline 발견!');
        return true;
      }
    }

    console.log(`검사 결과: ${station1.name}=${foundStation1} (최소거리: ${minDist1.toFixed(1)}), ${station2.name}=${foundStation2} (최소거리: ${minDist2.toFixed(1)})`);
    
    // threshold 보다 큰 거리면 경고
    if (!foundStation1 && minDist1 < 200) {
      console.warn(`❌ ${station1.name}: 가장 가까운 거리가 ${minDist1.toFixed(1)}인데 threshold ${threshold}보다 큼`);
    }
    if (!foundStation2 && minDist2 < 200) {
      console.warn(`❌ ${station2.name}: 가장 가까운 거리가 ${minDist2.toFixed(1)}인데 threshold ${threshold}보다 큼`);
    }
    
    return foundStation1 && foundStation2;
  };

  // points 문자열을 좌표 배열로 파싱
  const parsePolylinePoints = (points: string): Array<{x: number, y: number}> => {
    return points.trim().split(/[\s,]+/)
      .reduce((acc, val, idx, arr) => {
        if (idx % 2 === 0 && idx + 1 < arr.length) {
          acc.push({
            x: parseFloat(val),
            y: parseFloat(arr[idx + 1])
          });
        }
        return acc;
      }, [] as Array<{x: number, y: number}>);
  };

  // 두 점 사이의 거리 계산
  const getDistance = (p1: {x: number, y: number}, p2: {x: number, y: number}): number => {
    return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
  };

  // 역의 실제 좌표를 polyline에 삽입하여 정확한 구간 추출하는 함수
  const extractExactSegmentWithStationCoords = (
    points: string,
    startStation: { x: number; y: number; name: string },
    endStation: { x: number; y: number; name: string }
  ): Array<{x: number, y: number}> => {
    const coords = parsePolylinePoints(points);
    console.log(`원본 polyline 점 수: ${coords.length}개`);
    
    // 1. 각 역이 위치한 polyline 선분 찾기
    const startSegment = findClosestSegmentToStation(coords, startStation);
    const endSegment = findClosestSegmentToStation(coords, endStation);
    
    if (!startSegment || !endSegment) {
      console.log('역이 위치한 선분을 찾을 수 없음');
      return [];
    }
    
    console.log(`${startStation.name}: 선분 ${startSegment.segmentIndex} (거리 ${startSegment.distance.toFixed(1)})`);
    console.log(`${endStation.name}: 선분 ${endSegment.segmentIndex} (거리 ${endSegment.distance.toFixed(1)})`);
    
    // 2. 역 순서 확인 (polyline 상에서 어느 역이 먼저 나오는지)
    const startIndex = startSegment.segmentIndex;
    const endIndex = endSegment.segmentIndex;
    
    console.log(`인덱스 비교: ${startStation.name}=${startIndex}, ${endStation.name}=${endIndex}`);
    
    // 순서가 바뀐 경우 정렬
    const [firstStation, firstSegment, secondStation, secondSegment] = 
      startIndex <= endIndex 
        ? [startStation, startSegment, endStation, endSegment]
        : [endStation, endSegment, startStation, startSegment];
    
    console.log(`정렬된 순서: ${firstStation.name} -> ${secondStation.name}`);
    
    // 3. 구간 추출: 첫 번째 역의 투영점부터 두 번째 역의 투영점까지
    const newCoords: Array<{x: number, y: number}> = [];
    
    // 같은 선분에 있는 경우 정확한 투영점 사용
    if (firstSegment.segmentIndex === secondSegment.segmentIndex) {
      console.log('⚠️ 두 역이 같은 선분에 위치 - 투영점 기반 구간 생성');
      
      // 투영점만 사용하여 정확한 구간 생성
      newCoords.push(firstSegment.closestPoint);
      newCoords.push(secondSegment.closestPoint);
      
      // 선분이 너무 짧은 경우에만 최소한 확장 (1개 점씩만)
      if (getDistance(firstSegment.closestPoint, secondSegment.closestPoint) < 50) {
        const expandStart = Math.max(0, firstSegment.segmentIndex - 1);
        const expandEnd = Math.min(coords.length - 1, secondSegment.segmentIndex + 2);
        
        newCoords.length = 0; // 기존 좌표 제거
        for (let i = expandStart; i <= expandEnd; i++) {
          newCoords.push(coords[i]);
        }
        console.log(`너무 짧아서 최소 확장: ${expandStart}-${expandEnd}, 총 ${newCoords.length}개 점`);
      } else {
        console.log(`투영점 기반 구간: 총 ${newCoords.length}개 점`);
      }
    } else {
      // 다른 선분에 있는 경우 기존 로직
      newCoords.push(firstSegment.closestPoint);
      
      // 두 역 사이의 중간 점들 추가
      for (let i = firstSegment.segmentIndex + 1; i <= secondSegment.segmentIndex; i++) {
        newCoords.push(coords[i]);
      }
      
      newCoords.push(secondSegment.closestPoint);
      console.log(`일반 구간: ${newCoords.length}개 점`);
    }
    console.log('구간 점들:', newCoords);
    
    return newCoords;
  };

  // 역에 가장 가까운 polyline 선분 찾기
  const findClosestSegmentToStation = (
    coords: Array<{x: number, y: number}>,
    station: { x: number; y: number; name: string }
  ): { segmentIndex: number; distance: number; closestPoint: {x: number, y: number} } | null => {
    let minDistance = Infinity;
    let closestSegment = -1;
    let closestPoint = { x: 0, y: 0 };
    
    for (let i = 0; i < coords.length - 1; i++) {
      const segStart = coords[i];
      const segEnd = coords[i + 1];
      
      // 선분과 점 사이의 최단거리 계산
      const result = getDistanceFromPointToLineSegment(station, segStart, segEnd);
      
      if (result.distance < minDistance) {
        minDistance = result.distance;
        closestSegment = i;
        closestPoint = result.closestPoint;
      }
    }
    
    if (closestSegment !== -1) {
      return {
        segmentIndex: closestSegment,
        distance: minDistance,
        closestPoint
      };
    }
    
    return null;
  };

  // 점과 선분 사이의 최단거리 및 가장 가까운 점 계산
  const getDistanceFromPointToLineSegment = (
    point: { x: number; y: number },
    lineStart: { x: number; y: number },
    lineEnd: { x: number; y: number }
  ): { distance: number; closestPoint: { x: number; y: number } } => {
    const A = point.x - lineStart.x;
    const B = point.y - lineStart.y;
    const C = lineEnd.x - lineStart.x;
    const D = lineEnd.y - lineStart.y;
    
    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    
    if (lenSq === 0) {
      // 선분의 길이가 0인 경우 (점)
      return {
        distance: getDistance(point, lineStart),
        closestPoint: lineStart
      };
    }
    
    let param = dot / lenSq;
    
    let closestPoint: { x: number; y: number };
    
    if (param < 0) {
      // 선분 시작점이 가장 가까움
      closestPoint = lineStart;
    } else if (param > 1) {
      // 선분 끝점이 가장 가까움
      closestPoint = lineEnd;
    } else {
      // 선분 중간의 한 점이 가장 가까움
      closestPoint = {
        x: lineStart.x + param * C,
        y: lineStart.y + param * D
      };
    }
    
    return {
      distance: getDistance(point, closestPoint),
      closestPoint
    };
  };

  // 두 polyline의 교차점을 찾는 함수
  const findPolylineIntersection = (
    polyline1Points: string,
    polyline2Points: string
  ): { x: number; y: number } | null => {
    const coords1 = parsePolylinePoints(polyline1Points);
    const coords2 = parsePolylinePoints(polyline2Points);
    
    // 모든 선분 조합에서 교차점 찾기
    for (let i = 0; i < coords1.length - 1; i++) {
      for (let j = 0; j < coords2.length - 1; j++) {
        const intersection = getLineIntersection(
          coords1[i], coords1[i + 1],
          coords2[j], coords2[j + 1]
        );
        
        if (intersection) {
          console.log(`교차점 발견: (${intersection.x.toFixed(1)}, ${intersection.y.toFixed(1)})`);
          return intersection;
        }
      }
    }
    
    return null;
  };

  // 두 선분의 교차점을 계산하는 함수
  const getLineIntersection = (
    p1: { x: number; y: number }, p2: { x: number; y: number },
    p3: { x: number; y: number }, p4: { x: number; y: number }
  ): { x: number; y: number } | null => {
    const x1 = p1.x, y1 = p1.y;
    const x2 = p2.x, y2 = p2.y;
    const x3 = p3.x, y3 = p3.y;
    const x4 = p4.x, y4 = p4.y;
    
    const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    
    if (Math.abs(denom) < 0.001) {
      return null; // 평행선
    }
    
    const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
    const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;
    
    // 교차점이 두 선분 내부에 있는지 확인
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return {
        x: x1 + t * (x2 - x1),
        y: y1 + t * (y2 - y1)
      };
    }
    
    return null;
  };

  // 환승역 좌표를 polyline 교차점으로 업데이트하는 함수
  const updateTransferStationCoordinates = () => {
    if (!svgRef.current) return;
    
    console.log('🔄 환승역 좌표 교차점 계산 시작');
    const svg = d3.select(svgRef.current);
    const mainGroup = svg.select('.main-group');
    
    // 신도림: 1호선과 2호선 교차점 찾기
    const line1Polylines = mainGroup.selectAll('.L1').nodes() as SVGElement[];
    const line2Polylines = mainGroup.selectAll('.L2').nodes() as SVGElement[];
    
    let intersectionFound = false;
    
    for (const poly1 of line1Polylines) {
      if (poly1.tagName.toLowerCase() === 'polyline') {
        const points1 = poly1.getAttribute('points');
        if (!points1) continue;
        
        for (const poly2 of line2Polylines) {
          if (poly2.tagName.toLowerCase() === 'polyline') {
            const points2 = poly2.getAttribute('points');
            if (!points2) continue;
            
            const intersection = findPolylineIntersection(points1, points2);
            if (intersection) {
              console.log(`✅ 신도림 교차점 발견: (${intersection.x.toFixed(1)}, ${intersection.y.toFixed(1)})`);
              
              // STATION_COORDINATES 업데이트
              STATION_COORDINATES['신도림'] = intersection;
              
              intersectionFound = true;
              break;
            }
          }
        }
        if (intersectionFound) break;
      }
    }
    
    if (!intersectionFound) {
      console.log('❌ 신도림 교차점을 찾을 수 없음');
    }
  };

  return (
    <div 
      ref={containerRef}
      className={`subway-map-container ${className}`}
      style={{ width: '100%', height: '600px', border: '1px solid #ddd' }}
    >
      <svg
        ref={svgRef}
        width="100%"
        height="100%"
        style={{ cursor: 'grab' }}
        onMouseDown={() => {
          if (svgRef.current) {
            svgRef.current.style.cursor = 'grabbing';
          }
        }}
        onMouseUp={() => {
          if (svgRef.current) {
            svgRef.current.style.cursor = 'grab';
          }
        }}
      />
    </div>
  );
};