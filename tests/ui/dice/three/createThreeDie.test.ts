import {
  type BufferGeometry,
  type Group,
  type LineSegments,
  type Mesh,
  type MeshStandardMaterial,
  type PerspectiveCamera,
  type Scene,
  Vector3,
} from 'three';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { DIE_SIDES } from '../../../../src/application/dice/dieFaces';
import type { DieFrame } from '../../../../src/application/dice/dieScene';
import {
  type AtlasFactory,
  createThreeDie,
  type GlRenderer,
} from '../../../../src/ui/dice/three/createThreeDie';
import { recordingPaint } from '../../../fakes/recordingPaint';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function fakeGl() {
  const renders: { scene: Scene; camera: PerspectiveCamera }[] = [];
  const gl: GlRenderer = {
    render: (scene, camera) => void renders.push({ scene, camera }),
    setSize: vi.fn(),
    setPixelRatio: vi.fn(),
    forceContextLoss: vi.fn(),
    dispose: vi.fn(),
  };
  return { gl, renders };
}

const canvas = () => document.createElement('canvas');

function build() {
  const { gl, renders } = fakeGl();
  const die = createThreeDie(canvas(), () => gl);
  return { gl, renders, die };
}

const frame = (
  sides: DieFrame['sides'],
  position: DieFrame['position'] = [0.5, 0.5, 0],
): DieFrame => ({
  sides,
  labels: 'number',
  color: 'bone',
  position,
  orientation: [0, 0, 0, 1],
});

const groups = (scene: Scene) =>
  scene.children.filter((child): child is Group => child.type === 'Group');
const bodyOf = (group: Group) => group.children[0] as Mesh;
const edgesOf = (group: Group) => group.children[1] as LineSegments;

