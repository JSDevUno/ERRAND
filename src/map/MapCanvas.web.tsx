import 'maplibre-gl/dist/maplibre-gl.css';

import { Map as WebMap, Marker } from 'maplibre-gl';
import { type ComponentRef, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { color } from '@/ui/theme';
import { lineOf, type MapCanvasProps, type MapView, mapStyle, pointTint, viewOf } from './mapStyle';

function move(map: WebMap, { pitch, bearing, ...where }: MapView, duration: number): void {
  if ('bounds' in where) {
    map.fitBounds(where.bounds, { padding: where.padding, pitch, bearing, duration });
  } else map.easeTo({ ...where, pitch, bearing, duration });
}

/** Browser version, used for development and automated tests. */
export function MapCanvas({ points, is3D, onFail }: MapCanvasProps) {
  const holder = useRef<ComponentRef<typeof View>>(null);
  const map = useRef<WebMap | null>(null);

  useEffect(() => {
    let created: WebMap;
    try {
      created = new WebMap({
        container: holder.current as unknown as HTMLElement,
        style: mapStyle,
      });
      move(created, viewOf(points, is3D), 0);
    } catch {
      onFail();
      return;
    }
    map.current = created;
    created.on('error', onFail);
    created.on('load', () => {
      created.addSource('route', { type: 'geojson', data: lineOf(points) });
      created.addLayer({
        id: 'route-line',
        type: 'line',
        source: 'route',
        paint: { 'line-color': color.red, 'line-width': 5 },
      });
    });
    for (const point of points) {
      const sign = document.createElement('div');
      sign.textContent = point.label;
      Object.assign(sign.style, {
        padding: '5px 8px 3px',
        border: `3px solid ${color.ink}`,
        background: pointTint[point.kind],
        color: point.kind === 'user' ? color.white : color.ink,
        font: '14px Bungee_400Regular',
      });
      new Marker({ element: sign, anchor: 'bottom' })
        .setLngLat([point.at.lng, point.at.lat])
        .addTo(created);
    }
    return () => {
      map.current = null;
      created.remove();
    };
    // The map is built once per set of points; the view is changed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points]);

  useEffect(() => {
    if (map.current) move(map.current, viewOf(points, is3D), 700);
    // New points build a new map, which already opens at its view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [is3D]);

  return <View ref={holder} style={StyleSheet.absoluteFill} />;
}
