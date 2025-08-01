import { PolylineExtractor, PolylineData, PolylineSegment, TransferPoint } from './polylineExtractor';
import { TRANSFER_STATIONS, STATION_COORDINATES } from '../data/seoulSubwayData';


export interface PolylineRoute {
  stations: string[];
  segments: PolylineSegment[];
  totalDistance: number;
  totalTime: number;
  transfers: number;
  polylineIds: string[];
}

export interface PathNode {
  station: string;
  line: string;
  polylineId: string;
  distance: number;
  time: number;
  transfers: number;
  path: string[];
  segments: PolylineSegment[];
  parent?: PathNode;
}

export class PolylinePathfinder {
  private extractor: PolylineExtractor;
  private polylineData = new Map<string, PolylineData>();
  private transferPoints = new Map<string, TransferPoint>();
  private stationToPolylines = new Map<string, string[]>();
  private polylineSegments = new Map<string, PolylineSegment[]>();

  constructor() {
    this.extractor = new PolylineExtractor();
  }

  async initialize(svgUrl: string): Promise<void> {
    console.log('폴리라인 기반 경로찾기 초기화 시작...');
    
    await this.extractor.loadSVG(svgUrl);
    this.polylineData = this.extractor.extractPolylineData();
    this.transferPoints = this.extractor.extractTransferCoordinates();
    
    await this.buildStationPolylineMapping();
    await this.buildPolylineSegments();
    
    console.log('폴리라인 기반 경로찾기 초기화 완료');
  }

  /**
   * 폴리라인 기반 최적 경로 찾기
   */
  async findOptimalRoutes(startStation: string, endStation: string): Promise<PolylineRoute[]> {
    console.log(`폴리라인 기반 경로 탐색: ${startStation} → ${endStation}`);

    if (startStation === endStation) {
      return [];
    }

    // 출발점과 도착점이 어느 폴리라인에 속하는지 확인
    const startPolylines = this.stationToPolylines.get(startStation) || [];
    const endPolylines = this.stationToPolylines.get(endStation) || [];

    console.log(`${startStation} 연결 폴리라인:`, startPolylines);
    console.log(`${endStation} 연결 폴리라인:`, endPolylines);

    if (startPolylines.length === 0 || endPolylines.length === 0) {
      console.warn('역이 폴리라인에 매핑되지 않음');
      return [];
    }

    // 다익스트라 알고리즘으로 최단 경로 탐색
    const routes = await this.dijkstraWithPolylines(startStation, endStation);
    
    // 경로 정렬: 1) 시간, 2) 환승 횟수, 3) 거리
    routes.sort((a, b) => {
      if (a.totalTime !== b.totalTime) return a.totalTime - b.totalTime;
      if (a.transfers !== b.transfers) return a.transfers - b.transfers;
      return a.totalDistance - b.totalDistance;
    });

    console.log(`${routes.length}개의 최적화된 경로 발견`);
    return routes.slice(0, 3); // 상위 3개 경로만 반환
  }

