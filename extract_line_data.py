#!/usr/bin/env python3
"""
SVG에서 각 노선별 역 순서와 연결 정보를 추출하여 
SEOUL_SUBWAY_LINES 데이터를 업데이트하는 스크립트
"""

import xml.etree.ElementTree as ET
import json
import re
from collections import defaultdict
import math

def extract_line_data_from_svg(svg_file_path):
    """SVG에서 노선별 역 데이터와 연결 정보 추출"""
    
    print("🚇 SVG에서 노선별 데이터 추출 시작...")
    
    # SVG 파일 읽기
    with open(svg_file_path, 'r', encoding='utf-8') as file:
        svg_content = file.read()
    
    # XML 파싱
    root = ET.fromstring(svg_content)
    print(f"✅ SVG 파싱 완료")
    
    # 노선별 polyline 추출
    line_polylines = defaultdict(list)
    
    # polyline 요소들에서 클래스별로 분류
    for polyline_elem in root.iter():
        if polyline_elem.tag.endswith('polyline'):
            class_attr = polyline_elem.get('class', '')
            
            # L1, L2, ... L9 형태의 노선 클래스 찾기
            if re.match(r'^L\d+$', class_attr):
                points = polyline_elem.get('points', '')
                if points:
                    line_polylines[class_attr].append(points)
    
    print(f"📊 발견된 노선별 polyline 수:")
    for line_class, polylines in line_polylines.items():
        print(f"  {line_class}: {len(polylines)}개")
    
    # 기존 역 좌표 데이터 로드
    with open('src/data/merged_seoul_subway_stations.json', 'r', encoding='utf-8') as f:
        station_data = json.load(f)
    
    stations = station_data['stations']
    print(f"📍 전체 역 수: {len(stations)}개")
    
    # 각 노선별로 역 순서 추출
    line_station_order = {}
    
    for line_class, polylines in line_polylines.items():
        line_number = line_class[1:]  # L1 -> 1
        print(f"\n🔍 {line_number}호선 분석 중...")
        
        # 해당 노선의 모든 polyline을 연결하여 전체 경로 구성
        all_points = []
        for polyline_points in polylines:
            points = parse_polyline_points(polyline_points)
            all_points.extend(points)
        
        if not all_points:
            continue
            
        print(f"  총 {len(all_points)}개 점으로 구성된 경로")
        
        # 해당 노선의 역들을 polyline 순서대로 정렬
        line_stations = find_stations_on_line(stations, all_points, line_number)
        
        if line_stations:
            line_station_order[line_number] = line_stations
            print(f"✅ {line_number}호선: {len(line_stations)}개 역 순서 추출 완료")
            print(f"  첫 5개 역: {line_stations[:5]}")
            print(f"  마지막 5개 역: {line_stations[-5:]}")
        else:
            print(f"❌ {line_number}호선: 역 순서 추출 실패")
    
    return line_station_order

def parse_polyline_points(points_str):
    """polyline points 문자열을 좌표 배열로 파싱"""
    if not points_str:
        return []
    
    coords = []
    values = points_str.strip().split()
    
    for i in range(0, len(values) - 1, 2):
        try:
            x = float(values[i])
            y = float(values[i + 1])
            coords.append({'x': x, 'y': y})
        except (ValueError, IndexError):
            continue
    
    return coords