describe('the scene', () => {
  test('draws one frame at a time, with lights and a camera looking at the table', () => {
    const { die, renders } = build();
    die.draw([frame(6)]);
    expect(renders).toHaveLength(1);
    const { scene, camera } = renders[0]!;
    expect(scene.children.map((c) => c.type).sort()).toEqual([
      'AmbientLight',
      'DirectionalLight',
      'Group',
    ]);
    expect(camera.fov).toBe(30);
    expect(camera.position.toArray()).toEqual([0, 9, 4]);
    expect(camera.aspect).toBeCloseTo(1.5, 12);
    const looking = camera.getWorldDirection(new Vector3());
    expect(looking.y).toBeLessThan(-0.9);
  });

  test('uses the pixel ratio of the screen, never more than two', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    const high = fakeGl();
    createThreeDie(canvas(), () => high.gl);
    expect(high.gl.setPixelRatio).toHaveBeenCalledWith(2);
    vi.stubGlobal('devicePixelRatio', 1.5);
    const mid = fakeGl();
    createThreeDie(canvas(), () => mid.gl);
    expect(mid.gl.setPixelRatio).toHaveBeenCalledWith(1.5);
    vi.stubGlobal('devicePixelRatio', 0);
    const none = fakeGl();
    createThreeDie(canvas(), () => none.gl);
    expect(none.gl.setPixelRatio).toHaveBeenCalledWith(1);
  });

  test('hands the canvas to the context factory', () => {
    const element = canvas();
    const make = vi.fn(() => fakeGl().gl);
    createThreeDie(element, make);
    expect(make).toHaveBeenCalledWith(element);
  });

  test('throws when the browser cannot give WebGL, as jsdom does', () => {
    expect(() => createThreeDie(canvas())).toThrow();
  });

  test('maps the play zone onto the table and lifts the die above its resting height', () => {
    const { die, renders } = build();
    die.draw([frame(6, [0.5, 0.5, 0])]);
    const rest = 0.85 / Math.sqrt(3);
    const [group] = groups(renders[0]!.scene);
    expect(group?.position.x).toBeCloseTo(0, 12);
    expect(group?.position.z).toBeCloseTo(0, 12);
    expect(group?.position.y).toBeCloseTo(rest, 12);
    die.draw([frame(6, [1, 0, 1])]);
    expect(group?.position.x).toBeCloseTo(3, 12);
    expect(group?.position.z).toBeCloseTo(-2, 12);
    expect(group?.position.y).toBeCloseTo(rest + 2.5, 12);
    die.draw([frame(6, [0, 1, 0.2])]);
    expect(group?.position.x).toBeCloseTo(-3, 12);
    expect(group?.position.z).toBeCloseTo(2, 12);
    expect(group?.position.y).toBeCloseTo(rest + 0.5, 12);
  });

  test('sets the orientation of the frame', () => {
    const { die, renders } = build();
    const orientation = [0.5, 0.5, 0.5, 0.5] as const;
    die.draw([{ ...frame(8), orientation }]);
    const [group] = groups(renders[0]!.scene);
    expect(group?.quaternion.toArray()).toEqual([0.5, 0.5, 0.5, 0.5]);
  });

  test('draws several dice, reusing the groups, and hides the ones that are not needed', () => {
    const { die, renders } = build();
    die.draw([frame(10), frame(10, [0.3, 0.5, 0])]);
    const [first, second] = groups(renders[0]!.scene);
    expect(groups(renders[0]!.scene)).toHaveLength(2);
    expect(first?.visible && second?.visible).toBe(true);
    die.draw([frame(10)]);
    expect(groups(renders[1]!.scene)).toHaveLength(2);
    expect(first?.visible).toBe(true);
    expect(second?.visible).toBe(false);
    die.draw([frame(10), frame(10)]);
    expect(second?.visible).toBe(true);
  });

  test('swaps the geometry only when the kind of die changes, and builds each once', () => {
    const { die, renders } = build();
    die.draw([frame(6)]);
    const [group] = groups(renders[0]!.scene);
    const cube = bodyOf(group!).geometry;
    die.draw([frame(6)]);
    expect(bodyOf(group!).geometry).toBe(cube);
    die.draw([frame(20)]);
    const icosahedron = bodyOf(group!).geometry;
    expect(icosahedron).not.toBe(cube);
    expect(edgesOf(group!).geometry).not.toBe(cube);
    die.draw([frame(6)]);
    expect(bodyOf(group!).geometry).toBe(cube);
  });

  test('draws fewer pixels per pixel on a stage as big as a board', () => {
    const { die, gl } = build();
    die.resize(1086, 592);
    const calls = vi.mocked(gl.setPixelRatio).mock.calls;
    expect(calls.at(-1)?.[0]).toBeLessThan(1);
    die.resize(300, 200);
    expect(vi.mocked(gl.setPixelRatio).mock.calls.at(-1)?.[0]).toBe(1);
  });

  test('resizes the camera and the context without touching the style', () => {
    const { die, gl, renders } = build();
    die.resize(600, 300);
    expect(gl.setSize).toHaveBeenCalledWith(600, 300, false);
    die.draw([frame(4)]);
    expect(renders[0]?.camera.aspect).toBe(2);
  });

  test('widens the field of view on a stage narrower than the zone', () => {
    const { die, renders } = build();
    die.resize(300, 600);
    die.draw([frame(4)]);
    expect(renders[0]?.camera.fov).toBeGreaterThan(30);
    die.resize(600, 300);
    die.draw([frame(4)]);
    expect(renders[1]?.camera.fov).toBeCloseTo(30, 5);
  });

  test('colours the body of a die with its colour, and keeps a model for each', () => {
    const { gl, renders } = fakeGl();
    const die = createThreeDie(
      canvas(),
      () => gl,
      () => null,
    );
    die.draw([frame(6), { ...frame(6), color: 'crimson' }]);
    const [plain, red] = groups(renders[0]!.scene);
    const material = (group: Group) => bodyOf(group).material as MeshStandardMaterial;
    expect(material(plain!).color.getHex()).toBe(0xe8dcc0);
    expect(material(red!).color.getHex()).toBe(0xb3262e);
  });

  test('frees geometries, materials, textures and the context', () => {
    const { gl, renders } = fakeGl();
    const { atlas } = fakeAtlas();
    const die = createThreeDie(canvas(), () => gl, atlas);
    die.draw([frame(4), frame(6)]);
    const [one, two] = groups(renders[0]!.scene);
    const disposed = vi.fn();
    const materialDisposed = vi.fn();
    const textureDisposed = vi.fn();
    for (const group of [one!, two!]) {
      bodyOf(group).geometry.addEventListener('dispose', disposed);
      edgesOf(group).geometry.addEventListener('dispose', disposed);
      const material = bodyOf(group).material as MeshStandardMaterial;
      material.addEventListener('dispose', materialDisposed);
      material.map?.addEventListener('dispose', textureDisposed);
    }
    die.dispose();
    expect(disposed).toHaveBeenCalledTimes(4);
    expect(materialDisposed).toHaveBeenCalledTimes(2);
    expect(textureDisposed).toHaveBeenCalledTimes(2);
    expect(gl.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(gl.dispose).toHaveBeenCalledTimes(1);
  });

  test('draws the last frames again after a resize, which clears the canvas', () => {
    const { die, renders, gl } = build();
    die.draw([frame(8)]);
    expect(renders).toHaveLength(1);
    die.resize(300, 200);
    expect(renders).toHaveLength(2);
    expect(gl.setSize).toHaveBeenCalledWith(300, 200, false);
    expect(groups(renders[1]!.scene)[0]?.visible).toBe(true);
    die.resize(320, 200);
    expect(renders).toHaveLength(3);
  });

  test('draws again when the context comes back, and keeps the lost one for restoring', () => {
    const { gl, renders } = fakeGl();
    const element = canvas();
    const die = createThreeDie(element, () => gl);
    die.draw([frame(12)]);
    const lost = new Event('webglcontextlost', { cancelable: true });
    element.dispatchEvent(lost);
    expect(lost.defaultPrevented).toBe(true);
    expect(renders).toHaveLength(1);
    element.dispatchEvent(new Event('webglcontextrestored'));
    expect(renders).toHaveLength(2);
    die.dispose();
    element.dispatchEvent(new Event('webglcontextrestored'));
    const afterLeaving = new Event('webglcontextlost', { cancelable: true });
    element.dispatchEvent(afterLeaving);
    expect(renders).toHaveLength(2);
    expect(afterLeaving.defaultPrevented).toBe(false);
  });
});

