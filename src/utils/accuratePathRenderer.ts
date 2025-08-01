import * as d3 from 'd3';
import { PolylineRoute } from './polylinePathfinder';
import type { PolylineSegment } from './polylineExtractor';

export interface RenderOptions {
  highlightColor?: string;
  highlightWidth?: number;
  animationDuration?: number;
  showDirectionArrows?: boolean;
  showStationMarkers?: boolean;
}

export class AccuratePathRenderer {
  private svgElement: SVGSVGElement | null = null;
  private pathGroup: d3.Selection<SVGGElement, unknown, null, undefined> | null = null;
  private currentHighlights: d3.Selection<SVGPathElement, unknown, null, undefined>[] = [];

  constructor(svgElement: SVGSVGElement) {
    this.svgElement = svgElement;
    this.initializePathGroup();
  }

  /**
   * 경로 렌더링용 그룹 초기화
   */
  private initializePathGroup(): void {
    if (!this.svgElement) return;

    const svg = d3.select(this.svgElement);
    
    // 기존 경로 그룹 제거
    svg.select('.path-highlights').remove();
    
    // 새 경로 그룹 생성 (최상위 레이어)
    this.pathGroup = svg.append('g')
      .attr('class', 'path-highlights')
      .style('pointer-events', 'none'); // 상호작용 방지

    console.log('경로 렌더링 그룹 초기화 완료');
  }

  /**
   * 폴리라인 기반 정확한 경로 하이라이트
   */
  highlightPolylineRoute(route: PolylineRoute, options: RenderOptions = {}): void {
    console.log(`폴리라인 경로 하이라이트: ${route.segments.length}개 세그먼트`);
    
    if (!this.pathGroup) return;

    // 기존 하이라이트 제거
    this.clearHighlights();

    const {
      highlightColor = '#FF6B6B',
      highlightWidth = 8,
      animationDuration = 2000,
      showDirectionArrows = true,
      showStationMarkers = true
    } = options;

    // 각 세그먼트를 하이라이트
    route.segments.forEach((segment, index) => {
      this.highlightSegment(segment, {
        color: highlightColor,
        width: highlightWidth,
        delay: index * 200, // 순차적 애니메이션
        duration: animationDuration
      });
    });

    // 방향 화살표 표시
    if (showDirectionArrows) {
      this.addDirectionArrows(route, highlightColor);
    }

    // 역 마커 표시
    if (showStationMarkers) {
      this.addStationMarkers(route, highlightColor);
    }

    console.log('경로 하이라이트 완료');
  }

  /**
   * 단일 폴리라인 세그먼트 하이라이트
   */
  private highlightSegment(segment: PolylineSegment, options: {
    color: string;
    width: number;
    delay: number;
    duration: number;
  }): void {
    if (!this.pathGroup) return;

    // 폴리라인 points를 SVG path로 변환
    const pathData = this.convertPointsToPath(segment.points);
    
    const pathElement = this.pathGroup
      .append('path')
      .attr('d', pathData)
      .attr('stroke', options.color)
      .attr('stroke-width', options.width)
      .attr('fill', 'none')
      .attr('stroke-linecap', 'round')
      .attr('stroke-linejoin', 'round')
      .attr('opacity', 0.9)
      .style('filter', 'drop-shadow(0 0 4px rgba(0,0,0,0.3))')
      .attr('class', `path-segment segment-${segment.id}`);

    // SVG stroke-dasharray를 이용한 애니메이션
    const pathLength = (pathElement.node() as SVGPathElement)?.getTotalLength() || 0;
    
    pathElement
      .attr('stroke-dasharray', `${pathLength} ${pathLength}`)
      .attr('stroke-dashoffset', pathLength)
      .transition()
      .delay(options.delay)
      .duration(options.duration)
      .ease(d3.easeLinear)
      .attr('stroke-dashoffset', 0);

    this.currentHighlights.push(pathElement);
  }

