import { Station, Connection, SubwayLine } from '../types/subway';

export class ConnectionBuilder {
  static buildConnections(stations: Station[], lines: SubwayLine[]): Connection[] {
    const connections: Connection[] = [];
    
    // 1. 거리 기반 연결 생성 (인접한 역들)
    const distanceConnections = this.createDistanceBasedConnections(stations);
    connections.push(...distanceConnections);
    
    // 2. 같은 이름의 역들 연결 (환승역)
    const transferConnections = this.createTransferConnections(stations);
    connections.push(...transferConnections);
    
    // 3. 일반적인 지하철 노선 연결 추가
    const commonConnections = this.createCommonConnections(stations);
    connections.push(...commonConnections);
    
    return connections;
  }
  
  private static createDistanceBasedConnections(stations: Station[]): Connection[] {
    const connections: Connection[] = [];
    const maxDistance = 150; // 픽셀 단위
    
    for (let i = 0; i < stations.length; i++) {
      for (let j = i + 1; j < stations.length; j++) {
        const station1 = stations[i];
        const station2 = stations[j];
        
        const distance = this.calculateDistance(station1, station2);
        
        if (distance < maxDistance) {
          connections.push({
            from: station1.id,
            to: station2.id,
            line: '1', // 기본 라인
            weight: distance
          });
        }
      }
    }
    
    return connections;
  }
  
  private static createTransferConnections(stations: Station[]): Connection[] {
    const connections: Connection[] = [];
    const stationNameMap = new Map<string, Station[]>();
    
    // 같은 이름의 역들을 그룹화
    stations.forEach(station => {
      const baseName = this.getBaseName(station.name);
      if (!stationNameMap.has(baseName)) {
        stationNameMap.set(baseName, []);
      }
      stationNameMap.get(baseName)!.push(station);
    });
    
    // 같은 이름의 역들끼리 연결 (환승역)
    stationNameMap.forEach(stationGroup => {
      if (stationGroup.length > 1) {
        for (let i = 0; i < stationGroup.length; i++) {
          for (let j = i + 1; j < stationGroup.length; j++) {
            connections.push({
              from: stationGroup[i].id,
              to: stationGroup[j].id,
              line: 'transfer',
              weight: 1 // 환승 가중치
            });
          }
        }
      }
    });
    
    return connections;
  }
  
  private static createCommonConnections(stations: Station[]): Connection[] {
    const connections: Connection[] = [];
    
    // 서울 지하철의 주요 연결 정보를 하드코딩
    const commonRoutes = [
      // 1호선 주요 구간
      ['서울역', '시청', '종각', '종로3가', '종로5가', '동대문'],
      // 2호선 순환선 일부
      ['강남', '역삼', '선릉', '삼성', '종합운동장', '신천'],
      ['홍대입구', '신촌', '이대', '아현', '충정로', '시청'],
      // 3호선
      ['종로3가', '을지로3가', '충무로', '동대입구', '약수', '금고'],
      // 주요 환승역들
      ['강남', '신논현'], ['역삼', '강남'], ['교대', '서초'],
      ['홍대입구', '합정'], ['신촌', '홍대입구'],
      ['종로3가', '을지로3가'], ['충무로', '명동'],
    ];
    
    commonRoutes.forEach(route => {
      for (let i = 0; i < route.length - 1; i++) {
        const station1 = this.findStationByName(stations, route[i]);
        const station2 = this.findStationByName(stations, route[i + 1]);
        
        if (station1 && station2) {
          connections.push({
            from: station1.id,
            to: station2.id,
            line: '1',
            weight: 50 // 고정 가중치
          });
        }
      }
    });
    
    return connections;
  }
  
  private static calculateDistance(station1: Station, station2: Station): number {
    const dx = station1.x - station2.x;
    const dy = station1.y - station2.y;
    return Math.sqrt(dx * dx + dy * dy);
  }
  
  private static getBaseName(stationName: string): string {
    // 역명에서 불필요한 부분 제거
    return stationName
      .replace(/역$/, '')
      .replace(/\d+가$/, '')
      .replace(/\(.*\)/, '')
      .trim();
  }
  
  private static findStationByName(stations: Station[], name: string): Station | undefined {
    return stations.find(station => 
      station.name === name || 
      station.name.includes(name) || 
      name.includes(station.name.replace('역', ''))
    );
  }
}