function fakeAtlas() {
  const painters: ReturnType<typeof recordingPaint>[] = [];
  const atlas: AtlasFactory = () => {
    const painter = recordingPaint();
    painters.push(painter);
    return { canvas: document.createElement('canvas'), paint: painter.paint };
  };
  return { atlas, painters };
}

describe('the numbers on the faces', () => {
  test('are painted once per kind of die and variant, and the texture is reused', () => {
    const { gl, renders } = fakeGl();
    const { atlas, painters } = fakeAtlas();
    const die = createThreeDie(canvas(), () => gl, atlas);
    die.draw([frame(20)]);
    die.draw([frame(20)]);
    expect(painters).toHaveLength(1);
    die.draw([
      { ...frame(10), labels: 'tens' },
      { ...frame(10), labels: 'units' },
    ]);
    expect(painters).toHaveLength(3);
    die.draw([
      { ...frame(10), labels: 'tens' },
      { ...frame(10), labels: 'units' },
    ]);
    expect(painters).toHaveLength(3);
    const [tens, units] = groups(renders[3]!.scene).slice(-2);
    const tensTexts = painters[1]!.calls.filter((c) => c[0] === 'fillText').map((c) => c[1]);
    const unitsTexts = painters[2]!.calls.filter((c) => c[0] === 'fillText').map((c) => c[1]);
    expect(tensTexts.sort()).toEqual(['00', '10', '20', '30', '40', '50', '60', '70', '80', '90']);
    expect(unitsTexts.sort()).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
    expect(bodyOf(tens!).material).not.toBe(bodyOf(units!).material);
  });

  test('are on a texture over the body colour, in sRGB', () => {
    const { gl, renders } = fakeGl();
    const { atlas } = fakeAtlas();
    createThreeDie(canvas(), () => gl, atlas).draw([frame(6)]);
    const material = bodyOf(groups(renders[0]!.scene)[0]!).material as MeshStandardMaterial;
    expect(material.map).not.toBeNull();
    expect(material.map?.colorSpace).toBe('srgb');
    expect(material.color.getHex()).toBe(0xffffff);
    expect(material.flatShading).toBe(true);
    expect(material.roughness).toBe(0.55);
  });

  test('are left out without a 2D canvas, as in jsdom: the faces are plain', () => {
    const { gl, renders } = fakeGl();
    const die = createThreeDie(
      canvas(),
      () => gl,
      () => null,
    );
    die.draw([frame(20)]);
    const material = bodyOf(groups(renders[0]!.scene)[0]!).material as MeshStandardMaterial;
    expect(material.map).toBeNull();
    expect(material.color.getHex()).toBe(0xe8dcc0);
    expect(() => die.dispose()).not.toThrow();
  });

  test('the default atlas is not available in jsdom, and a 512 pixel canvas gives a context', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { gl, renders } = fakeGl();
    createThreeDie(canvas(), () => gl).draw([frame(6)]);
    const material = bodyOf(groups(renders[0]!.scene)[0]!).material as MeshStandardMaterial;
    expect(material.map).toBeNull();
    const fake = recordingPaint().paint;
    const created: HTMLCanvasElement[] = [];
    const real = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const element = real(tag);
      if (tag === 'canvas') {
        created.push(element as HTMLCanvasElement);
        (element as HTMLCanvasElement).getContext = (() => fake) as never;
      }
      return element;
    }) as never);
    const painted = fakeGl();
    createThreeDie(real('canvas'), () => painted.gl).draw([frame(6)]);
    const withAtlas = bodyOf(groups(painted.renders[0]!.scene)[0]!)
      .material as MeshStandardMaterial;
    expect(withAtlas.map).not.toBeNull();
    expect(created[0]?.width).toBe(512);
    expect(created[0]?.height).toBe(512);
  });
});

