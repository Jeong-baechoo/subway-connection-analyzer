#!/usr/bin/env python3
"""
SVG에서 환승역(stn-transfer) 그룹의 정확한 좌표 추출
"""

import xml.etree.ElementTree as ET
import json
import re
import math

def extract_transfer_coordinates(svg_file_path):
    """SVG에서 환승역 좌표 추출"""
    
    print("🔄 SVG에서 환승역 좌표 추출 시작...")
    
    # SVG 파일 읽기
    with open(svg_file_path, 'r', encoding='utf-8') as file:
        svg_content = file.read()
    
    # XML 파싱
    root = ET.fromstring(svg_content)
    
    # stn-transfer 그룹 찾기
    transfer_group = None
    for elem in root.iter():
        if elem.get('id') == 'stn-transfer':
            transfer_group = elem
            break
    
    if transfer_group is None:
        print("❌ stn-transfer 그룹을 찾을 수 없음")
        return []
    
    print("✅ stn-transfer 그룹 발견")
    
    # use 태그들에서 환승역 좌표 추출
    transfer_coords = []
    
    # 전체 문서에서 환승역 관련 use 태그 찾기
    for use_elem in root.iter():
        if use_elem.tag.endswith('use'):
            href = use_elem.get('{http://www.w3.org/1999/xlink}href') or use_elem.get('href', '')
            transform = use_elem.get('transform', '')
            element_id = use_elem.get('id', '')
            
            # 환승역 심볼을 참조하는지 확인
            if href == '#환승역' and transform:
                # transform="matrix(4 0 0 -4 3167.918 2411.7813)" 형태에서 좌표 추출
                matrix_match = re.search(r'matrix\([^)]+\s+([0-9.-]+)\s+([0-9.-]+)\)', transform)
                if matrix_match:
                    x = float(matrix_match.group(1))
                    y = float(matrix_match.group(2))
                    
                    transfer_coords.append({
                        'id': element_id,
                        'x': x,
                        'y': y,
                        'transform': transform
                    })
    
    print(f"📍 추출된 환승역 좌표: {len(transfer_coords)}개")
    
    # 좌표별로 정렬하여 중복 제거
    unique_coords = {}
    for coord in transfer_coords:
        coord_key = f"{coord['x']:.1f},{coord['y']:.1f}"
        if coord_key not in unique_coords:
            unique_coords[coord_key] = coord
    
    print(f"📍 중복 제거 후: {len(unique_coords)}개")
    
    return list(unique_coords.values())

def match_with_station_names(transfer_coords):
    """환승역 좌표를 실제 역 이름과 매칭"""
    
    print("\n🔍 환승역 좌표와 역 이름 매칭...")
    
    # 기존 역 좌표 로드
    with open('src/data/merged_seoul_subway_stations.json', 'r', encoding='utf-8') as f:
        station_data = json.load(f)
    
    stations = station_data['stations']
    
    # 알려진 환승역들
    known_transfers = [
        '서울역', '시청', '종로3가', '을지로3가', '을지로4가', '동대문역사문화공원',
        '신설동', '왕십리', '충무로', '교대', '사당', '잠실', '건대입구', '홍대입구',
        '공덕', '신도림', '가산디지털단지', '대림', '영등포구청', '당산', '노원',
        '태릉입구', '군자', '신촌', '강남', '역삼', '선릉', '삼성', '종합운동장',
        '을지로입구', '충정로', '합정', '이대', '아현', '종로5가', '동대문', '청량리',
        '상왕십리', '뚝섬', '성수', '구의', '강변', '잠실나루', '신천', '방배', '서초',
        '낙성대', '서울대입구', '봉천', '신림', '신대방', '구로디지털단지', '영등포',
        '문래', '양평', '마포', '애오개', '서대문', '광화문', '청구', '신금고', '행당',
        '마장', '답십리', '장한평', '아차산', '광나루', '천호', '강동', '길동', '굽은다리',
        '명일', '고덕', '상일동', '방이', '오금', '개롱', '거여', '마천', '혜화', '한성대입구',
        '삼각지', '이촌', '용산', '노량진', '대방', '신길', '구로', '개봉', '오류동', '온수'
    ]
    
    matched_transfers = []
    threshold = 100  # 허용 거리
    
    for transfer_coord in transfer_coords:
        # 가장 가까운 환승역 찾기
        closest_station = None
        min_distance = float('inf')
        
        for station_name in known_transfers:
            if station_name in stations:
                station_coord = stations[station_name]
                distance = math.sqrt(
                    (transfer_coord['x'] - station_coord['x'])**2 + 
                    (transfer_coord['y'] - station_coord['y'])**2
                )
                
                if distance < min_distance:
                    min_distance = distance
                    closest_station = station_name
        
        if closest_station and min_distance <= threshold:
            matched_transfers.append({
                'station_name': closest_station,
                'svg_x': transfer_coord['x'],
                'svg_y': transfer_coord['y'],
                'station_x': stations[closest_station]['x'],
                'station_y': stations[closest_station]['y'],
                'distance': min_distance,
                'svg_id': transfer_coord['id']
            })
    
    print(f"✅ 매칭된 환승역: {len(matched_transfers)}개")
    
    # 거리 순으로 정렬
    matched_transfers.sort(key=lambda x: x['distance'])
    
    return matched_transfers