  /**
   * 방향 화살표 추가
   */
  private addDirectionArrows(route: PolylineRoute, color: string): void {
    if (!this.pathGroup) return;

    route.segments.forEach((segment, index) => {
      // 세그먼트 중간 지점에 화살표 배치
      const midIndex = Math.floor(segment.points.length / 2);
      const midPoint = segment.points[midIndex];
      const nextPoint = segment.points[midIndex + 1] || segment.points[midIndex];

      // 방향 벡터 계산
      const dx = nextPoint[0] - midPoint[0];
      const dy = nextPoint[1] - midPoint[1];
      const angle = Math.atan2(dy, dx) * 180 / Math.PI;

      // 화살표 마커 생성
      const arrowSize = 12;
      const arrowPath = `M 0,0 L ${arrowSize},-${arrowSize/2} L ${arrowSize/2},0 L ${arrowSize},${arrowSize/2} Z`;

      if (this.pathGroup) {
        this.pathGroup
          .append('path')
          .attr('d', arrowPath)
          .attr('fill', color)
          .attr('stroke', 'white')
          .attr('stroke-width', 1)
          .attr('transform', `translate(${midPoint[0]}, ${midPoint[1]}) rotate(${angle})`)
          .attr('class', 'direction-arrow')
          .style('opacity', 0)
          .transition()
          .delay(index * 200 + 1000) // 경로 애니메이션 후 표시
          .duration(500)
          .style('opacity', 0.8);
      }
    });
  }

  /**
   * 역 마커 추가
   */
  private addStationMarkers(route: PolylineRoute, color: string): void {
    if (!this.pathGroup) return;

    // 경로상의 모든 역에 마커 추가
    route.stations.forEach((stationName, index) => {
      const stationCoords = this.findStationCoordinates(stationName, route.segments);
      
      if (stationCoords) {
        const isStartEnd = index === 0 || index === route.stations.length - 1;
        const markerSize = isStartEnd ? 8 : 5;
        const markerColor = isStartEnd ? color : '#FFFFFF';
        const strokeColor = color;

        if (this.pathGroup) {
          this.pathGroup
            .append('circle')
            .attr('cx', stationCoords.x)
            .attr('cy', stationCoords.y)
            .attr('r', markerSize)
            .attr('fill', markerColor)
            .attr('stroke', strokeColor)
            .attr('stroke-width', 2)
            .attr('class', `station-marker station-${stationName.replace(/\s+/g, '_')}`)
            .style('opacity', 0)
            .transition()
            .delay(index * 100 + 1500)
            .duration(300)
            .style('opacity', 1);
        }

        // 시작/끝점에 텍스트 라벨 추가
        if (isStartEnd && this.pathGroup) {
          this.pathGroup
            .append('text')
            .attr('x', stationCoords.x)
            .attr('y', stationCoords.y - 15)
            .attr('text-anchor', 'middle')
            .attr('font-size', '12px')
            .attr('font-weight', 'bold')
            .attr('fill', color)
            .attr('stroke', 'white')
            .attr('stroke-width', 3)
            .attr('paint-order', 'stroke')
            .text(stationName)
            .attr('class', 'station-label')
            .style('opacity', 0)
            .transition()
            .delay(index * 100 + 1800)
            .duration(300)
            .style('opacity', 1);
        }
      }
    });
  }

  /**
   * 다중 경로 렌더링 (색상 구분)
   */
  renderMultiplePaths(routes: PolylineRoute[], colors: string[] = []): void {
    console.log(`${routes.length}개의 다중 경로 렌더링`);
    
    const defaultColors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7'];
    
    routes.forEach((route, index) => {
      const color = colors[index] || defaultColors[index % defaultColors.length];
      const opacity = 0.7 - (index * 0.1); // 첫 번째 경로가 가장 진함
      
      this.highlightPolylineRoute(route, {
        highlightColor: color,
        highlightWidth: 6 - index, // 첫 번째 경로가 가장 두꺼움
        animationDuration: 1500 + (index * 300),
        showDirectionArrows: index === 0, // 첫 번째 경로만 화살표 표시
        showStationMarkers: index === 0 // 첫 번째 경로만 역 마커 표시
      });

      // 투명도 조정
      d3.selectAll(`.segment-${route.segments[0]?.id}`)
        .style('opacity', opacity);
    });
  }

  /**
   * 하이라이트 제거
   */
  clearHighlights(): void {
    if (!this.pathGroup) return;

    console.log('기존 경로 하이라이트 제거');
    
    if (this.pathGroup) {
      this.pathGroup.selectAll('*').remove();
    }
    this.currentHighlights = [];
  }

