/**
 * 역 좌표 해결 유틸리티
 * 환승역은 SVG 환승 마커 좌표를, 일반역은 기본 좌표를 사용
 */

import mergedStationData from '../data/merged_seoul_subway_stations.json';
import { TRANSFER_STATION_SVG_COORDINATES } from '../data/transferStationCoords';

/**
 * 역 이름에 대해 가장 적절한 좌표를 반환
 * 환승역인 경우 환승 마커의 정확한 좌표를 우선 사용
 */
export const getStationCoordinates = (stationName: string): { x: number, y: number } | null => {
  // 1. 환승역 좌표 우선 사용
  if (TRANSFER_STATION_SVG_COORDINATES[stationName]) {
    return TRANSFER_STATION_SVG_COORDINATES[stationName];
  }
  
  // 2. 일반 역 좌표 사용
  const stationCoords = (mergedStationData.stations as any)[stationName];
  if (stationCoords) {
    return {
      x: stationCoords.x,
      y: stationCoords.y
    };
  }
  
  // 3. 좌표를 찾을 수 없음
  return null;
};

/**
 * 여러 역의 좌표를 한번에 가져오기
 */
export const getMultipleStationCoordinates = (stationNames: string[]): Array<{
  name: string;
  x: number;
  y: number;
  isTransfer: boolean;
}> => {
  const coordinates: Array<{
    name: string;
    x: number;
    y: number;
    isTransfer: boolean;
  }> = [];
  
  for (const stationName of stationNames) {
    const coords = getStationCoordinates(stationName);
    if (coords) {
      coordinates.push({
        name: stationName,
        x: coords.x,
        y: coords.y,
        isTransfer: TRANSFER_STATION_SVG_COORDINATES[stationName] !== undefined
      });
    }
  }
  
  return coordinates;
};

/**
 * 환승역인지 확인
 */
export const isTransferStation = (stationName: string): boolean => {
  return TRANSFER_STATION_SVG_COORDINATES[stationName] !== undefined;
};

/**
 * 모든 환승역 목록 반환
 */
export const getTransferStationNames = (): string[] => {
  return Object.keys(TRANSFER_STATION_SVG_COORDINATES);
};

/**
 * 좌표 정보와 함께 환승역 목록 반환
 */
export const getTransferStationsWithCoords = (): Array<{
  name: string;
  x: number;
  y: number;
}> => {
  return Object.entries(TRANSFER_STATION_SVG_COORDINATES).map(([name, coords]) => ({
    name,
    x: coords.x,
    y: coords.y
  }));
};

/**
 * 경로상의 환승 지점들을 식별
 */
export const identifyTransferPoints = (stationNames: string[]): Array<{
  name: string;
  index: number;
  x: number;
  y: number;
}> => {
  const transferPoints: Array<{
    name: string;
    index: number;
    x: number;
    y: number;
  }> = [];
  
  stationNames.forEach((stationName, index) => {
    if (isTransferStation(stationName)) {
      const coords = TRANSFER_STATION_SVG_COORDINATES[stationName];
      transferPoints.push({
        name: stationName,
        index,
        x: coords.x,
        y: coords.y
      });
    }
  });
  
  return transferPoints;
};

/**
 * 통계 정보 반환
 */
export const getCoordinateStats = () => {
  const totalStations = Object.keys((mergedStationData.stations as any)).length;
  const transferStations = Object.keys(TRANSFER_STATION_SVG_COORDINATES).length;
  
  return {
    totalStations,
    transferStations,
    regularStations: totalStations - transferStations,
    transferCoverage: ((transferStations / totalStations) * 100).toFixed(1) + '%'
  };
};

// 초기화 시 통계 출력
console.log('🚇 좌표 시스템 초기화:', getCoordinateStats());