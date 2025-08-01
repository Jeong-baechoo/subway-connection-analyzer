import { 
  SEOUL_SUBWAY_LINES, 
  TRANSFER_STATIONS, 
  STATION_DISTANCES,
  DEFAULT_TRAVEL_TIME,
  TRANSFER_TIME,
  TRANSFER_PENALTY,
  SubwayLineData,
  STATION_COORDINATES
} from '../data/seoulSubwayData';
import mergedStationData from '../data/merged_seoul_subway_stations.json';

export interface RouteSegment {
  lineId: string;
  lineName: string;
  startStation: string;
  endStation: string;
  stations: string[];
  color: string;
}

export interface PathOption {
  totalTime: number;
  totalTransfers: number;
  totalStations: number;
  segments: RouteSegment[];
  path: string[]; // 전체 경로의 역 순서
}

export class RealSubwayPathfinder {
  private lineMap: Map<string, SubwayLineData>;
  private stationToLines: Map<string, string[]>;
  private transferMap: Map<string, string[]>;
  private distanceMap: Map<string, number>;

  constructor() {
    this.lineMap = new Map();
    this.stationToLines = new Map();
    this.transferMap = new Map();
    this.distanceMap = new Map();
    
    this.initializeData();
  }

  private initializeData(): void {
    // 노선 맵 구성
    SEOUL_SUBWAY_LINES.forEach(line => {
      this.lineMap.set(line.lineId, line);
    });

    // 각 역이 속한 노선들 매핑
    SEOUL_SUBWAY_LINES.forEach(line => {
      console.log(`${line.lineId}호선 역들을 stationToLines에 매핑 중... (${line.stations.length}개 역)`);
      line.stations.forEach(station => {
        if (!this.stationToLines.has(station)) {
          this.stationToLines.set(station, []);
        }
        this.stationToLines.get(station)!.push(line.lineId);
      });
    });
    
    // 9호선 역들이 제대로 매핑되었는지 확인
    const line9Stations = ['신목동', '염창', '등촌', '증미'];
    console.log('=== 9호선 주요 역들의 매핑 상태 ===');
    line9Stations.forEach(station => {
      const lines = this.stationToLines.get(station);
      console.log(`${station}: ${lines ? lines.join(', ') : '매핑 없음'}`);
    });

    // 환승 정보 매핑
    TRANSFER_STATIONS.forEach(transfer => {
      this.transferMap.set(transfer.stationName, transfer.lines);
    });

    // 역간 거리/시간 매핑 (양방향)
    STATION_DISTANCES.forEach(distance => {
      const key1 = `${distance.from}-${distance.to}-${distance.lineId}`;
      const key2 = `${distance.to}-${distance.from}-${distance.lineId}`;
      this.distanceMap.set(key1, distance.travelTime);
      this.distanceMap.set(key2, distance.travelTime);
    });
  }

  findBestPath(startStation: string, endStation: string): PathOption[] {
    console.log(`거리 기반 경로 찾기 시작: ${startStation} → ${endStation}`);
    
    // 디버깅: 시작역과 종료역의 노선 정보 확인
    const startLines = this.stationToLines.get(startStation) || [];
    const endLines = this.stationToLines.get(endStation) || [];
    console.log(`시작역 ${startStation}의 노선:`, startLines);
    console.log(`종료역 ${endStation}의 노선:`, endLines);
    
    if (startStation === endStation) {
      console.log('출발역과 도착역이 같음');
      return [];
    }

    // 역이 실제로 존재하는지 확인
    // (이미 위에서 startLines, endLines를 선언했으므로 제거)
    
    if (!startLines || !endLines) {
      console.log('역 정보를 찾을 수 없음');
      return [];
    }

    // 다익스트라 알고리즘으로 최단 경로 찾기
    const shortestPaths = this.findShortestPathsWithDijkstra(startStation, endStation);
    console.log(`다익스트라로 찾은 경로 수: ${shortestPaths.length}`);
    
    // 경로 정렬: 1) 최단 시간, 2) 최소 환승, 3) 최소 역수
    shortestPaths.sort((a, b) => {
      if (a.totalTime !== b.totalTime) {
        return a.totalTime - b.totalTime;
      }
      if (a.totalTransfers !== b.totalTransfers) {
        return a.totalTransfers - b.totalTransfers;
      }
      return a.totalStations - b.totalStations;
    });

    // 상위 3개 경로만 반환
    const result = shortestPaths.slice(0, 3);
    console.log('다익스트라 최적 경로:', result);
    return result;
  }