def generate_transfer_report(matched_transfers):
    """환승역 매칭 결과 보고서"""
    
    print(f"\n📊 환승역 좌표 매칭 보고서")
    print(f"=" * 80)
    
    print(f"\n매칭된 환승역 ({len(matched_transfers)}개):")
    print(f"{'역명':15} {'SVG 좌표':20} {'데이터 좌표':20} {'거리':8} {'정확도'}")
    print(f"-" * 80)
    
    accurate_count = 0
    for match in matched_transfers:
        accuracy = "매우정확" if match['distance'] <= 20 else "정확" if match['distance'] <= 50 else "근사"
        if match['distance'] <= 50:
            accurate_count += 1
            
        print(f"{match['station_name']:15} "
              f"({match['svg_x']:7.1f}, {match['svg_y']:7.1f}) "
              f"({match['station_x']:7.1f}, {match['station_y']:7.1f}) "
              f"{match['distance']:7.1f} "
              f"{accuracy}")
    
    print(f"\n📈 정확도 통계:")
    print(f"  - 총 매칭된 환승역: {len(matched_transfers)}개")
    print(f"  - 정확한 매칭 (거리 ≤ 50px): {accurate_count}개")
    print(f"  - 정확도: {accurate_count/len(matched_transfers)*100:.1f}%" if matched_transfers else "  - 정확도: 0%")
    
    return matched_transfers

def save_transfer_coordinates(matched_transfers):
    """환승역 좌표 데이터 저장"""
    
    # 정확한 매칭만 선별 (거리 100px 이하로 확장)
    accurate_transfers = [m for m in matched_transfers if m['distance'] <= 100]
    
    # JSON 형태로 저장
    transfer_data = {}
    svg_coords = {}
    
    for match in accurate_transfers:
        station_name = match['station_name']
        
        # SVG 환승 마커 좌표 사용
        transfer_data[station_name] = {
            'x': match['svg_x'],
            'y': match['svg_y'],
            'type': 'transfer',
            'accuracy': 'high' if match['distance'] <= 20 else 'medium',
            'distance_from_station': match['distance']
        }
        
        svg_coords[station_name] = {
            'x': match['svg_x'],
            'y': match['svg_y']
        }
    
    # JSON 파일 저장
    output_data = {
        'title': 'Seoul Subway Transfer Station SVG Coordinates',
        'description': 'Precise transfer station coordinates from SVG stn-transfer group',
        'coordinate_system': 'SVG coordinate system (0 0 5724 6516)',
        'total_transfers': len(accurate_transfers),
        'extraction_date': '2025-08-01',
        'accuracy_threshold': '100px',
        'transfer_stations': transfer_data
    }
    
    with open('transfer_stations_svg_coords.json', 'w', encoding='utf-8') as f:
        json.dump(output_data, f, ensure_ascii=False, indent=2)
    
    print(f"\n💾 환승역 SVG 좌표 저장: transfer_stations_svg_coords.json")
    print(f"📊 저장된 환승역: {len(accurate_transfers)}개")
    
    # TypeScript 코드 생성
    ts_code = f"""// SVG stn-transfer 그룹에서 추출한 환승역 정확 좌표
// 환승 마커의 실제 SVG 좌표 사용

export const TRANSFER_STATION_SVG_COORDINATES: {{ [key: string]: {{ x: number, y: number }} }} = {{
"""
    
    for station, coords in svg_coords.items():
        ts_code += f'  "{station}": {{ x: {coords["x"]:.1f}, y: {coords["y"]:.1f} }},\n'
    
    ts_code += f"""}};\n
// 총 {len(svg_coords)}개 환승역 좌표
console.log(`✅ SVG 환승역 좌표 로드: ${{Object.keys(TRANSFER_STATION_SVG_COORDINATES).length}}개`);
"""
    
    with open('src/data/transferStationCoords.ts', 'w', encoding='utf-8') as f:
        f.write(ts_code)
    
    print(f"💾 TypeScript 코드 저장: src/data/transferStationCoords.ts")
    
    return accurate_transfers

def main():
    svg_file = 'public/Seoul_subway_linemap_ko.svg'
    
    try:
        # 1. SVG에서 환승역 좌표 추출
        transfer_coords = extract_transfer_coordinates(svg_file)
        
        if not transfer_coords:
            print("❌ 환승역 좌표 추출 실패")
            return
        
        # 2. 역 이름과 매칭
        matched_transfers = match_with_station_names(transfer_coords)
        
        if not matched_transfers:
            print("❌ 환승역 매칭 실패")
            return
        
        # 3. 보고서 생성
        generate_transfer_report(matched_transfers)
        
        # 4. 데이터 저장
        save_transfer_coordinates(matched_transfers)
        
        print(f"\n✅ 환승역 좌표 추출 완료!")
        
    except Exception as e:
        print(f"❌ 오류 발생: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    main()