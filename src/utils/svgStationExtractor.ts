/**
 * SVG에서 모든 역 마커와 좌표를 추출하는 도구
 */

export interface ExtractedStation {
  name: string;
  x: number;
  y: number;
  lineClass: string;
  lineNumber?: string;
}

export interface ExtractionResult {
  stations: ExtractedStation[];
  totalMarkers: number;
  lineClassCounts: { [key: string]: number };
}

/**
 * SVG에서 모든 역 마커 추출
 */
export const extractAllStationsFromSVG = async (svgUrl: string = '/Seoul_subway_linemap_ko.svg'): Promise<ExtractionResult> => {
  try {
    console.log('🚇 SVG에서 전체 역 데이터 추출 시작...');
    
    // SVG 파일 로드
    const response = await fetch(svgUrl);
    const svgText = await response.text();
    const parser = new DOMParser();
    const svgDoc = parser.parseFromString(svgText, 'image/svg+xml');
    
    // 모든 역 마커 라인 찾기 (S로 시작하는 클래스)
    const stationMarkers = svgDoc.querySelectorAll('line[class^="S"]');
    console.log(`🎯 발견된 역 마커: ${stationMarkers.length}개`);
    
    const extractedStations: ExtractedStation[] = [];
    const lineClassCounts: { [key: string]: number } = {};
    
    stationMarkers.forEach((marker, index) => {
      const lineElement = marker as SVGLineElement;
      const lineClass = lineElement.getAttribute('class') || '';
      const x1 = parseFloat(lineElement.getAttribute('x1') || '0');
      const y1 = parseFloat(lineElement.getAttribute('y1') || '0');
      const x2 = parseFloat(lineElement.getAttribute('x2') || '0');
      const y2 = parseFloat(lineElement.getAttribute('y2') || '0');
      
      // 라인 클래스 카운트
      lineClassCounts[lineClass] = (lineClassCounts[lineClass] || 0) + 1;
      
      // 마커 라인의 끝점에서 역 이름 찾기 (보통 x2, y2가 텍스트 방향)
      const stationName = findNearestStationText(svgDoc, x2, y2, 50);
      
      if (stationName) {
        extractedStations.push({
          name: stationName,
          x: x1, // x1, y1이 폴리라인 위의 정확한 위치
          y: y1,
          lineClass,
          lineNumber: extractLineNumber(lineClass)
        });
      } else {
        // 역 이름을 찾지 못한 경우 일련번호로 처리
        extractedStations.push({
          name: `${lineClass}_역${index + 1}`,
          x: x1,
          y: y1,
          lineClass,
          lineNumber: extractLineNumber(lineClass)
        });
      }
    });
    
    console.log(`✅ 추출 완료: ${extractedStations.length}개 역`);
    console.log('📊 노선별 역 수:', lineClassCounts);
    
    return {
      stations: extractedStations,
      totalMarkers: stationMarkers.length,
      lineClassCounts
    };
    
  } catch (error) {
    console.error('❌ SVG 역 추출 실패:', error);
    throw error;
  }
};

/**
 * 주어진 좌표 근처의 역 이름 텍스트 찾기
 */
const findNearestStationText = (svgDoc: Document, x: number, y: number, searchRadius: number = 50): string | null => {
  const textElements = svgDoc.querySelectorAll('text');
  let closestText: Element | null = null;
  let minDistance = Infinity;
  
  textElements.forEach(textElement => {
    const textX = parseFloat(textElement.getAttribute('x') || '0');
    const textY = parseFloat(textElement.getAttribute('y') || '0');
    const distance = Math.sqrt(Math.pow(x - textX, 2) + Math.pow(y - textY, 2));
    
    if (distance < searchRadius && distance < minDistance) {
      minDistance = distance;
      closestText = textElement;
    }
  });
  
  if (closestText) {
    const text = (closestText as any).textContent?.trim();
    // 역 이름으로 보이는 텍스트만 선택 (숫자만 있거나 너무 짧은 건 제외)
    if (text && text.length > 1 && !/^\d+$/.test(text) && !text.includes('Line') && !text.includes('호선')) {
      return text;
    }
  }
  
  return null;
};

/**
 * 라인 클래스에서 노선 번호 추출
 */
const extractLineNumber = (lineClass: string): string | undefined => {
  // S1, S2, ... S9 -> 1, 2, ... 9
  if (/^S\d$/.test(lineClass)) {
    return lineClass.substring(1);
  }
  
  // 기타 노선들
  const lineMap: { [key: string]: string } = {
    'SK1': '경의중앙선',
    'SK2': '경의중앙선',
    'SU': '우이신설선',
    'SSL': '신림선',
    'SP1': '신분당선',
    'SG1': '김포골드라인',
    'SI1': '인천1호선',
    'SI2': '인천2호선',
    'SY': '용인경전철',
    'SD': '의정부경전철',
    'SA': '공항철도',
    'SS': '수인분당선',
    'SUI': '우이신설선'
  };
  
  return lineMap[lineClass] || lineClass;
};

/**
 * 추출된 역 데이터를 TypeScript 코드로 포맷팅
 */
export const formatExtractedStationsToTypeScript = (stations: ExtractedStation[]): string => {
  const sortedStations = stations.sort((a, b) => a.name.localeCompare(b.name));
  
  const entries = sortedStations
    .map(station => `  "${station.name}": { x: ${station.x.toFixed(2)}, y: ${station.y.toFixed(2)} }`)
    .join(',\n');
    
  return `// Complete station coordinates extracted from Seoul subway SVG
// Generated automatically from all station markers in the map
// Total stations: ${stations.length}

export const COMPLETE_STATION_COORDINATES: { [stationName: string]: { x: number, y: number } } = {
${entries}
};`;
};

/**
 * 추출된 역 데이터를 JSON으로 포맷팅
 */
export const formatExtractedStationsToJSON = (stations: ExtractedStation[]): string => {
  const sortedStations = stations.sort((a, b) => a.name.localeCompare(b.name));
  
  const stationCoords = sortedStations.reduce((acc, station) => {
    acc[station.name] = { 
      x: Math.round(station.x * 100) / 100, 
      y: Math.round(station.y * 100) / 100 
    };
    return acc;
  }, {} as { [key: string]: { x: number, y: number } });
  
  const result = {
    title: "Complete Seoul Subway Station Coordinates",
    description: "All station coordinates extracted from SVG subway map",
    coordinate_system: "SVG coordinate system (0 0 5724 6516)",
    total_stations: stations.length,
    extraction_date: new Date().toISOString(),
    stations: stationCoords
  };
  
  return JSON.stringify(result, null, 2);
};

/**
 * 노선별 역 수 통계
 */
export const analyzeLineDistribution = (stations: ExtractedStation[]): void => {
  const lineStats: { [key: string]: { count: number, stations: string[] } } = {};
  
  stations.forEach(station => {
    const line = station.lineNumber || station.lineClass;
    if (!lineStats[line]) {
      lineStats[line] = { count: 0, stations: [] };
    }
    lineStats[line].count++;
    lineStats[line].stations.push(station.name);
  });
  
  console.log('\n📊 노선별 역 통계:');
  Object.entries(lineStats)
    .sort(([,a], [,b]) => b.count - a.count)
    .forEach(([line, stats]) => {
      console.log(`${line}: ${stats.count}개 역`);
      if (stats.count <= 10) {
        console.log(`  -> ${stats.stations.join(', ')}`);
      }
    });
};