  private findShortestPathsWithDijkstra(startStation: string, endStation: string): PathOption[] {
    // 다익스트라 알고리즘 구현
    interface DijkstraNode {
      station: string;
      line: string;
      distance: number;
      path: Array<{station: string, line: string}>;
      transfers: number;
    }
    
    // 우선순위 큐 (최소 힙)
    const priorityQueue: DijkstraNode[] = [];
    const distances = new Map<string, number>();
    const visited = new Set<string>();
    const foundPaths: PathOption[] = [];
    
    // 초기화: 출발역의 모든 노선에서 시작
    const startLines = this.stationToLines.get(startStation) || [];
    console.log(`${startStation}에서 시작 가능한 노선들:`, startLines);
    startLines.forEach(lineId => {
      const key = `${startStation}-${lineId}`;
      console.log(`초기 큐에 추가: ${key}`);
      priorityQueue.push({
        station: startStation,
        line: lineId,
        distance: 0,
        path: [{station: startStation, line: lineId}],
        transfers: 0
      });
      distances.set(key, 0);
    });
    
    let iterationCount = 0;
    while (priorityQueue.length > 0 && iterationCount < 1000) { // 무한루프 방지
      iterationCount++;
      // 가장 거리가 짧은 노드 선택 (우선순위 큐 시뮬레이션)
      priorityQueue.sort((a, b) => a.distance - b.distance);
      const current = priorityQueue.shift()!;
      
      const currentKey = `${current.station}-${current.line}`;
      console.log(`[${iterationCount}] 현재 처리: ${currentKey}, 거리: ${current.distance}, 환승: ${current.transfers}`);
      
      if (visited.has(currentKey)) {
        console.log(`  -> 이미 방문한 노드, 스킵`);
        continue;
      }
      visited.add(currentKey);
      
      // 목적지 도달
      if (current.station === endStation) {
        console.log(`  -> 목적지 도달! 경로 길이: ${current.path.length}`);
        console.log(`  -> 경로:`, current.path.map(p => `${p.station}(${p.line}호선)`).join(' -> '));
        const pathOption = this.buildPathOption(current.path);
        foundPaths.push(pathOption);
        
        // 여러 경로를 찾기 위해 계속 진행하되, 너무 많은 경로는 제한
        if (foundPaths.length >= 5) break;
        continue;
      }
      
      // 현재 노선에서 인접한 역들로 이동
      console.log(`  -> ${current.line}호선에서 인접 역으로 확장 시작`);
      this.expandAlongLineWithDijkstra(current, priorityQueue, distances, visited);
      
      // 환승 가능한 역에서 다른 노선으로 이동
      console.log(`  -> ${current.station}에서 환승 확장 시작`);
      this.expandWithTransferDijkstra(current, priorityQueue, distances, visited);
    }
    
    return foundPaths;
  }

  private expandAlongLineWithDijkstra(
    current: { station: string; line: string; distance: number; path: Array<{station: string, line: string}>; transfers: number },
    priorityQueue: Array<{ station: string; line: string; distance: number; path: Array<{station: string, line: string}>; transfers: number }>,
    distances: Map<string, number>,
    visited: Set<string>
  ): void {
    const line = this.lineMap.get(current.line);
    if (!line) return;

    const currentIndex = line.stations.indexOf(current.station);
    if (currentIndex === -1) return;

    // 양방향으로 다음 역 탐색
    const directions = [currentIndex - 1, currentIndex + 1];
    
    directions.forEach(nextIndex => {
      if (nextIndex >= 0 && nextIndex < line.stations.length) {
        const nextStation = line.stations[nextIndex];
        const nextKey = `${nextStation}-${current.line}`;
        
        console.log(`    체크: ${current.station} -> ${nextStation} (${current.line}호선)`);
        
        if (visited.has(nextKey)) {
          console.log(`      이미 방문함`);
          return;
        }
        
        // 이미 방문한 역인지 확인 (순환 방지)
        const alreadyInPath = current.path.some(p => p.station === nextStation && p.line === current.line);
        if (alreadyInPath) {
          console.log(`      경로에 이미 포함됨`);
          return;
        }

        // 실제 거리/시간 가져오기
        const travelTime = this.getTravelTime(current.station, nextStation, current.line);
        const newDistance = current.distance + travelTime;
        
        console.log(`      이동 시간: ${travelTime}분, 총 거리: ${newDistance}`);
        
        // 더 짧은 경로를 발견한 경우에만 추가
        const existingDistance = distances.get(nextKey);
        if (existingDistance === undefined || newDistance < existingDistance) {
          distances.set(nextKey, newDistance);
          
          priorityQueue.push({
            station: nextStation,
            line: current.line,
            distance: newDistance,
            path: [...current.path, {station: nextStation, line: current.line}],
            transfers: current.transfers
          });
        }
      }
    });
  }

