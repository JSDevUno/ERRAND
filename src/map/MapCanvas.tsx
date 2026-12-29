import {
  Camera,
  type CameraRef,
  GeoJSONSource,
  Layer,
  Map,
  Marker,
} from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { Sign } from '@/ui/components';
import { color } from '@/ui/theme';
import { boundsOf, lineOf, type MapCanvasProps, mapStyle, pointTint, TILT, TURN } from './mapStyle';

export function MapCanvas({ points, is3D, onFail }: MapCanvasProps) {
  const camera = useRef<CameraRef>(null);
  const isLoaded = useRef(false);
  const line = useMemo(() => lineOf(points), [points]);

  useEffect(() => {
    if (!isLoaded.current) return;
    void camera.current?.setStop({
      pitch: is3D ? TILT : 0,
      bearing: is3D ? TURN : 0,
      duration: 500,
      easing: 'ease',
    });
  }, [is3D]);

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={mapStyle}
      compass={false}
      onDidFinishLoadingMap={() => {
        isLoaded.current = true;
      }}
      onDidFailLoadingMap={onFail}
    >
      <Camera
        ref={camera}
        initialViewState={{
          bounds: boundsOf(points),
          padding: { top: 130, bottom: 60, left: 50, right: 50 },
          pitch: is3D ? TILT : 0,
          bearing: is3D ? TURN : 0,
        }}
      />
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
