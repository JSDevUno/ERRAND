import { directionTo, type MapPoint, mapStyleFor, viewOf } from '../mapStyle';

const at = (lat: number, lng: number) => ({ lat, lng });
const points: MapPoint[] = [
  { id: 'user', label: 'You', at: at(14.6, 121), kind: 'user' },
  { id: 'a', label: '1', at: at(14.6, 121.1), kind: 'next' },
  { id: 'b', label: '2', at: at(14.7, 121), kind: 'later' },
];

describe('the route line', () => {
  it('joins the places in order, above everything else', () => {
    const { sources, layers } = mapStyleFor(points);
    expect(JSON.stringify(sources.route)).toContain('[[121,14.6],[121.1,14.6],[121,14.7]]');
    expect(layers.at(-1)).toMatchObject({ id: 'route', source: 'route' });
  });
  it('needs two places', () => {
    expect(JSON.stringify(mapStyleFor(points.slice(0, 1)).sources.route)).toContain(
      '"features":[]',
    );
  });
});

describe('map views', () => {
  it('shows the whole route from above in 2D', () => {
    const view = viewOf(points, false);
    expect(view).toMatchObject({ pitch: 0, bearing: 0 });
    if (!('bounds' in view)) throw new Error('2D must fit the route');
    const [west, south, east, north] = view.bounds;
    for (const point of points) {
      expect(point.at.lng > west && point.at.lng < east).toBe(true);
      expect(point.at.lat > south && point.at.lat < north).toBe(true);
    }
  });

  it('stands at the user in 3D, close enough for buildings, facing the next stop', () => {
    const view = viewOf(points, true);
    if (!('center' in view)) throw new Error('3D must stand at the user');
    expect(view.center).toEqual([121, 14.6]);
    expect(view.zoom).toBeGreaterThan(14);
    expect(view.pitch).toBeGreaterThan(45);
    expect(view.bearing).toBeCloseTo(90, 0);
  });

  it('faces the first stop with a known place when the next one is anywhere nearby', () => {
    const [user, , later] = points;
    expect(viewOf([user!, later!], true).bearing).toBeCloseTo(0);
    const south = { ...later!, at: at(14.5, 121) };
    expect(viewOf([user!, south], true).bearing).toBeCloseTo(180);
  });

  it('knows compass directions', () => {
    const here = at(14.6, 121);
    expect(directionTo(here, at(15, 121))).toBeCloseTo(0);
    expect(directionTo(here, at(14, 121))).toBeCloseTo(180);
    expect(directionTo(here, at(14.6, 120))).toBeCloseTo(270);
  });
});