  private expandWithTransferDijkstra(
    current: { station: string; line: string; distance: number; path: Array<{station: string, line: string}>; transfers: number },
    priorityQueue: Array<{ station: string; line: string; distance: number; path: Array<{station: string, line: string}>; transfers: number }>,
    distances: Map<string, number>,
    visited: Set<string>
  ): void {
    const transferLines = this.transferMap.get(current.station);
    if (!transferLines) {
      console.log(`    환승 불가능한 역`);
      return;
    }

    console.log(`    환승 가능 노선들:`, transferLines);
    transferLines.forEach(lineId => {
      if (lineId === current.line) {
        console.log(`      ${lineId}호선: 같은 노선이므로 스킵`);
        return; // 같은 노선은 제외
      }
      
      const transferKey = `${current.station}-${lineId}`;
      console.log(`    환승 체크: ${current.station} -> ${lineId}호선`);
      
      if (visited.has(transferKey)) {
        console.log(`      이미 방문함`);
        return;
      }

      // 환승 비용 계산 (환승 시간 + 환승 페널티)
      const transferCost = TRANSFER_TIME + TRANSFER_PENALTY;
      const newDistance = current.distance + transferCost;
      
      // 더 짧은 경로를 발견한 경우에만 추가
      const existingDistance = distances.get(transferKey);
      if (existingDistance === undefined || newDistance < existingDistance) {
        distances.set(transferKey, newDistance);
        
        priorityQueue.push({
          station: current.station,
          line: lineId,
          distance: newDistance,
          path: [...current.path, {station: current.station, line: lineId}],
          transfers: current.transfers + 1
        });
      }
    });
  }

  // 실제 역간 거리/시간 가져오기
  private getTravelTime(fromStation: string, toStation: string, lineId: string): number {
    const key = `${fromStation}-${toStation}-${lineId}`;
    const travelTime = this.distanceMap.get(key);
    
    if (travelTime !== undefined) {
      console.log(`실제 거리 데이터 사용: ${fromStation} → ${toStation} (${lineId}호선): ${travelTime}분`);
      return travelTime;
    }
    
    // 실제 데이터가 없으면 기본값 사용
    console.log(`기본 거리 데이터 사용: ${fromStation} → ${toStation} (${lineId}호선): ${DEFAULT_TRAVEL_TIME}분`);
    return DEFAULT_TRAVEL_TIME;
  }

  private buildPathOption(path: Array<{station: string, line: string}>): PathOption {
    const segments: RouteSegment[] = [];
    const stationPath: string[] = [];
    let currentSegment: RouteSegment | null = null;
    let totalActualTime = 0;

    path.forEach((step, index) => {
      stationPath.push(step.station);

      if (!currentSegment || currentSegment.lineId !== step.line) {
        // 새 구간 시작
        if (currentSegment) {
          segments.push(currentSegment);
        }
        
        const line = this.lineMap.get(step.line);
        currentSegment = {
          lineId: step.line,
          lineName: line?.lineName || `${step.line}호선`,
          startStation: step.station,
          endStation: step.station,
          stations: [step.station],
          color: line?.color || '#666666'
        };

        // 환승 시간 추가 (첫 번째 구간 제외)
        if (index > 0) {
          totalActualTime += TRANSFER_TIME + TRANSFER_PENALTY;
        }
      } else {
        // 기존 구간 확장
        currentSegment.endStation = step.station;
        currentSegment.stations.push(step.station);

        // 실제 역간 이동 시간 추가
        if (index > 0) {
          const prevStep = path[index - 1];
          if (prevStep.line === step.line) {
            const travelTime = this.getTravelTime(prevStep.station, step.station, step.line);
            totalActualTime += travelTime;
          }
        }
      }
    });

    if (currentSegment) {
      segments.push(currentSegment);
    }

    // 통계 계산 (실제 거리 기반)
    const totalStations = stationPath.length;
    const totalTransfers = Math.max(0, segments.length - 1);

    return {
      totalTime: Math.round(totalActualTime * 10) / 10, // 소수점 1자리로 반올림
      totalTransfers,
      totalStations,
      segments,
      path: stationPath
    };
  }

  // 특정 역이 속한 노선들 반환
  getStationLines(stationName: string): string[] {
    return this.stationToLines.get(stationName) || [];
  }

  // 모든 역 이름 반환 (자동완성용)
  getAllStations(): string[] {
    // merged_seoul_subway_stations.json에 있는 모든 역 이름을 반환 (387개 역)
    return Object.keys((mergedStationData.stations as any)).sort();
  }

  // 특정 노선의 색상 반환
  getLineColor(lineId: string): string {
    return this.lineMap.get(lineId)?.color || '#666666';
  }
}