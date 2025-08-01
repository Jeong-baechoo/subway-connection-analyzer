/**
 * 정밀 좌표 생성 시스템 테스트
 */

import { generatePreciseStationCoordinates, formatCoordinatesToTypeScript, compareCoordinates } from './preciseCoordinateGenerator';
import { extractAllStationsFromSVG, formatExtractedStationsToTypeScript, formatExtractedStationsToJSON, analyzeLineDistribution } from './svgStationExtractor';
import { PRECISE_STATION_COORDINATES } from '../data/preciseStationCoordinates';

/**
 * 좌표 생성 시스템 테스트 실행
 */
export const testCoordinateGeneration = async () => {
  console.log('🚀 정밀 좌표 생성 테스트 시작\n');
  
  try {
    // 새로운 좌표 생성
    const newCoordinates = await generatePreciseStationCoordinates();
    
    // 기존 좌표와 비교
    console.log('\n🔍 기존 좌표와 비교 분석...');
    const comparison = compareCoordinates(PRECISE_STATION_COORDINATES, newCoordinates);
    
    console.log(`\n📊 비교 결과:`);
    console.log(`  새로 추가된 역: ${comparison.added.length}개`);
    console.log(`  제거된 역: ${comparison.removed.length}개`);
    console.log(`  변경된 역: ${comparison.changed.length}개`);
    
    if (comparison.added.length > 0) {
      console.log('\n➕ 새로 추가된 역들:');
      comparison.added.forEach(name => console.log(`  - ${name}`));
    }
    
    if (comparison.removed.length > 0) {
      console.log('\n➖ 제거된 역들:');
      comparison.removed.forEach(name => console.log(`  - ${name}`));
    }
    
    if (comparison.changed.length > 0) {
      console.log('\n🔄 크게 변경된 역들 (1픽셀 이상):');
      comparison.changed
        .sort((a, b) => b.distance - a.distance)
        .slice(0, 10)
        .forEach(change => {
          console.log(`  - ${change.name}: ${change.distance.toFixed(2)}px 이동`);
          console.log(`    기존: (${change.oldCoord.x}, ${change.oldCoord.y})`);
          console.log(`    신규: (${change.newCoord.x}, ${change.newCoord.y})`);
        });
    }
    
    // TypeScript 코드 생성
    const tsCode = formatCoordinatesToTypeScript(newCoordinates);
    console.log('\n💾 생성된 TypeScript 코드를 콘솔에서 확인하세요.');
    
    return {
      coordinates: newCoordinates,
      comparison,
      tsCode
    };
    
  } catch (error) {
    console.error('❌ 테스트 실패:', error);
    throw error;
  }
};

/**
 * SVG에서 모든 역 추출 테스트
 */
export const testCompleteStationExtraction = async () => {
  console.log('🚀 SVG 전체 역 추출 테스트 시작\n');
  
  try {
    // SVG에서 모든 역 추출
    const extractionResult = await extractAllStationsFromSVG();
    
    console.log(`\n📊 추출 결과:`);
    console.log(`  총 역 마커: ${extractionResult.totalMarkers}개`);
    console.log(`  추출된 역: ${extractionResult.stations.length}개`);
    console.log(`  기존 데이터: ${Object.keys(PRECISE_STATION_COORDINATES).length}개`);
    
    // 노선별 통계
    analyzeLineDistribution(extractionResult.stations);
    
    // 기존 데이터와 비교
    const extractedCoords = extractionResult.stations.reduce((acc, station) => {
      acc[station.name] = { x: station.x, y: station.y };
      return acc;
    }, {} as { [key: string]: { x: number, y: number } });
    
    const comparison = compareCoordinates(PRECISE_STATION_COORDINATES, extractedCoords);
    
    console.log(`\n🔍 기존 데이터와 비교:`);
    console.log(`  새로 발견된 역: ${comparison.added.length}개`);
    console.log(`  기존에만 있는 역: ${comparison.removed.length}개`);
    console.log(`  좌표가 다른 역: ${comparison.changed.length}개`);
    
    if (comparison.added.length > 0) {
      console.log('\n➕ 새로 발견된 역들 (처음 20개):');
      comparison.added.slice(0, 20).forEach(name => console.log(`  - ${name}`));
    }
    
    // TypeScript 및 JSON 코드 생성
    const tsCode = formatExtractedStationsToTypeScript(extractionResult.stations);
    const jsonData = formatExtractedStationsToJSON(extractionResult.stations);
    
    console.log('\n💾 완전한 좌표 데이터 생성 완료');
    console.log('📄 TypeScript 코드 길이:', tsCode.length, '자');
    console.log('📄 JSON 데이터 길이:', jsonData.length, '자');
    
    // JSON 파일로 저장할 수 있도록 다운로드 링크 제공
    if (typeof window !== 'undefined') {
      const blob = new Blob([jsonData], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      console.log('📥 JSON 다운로드용 URL 생성:', url);
      
      // 자동 다운로드 링크 생성
      const link = document.createElement('a');
      link.href = url;
      link.download = 'complete_seoul_subway_stations.json';
      document.body.appendChild(link);
      console.log('🔗 자동 다운로드 링크 준비 완료. 다운로드하려면: link.click()');
      
      // 전역에서 다운로드할 수 있도록 설정
      (window as any).downloadStationJSON = () => {
        link.click();
        console.log('📥 JSON 파일 다운로드 시작');
      };
    }
    
    return {
      extractionResult,
      comparison,
      tsCode,
      jsonData
    };
    
  } catch (error) {
    console.error('❌ SVG 추출 테스트 실패:', error);
    throw error;
  }
};

// 브라우저 콘솔에서 직접 실행할 수 있도록 전역에 등록
if (typeof window !== 'undefined') {
  (window as any).testCoordinateGeneration = testCoordinateGeneration;
  (window as any).testCompleteStationExtraction = testCompleteStationExtraction;
}