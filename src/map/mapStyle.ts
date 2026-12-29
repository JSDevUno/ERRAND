import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec';

import type { LatLng } from '@/engine';
import { color } from '@/ui/theme';

/** OpenFreeMap: free OpenStreetMap tiles with no key and no account. */
const HOST = 'https://tiles.openfreemap.org';

const height = ['coalesce', ['get', 'render_height'], 6] as const;

/** Jeepney colours. Building colour depends on height, so a block looks painted. */
export const mapStyle = {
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

export const TILT = 58;
export const TURN = -24;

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

/** Empty when every stop is "anywhere nearby": a line needs two places. */
export const lineOf = (
  points: readonly MapPoint[],
): GeoJSON.FeatureCollection<GeoJSON.LineString> => ({
  type: 'FeatureCollection',
  features:
    points.length < 2
      ? []
      : [
          {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: points.map(({ at }) => [at.lng, at.lat]) },
          },
        ],
});
