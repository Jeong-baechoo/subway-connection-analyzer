/**
 * SVG 분석을 통한 정밀 역 좌표 생성기
 * 역 마커와 폴리라인의 교차점을 계산하여 정확한 좌표를 생성
 */

import { extractStationMarkers, extractPolylineData, calculateStationCoordinates } from './stationMarkerExtractor';

/**
 * SVG 파일을 분석하여 정밀한 역 좌표를 생성
 */
export const generatePreciseStationCoordinates = async (svgUrl: string = '/Seoul_subway_linemap_ko.svg') => {
  try {
    console.log('🚇 SVG 지하철 지도 분석 시작...');
    
    // SVG 파일 로드
    const response = await fetch(svgUrl);
    const svgContent = await response.text();
    
    console.log('📄 SVG 파일 로드 완료');
    
    // 역 마커 추출
    const stationMarkers = extractStationMarkers(svgContent);
    console.log(`🎯 역 마커 ${stationMarkers.length}개 추출 완료`);
    
    // 폴리라인 데이터 추출
    const polylineData = extractPolylineData(svgContent);
    console.log(`📍 폴리라인 ${polylineData.length}개 추출 완료`);
    
    // 교차점 계산을 통한 정밀 좌표 생성
    const preciseCoordinates = calculateStationCoordinates(stationMarkers, polylineData);
    console.log(`✨ 정밀 좌표 ${Object.keys(preciseCoordinates).length}개 생성 완료`);
    
    // 결과 출력
    console.log('\n📊 생성된 좌표 데이터:');
    Object.entries(preciseCoordinates).forEach(([stationName, coord]) => {
      console.log(`  "${stationName}": { x: ${coord.x.toFixed(2)}, y: ${coord.y.toFixed(2)} }`);
    });
    
    return preciseCoordinates;
    
  } catch (error) {
    console.error('❌ 정밀 좌표 생성 실패:', error);
    throw error;
  }
};

/**
 * 생성된 좌표를 TypeScript 코드 형태로 포맷팅
 */
export const formatCoordinatesToTypeScript = (coordinates: { [key: string]: { x: number, y: number } }): string => {
  const entries = Object.entries(coordinates)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, coord]) => `  "${name}": { x: ${coord.x.toFixed(2)}, y: ${coord.y.toFixed(2)} }`)
    .join(',\n');
    
  return `// Precise polyline-projected coordinates for Seoul subway stations
// Generated from SVG station markers and polyline intersection analysis
// Each coordinate represents the exact position on the subway line polyline path

export const PRECISE_STATION_COORDINATES: { [stationName: string]: { x: number, y: number } } = {
${entries}
};`;
};

/**
 * 기존 좌표와 새로 생성된 좌표 비교
 */
export const compareCoordinates = (
  oldCoords: { [key: string]: { x: number, y: number } },
  newCoords: { [key: string]: { x: number, y: number } }
) => {
  const comparison = {
    added: [] as string[],
    removed: [] as string[],
    changed: [] as { name: string, oldCoord: { x: number, y: number }, newCoord: { x: number, y: number }, distance: number }[]
  };
  
  // 새로 추가된 역들
  Object.keys(newCoords).forEach(name => {
    if (!oldCoords[name]) {
      comparison.added.push(name);
    }
  });
  
  // 제거된 역들
  Object.keys(oldCoords).forEach(name => {
    if (!newCoords[name]) {
      comparison.removed.push(name);
    }
  });
  
  // 변경된 역들
  Object.keys(oldCoords).forEach(name => {
    if (newCoords[name]) {
      const oldCoord = oldCoords[name];
      const newCoord = newCoords[name];
      const distance = Math.sqrt(Math.pow(newCoord.x - oldCoord.x, 2) + Math.pow(newCoord.y - oldCoord.y, 2));
      
      if (distance > 1) { // 1픽셀 이상 차이나는 경우만
        comparison.changed.push({
          name,
          oldCoord,
          newCoord,
          distance
        });
      }
    }
  });
  
  return comparison;
};