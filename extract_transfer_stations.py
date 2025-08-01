#!/usr/bin/env python3
"""
SVG에서 환승역 마커와 좌표를 추출하는 스크립트
"""

import xml.etree.ElementTree as ET
import json
import re
from collections import defaultdict
import math

def extract_transfer_stations_from_svg(svg_file_path):
    """SVG에서 환승역 마커 추출"""
    
    print("🔄 SVG에서 환승역 정보 추출 시작...")
    
    # SVG 파일 읽기
    with open(svg_file_path, 'r', encoding='utf-8') as file:
        svg_content = file.read()
    
    # XML 파싱
    root = ET.fromstring(svg_content)
    print(f"✅ SVG 파싱 완료")
    
    # 환승 마커 찾기 - 여러 가지 방법으로 시도
    transfer_markers = []
    
    # 1. 원형 마커 (circle 요소) - 환승역은 보통 원으로 표시
    print("\n🔍 원형 마커 (circle) 분석...")
    circles = []
    for circle_elem in root.iter():
        if circle_elem.tag.endswith('circle'):
            cx = circle_elem.get('cx')
            cy = circle_elem.get('cy')
            r = circle_elem.get('r')
            class_attr = circle_elem.get('class', '')
            
            if cx and cy and r:
                try:
                    circles.append({
                        'cx': float(cx),
                        'cy': float(cy),
                        'r': float(r),
                        'class': class_attr
                    })
                except ValueError:
                    continue
    
    print(f"  발견된 원형 마커: {len(circles)}개")
    
    # 크기별로 분류 (환승역은 보통 큰 원)
    large_circles = [c for c in circles if c['r'] > 5]
    medium_circles = [c for c in circles if 2 < c['r'] <= 5]
    small_circles = [c for c in circles if c['r'] <= 2]
    
    print(f"  큰 원 (r>5): {len(large_circles)}개")
    print(f"  중간 원 (2<r<=5): {len(medium_circles)}개") 
    print(f"  작은 원 (r<=2): {len(small_circles)}개")
    
    # 2. 클래스명에 'transfer' 또는 'interchange' 포함된 요소들
    print(f"\n🔍 환승 관련 클래스 검색...")
    transfer_elements = []
    
    for elem in root.iter():
        class_attr = elem.get('class', '').lower()
        if any(keyword in class_attr for keyword in ['transfer', 'interchange', 'exchange', 'trans']):
            transfer_elements.append({
                'tag': elem.tag,
                'class': class_attr
            })
    
    print(f"  환승 관련 클래스: {len(transfer_elements)}개")
    for elem in transfer_elements[:10]:  # 처음 10개만 출력
        print(f"    {elem['tag']}: {elem['class']}")
    
    # 3. 특정 클래스 패턴 검색 (T로 시작하는 클래스 등)
    print(f"\n🔍 특수 클래스 패턴 검색...")
    special_classes = defaultdict(int)
    
    for elem in root.iter():
        class_attr = elem.get('class', '')
        if class_attr:
            # T로 시작하는 클래스
            if class_attr.startswith('T'):
                special_classes[class_attr] += 1
            # 숫자가 여러 개 포함된 클래스 (환승역 표시)
            elif len(re.findall(r'\d', class_attr)) > 1:
                special_classes[class_attr] += 1
    
    print(f"  특수 클래스 패턴:")
    for class_name, count in sorted(special_classes.items())[:20]:
        print(f"    {class_name}: {count}개")
    
    # 4. 텍스트 요소에서 환승 정보 찾기
    print(f"\n🔍 텍스트에서 환승 정보 검색...")
    transfer_texts = []
    
    for text_elem in root.iter():
        if text_elem.tag.endswith('text'):
            text_content = text_elem.text
            if text_content:
                text_content = text_content.strip()
                # 환승 관련 키워드
                if any(keyword in text_content for keyword in ['환승', '갈아타기', 'Transfer', '호선']):
                    x = text_elem.get('x')
                    y = text_elem.get('y')
                    if x and y:
                        try:
                            transfer_texts.append({
                                'text': text_content,
                                'x': float(x),
                                'y': float(y)
                            })
                        except ValueError:
                            continue
    
    print(f"  환승 관련 텍스트: {len(transfer_texts)}개")
    for text in transfer_texts[:10]:
        print(f"    '{text['text']}' at ({text['x']}, {text['y']})")
    
    # 5. 기존 역 좌표와 매칭하여 환승역 후보 찾기
    print(f"\n🔍 기존 역 데이터와 매칭...")
    
    # 기존 역 좌표 로드
    with open('src/data/merged_seoul_subway_stations.json', 'r', encoding='utf-8') as f:
        station_data = json.load(f)
    
    stations = station_data['stations']
    
    # 알려진 환승역들
    known_transfers = [
        '서울역', '시청', '종로3가', '을지로3가', '을지로4가', '동대문역사문화공원',
        '신설동', '왕십리', '충무로', '교대', '사당', '잠실', '건대입구', '홍대입구',
        '공덕', '신도림', '가산디지털단지', '대림', '영등포구청', '당산', '노원',
        '태릉입구', '군자', '신촌', '강남', '역삼', '선릉', '삼성', '종합운동장'
    ]
    
    transfer_coords = {}
    for station_name in known_transfers:
        if station_name in stations:
            coords = stations[station_name]
            transfer_coords[station_name] = {
                'x': coords['x'],
                'y': coords['y'],
                'confirmed': True
            }
    
    print(f"  기존 데이터에서 환승역 좌표: {len(transfer_coords)}개")
    
    # 큰 원형 마커와 환승역 좌표 매칭
    print(f"\n🔍 원형 마커와 환승역 매칭...")
    
    matched_transfers = []
    threshold = 100  # 허용 거리
    
    for circle in large_circles:
        circle_point = {'x': circle['cx'], 'y': circle['cy']}
        
        # 가장 가까운 환승역 찾기
        closest_station = None
        min_distance = float('inf')
        
        for station_name, coords in transfer_coords.items():
            distance = math.sqrt((circle['cx'] - coords['x'])**2 + (circle['cy'] - coords['y'])**2)
            if distance < min_distance:
                min_distance = distance
                closest_station = station_name
        
        if min_distance <= threshold and closest_station:
            matched_transfers.append({
                'station': closest_station,
                'svg_marker': circle,
                'distance': min_distance,
                'station_coords': transfer_coords[closest_station]
            })
    
    print(f"  매칭된 환승역: {len(matched_transfers)}개")
    for match in matched_transfers[:10]:
        print(f"    {match['station']}: 거리 {match['distance']:.1f}px")
    
    return {
        'circles': circles,
        'large_circles': large_circles,
        'transfer_texts': transfer_texts,
        'matched_transfers': matched_transfers,
        'transfer_coords': transfer_coords
    }

