import {
  AmbientLight,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  EdgesGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { dieColorOf, inkOn } from '../../../application/dice/dieColor';
import { type DieSides, dieShape } from '../../../application/dice/dieFaces';
import { faceLayouts, type LabelVariant } from '../../../application/dice/dieLabels';
import {
  cameraFov,
  type DieFrame,
  type DieRenderer,
  LIFT,
  pixelRatioFor,
  ZONE_DEPTH,
  ZONE_WIDTH,
} from '../../../application/dice/dieScene';
import { cross, dot, sub, type Vec3 } from '../../../application/dice/vector';
import { ATLAS_SIZE, atlasColumns, type Paint, paintAtlas } from './paintAtlas';

/** What the die needs from WebGL; the scene is plain Three.js, so tests can run it without a GPU. */
export type GlRenderer = {
  render(scene: Scene, camera: PerspectiveCamera): void;
  setSize(width: number, height: number, updateStyle: boolean): void;
  setPixelRatio(ratio: number): void;
  /** Gives the GPU context back: a browser keeps only a few alive, and the table has a board of its own. */
  forceContextLoss(): void;
  dispose(): void;
};

const RADIUS = 0.85;

/** A 2D canvas to paint the faces on, or null when the browser gives none (jsdom, for one). */
export type AtlasFactory = () => { canvas: HTMLCanvasElement; paint: Paint } | null;

const defaultAtlas: AtlasFactory = () => {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const paint = canvas.getContext('2d');
  return paint ? { canvas, paint } : null;
};

type Model = {
  body: BufferGeometry;
  edges: EdgesGeometry;
  material: MeshStandardMaterial;
  texture: CanvasTexture | null;
  rest: number;
};

function buildModel(
  sides: DieSides,
  labels: LabelVariant,
  colorId: string,
  makeAtlas: AtlasFactory,
): Model {
  const { body: bodyColor } = dieColorOf(colorId);
  const shape = dieShape(sides);
  const layouts = faceLayouts(sides, labels);
  const columns = atlasColumns(layouts.length);
  const unit = RADIUS / Math.max(...shape.vertices.map((v) => Math.hypot(v[0], v[1], v[2])));
  const point = (index: number): Vec3 => {
    const [x, y, z] = shape.vertices[index] as Vec3;
    return [x * unit, y * unit, z * unit];
  };
  const positions: number[] = [];
  const uvs: number[] = [];
  shape.faces.forEach((face, faceIndex) => {
    const corners = face.corners.map(point);
    const [first] = corners as [Vec3];
    const plan = (layouts[faceIndex] as (typeof layouts)[number]).corners;
    const column = faceIndex % columns;
    const row = Math.floor(faceIndex / columns);
    const uv = (corner: number) => {
      const [x, y] = plan[corner] as readonly [number, number];
      return [(column + 0.5 + x / 2) / columns, 1 - (row + 0.5 - y / 2) / columns];
    };
    for (let i = 1; i < corners.length - 1; i++) {
      const a = corners[i] as Vec3;
      const b = corners[i + 1] as Vec3;
      const outward = dot(cross(sub(a, first), sub(b, first)), face.normal) > 0;
      positions.push(...first, ...(outward ? [...a, ...b] : [...b, ...a]));
      uvs.push(...uv(0), ...(outward ? [...uv(i), ...uv(i + 1)] : [...uv(i + 1), ...uv(i)]));
    }
  });
  const body = new BufferGeometry();
  body.setAttribute('position', new Float32BufferAttribute(positions, 3));
  body.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  body.computeVertexNormals();
  const atlas = makeAtlas();
  let texture: CanvasTexture | null = null;
  if (atlas) {
    paintAtlas(atlas.paint, sides, layouts, { body: bodyColor, ink: inkOn(bodyColor) });
    texture = new CanvasTexture(atlas.canvas);
    texture.colorSpace = SRGBColorSpace;
  }
  const material = new MeshStandardMaterial({
    color: texture ? 0xffffff : new Color(bodyColor),
    roughness: 0.55,
    flatShading: true,
    map: texture,
  });
  const first = shape.faces[0] as (typeof shape.faces)[number];
  return {
    body,
    edges: new EdgesGeometry(body),
    material,
    texture,
    rest: dot(first.normal, point(first.corners[0] as number)),
  };
}

const defaultGl = (canvas: HTMLCanvasElement): GlRenderer =>
  new WebGLRenderer({ canvas, antialias: true, alpha: true });

/**
 * The die in Three.js, drawn over a transparent canvas. Throws when the browser gives no WebGL
 * context, and the caller falls back to the flat die. Without a 2D canvas for the numbers the
 * faces are plain.
 */
export function createThreeDie(
  canvas: HTMLCanvasElement,
  makeGl: (canvas: HTMLCanvasElement) => GlRenderer = defaultGl,
  makeAtlas: AtlasFactory = defaultAtlas,
): DieRenderer {
  const gl = makeGl(canvas);
  gl.setPixelRatio(pixelRatioFor(1, 1, globalThis.devicePixelRatio));

  const scene = new Scene();
  scene.add(new AmbientLight(0xffffff, 0.8));
  const sun = new DirectionalLight(0xfff1d0, 2.2);
  sun.position.set(3, 7, 2);
  scene.add(sun);

  const camera = new PerspectiveCamera(30, ZONE_WIDTH / ZONE_DEPTH, 0.1, 50);
  camera.position.set(0, 9, 4);
  camera.lookAt(0, 0, 0);

  const edgeMaterial = new LineBasicMaterial({ color: 0x8f6a0c });
  const models = new Map<string, Model>();
  const slots: { group: Group; body: Mesh; edges: LineSegments; model: string | null }[] = [];
  let last: readonly DieFrame[] = [];

  const modelFor = (sides: DieSides, labels: LabelVariant, color: string): [string, Model] => {
    const key = `${sides}:${labels}:${color}`;
    const known = models.get(key);
    if (known) return [key, known];
    const built = buildModel(sides, labels, color, makeAtlas);
    models.set(key, built);
    return [key, built];
  };

  const slotAt = (index: number) => {
    const known = slots[index];
    if (known) return known;
    const body = new Mesh();
    const edges = new LineSegments(undefined, edgeMaterial);
    const group = new Group();
    group.add(body, edges);
    scene.add(group);
    const slot = { group, body, edges, model: null };
    slots[index] = slot;
    return slot;
  };

  const draw = (frames: readonly DieFrame[]) => {
    last = frames;
    frames.forEach((frame, index) => {
      const slot = slotAt(index);
      const [key, model] = modelFor(frame.sides, frame.labels, frame.color);
      if (slot.model !== key) {
        slot.body.geometry = model.body;
        slot.body.material = model.material;
        slot.edges.geometry = model.edges;
        slot.model = key;
      }
      const [x, y, lift] = frame.position;
      slot.group.visible = true;
      slot.group.position.set(
        (x - 0.5) * ZONE_WIDTH,
        model.rest + lift * LIFT,
        (y - 0.5) * ZONE_DEPTH,
      );
      slot.group.quaternion.set(...frame.orientation);
    });
    for (const slot of slots.slice(frames.length)) slot.group.visible = false;
    gl.render(scene, camera);
  };

  const redraw = () => draw(last);
  const keepContext = (event: Event) => event.preventDefault();
  canvas.addEventListener('webglcontextlost', keepContext);
  canvas.addEventListener('webglcontextrestored', redraw);

  return {
    draw,
    resize(width, height) {
      camera.aspect = width / height;
      camera.fov = cameraFov(camera.aspect);
      camera.updateProjectionMatrix();
      gl.setPixelRatio(pixelRatioFor(width, height, globalThis.devicePixelRatio));
      gl.setSize(width, height, false);
      redraw();
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', keepContext);
      canvas.removeEventListener('webglcontextrestored', redraw);
      for (const model of models.values()) {
        model.body.dispose();
        model.edges.dispose();
        model.material.dispose();
        model.texture?.dispose();
      }
      edgeMaterial.dispose();
      gl.forceContextLoss();
      gl.dispose();
    },
  };
}
