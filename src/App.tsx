import React, { useState, useEffect } from 'react';
import { SubwayMap } from './components/SubwayMap';
import { StationSearch } from './components/StationSearch';
import { SVGParser } from './utils/svgParser';
import { RealSubwayPathfinder, PathOption } from './utils/realSubwayPathfinder';
import { Station, SubwayData, PathResult } from './types/subway';
import { testCoordinateGeneration, testCompleteStationExtraction } from './utils/testCoordinateGeneration';
import './App.css';

function App() {
  const [subwayData, setSubwayData] = useState<SubwayData | null>(null);
  const [realPathFinder, setRealPathFinder] = useState<RealSubwayPathfinder | null>(null);
  const [startStation, setStartStation] = useState<Station | null>(null);
  const [endStation, setEndStation] = useState<Station | null>(null);
  const [currentPath, setCurrentPath] = useState<PathResult | null>(null);
  const [currentPathOptions, setCurrentPathOptions] = useState<PathOption[]>([]);
  const [selectedPathIndex, setSelectedPathIndex] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usePolylineRouting, setUsePolylineRouting] = useState<boolean>(false);
  const [showStationDots, setShowStationDots] = useState<boolean>(false);
  const [showStationLabels, setShowStationLabels] = useState<boolean>(false);

  useEffect(() => {
    initializeSubwayData();
  }, []);

  const initializeSubwayData = async () => {
    try {
      setLoading(true);
      
      // 실제 지하철 데이터 기반 경로 찾기 초기화
      const realFinder = new RealSubwayPathfinder();
      setRealPathFinder(realFinder);
      
      // SVG 데이터는 시각화용으로만 사용
      const parser = new SVGParser();
      await parser.loadSVG('/Seoul_subway_linemap_ko.svg');
      
      const data = parser.parse();
      setSubwayData(data);
      
      // PathFinder는 더 이상 사용하지 않음 (RealSubwayPathfinder만 사용)
      
      console.log('지하철 데이터 로드 완료:', {
        svgStations: data.stations.length,
        svgLines: data.lines.length,
        svgConnections: data.connections.length,
        realStations: realFinder.getAllStations().length
      });
      
      console.log('실제 지하철 역 목록 (처음 10개):', realFinder.getAllStations().slice(0, 10));
    } catch (err) {
      setError('지하철 데이터를 로드하는 중 오류가 발생했습니다.');
      console.error('데이터 로드 오류:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleStartStationSelect = (station: Station) => {
    setStartStation(station);
    // 자동 검색 제거 - 버튼으로만 검색하도록 변경
  };

  const handleEndStationSelect = (station: Station) => {
    setEndStation(station);
    // 자동 검색 제거 - 버튼으로만 검색하도록 변경
  };

  const findPath = () => {
    if (!startStation || !endStation || !realPathFinder) {
      alert('출발역과 도착역을 모두 선택해주세요.');
      return;
    }

    try {
      console.log('경로 찾기 시작:', startStation.name, '→', endStation.name);
      
      // 출발역과 도착역이 실제 데이터에 있는지 확인
      const availableStations = realPathFinder.getAllStations();
      const startExists = availableStations.includes(startStation.name);
      const endExists = availableStations.includes(endStation.name);
      
      console.log('출발역 존재:', startExists, '도착역 존재:', endExists);
      
      if (!startExists || !endExists) {
        console.log('사용 가능한 역 목록:', availableStations.slice(0, 20));
        alert(`역 이름을 확인해주세요.\n출발역: ${startExists ? '✓' : '✗'} ${startStation.name}\n도착역: ${endExists ? '✓' : '✗'} ${endStation.name}`);
        return;
      }

      // 실제 지하철 경로 찾기 알고리즘 사용
      const pathOptions = realPathFinder.findBestPath(
        startStation.name, 
        endStation.name
      );
      
      console.log('찾은 경로 옵션 수:', pathOptions.length);
      
      if (pathOptions.length > 0) {
        setCurrentPathOptions(pathOptions);
        setSelectedPathIndex(0);
        
        // 첫 번째 경로를 현재 경로로 설정
        const bestPath = convertPathOptionToPathResult(pathOptions[0], startStation, endStation);
        setCurrentPath(bestPath);
        
        console.log('경로 찾기 완료:', pathOptions);
        console.log('최적 경로:', bestPath);
      } else {
        alert('경로를 찾을 수 없습니다. 두 역이 연결되어 있지 않을 수 있습니다.');
        setCurrentPath(null);
        setCurrentPathOptions([]);
      }
    } catch (err) {
      console.error('경로 찾기 오류:', err);
      alert('경로를 찾는 중 오류가 발생했습니다: ' + err);
    }
  };

  // PathOption을 PathResult로 변환하는 함수
  const convertPathOptionToPathResult = (
    pathOption: PathOption, 
    startStation: Station, 
    endStation: Station
  ): PathResult => {
    // SVG 상의 역 정보와 매칭하여 좌표 정보 포함
    const pathWithCoords: string[] = [];
    
    pathOption.path.forEach(stationName => {
      // SVG 데이터에서 해당 역 찾기
      const svgStation = subwayData?.stations.find(s => 
        s.name.includes(stationName) || 
        stationName.includes(s.name.replace('역', ''))
      );
      
      if (svgStation) {
        pathWithCoords.push(svgStation.id);
      } else {
        // 매칭되는 SVG 역이 없으면 가상 ID 생성
        pathWithCoords.push(`real_${stationName}`);
      }
    });

    const pathResult = {
      path: pathWithCoords,
      distance: pathOption.totalTime, // 시간을 거리로 사용
      lines: pathOption.segments.map(s => s.lineId),
      segments: pathOption.segments // 세그먼트 정보 포함
    };
    
    console.log('경로 변환 결과:', {
      originalPath: pathOption.path,
      convertedPath: pathWithCoords,
      segments: pathOption.segments,
      lines: pathResult.lines
    });
    
    return pathResult;
  };

  // 실제 지하철 역 이름으로 StationSearch용 가상 Station 객체 생성
  const createVirtualStations = (): Station[] => {
    if (!realPathFinder) return [];
    
    return realPathFinder.getAllStations().map((stationName, index) => ({
      id: `real_${stationName}`,
      name: stationName,
      x: 0, // 좌표는 나중에 SVG에서 찾아서 설정
      y: 0,
      lines: realPathFinder.getStationLines(stationName)
    }));
  };

  const resetPath = () => {
    setStartStation(null);
    setEndStation(null);
    setCurrentPath(null);
    setCurrentPathOptions([]);
    setSelectedPathIndex(0);
  };

  const swapStations = () => {
    if (startStation && endStation) {
      const temp = startStation;
      setStartStation(endStation);
      setEndStation(temp);
      // 교환 후 자동으로 경로 검색하지 않음
    }
  };

  if (loading) {
    return (
      <div className="App" style={{ padding: '20px', textAlign: 'center' }}>
        <h1>서울 지하철 경로 분석기</h1>
        <div>데이터를 로드하는 중...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="App" style={{ padding: '20px', textAlign: 'center' }}>
        <h1>서울 지하철 경로 분석기</h1>
        <div style={{ color: 'red' }}>{error}</div>
        <button onClick={initializeSubwayData} style={{ marginTop: '10px' }}>
          다시 시도
        </button>
      </div>
    );
  }

  if (!subwayData) {
    return <div>데이터를 불러올 수 없습니다.</div>;
  }

  return (
    <div className="App">
      <header style={{ padding: '20px', backgroundColor: '#f8f9fa', borderBottom: '1px solid #dee2e6' }}>
        <h1 style={{ margin: '0 0 20px 0', color: '#333' }}>서울 지하철 경로 분석기</h1>
        
        <div style={{ 
          display: 'flex', 
          gap: '15px', 
          alignItems: 'center',
          flexWrap: 'wrap',
          maxWidth: '1200px',
          margin: '0 auto'
        }}>
          <div style={{ minWidth: '200px' }}>
            <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>
              출발역
            </label>
            <StationSearch
              stations={createVirtualStations()}
              placeholder="출발역을 검색하세요"
              onStationSelect={handleStartStationSelect}
              value={startStation?.name || ''}
            />
          </div>

          <button
            onClick={swapStations}
            disabled={!startStation || !endStation}
            style={{
              padding: '8px 12px',
              backgroundColor: '#6c757d',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: startStation && endStation ? 'pointer' : 'not-allowed',
              marginTop: '25px'
            }}
            title="출발역과 도착역 바꾸기"
          >
            ⇄
          </button>

          <div style={{ minWidth: '200px' }}>
            <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>
              도착역
            </label>
            <StationSearch
              stations={createVirtualStations()}
              placeholder="도착역을 검색하세요"
              onStationSelect={handleEndStationSelect}
              value={endStation?.name || ''}
            />
          </div>

          <button
            onClick={findPath}
            disabled={!startStation || !endStation}
            style={{
              padding: '10px 20px',
              backgroundColor: startStation && endStation ? '#28a745' : '#6c757d',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: startStation && endStation ? 'pointer' : 'not-allowed',
              marginTop: '25px',
              fontWeight: 'bold'
            }}
          >
            길찾기
          </button>

          <button
            onClick={resetPath}
            style={{
              padding: '10px 20px',
              backgroundColor: '#dc3545',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              marginTop: '25px',
              marginLeft: '10px'
            }}
          >
            초기화
          </button>

          <button
            onClick={() => {
              console.log('🧪 정밀 좌표 생성 테스트 시작...');
              testCoordinateGeneration().catch(console.error);
            }}
            style={{
              padding: '10px 20px',
              backgroundColor: '#17a2b8',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              marginTop: '25px',
              marginLeft: '10px'
            }}
          >
            🧪 좌표 테스트
          </button>

          <button
            onClick={() => {
              console.log('🚇 SVG 전체 역 추출 시작...');
              testCompleteStationExtraction().catch(console.error);
            }}
            style={{
              padding: '10px 20px',
              backgroundColor: '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              marginTop: '25px',
              marginLeft: '10px'
            }}
          >
            🚇 전체 역 추출
          </button>

          <div style={{ 
            marginLeft: '20px', 
            display: 'flex', 
            flexDirection: 'column',
            gap: '8px',
            marginTop: '25px' 
          }}>
            <label style={{ 
              display: 'flex', 
              alignItems: 'center', 
              cursor: 'pointer',
              fontSize: '14px',
              color: '#495057'
            }}>
              <input
                type="checkbox"
                checked={usePolylineRouting}
                onChange={(e) => setUsePolylineRouting(e.target.checked)}
                style={{ marginRight: '8px' }}
              />
              🎯 정밀 경로 표시 (폴리라인 기반)
            </label>
            
            <label style={{ 
              display: 'flex', 
              alignItems: 'center', 
              cursor: 'pointer',
              fontSize: '14px',
              color: '#495057'
            }}>
              <input
                type="checkbox"
                checked={showStationDots}
                onChange={(e) => setShowStationDots(e.target.checked)}
                style={{ marginRight: '8px' }}
              />
              🔴 역 좌표 점 표시
            </label>
            
            <label style={{ 
              display: 'flex', 
              alignItems: 'center', 
              cursor: 'pointer',
              fontSize: '14px',
              color: '#495057'
            }}>
              <input
                type="checkbox"
                checked={showStationLabels}
                onChange={(e) => setShowStationLabels(e.target.checked)}
                disabled={!showStationDots}
                style={{ marginRight: '8px' }}
              />
              🏷️ 역 이름 라벨 표시
            </label>
          </div>
        </div>

        {currentPath && currentPathOptions.length > 0 && (
          <div style={{ 
            marginTop: '20px', 
            padding: '15px', 
            backgroundColor: '#d4edda', 
            borderRadius: '5px',
            maxWidth: '1200px',
            margin: '20px auto 0',
            border: '2px solid #28a745'
          }}>
            <h3 style={{ margin: '0 0 10px 0', color: '#155724' }}>
              🚇 최적 경로: {startStation?.name} → {endStation?.name}
            </h3>
            
            {/* 경로 옵션 선택 */}
            {currentPathOptions.length > 1 && (
              <div style={{ marginBottom: '15px' }}>
                <strong style={{ color: '#155724', marginRight: '10px' }}>경로 옵션:</strong>
                {currentPathOptions.map((option, index) => (
                  <button
                    key={index}
                    onClick={() => {
                      setSelectedPathIndex(index);
                      const newPath = convertPathOptionToPathResult(option, startStation!, endStation!);
                      setCurrentPath(newPath);
                    }}
                    style={{
                      margin: '0 5px',
                      padding: '5px 10px',
                      backgroundColor: selectedPathIndex === index ? '#28a745' : '#6c757d',
                      color: 'white',
                      border: 'none',
                      borderRadius: '15px',
                      fontSize: '12px',
                      cursor: 'pointer'
                    }}
                  >
                    옵션{index + 1} ({option.totalTransfers}회 환승)
                  </button>
                ))}
              </div>
            )}

            <div style={{ color: '#155724' }}>
              <strong>소요시간:</strong> {currentPathOptions[selectedPathIndex]?.totalTime}분 
              <span style={{ marginLeft: '20px' }}>
                <strong>환승:</strong> {currentPathOptions[selectedPathIndex]?.totalTransfers}회
              </span>
              <span style={{ marginLeft: '20px' }}>
                <strong>총 역수:</strong> {currentPathOptions[selectedPathIndex]?.totalStations}개
              </span>
            </div>
            
            <div style={{ marginTop: '10px' }}>
              <strong style={{ color: '#155724' }}>이용 노선:</strong>
              {currentPathOptions[selectedPathIndex]?.segments.map((segment, index) => (
                <span key={index} style={{ 
                  backgroundColor: segment.color, 
                  color: 'white', 
                  padding: '3px 8px', 
                  borderRadius: '12px',
                  fontSize: '12px',
                  marginLeft: '5px',
                  marginRight: '5px'
                }}>
                  {segment.lineName}
                </span>
              ))}
            </div>
            
            <div style={{ marginTop: '10px', color: '#155724' }}>
              <strong>경로 상세:</strong> {currentPathOptions[selectedPathIndex]?.path.join(' → ')}
            </div>
            
            <div style={{ marginTop: '8px', fontSize: '12px', color: '#6c757d' }}>
              💡 실제 서울 지하철 노선도를 기반으로 한 최적 경로입니다!
            </div>
          </div>
        )}
      </header>

      <main style={{ padding: '20px' }}>
        <SubwayMap
          stations={subwayData.stations}
          currentPath={currentPath}
          pathStationNames={currentPathOptions.length > 0 ? currentPathOptions[selectedPathIndex]?.path : null}
          usePolylineRouting={usePolylineRouting}
          useSimplePathRenderer={false} // 기본적으로 폴리라인 렌더러 사용
          showStationDots={showStationDots}
          showStationLabels={showStationLabels}
          onStationClick={(station) => {
            if (!startStation) {
              handleStartStationSelect(station);
            } else if (!endStation) {
              handleEndStationSelect(station);
            } else {
              // 이미 둘 다 선택된 경우, 출발역을 새로 선택한 역으로 변경
              setCurrentPath(null); // 기존 경로 초기화
              handleStartStationSelect(station);
            }
          }}
        />
      </main>

      <footer style={{ 
        padding: '20px', 
        textAlign: 'center', 
        backgroundColor: '#f8f9fa', 
        borderTop: '1px solid #dee2e6',
        color: '#666'
      }}>
        <p>React + TypeScript + D3.js로 구현된 서울 지하철 경로 분석기</p>
        <p>지도를 드래그하여 이동하고, 휠로 확대/축소할 수 있습니다.</p>
      </footer>
    </div>
  );
}

export default App;
