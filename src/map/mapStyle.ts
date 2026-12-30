import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec';

import type { LatLng } from '@/engine';
import { color } from '@/ui/theme';

/** OpenFreeMap: free OpenStreetMap tiles with no key and no account. */
const HOST = 'https://tiles.openfreemap.org';

const height = ['coalesce', ['get', 'render_height'], 6] as const;

/** Jeepney colours. Building colour depends on height, so a block looks painted. */
const baseStyle = {
  version: 8,
  sources: { map: { type: 'vector', url: `${HOST}/planet` } },
  glyphs: `${HOST}/fonts/{fontstack}/{range}.pbf`,
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': color.pink } },
    {
      id: 'green-area',
      type: 'fill',
      source: 'map',
      'source-layer': 'landcover',
      filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood']]],
      paint: { 'fill-color': color.green },
    },
    {
      id: 'water',
      type: 'fill',
      source: 'map',
      'source-layer': 'water',
      paint: { 'fill-color': color.sky },
    },
    {
      id: 'road',
      type: 'line',
      source: 'map',
      'source-layer': 'transportation',
      filter: ['!', ['in', ['get', 'class'], ['literal', ['rail', 'transit', 'ferry', 'path']]]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': color.white,
        'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 9, 0.6, 14, 4, 18, 26],
      },
    },
    {
      id: 'rail',
      type: 'line',
      source: 'map',
      'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['rail', 'transit']]],
      paint: { 'line-color': color.indigo, 'line-width': 2, 'line-dasharray': [3, 2] },
    },
    {
      id: 'building',
      type: 'fill-extrusion',
      source: 'map',
      'source-layer': 'building',
      minzoom: 13,
      paint: {
        'fill-extrusion-color': [
          'match',
          ['%', ['round', height], 4],
          0,
          color.white,
          1,
          color.yellow,
          2,
          color.green,
          '#6E6CD9',
        ],
        'fill-extrusion-height': height,
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.95,
      },
    },
    {
      id: 'road-name',
      type: 'symbol',
      source: 'map',
      'source-layer': 'transportation_name',
      minzoom: 14,
      layout: {
        'symbol-placement': 'line',
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Bold'],
        'text-size': 12,
      },
      paint: { 'text-color': color.ink, 'text-halo-color': color.white, 'text-halo-width': 1.5 },
    },
  ],
} as unknown as StyleSpecification;

const TILT = 60;
/** Close enough to see single buildings, which the map only has from zoom 13. */
const STREET_ZOOM = 16;
const EDGE = { top: 130, bottom: 60, left: 50, right: 50 };

export interface MapPoint {
  id: string;
  label: string;
  at: LatLng;
  kind: 'user' | 'next' | 'later';
}

export interface MapCanvasProps {
  points: readonly MapPoint[];
  is3D: boolean;
  onFail: () => void;
}

export const pointTint = { user: color.red, next: color.yellow, later: color.white } as const;

/** Smallest box around all points, never smaller than a few blocks. */
export function boundsOf(points: readonly MapPoint[]): [number, number, number, number] {
  const lats = points.map((point) => point.at.lat);
  const lngs = points.map((point) => point.at.lng);
  const pad = 0.003;
  return [
    Math.min(...lngs) - pad,
    Math.min(...lats) - pad,
    Math.max(...lngs) + pad,
    Math.max(...lats) + pad,
  ];
}

export type MapView = {
  pitch: number;
  bearing: number;
} & (
  | { center: [number, number]; zoom: number }
  | { bounds: [number, number, number, number]; padding: typeof EDGE }
);

/**
 * 2D is the whole route from above, with north on top. 3D stands at the user,
 * among the buildings, looking toward the next stop.
 */
export function viewOf(points: readonly MapPoint[], is3D: boolean): MapView {
  const here = points.find((point) => point.kind === 'user') ?? points[0];
  if (!is3D || !here) {
    return { bounds: boundsOf(points), padding: EDGE, pitch: 0, bearing: 0 };
  }
  // The next stop has no point when it can be anywhere nearby.
  const next = points.find((point) => point !== here);
  return {
    center: [here.at.lng, here.at.lat],
    zoom: STREET_ZOOM,
    pitch: TILT,
    bearing: next ? directionTo(here.at, next.at) : 0,
  };
}

/** Compass direction in degrees, 0 for north and 90 for east. */
export function directionTo(from: LatLng, to: LatLng): number {
  const rad = Math.PI / 180;
  const east = (to.lng - from.lng) * Math.cos(from.lat * rad);
  const degrees = Math.atan2(east, to.lat - from.lat) / rad;
  return (degrees + 360) % 360;
}

/** The map with the route on it. No line when every stop is "anywhere nearby". */
export function mapStyleFor(points: readonly MapPoint[]): StyleSpecification {
  const coordinates = points.map(({ at }) => [at.lng, at.lat]);
  const line = { type: 'LineString' as const, coordinates };
  return {
    ...baseStyle,
    sources: {
      ...baseStyle.sources,
      route: {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: points.length < 2 ? [] : [{ type: 'Feature', properties: {}, geometry: line }],
        },
      },
    },
    layers: [
      ...baseStyle.layers,
      // Last, so buildings never hide it.
      {
        id: 'route',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': color.red, 'line-width': 6 },
      },
    ],
  };
}