  /**
   * 애니메이션된 경로 추적
   */
  animatePathTraversal(route: PolylineRoute, options: {
    duration?: number;
    markerColor?: string;
    onComplete?: () => void;
  } = {}): void {
    if (!this.pathGroup) return;

    const {
      duration = 3000,
      markerColor = '#FF4757',
      onComplete
    } = options;

    // 전체 경로를 하나의 path로 결합
    const combinedPath = this.combineSegmentPaths(route.segments);
    
    if (!this.pathGroup) return;

    // 이동하는 마커 생성
    const marker = this.pathGroup
      .append('circle')
      .attr('r', 6)
      .attr('fill', markerColor)
      .attr('stroke', 'white')
      .attr('stroke-width', 2)
      .attr('class', 'path-traversal-marker')
      .style('filter', 'drop-shadow(0 0 6px rgba(0,0,0,0.5))');

    // path를 따라 마커 애니메이션
    const pathElement = this.pathGroup.append('path')
      .attr('d', combinedPath)
      .style('opacity', 0); // 보이지 않는 경로

    const pathLength = (pathElement.node() as SVGPathElement)?.getTotalLength() || 0;

    marker
      .transition()
      .duration(duration)
      .ease(d3.easeLinear)
      .attrTween('transform', () => {
        return (t: number) => {
          const point = (pathElement.node() as SVGPathElement)?.getPointAtLength(t * pathLength);
          return point ? `translate(${point.x}, ${point.y})` : '';
        };
      })
      .on('end', () => {
        pathElement.remove();
        marker.remove();
        if (onComplete) onComplete();
      });
  }

  /**
   * points 배열을 SVG path 문자열로 변환
   */
  private convertPointsToPath(points: number[][]): string {
    if (points.length === 0) return '';
    
    const pathCommands: string[] = [];
    
    // 첫 번째 점으로 이동
    pathCommands.push(`M ${points[0][0]} ${points[0][1]}`);
    
    // 나머지 점들로 선 그리기
    for (let i = 1; i < points.length; i++) {
      pathCommands.push(`L ${points[i][0]} ${points[i][1]}`);
    }
    
    return pathCommands.join(' ');
  }

  /**
   * 여러 세그먼트를 하나의 경로로 결합
   */
  private combineSegmentPaths(segments: PolylineSegment[]): string {
    const allPoints: number[][] = [];
    
    segments.forEach(segment => {
      allPoints.push(...segment.points);
    });
    
    // 중복 점 제거
    const uniquePoints = allPoints.filter((point, index) => {
      if (index === 0) return true;
      const prev = allPoints[index - 1];
      return !(point[0] === prev[0] && point[1] === prev[1]);
    });
    
    return this.convertPointsToPath(uniquePoints);
  }

  /**
   * 세그먼트에서 역의 좌표 찾기
   */
  private findStationCoordinates(stationName: string, segments: PolylineSegment[]): {x: number, y: number} | null {
    for (const segment of segments) {
      if (segment.startStation === stationName) {
        return { x: segment.startPoint[0], y: segment.startPoint[1] };
      }
      if (segment.endStation === stationName) {
        return { x: segment.endPoint[0], y: segment.endPoint[1] };
      }
    }
    return null;
  }

  /**
   * 인터랙티브 호버 효과 추가
   */
  addInteractiveEffects(): void {
    if (!this.pathGroup) return;

    this.pathGroup.selectAll('.path-segment')
      .style('cursor', 'pointer')
      .on('mouseenter', function() {
        d3.select(this)
          .transition()
          .duration(200)
          .attr('stroke-width', '10')
          .style('opacity', 1);
      })
      .on('mouseleave', function() {
        d3.select(this)
          .transition()
          .duration(200)
          .attr('stroke-width', '8')
          .style('opacity', 0.9);
      });
  }

  /**
   * 경로 정보 툴팁 표시
   */
  showRouteInfo(route: PolylineRoute, position: {x: number, y: number}): void {
    if (!this.svgElement) return;

    const info = `
      <div class="route-info-tooltip">
        <h4>경로 정보</h4>
        <p>총 시간: ${route.totalTime}분</p>
        <p>환승: ${route.transfers}번</p>
        <p>역 수: ${route.stations.length}개</p>
        <p>총 거리: ${Math.round(route.totalDistance)}px</p>
      </div>
    `;

    // 툴팁 DOM 요소 생성 및 표시
    // (실제 구현에서는 React 컴포넌트나 라이브러리 사용)
    console.log('경로 정보 표시:', info);
  }
}