describe.each(DIE_SIDES)('the model of the d%i', (sides) => {
  function geometry_(): BufferGeometry {
    const { die, renders } = build();
    die.draw([frame(sides)]);
    return bodyOf(groups(renders[0]!.scene)[0]!).geometry;
  }

  test('has the triangles of its faces, all wound outwards', () => {
    const body = geometry_();
    const triangles = { 4: 4, 6: 12, 8: 8, 10: 20, 12: 36, 20: 20 }[sides] as number;
    const position = body.getAttribute('position');
    expect(position.count).toBe(triangles * 3);
    for (let t = 0; t < triangles; t++) {
      const [a, b, c] = [0, 1, 2].map((i) =>
        new Vector3().fromBufferAttribute(position, t * 3 + i),
      ) as [Vector3, Vector3, Vector3];
      const normal = new Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
      const center = a.clone().add(b).add(c).divideScalar(3);
      expect(normal.dot(center)).toBeGreaterThan(0);
    }
  });

  test('fits a sphere of radius 0.85', () => {
    const position = geometry_().getAttribute('position');
    const radii = Array.from({ length: position.count }, (_, i) =>
      new Vector3().fromBufferAttribute(position, i).length(),
    );
    expect(Math.max(...radii)).toBeCloseTo(0.85, 6);
  });

  test('rests on a face: the height is the distance to the nearest face', () => {
    const { die, renders } = build();
    die.draw([frame(sides)]);
    const [group] = groups(renders[0]!.scene);
    const rest = group!.position.y;
    const ratio = {
      4: 1 / 3,
      6: 1 / Math.sqrt(3),
      8: 1 / Math.sqrt(3),
      12: 0.7946544723,
      20: 0.7946544723,
    }[sides as 4];
    if (ratio === undefined) {
      expect(rest).toBeGreaterThan(0.5);
      expect(rest).toBeLessThan(0.85);
    } else {
      expect(rest).toBeCloseTo(0.85 * ratio, 6);
    }
  });

  test('has uv coordinates inside the cell of each face, three per triangle', () => {
    const geometry = geometry_();
    const uv = geometry.getAttribute('uv');
    expect(uv.count).toBe(geometry.getAttribute('position').count);
    const columns = Math.ceil(Math.sqrt(sides));
    const cells = new Set<string>();
    for (let t = 0; t < uv.count; t += 1) {
      const u = uv.getX(t);
      const v = uv.getY(t);
      expect(u).toBeGreaterThan(0);
      expect(u).toBeLessThan(1);
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
      cells.add(`${Math.floor(u * columns)}:${Math.floor((1 - v) * columns)}`);
    }
    expect(cells.size).toBe(sides);
  });

  test('has edges drawn over the faces', () => {
    const { die, renders } = build();
    die.draw([frame(sides)]);
    const edges = edgesOf(groups(renders[0]!.scene)[0]!);
    expect(edges.geometry.getAttribute('position').count).toBeGreaterThan(0);
  });
});
