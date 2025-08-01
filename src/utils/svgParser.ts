import { Station, SubwayLine, Connection, SubwayData } from '../types/subway';
import { ConnectionBuilder } from './connectionBuilder';

export class SVGParser {
  private svg: SVGSVGElement | null = null;

  async loadSVG(url: string): Promise<void> {
    try {
      const response = await fetch(url);
      const svgText = await response.text();
      const parser = new DOMParser();
      const svgDoc = parser.parseFromString(svgText, 'image/svg+xml');
      this.svg = svgDoc.querySelector('svg');
    } catch (error) {
      console.error('SVG 로드 실패:', error);
      throw error;
    }
  }

  parseStations(): Station[] {
    if (!this.svg) return [];

    const stations: Station[] = [];
    const textElements = this.svg.querySelectorAll('text');
    const stationSet = new Set<string>();

    textElements.forEach((text, index) => {
      const content = text.textContent?.trim();
      
      if (this.isValidStationName(content)) {
        const transform = text.getAttribute('transform');
        const coords = this.parseTransform(transform);
        
        if (coords && !stationSet.has(content)) {
          stationSet.add(content);
          
          stations.push({
            id: `station_${index}`,
            name: content,
            x: coords.x,
            y: coords.y,
            lines: [], // 나중에 연결 정보로 채움
            element: text
          });
        }
      }

      // tspan 요소도 확인
      const tspans = text.querySelectorAll('tspan');
      tspans.forEach((tspan, tspanIndex) => {
        const tspanContent = tspan.textContent?.trim();
        
        if (this.isValidStationName(tspanContent)) {
          const transform = text.getAttribute('transform');
          const coords = this.parseTransform(transform);
          
          if (coords && !stationSet.has(tspanContent)) {
            stationSet.add(tspanContent);
            
            stations.push({
              id: `station_${index}_${tspanIndex}`,
              name: tspanContent,
              x: coords.x,
              y: coords.y,
              lines: [],
              element: text
            });
          }
        }
      });
    });

    return stations;
  }

  parseLines(): SubwayLine[] {
    if (!this.svg) return [];

    const lines: SubwayLine[] = [];
    const lineElements = this.svg.querySelectorAll('polyline, line, path');
    const lineMap = new Map<string, SVGElement[]>();

    lineElements.forEach(element => {
      const className = element.getAttribute('class');
      if (className && className.startsWith('L')) {
        const lineNumber = className.match(/L(\d+)/)?.[1];
        if (lineNumber) {
          if (!lineMap.has(lineNumber)) {
            lineMap.set(lineNumber, []);
          }
          lineMap.get(lineNumber)!.push(element as SVGElement);
        }
      }
    });

    lineMap.forEach((elements, lineId) => {
      const line: SubwayLine = {
        id: lineId,
        name: `${lineId}호선`,
        color: this.getLineColor(lineId),
        stations: [], // 역 연결 정보로 채움
        elements
      };
      lines.push(line);
    });

    return lines;
  }

  createConnections(stations: Station[], lines: SubwayLine[]): Connection[] {
    // ConnectionBuilder를 사용하여 더 정교한 연결 생성
    return ConnectionBuilder.buildConnections(stations, lines);
  }

  parse(): SubwayData {
    const stations = this.parseStations();
    const lines = this.parseLines();
    const connections = this.createConnections(stations, lines);

    return {
      stations,
      lines,
      connections
    };
  }

  private isValidStationName(content: string | null | undefined): content is string {
    if (!content) return false;
    
    return content.length > 0 &&
           content.length < 20 &&
           !content.includes('환승역') &&
           !content.includes('노선') &&
           !content.includes('호선') &&
           !content.includes('철도') &&
           !content.includes('경전철') &&
           !content.includes('GTX') &&
           !content.includes('수도권');
  }

  private parseTransform(transform: string | null): { x: number; y: number } | null {
    if (!transform) return null;

    const matrix = transform.match(/matrix\(([^)]+)\)/);
    if (matrix) {
      const values = matrix[1].split(/[\s,]+/).map(Number);
      if (values.length >= 6) {
        return { x: values[4], y: values[5] };
      }
    }

    return null;
  }

  private calculateDistance(station1: Station, station2: Station): number {
    const dx = station1.x - station2.x;
    const dy = station1.y - station2.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  private getLineColor(lineId: string): string {
    const colors: { [key: string]: string } = {
      '1': '#0D3692',
      '2': '#33A23D',
      '3': '#FE5B10',
      '4': '#32A1C8',
      '5': '#8B50A4',
      '6': '#C55C1D',
      '7': '#54640D',
      '8': '#F51361',
      '9': '#AA9872' // SVG 분석 기준 정확한 금색
    };
    return colors[lineId] || '#666666';
  }
}