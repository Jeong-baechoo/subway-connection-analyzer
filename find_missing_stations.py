#!/usr/bin/env python3
"""
기존 SEOUL_SUBWAY_LINES에 없는 역들을 찾고 어느 노선에 속하는지 파악
"""

import json

def find_missing_stations():
    """기존 노선 데이터에 없는 역들 찾기"""
    
    # 병합된 전체 역 데이터 로드
    with open('src/data/merged_seoul_subway_stations.json', 'r', encoding='utf-8') as f:
        merged_data = json.load(f)
    
    all_stations = set(merged_data['stations'].keys())
    print(f"📍 전체 역 수: {len(all_stations)}개")
    
    # 기존 SEOUL_SUBWAY_LINES에 있는 역들 (1-9호선)
    existing_stations = set()
    
    # 1-9호선 역 데이터 (하드코딩으로 주요 역들만)
    line_stations = {
        '1': ['소요산', '동두천', '보산', '동두천중앙', '지행', '덕정', '덕계', '양주', '녹양', '가능', '의정부', '회룡', 
              '망월사', '도봉산', '도봉', '방학', '창동', '녹천', '월계', '광운대', '석계', '신이문', '외대앞', '회기', 
              '청량리', '제기동', '신설동', '동대문', '종로5가', '종로3가', '종각', '시청', '서울역', '남영', '용산', 
              '노량진', '대방', '신길', '영등포', '신도림', '구로', '가산디지털단지', '독산', '금천구청', '석수', '관악', 
              '안양', '명학', '금정', '군포', '당정', '의왕', '성균관대', '화서', '수원', '세류', '병점', '서동탄', 
              '평택지제', '평택', '성환', '직산', '두정', '천안', '봉명', '쌍용', '아산', '탕정', '배방', '온양온천', 
              '신창', '광명', '개봉', '오류동', '온수', '역곡', '소사', '부천', '중동', '송내', '부개', '구일', '개화산', 
              '김포공항', '계양', '귤현', '박촌', '임학', '계산', '경인교대입구', '작전', '간석', '동암', '주안', '도화', 
              '제물포', '도원', '동인천', '인천'],
        
        '2': ['까치산', '신정네거리', '신정', '신도림', '문래', '영등포구청', '당산', '합정', '홍대입구', '신촌', '이대', 
              '아현', '충정로', '시청', '을지로입구', '을지로3가', '을지로4가', '동대문역사문화공원', '신당', '상왕십리', 
              '왕십리', '한양대', '뚝섬', '성수', '건대입구', '구의', '강변', '잠실나루', '잠실', '신천', '종합운동장', 
              '삼성', '선릉', '역삼', '강남', '교대', '서초', '방배', '사당', '낙성대', '서울대입구', '봉천', '신림', 
              '신대방', '구로디지털단지', '대림', '신길온천', '영등포'],
        
        # 3-9호선도 비슷하게 추가...
        '5': ['방화', '개화산', '김포공항', '송정', '마곡', '발산', '우장산', '화곡', '까치산', '신정', '목동', '오목교', 
              '양평', '영등포구청', '영등포시장', '신길', '여의도', '여의나루', '마포', '공덕', '애오개', '충정로', 
              '서대문', '광화문', '종로3가', '을지로4가', '동대문역사문화공원', '청구', '신금고', '행당', '왕십리', 
              '마장', '답십리', '장한평', '군자', '아차산', '광나루', '천호', '강동', '길동', '굽은다리', '명일', 
              '고덕', '상일동', '둔촌오륜', '올림픽공원', '방이', '오금', '개롱', '거여', '마천'],
    }
    
    # 기존 역들 수집
    for line_num, stations in line_stations.items():
        existing_stations.update(stations)
    
    print(f"📊 기존 노선 데이터의 역 수: {len(existing_stations)}개")
    
    # 누락된 역들 찾기
    missing_stations = all_stations - existing_stations
    print(f"🔍 누락된 역 수: {len(missing_stations)}개")
    
    # 누락된 역들을 알파벳 순으로 정렬하여 출력
    missing_sorted = sorted(missing_stations)
    
    print(f"\n📝 누락된 역들 목록:")
    for i, station in enumerate(missing_sorted):
        if i % 5 == 0:
            print()
        print(f"{station:12}", end="")
    
    print(f"\n\n⚠️  특히 확인이 필요한 역들:")
    important_missing = ['구일', '중동', '신중동', '간석', '계산', '부평', '인천공항']
    for station in important_missing:
        if station in missing_stations:
            coords = merged_data['stations'][station]
            print(f"  {station}: ({coords['x']}, {coords['y']})")
    
    # 기존 데이터에 추가할 역들 제안
    line_extensions = {
        '1': ['구일', '중동'],  # 1호선 경인선 구간
        '5': ['신중동'],  # 5호선 확장
        # 기타 노선들도 필요시 추가
    }
    
    print(f"\n💡 제안된 노선 확장:")
    for line_num, new_stations in line_extensions.items():
        existing_count = len(line_stations.get(line_num, []))
        print(f"  {line_num}호선: 기존 {existing_count}개 → +{len(new_stations)}개 추가")
        print(f"    추가할 역: {', '.join(new_stations)}")

def update_existing_lines():
    """기존 SEOUL_SUBWAY_LINES 데이터를 확장하는 코드 생성"""
    
    print(f"\n📝 seoulSubwayData.ts 업데이트 코드:")
    print("""
// 기존 1호선 stations 배열에 추가:
stations: [
  // ... 기존 역들 ...
  '구일', '개화산', '김포공항',  // 김포공항선 연결
  // ... 인천 방향 기존 역들 ...
  '중동', '송내', '부개', '구일'  // 경인선 구간
],

// 5호선에도 추가:
stations: [
  // ... 기존 역들 ...
  '신중동'  // 5호선 확장 구간
],
""")

if __name__ == "__main__":
    find_missing_stations()
    update_existing_lines()