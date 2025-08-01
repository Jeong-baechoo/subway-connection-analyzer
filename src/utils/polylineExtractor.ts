export interface PolylineData {
  id: string;
  lineClass: string;
  points: number[][];
  color?: string;
  strokeWidth?: number;
}

export interface PolylineSegment {
  id: string;
  lineClass: string;
  startPoint: number[];
  endPoint: number[];
  points: number[][];
  startStation?: string;
  endStation?: string;
  distance: number;
}

export interface TransferPoint {
  stationName: string;
  x: number;
  y: number;
  lines: string[];
}

export class PolylineExtractor {
  private svg: SVGSVGElement | null = null;
  private polylineCache = new Map<string, PolylineData>();
  private transferCache = new Map<string, TransferPoint>();

  async loadSVG(url: string): Promise<void> {
    try {
      const response = await fetch(url);
      const svgText = await response.text();
      const parser = new DOMParser();
      const svgDoc = parser.parseFromString(svgText, 'image/svg+xml');
      this.svg = svgDoc.querySelector('svg');
      console.log('SVG 로드 완료:', this.svg ? 'success' : 'failed');
    } catch (error) {
      console.error('SVG 로드 실패:', error);
      throw error;
    }
  }

  /**
   * SVG에서 모든 폴리라인 데이터 추출
   */
  extractPolylineData(): Map<string, PolylineData> {
    if (!this.svg) {
      console.error('SVG가 로드되지 않았습니다');
      return new Map();
    }

    if (this.polylineCache.size > 0) {
      return this.polylineCache;
    }

    const polylines = this.svg.querySelectorAll('polyline');
    console.log(`총 ${polylines.length}개의 폴리라인 발견`);

    polylines.forEach((polyline, index) => {
      const id = polyline.getAttribute('id') || `polyline_${index}`;
      const className = polyline.getAttribute('class') || '';
      const pointsAttr = polyline.getAttribute('points');

      if (!pointsAttr) {
        console.warn(`폴리라인 ${id}에 points 속성 없음`);
        return;
      }

      try {
        const points = this.parsePoints(pointsAttr);
        const color = this.getLineColor(className);
        const strokeWidth = this.getStrokeWidth(className);

        const polylineData: PolylineData = {
          id,
          lineClass: className,
          points,
          color,
          strokeWidth
        };

        this.polylineCache.set(id, polylineData);
        
        console.log(`폴리라인 추출: ${id} (${className}) - ${points.length}개 점`);
      } catch (error) {
        console.error(`폴리라인 ${id} 파싱 실패:`, error);
      }
    });

    console.log(`총 ${this.polylineCache.size}개 폴리라인 추출 완료`);
    return this.polylineCache;
  }

  /**
   * 환승역 마커 좌표 추출
   */
  extractTransferCoordinates(): Map<string, TransferPoint> {
    if (!this.svg) {
      console.error('SVG가 로드되지 않았습니다');
      return new Map();
    }

    if (this.transferCache.size > 0) {
      return this.transferCache;
    }

    // 환승역 마커 찾기
    const transferMarkers = this.svg.querySelectorAll('use[xlink\\:href="#환승역"]');
    console.log(`${transferMarkers.length}개의 환승역 마커 발견`);

    // 역 이름 텍스트와 매칭하기 위해 텍스트 요소도 수집
    const textElements = this.svg.querySelectorAll('text');
    const stationTexts = new Map<string, {x: number, y: number}>();

    textElements.forEach(text => {
      const content = text.textContent?.trim();
      if (content && this.isValidStationName(content)) {
        const coords = this.parseTransform(text.getAttribute('transform'));
        if (coords) {
          stationTexts.set(content, coords);
        }
      }
    });

    transferMarkers.forEach((marker, index) => {
      const transform = marker.getAttribute('transform');
      if (!transform) return;

      const coords = this.parseTransform(transform);
      if (!coords) return;

      // 가장 가까운 역명 찾기
      let closestStation = '';
      let closestDistance = Infinity;

      stationTexts.forEach((textCoords, stationName) => {
        const distance = Math.sqrt(
          Math.pow(coords.x - textCoords.x, 2) + Math.pow(coords.y - textCoords.y, 2)
        );
        
        if (distance < closestDistance && distance < 100) { // 100px 이내
          closestDistance = distance;
          closestStation = stationName;
        }
      });

      if (closestStation) {
        const transferPoint: TransferPoint = {
          stationName: closestStation,
          x: coords.x,
          y: coords.y,
          lines: [] // 나중에 매핑
        };

        this.transferCache.set(closestStation, transferPoint);
        console.log(`환승점 추출: ${closestStation} (${coords.x}, ${coords.y})`);
      }
    });

    console.log(`총 ${this.transferCache.size}개 환승점 추출 완료`);
    return this.transferCache;
  }