def generate_transfer_report(transfer_data):
    """환승역 분석 보고서 생성"""
    
    print(f"\n📊 환승역 분석 보고서")
    print(f"=" * 50)
    
    # 1. SVG 마커 분석
    print(f"\n1. SVG 마커 분석:")
    print(f"   - 전체 원형 마커: {len(transfer_data['circles'])}개")
    print(f"   - 큰 원형 마커 (환승역 후보): {len(transfer_data['large_circles'])}개")
    print(f"   - 환승 관련 텍스트: {len(transfer_data['transfer_texts'])}개")
    
    # 2. 매칭 결과
    print(f"\n2. 환승역 매칭 결과:")
    print(f"   - 성공적으로 매칭된 환승역: {len(transfer_data['matched_transfers'])}개")
    
    if transfer_data['matched_transfers']:
        print(f"\n   매칭된 환승역 목록:")
        for match in transfer_data['matched_transfers']:
            station = match['station']
            marker = match['svg_marker']
            distance = match['distance']
            print(f"     {station:15} | SVG: ({marker['cx']:7.1f}, {marker['cy']:7.1f}) | 거리: {distance:5.1f}px")
    
    # 3. 정확도 높은 환승역 좌표 추출
    accurate_transfers = [m for m in transfer_data['matched_transfers'] if m['distance'] < 50]
    print(f"\n3. 정확도 높은 환승역 ({len(accurate_transfers)}개, 거리 < 50px):")
    
    transfer_coordinates = {}
    for match in accurate_transfers:
        station = match['station']
        marker = match['svg_marker']
        transfer_coordinates[station] = {
            'x': marker['cx'],
            'y': marker['cy'],
            'radius': marker['r'],
            'accuracy': 'high' if match['distance'] < 20 else 'medium'
        }
        print(f"     {station}: ({marker['cx']:.1f}, {marker['cy']:.1f}) r={marker['r']}")
    
    return transfer_coordinates

def save_transfer_data(transfer_coordinates):
    """환승역 좌표 데이터 저장"""
    
    # JSON 형태로 저장
    output_data = {
        'title': 'Seoul Subway Transfer Station Coordinates',
        'description': 'Transfer station coordinates extracted from SVG markers',
        'coordinate_system': 'SVG coordinate system (0 0 5724 6516)',
        'total_transfers': len(transfer_coordinates),
        'extraction_date': '2025-08-01',
        'transfer_stations': transfer_coordinates
    }
    
    with open('transfer_stations_svg.json', 'w', encoding='utf-8') as f:
        json.dump(output_data, f, ensure_ascii=False, indent=2)
    
    print(f"\n💾 환승역 좌표 저장: transfer_stations_svg.json")
    print(f"📊 총 {len(transfer_coordinates)}개 환승역 좌표 추출")
    
    # TypeScript 코드 생성
    ts_code = f"""// SVG에서 추출한 환승역 정확 좌표
// 환승 마커의 실제 SVG 좌표 사용

export const TRANSFER_STATION_SVG_COORDS: {{ [key: string]: {{ x: number, y: number, radius: number }} }} = {{
"""
    
    for station, coords in transfer_coordinates.items():
        ts_code += f'  "{station}": {{ x: {coords["x"]:.1f}, y: {coords["y"]:.1f}, radius: {coords["radius"]:.1f} }},\n'
    
    ts_code += """};

console.log(`✅ SVG 환승역 좌표 로드: ${Object.keys(TRANSFER_STATION_SVG_COORDS).length}개`);
"""
    
    with open('transfer_stations_coords.ts', 'w', encoding='utf-8') as f:
        f.write(ts_code)
    
    print(f"💾 TypeScript 코드 저장: transfer_stations_coords.ts")

def main():
    # SVG 파일 경로
    svg_file = 'public/Seoul_subway_linemap_ko.svg'
    
    try:
        # 환승역 데이터 추출
        transfer_data = extract_transfer_stations_from_svg(svg_file)
        
        # 분석 보고서 생성
        transfer_coordinates = generate_transfer_report(transfer_data)
        
        # 데이터 저장
        if transfer_coordinates:
            save_transfer_data(transfer_coordinates)
        else:
            print("❌ 환승역 좌표 추출 실패")
            
    except Exception as e:
        print(f"❌ 오류 발생: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    main()