  /**
   * 폴리라인 기반 다익스트라 알고리즘
   */
  private async dijkstraWithPolylines(startStation: string, endStation: string): Promise<PolylineRoute[]> {
    const openSet: PathNode[] = [];
    const closedSet = new Set<string>();
    const foundRoutes: PolylineRoute[] = [];

    // 시작점의 모든 폴리라인에서 탐색 시작
    const startPolylines = this.stationToPolylines.get(startStation) || [];
    
    startPolylines.forEach(polylineId => {
      const node: PathNode = {
        station: startStation,
        line: this.getLineFromPolylineId(polylineId),
        polylineId,
        distance: 0,
        time: 0,
        transfers: 0,
        path: [startStation],
        segments: []
      };
      openSet.push(node);
    });

    let iterations = 0;
    const maxIterations = 1000;

    while (openSet.length > 0 && iterations < maxIterations) {
      iterations++;
      
      // 최소 비용 노드 선택
      openSet.sort((a, b) => (a.time + a.transfers * 5) - (b.time + b.transfers * 5));
      const current = openSet.shift()!;
      
      const nodeKey = `${current.station}-${current.polylineId}`;
      
      if (closedSet.has(nodeKey)) {
        continue;
      }
      closedSet.add(nodeKey);

      // 목적지 도달
      if (current.station === endStation) {
        const route: PolylineRoute = {
          stations: current.path,
          segments: current.segments,
          totalDistance: current.distance,
          totalTime: current.time,
          transfers: current.transfers,
          polylineIds: [current.polylineId, ...current.segments.map(s => s.id)]
        };
        foundRoutes.push(route);
        
        if (foundRoutes.length >= 5) break;
        continue;
      }

      // 현재 폴리라인에서 다음 역으로 확장
      await this.expandAlongPolyline(current, openSet, closedSet);
      
      // 환승 가능한 경우 다른 폴리라인으로 확장
      await this.expandWithTransfer(current, openSet, closedSet);
    }

    console.log(`다익스트라 완료: ${iterations}회 반복, ${foundRoutes.length}개 경로 발견`);
    return foundRoutes;
  }

  /**
   * 현재 폴리라인에서 인접 역으로 확장
   */
  private async expandAlongPolyline(current: PathNode, openSet: PathNode[], closedSet: Set<string>): Promise<void> {
    const segments = this.polylineSegments.get(current.polylineId) || [];
    
    for (const segment of segments) {
      let nextStation: string | undefined;
      
      // 현재 역이 세그먼트의 시작점인지 끝점인지 확인
      if (segment.startStation === current.station) {
        nextStation = segment.endStation;
      } else if (segment.endStation === current.station) {
        nextStation = segment.startStation;
      }
      
      if (!nextStation || current.path.includes(nextStation)) {
        continue; // 이미 방문한 역은 제외
      }

      const nodeKey = `${nextStation}-${current.polylineId}`;
      if (closedSet.has(nodeKey)) {
        continue;
      }

      // 실제 폴리라인 거리로 시간 계산
      const segmentTime = this.calculateSegmentTime(segment);
      
      const newNode: PathNode = {
        station: nextStation,
        line: current.line,
        polylineId: current.polylineId,
        distance: current.distance + segment.distance,
        time: current.time + segmentTime,
        transfers: current.transfers,
        path: [...current.path, nextStation],
        segments: [...current.segments, segment],
        parent: current
      };

      openSet.push(newNode);
    }
  }

  /**
   * 환승을 통한 다른 폴리라인으로 확장
   */
  private async expandWithTransfer(current: PathNode, openSet: PathNode[], closedSet: Set<string>): Promise<void> {
    const transferLines = this.getTransferLines(current.station);
    
    if (transferLines.length <= 1) {
      return; // 환승 불가능
    }

    const availablePolylines = this.stationToPolylines.get(current.station) || [];
    
    for (const polylineId of availablePolylines) {
      if (polylineId === current.polylineId) {
        continue; // 같은 폴리라인은 제외
      }

      const nodeKey = `${current.station}-${polylineId}`;
      if (closedSet.has(nodeKey)) {
        continue;
      }

      // 환승 시간 추가 (5분 + 2분 페널티)
      const transferTime = 7;
      
      const transferNode: PathNode = {
        station: current.station,
        line: this.getLineFromPolylineId(polylineId),
        polylineId,
        distance: current.distance,
        time: current.time + transferTime,
        transfers: current.transfers + 1,
        path: current.path, // 같은 역이므로 경로에 추가하지 않음
        segments: current.segments,
        parent: current
      };

      openSet.push(transferNode);
    }
  }