  /**
   * 폴리라인을 역 단위로 세그먼트 분할
   */
  segmentByStations(polylineId: string, stations: {name: string, x: number, y: number}[]): PolylineSegment[] {
    const polylineData = this.polylineCache.get(polylineId);
    if (!polylineData) {
      console.error(`폴리라인 ${polylineId}를 찾을 수 없습니다`);
      return [];
    }

    const segments: PolylineSegment[] = [];
    const polylinePoints = polylineData.points;

    // 각 역의 폴리라인 상 위치 찾기
    const stationPositions = stations.map(station => {
      const position = this.findNearestPointOnPolyline(
        {x: station.x, y: station.y}, 
        polylinePoints
      );
      return {
        ...station,
        polylineIndex: position.index,
        polylinePoint: position.point
      };
    }).sort((a, b) => a.polylineIndex - b.polylineIndex);

    // 연속된 역들 사이를 세그먼트로 분할
    for (let i = 0; i < stationPositions.length - 1; i++) {
      const startStation = stationPositions[i];
      const endStation = stationPositions[i + 1];

      const startIndex = startStation.polylineIndex;
      const endIndex = endStation.polylineIndex;

      const segmentPoints = polylinePoints.slice(startIndex, endIndex + 1);
      
      if (segmentPoints.length >= 2) {
        const distance = this.calculatePolylineDistance(segmentPoints);
        
        const segment: PolylineSegment = {
          id: `${polylineId}_${i}`,
          lineClass: polylineData.lineClass,
          startPoint: segmentPoints[0],
          endPoint: segmentPoints[segmentPoints.length - 1],
          points: segmentPoints,
          startStation: startStation.name,
          endStation: endStation.name,
          distance
        };

        segments.push(segment);
      }
    }

    console.log(`폴리라인 ${polylineId}를 ${segments.length}개 세그먼트로 분할`);
    return segments;
  }

  /**
   * points 문자열을 좌표 배열로 파싱
   */
  private parsePoints(pointsStr: string): number[][] {
    return pointsStr
      .trim()
      .split(/[\s,]+/)
      .filter(s => s.length > 0)
      .reduce((acc: number[][], val, index) => {
        if (index % 2 === 0) {
          acc.push([parseFloat(val)]);
        } else {
          acc[acc.length - 1].push(parseFloat(val));
        }
        return acc;
      }, []);
  }

  /**
   * transform 속성에서 좌표 추출
   */
  private parseTransform(transform: string | null): {x: number, y: number} | null {
    if (!transform) return null;

    const matrix = transform.match(/matrix\(([^)]+)\)/);
    if (matrix) {
      const values = matrix[1].split(/[\s,]+/).map(Number);
      if (values.length >= 6) {
        return { x: values[4], y: values[5] };
      }
    }

    return null;
  }

  /**
   * 점과 폴리라인 사이의 최단 거리 지점 찾기
   */
  private findNearestPointOnPolyline(
    point: {x: number, y: number}, 
    polylinePoints: number[][]
  ): {point: number[], index: number, distance: number} {
    let nearestPoint = polylinePoints[0];
    let nearestIndex = 0;
    let minDistance = Infinity;

    polylinePoints.forEach((p, index) => {
      const distance = Math.sqrt(
        Math.pow(point.x - p[0], 2) + Math.pow(point.y - p[1], 2)
      );
      
      if (distance < minDistance) {
        minDistance = distance;
        nearestPoint = p;
        nearestIndex = index;
      }
    });

    return {
      point: nearestPoint,
      index: nearestIndex,
      distance: minDistance
    };
  }

  /**
   * 폴리라인의 총 거리 계산
   */
  private calculatePolylineDistance(points: number[][]): number {
    let totalDistance = 0;
    
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      
      const segmentDistance = Math.sqrt(
        Math.pow(curr[0] - prev[0], 2) + Math.pow(curr[1] - prev[1], 2)
      );
      
      totalDistance += segmentDistance;
    }
    
    return totalDistance;
  }

  /**
   * 클래스명에서 노선 색상 추출
   */
  private getLineColor(className: string): string {
    const colorMap: {[key: string]: string} = {
      'L1': '#0D3692',
      'L2': '#33A23D',
      'L3': '#FE5B10',
      'L4': '#32A1C8',
      'L5': '#8B50A4',
      'L6': '#C55C1D',
      'L7': '#54640D',
      'L8': '#F51361',
      'L9': '#AA9872' // SVG 분석 기준 정확한 금색
    };

    for (const [lineClass, color] of Object.entries(colorMap)) {
      if (className.includes(lineClass)) {
        return color;
      }
    }

    return '#666666'; // 기본 색상
  }

  /**
   * 클래스명에서 stroke-width 추출
   */
  private getStrokeWidth(className: string): number {
    if (className.includes('L2h') || className.includes('L6h')) {
      return 8; // 지선
    }
    
    if (className.match(/L[1-9]/)) {
      return 16; // 일반 노선
    }
    
    return 2; // 기본값
  }

  /**
   * 유효한 역명인지 검사
   */
  private isValidStationName(content: string): boolean {
    return content.length > 0 &&
           content.length < 20 &&
           !content.includes('환승역') &&
           !content.includes('노선') &&
           !content.includes('호선') &&
           !content.includes('철도') &&
           !content.includes('경전철') &&
           !content.includes('GTX') &&
           !content.includes('수도권');
  }
}