def find_stations_on_line(all_stations, polyline_points, line_number):
    """특정 노선의 polyline 상에 있는 역들을 순서대로 찾기"""
    
    # 해당 노선과 관련된 역들 후보 필터링
    # (정확한 노선 매핑이 없으므로 거리 기반으로 필터링)
    
    line_stations = []
    threshold = 300  # 허용 거리
    
    for station_name, coords in all_stations.items():
        station_point = {'x': coords['x'], 'y': coords['y']}
        
        # polyline과의 최소 거리 계산
        min_distance = float('inf')
        closest_segment_index = -1
        
        for i in range(len(polyline_points) - 1):
            p1 = polyline_points[i]
            p2 = polyline_points[i + 1]
            
            distance = point_to_segment_distance(station_point, p1, p2)
            if distance < min_distance:
                min_distance = distance
                closest_segment_index = i
        
        # 임계값 내에 있으면 해당 노선의 역으로 간주
        if min_distance <= threshold:
            # polyline 상의 위치 계산 (정렬용)
            position_on_line = get_position_on_polyline(station_point, polyline_points, closest_segment_index)
            
            line_stations.append({
                'name': station_name,
                'position': position_on_line,
                'distance': min_distance
            })
    
    # polyline 상의 위치순으로 정렬
    line_stations.sort(key=lambda x: x['position'])
    
    # 역 이름만 추출
    station_names = [station['name'] for station in line_stations]
    
    # 디버깅: 거리 정보 출력
    print(f"  {line_number}호선 역들 (거리 기준):")
    for station in line_stations[:10]:  # 처음 10개만
        print(f"    {station['name']}: 위치 {station['position']:.1f}, 거리 {station['distance']:.1f}")
    
    return station_names

def point_to_segment_distance(point, seg_start, seg_end):
    """점과 선분 사이의 최단 거리 계산"""
    
    # 벡터 계산
    A = point['x'] - seg_start['x']
    B = point['y'] - seg_start['y']
    C = seg_end['x'] - seg_start['x']
    D = seg_end['y'] - seg_start['y']
    
    dot = A * C + B * D
    len_sq = C * C + D * D
    
    if len_sq == 0:
        # 선분의 길이가 0 (점)
        return math.sqrt(A * A + B * B)
    
    param = dot / len_sq
    
    if param < 0:
        # 선분 시작점이 가장 가까움
        closest_x, closest_y = seg_start['x'], seg_start['y']
    elif param > 1:
        # 선분 끝점이 가장 가까움
        closest_x, closest_y = seg_end['x'], seg_end['y']
    else:
        # 선분 중간의 한 점이 가장 가까움
        closest_x = seg_start['x'] + param * C
        closest_y = seg_start['y'] + param * D
    
    dx = point['x'] - closest_x
    dy = point['y'] - closest_y
    
    return math.sqrt(dx * dx + dy * dy)

def get_position_on_polyline(point, polyline_points, closest_segment_index):
    """점의 polyline 상에서의 위치 (0~전체길이) 계산"""
    
    # closest_segment_index까지의 누적 거리
    cumulative_distance = 0
    
    for i in range(closest_segment_index):
        p1 = polyline_points[i]
        p2 = polyline_points[i + 1]
        segment_length = math.sqrt((p2['x'] - p1['x'])**2 + (p2['y'] - p1['y'])**2)
        cumulative_distance += segment_length
    
    # 해당 선분 내에서의 위치 추가
    if closest_segment_index < len(polyline_points) - 1:
        seg_start = polyline_points[closest_segment_index]
        seg_end = polyline_points[closest_segment_index + 1]
        
        # 점을 선분에 투영했을 때의 매개변수 계산
        A = point['x'] - seg_start['x']
        B = point['y'] - seg_start['y']
        C = seg_end['x'] - seg_start['x']
        D = seg_end['y'] - seg_start['y']
        
        dot = A * C + B * D
        len_sq = C * C + D * D
        
        if len_sq > 0:
            param = max(0, min(1, dot / len_sq))
            segment_length = math.sqrt(len_sq)
            cumulative_distance += param * segment_length
    
    return cumulative_distance

