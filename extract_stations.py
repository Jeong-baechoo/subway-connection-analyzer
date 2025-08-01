#!/usr/bin/env python3
"""
서울 지하철 SVG에서 모든 역 좌표 추출
"""

import xml.etree.ElementTree as ET
import json
import re
from collections import defaultdict
import math

def extract_coordinates_from_transform(transform_str):
    """transform 매트릭스에서 x, y 좌표 추출"""
    if not transform_str:
        return None, None
    
    # matrix(a b c d e f) 형태에서 e, f가 x, y 변환
    matrix_match = re.search(r'matrix\(([^)]+)\)', transform_str)
    if matrix_match:
        values = [float(x.strip()) for x in matrix_match.group(1).split()]
        if len(values) >= 6:
            return values[4], values[5]  # e, f 값이 x, y 좌표
    
    # translate(x, y) 형태
    translate_match = re.search(r'translate\(([^)]+)\)', transform_str)
    if translate_match:
        coords = [float(x.strip()) for x in translate_match.group(1).split()]
        if len(coords) >= 2:
            return coords[0], coords[1]
        elif len(coords) == 1:
            return coords[0], 0
    
    return None, None

def extract_station_coordinates_from_svg(svg_file_path):
    """SVG 파일에서 모든 역 마커와 좌표 추출"""
    
    print("🚇 SVG 파일에서 역 좌표 추출 시작...")
    
    # SVG 파일 읽기
    with open(svg_file_path, 'r', encoding='utf-8') as file:
        svg_content = file.read()
    
    # XML 파싱
    root = ET.fromstring(svg_content)
    print(f"✅ SVG 파싱 완료 - ViewBox: {root.get('viewBox')}")
    
    # 모든 역 마커 라인 찾기 (S로 시작하는 클래스)
    station_markers = []
    line_counts = defaultdict(int)
    
    # line 태그에서 class가 S로 시작하는 것들 찾기
    for line_elem in root.iter():
        if line_elem.tag.endswith('line'):
            class_attr = line_elem.get('class', '')
            if class_attr.startswith('S'):
                x1 = float(line_elem.get('x1', 0))
                y1 = float(line_elem.get('y1', 0))
                x2 = float(line_elem.get('x2', 0))
                y2 = float(line_elem.get('y2', 0))
                
                station_markers.append({
                    'class': class_attr,
                    'x1': x1, 'y1': y1,
                    'x2': x2, 'y2': y2
                })
                line_counts[class_attr] += 1
    
    print(f"🎯 역 마커 {len(station_markers)}개 발견")
    print("📊 노선별 마커 수:")
    for line_class, count in sorted(line_counts.items()):
        print(f"  {line_class}: {count}개")
    
    # 텍스트 요소들 추출 (역 이름용) - transform 매트릭스 처리
    text_elements = []
    for text_elem in root.iter():
        if text_elem.tag.endswith('text'):
            text_content = text_elem.text
            if text_content:
                text_content = text_content.strip()
                # 역 이름으로 보이는 텍스트만 선택
                if (len(text_content) > 1 and 
                    not text_content.isdigit() and 
                    'Line' not in text_content and 
                    '호선' not in text_content and
                    not text_content.startswith('L') and
                    not text_content.startswith('S')):
                    
                    # transform 매트릭스에서 실제 좌표 추출
                    transform = text_elem.get('transform', '')
                    x, y = extract_coordinates_from_transform(transform)
                    if x is not None and y is not None:
                        text_elements.append({
                            'x': x, 'y': y,
                            'text': text_content
                        })
    
    print(f"📝 텍스트 요소 {len(text_elements)}개 발견")
    
    # 역 마커와 가장 가까운 텍스트 매칭
    stations = []
    for i, marker in enumerate(station_markers):
        # x2, y2가 보통 텍스트 방향을 가리킴
        marker_x, marker_y = marker['x2'], marker['y2']
        
        # 가장 가까운 텍스트 찾기
        closest_text = None
        min_distance = float('inf')
        
        for text_elem in text_elements:
            distance = math.sqrt((marker_x - text_elem['x'])**2 + (marker_y - text_elem['y'])**2)
            if distance < 50 and distance < min_distance:  # 50px 이내
                min_distance = distance
                closest_text = text_elem['text']
        
        # 역 이름이 없으면 클래스명_번호로 생성
        station_name = closest_text if closest_text else f"{marker['class']}_역{i+1}"
        
        stations.append({
            'name': station_name,
            'x': marker['x1'],  # x1, y1이 폴리라인 위의 정확한 위치
            'y': marker['y1'],
            'line_class': marker['class'],
            'line_number': extract_line_number(marker['class'])
        })
    
    print(f"✅ {len(stations)}개 역 좌표 추출 완료")
    return stations

def extract_line_number(line_class):
    """라인 클래스에서 노선명 추출"""
    if re.match(r'^S\d$', line_class):
        return f"{line_class[1:]}호선"
    
    line_map = {
        'SK1': '경의중앙선', 'SK2': '경의중앙선',
        'SU': '우이신설선', 'SSL': '신림선',
        'SP1': '신분당선', 'SG1': '김포골드라인',
        'SI1': '인천1호선', 'SI2': '인천2호선',
        'SY': '용인경전철', 'SD': '의정부경전철',
        'SA': '공항철도', 'SS': '수인분당선',
        'SUI': '우이신설선', 'SDI': '서해선'
    }
    
    return line_map.get(line_class, line_class)

def create_json_output(stations):
    """JSON 형태로 출력 데이터 생성"""
    
    # 역 이름으로 정렬
    sorted_stations = sorted(stations, key=lambda x: x['name'])
    
    # 좌표만 추출
    station_coords = {}
    for station in sorted_stations:
        station_coords[station['name']] = {
            'x': round(station['x'], 2),
            'y': round(station['y'], 2)
        }
    
    # 노선별 통계
    line_stats = defaultdict(list)
    for station in stations:
        line_stats[station['line_number']].append(station['name'])
    
    result = {
        'title': 'Complete Seoul Subway Station Coordinates',
        'description': 'All station coordinates extracted from SVG subway map',
        'coordinate_system': 'SVG coordinate system (0 0 5724 6516)',
        'total_stations': len(stations),
        'extraction_date': '2025-08-01',
        'line_statistics': {line: len(names) for line, names in line_stats.items()},
        'stations': station_coords
    }
    
    return result

if __name__ == "__main__":
    # SVG 파일 경로
    svg_file = '/home/evan/subway-connection-analyzer/subway-analyzer/public/Seoul_subway_linemap_ko.svg'
    
    # 역 좌표 추출
    stations = extract_station_coordinates_from_svg(svg_file)
    
    # JSON 데이터 생성
    json_data = create_json_output(stations)
    
    # JSON 파일로 저장
    output_file = '/home/evan/subway-connection-analyzer/subway-analyzer/complete_seoul_subway_stations.json'
    with open(output_file, 'w', encoding='utf-8') as f:
        json.dump(json_data, f, ensure_ascii=False, indent=2)
    
    print(f"💾 JSON 파일 저장 완료: {output_file}")
    print(f"📊 총 {json_data['total_stations']}개 역 좌표 추출")
    print("📈 노선별 역 수:")
    for line, count in sorted(json_data['line_statistics'].items()):
        print(f"  {line}: {count}개")