  /**
   * 역과 폴리라인 매핑 구축
   */
  private async buildStationPolylineMapping(): Promise<void> {
    console.log('역-폴리라인 매핑 구축 중...');
    
    // 모든 역 좌표 가져오기
    const stationCoords = Object.entries(STATION_COORDINATES).map(([name, coords]) => ({
      name,
      x: coords.x,
      y: coords.y
    }));

    // 각 폴리라인에 대해 가까운 역들 찾기
    this.polylineData.forEach((polyline, polylineId) => {
      const nearbyStations = this.findNearbyStations(polyline, stationCoords, 50); // 50px 이내
      
      nearbyStations.forEach(station => {
        if (!this.stationToPolylines.has(station.name)) {
          this.stationToPolylines.set(station.name, []);
        }
        this.stationToPolylines.get(station.name)!.push(polylineId);
      });

      console.log(`폴리라인 ${polylineId}: ${nearbyStations.length}개 역 연결`);
    });

    console.log(`총 ${this.stationToPolylines.size}개 역이 폴리라인에 매핑됨`);
  }

  /**
   * 폴리라인 세그먼트 구축
   */
  private async buildPolylineSegments(): Promise<void> {
    console.log('폴리라인 세그먼트 구축 중...');
    
    this.polylineData.forEach((polyline, polylineId) => {
      // 이 폴리라인에 연결된 역들 찾기
      const connectedStations: {name: string, x: number, y: number}[] = [];
      
      this.stationToPolylines.forEach((polylines, stationName) => {
        if (polylines.includes(polylineId)) {
          const coords = STATION_COORDINATES[stationName];
          if (coords) {
            connectedStations.push({
              name: stationName,
              x: coords.x,
              y: coords.y
            });
          }
        }
      });

      if (connectedStations.length >= 2) {
        const segments = this.extractor.segmentByStations(polylineId, connectedStations);
        this.polylineSegments.set(polylineId, segments);
        console.log(`폴리라인 ${polylineId}: ${segments.length}개 세그먼트 생성`);
      }
    });
  }

  /**
   * 폴리라인 근처의 역들 찾기
   */
  private findNearbyStations(
    polyline: PolylineData, 
    stations: {name: string, x: number, y: number}[], 
    maxDistance: number
  ): {name: string, x: number, y: number}[] {
    const nearbyStations: {name: string, x: number, y: number}[] = [];
    
    stations.forEach(station => {
      let minDistance = Infinity;
      
      // 폴리라인의 각 점과의 최단 거리 계산
      polyline.points.forEach(point => {
        const distance = Math.sqrt(
          Math.pow(station.x - point[0], 2) + Math.pow(station.y - point[1], 2)
        );
        minDistance = Math.min(minDistance, distance);
      });
      
      if (minDistance <= maxDistance) {
        nearbyStations.push(station);
      }
    });
    
    return nearbyStations;
  }

  /**
   * 폴리라인 세그먼트의 이동 시간 계산
   */
  private calculateSegmentTime(segment: PolylineSegment): number {
    // SVG 좌표를 실제 거리로 변환 (대략적인 스케일)
    const pixelToMeter = 100; // 1px ≈ 100m (서울 지하철 기준)
    const realDistance = segment.distance * pixelToMeter;
    
    // 지하철 평균 속도 35km/h
    const avgSpeed = 35 * 1000 / 60; // m/min
    const travelTime = realDistance / avgSpeed;
    
    return Math.max(1, Math.round(travelTime)); // 최소 1분
  }

  /**
   * 역의 환승 가능 노선들 반환
   */
  private getTransferLines(stationName: string): string[] {
    const transfer = TRANSFER_STATIONS.find(t => t.stationName === stationName);
    return transfer ? transfer.lines : [];
  }

  /**
   * 폴리라인 ID에서 노선 번호 추출
   */
  private getLineFromPolylineId(polylineId: string): string {
    const polyline = this.polylineData.get(polylineId);
    if (!polyline) return '1';
    
    const className = polyline.lineClass;
    const match = className.match(/L(\d+)/);
    return match ? match[1] : '1';
  }
}