def generate_typescript_code(line_station_order):
    """추출된 데이터를 TypeScript 코드로 생성"""
    
    print("\n📝 TypeScript 코드 생성 중...")
    
    # 노선별 색상 매핑
    line_colors = {
        '1': '#0D3692',
        '2': '#00A84D', 
        '3': '#EF7C1C',
        '4': '#00A4E3',
        '5': '#996CAC',
        '6': '#CD7C2F',
        '7': '#747F00',
        '8': '#E6186C',
        '9': '#D4AA00'
    }
    
    # 노선명 매핑
    line_names = {
        '1': '1호선',
        '2': '2호선',
        '3': '3호선', 
        '4': '4호선',
        '5': '5호선',
        '6': '6호선',
        '7': '7호선',
        '8': '8호선',
        '9': '9호선'
    }
    
    ts_code = '''// 업데이트된 서울 지하철 노선별 역 데이터 (387개 역 포함)
// SVG 분석을 통해 자동 생성됨

export const UPDATED_SEOUL_SUBWAY_LINES: SubwayLineData[] = [
'''
    
    total_stations = 0
    
    for line_num in sorted(line_station_order.keys(), key=int):
        stations = line_station_order[line_num]
        color = line_colors.get(line_num, '#666666')
        name = line_names.get(line_num, f'{line_num}호선')
        
        total_stations += len(stations)
        
        ts_code += f'''  {{
    lineId: '{line_num}',
    lineName: '{name}',
    color: '{color}',
    stations: [
'''
        
        # 역 이름들을 4개씩 줄바꿈하여 정리
        for i, station in enumerate(stations):
            if i % 4 == 0 and i > 0:
                ts_code += '\n'
            ts_code += f'      "{station}"'
            if i < len(stations) - 1:
                ts_code += ','
            if i % 4 < 3 and i < len(stations) - 1:
                ts_code += ' '
        
        ts_code += f'''
    ]
  }}'''
        
        if line_num != max(line_station_order.keys(), key=int):
            ts_code += ','
        ts_code += f'  // {len(stations)}개 역\n'
    
    ts_code += '''];

console.log(`✅ 업데이트된 노선 데이터: ${UPDATED_SEOUL_SUBWAY_LINES.length}개 노선, 총 ''' + str(total_stations) + '''개 역`);
'''
    
    return ts_code

def main():
    # SVG 파일 경로
    svg_file = 'public/Seoul_subway_linemap_ko.svg'
    
    try:
        # 노선별 역 순서 추출
        line_data = extract_line_data_from_svg(svg_file)
        
        if not line_data:
            print("❌ 노선 데이터 추출 실패")
            return
        
        print(f"\n📊 추출 결과 요약:")
        total_stations = 0
        for line_num, stations in line_data.items():
            print(f"  {line_num}호선: {len(stations)}개 역")
            total_stations += len(stations)
        print(f"  총 {total_stations}개 역")
        
        # TypeScript 코드 생성
        ts_code = generate_typescript_code(line_data)
        
        # 파일 저장
        with open('updated_subway_lines.ts', 'w', encoding='utf-8') as f:
            f.write(ts_code)
        
        print(f"\n💾 TypeScript 코드 저장: updated_subway_lines.ts")
        print(f"📏 코드 길이: {len(ts_code)} 자")
        
        # JSON으로도 저장
        json_data = {
            'title': 'Updated Seoul Subway Lines Data',
            'description': 'Line-by-line station order extracted from SVG analysis',
            'total_lines': len(line_data),
            'total_stations': total_stations,
            'extraction_date': '2025-08-01',
            'lines': {}
        }
        
        for line_num, stations in line_data.items():
            json_data['lines'][line_num] = {
                'line_id': line_num,
                'line_name': f'{line_num}호선',
                'station_count': len(stations),
                'stations': stations
            }
        
        with open('updated_subway_lines.json', 'w', encoding='utf-8') as f:
            json.dump(json_data, f, ensure_ascii=False, indent=2)
        
        print(f"💾 JSON 데이터 저장: updated_subway_lines.json")
        
    except Exception as e:
        print(f"❌ 오류 발생: {e}")

if __name__ == "__main__":
    main()