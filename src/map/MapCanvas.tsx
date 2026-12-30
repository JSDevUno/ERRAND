import { Camera, GeoJSONSource, Layer, Map, Marker } from '@maplibre/maplibre-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Sign } from '@/ui/components';
import { color } from '@/ui/theme';
import { lineOf, type MapCanvasProps, mapStyle, pointTint, viewOf } from './mapStyle';

export function MapCanvas({ points, is3D, onFail }: MapCanvasProps) {
  const line = useMemo(() => lineOf(points), [points]);
  const view = useMemo(() => viewOf(points, is3D), [points, is3D]);
  /** Where the map opens. Later changes move there from what is on screen. */
  const [firstView] = useState(view);

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={mapStyle}
      compass={false}
      onDidFailLoadingMap={onFail}
    >
      <Camera initialViewState={firstView} {...view} duration={700} easing="ease" />
      <GeoJSONSource id="route" data={line}>
        <Layer
          id="route-line"
          type="line"
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          paint={{ 'line-color': color.red, 'line-width': 5, 'line-dasharray': [2, 1.4] }}
        />
      </GeoJSONSource>
      {points.map((point) => (
        <Marker key={point.id} id={point.id} lngLat={[point.at.lng, point.at.lat]} anchor="bottom">
          <View style={styles.pin}>
            <View style={[styles.sign, { backgroundColor: pointTint[point.kind] }]}>
              <Sign size={14} tint={point.kind === 'user' ? color.white : color.ink}>
                {point.label}
              </Sign>
            </View>
            <View style={styles.pole} />
          </View>
        </Marker>
      ))}
    </Map>
  );
}

const styles = StyleSheet.create({
  pin: { alignItems: 'center' },
  sign: {
    paddingHorizontal: 8,
    paddingTop: 5,
    paddingBottom: 3,
    borderWidth: 3,
    borderColor: color.ink,
  },
  pole: { width: 4, height: 34, backgroundColor: color.ink },
});
