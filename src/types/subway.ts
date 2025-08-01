export interface Station {
  id: string;
  name: string;
  x: number;
  y: number;
  lines: string[];
  element?: SVGTextElement;
}

export interface SubwayLine {
  id: string;
  name: string;
  color: string;
  stations: string[];
  elements: SVGElement[];
}

export interface Connection {
  from: string;
  to: string;
  line: string;
  weight: number; // 거리 또는 시간
}

export interface Graph {
  stations: Map<string, Station>;
  connections: Map<string, Connection[]>;
  lines: Map<string, SubwayLine>;
}

export interface PathResult {
  path: string[];
  distance: number;
  lines: string[];
  segments?: RouteSegment[];
}

export interface RouteSegment {
  lineId: string;
  lineName: string;
  startStation: string;
  endStation: string;
  stations: string[];
  color: string;
}

export interface SubwayData {
  stations: Station[];
  lines: SubwayLine[];
  connections: Connection[];
}