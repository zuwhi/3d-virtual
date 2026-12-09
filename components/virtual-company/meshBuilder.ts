import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from "three";

export type Vec3 = [number, number, number];

// Collects flat faces into one geometry. Every face gets a flat normal and
// UVs measured in metres along the surface, so a texture can repeat at a real
// size (one corrugation per 25 cm, say) on any face without stretching.
class PartBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private uvs: number[] = [];

  // A convex polygon, corners anticlockwise as seen from outside.
  // U runs along the first edge; V is perpendicular to it in the face.
  // `uvOffset` shifts where on the texture the face starts, in metres.
  polygon(points: Vec3[], uvOffset: [number, number] = [0, 0]) {
    const [a, b] = points;
    const last = points[points.length - 1];
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const ex = last[0] - a[0];
    const ey = last[1] - a[1];
    const ez = last[2] - a[2];
    let nx = uy * ez - uz * ey;
    let ny = uz * ex - ux * ez;
    let nz = ux * ey - uy * ex;
    const nLength = Math.hypot(nx, ny, nz) || 1;
    nx /= nLength;
    ny /= nLength;
    nz /= nLength;
    const uLength = Math.hypot(ux, uy, uz) || 1;
    const u: Vec3 = [ux / uLength, uy / uLength, uz / uLength];
    const v: Vec3 = [ny * u[2] - nz * u[1], nz * u[0] - nx * u[2], nx * u[1] - ny * u[0]];

    const push = (p: Vec3) => {
      const dx = p[0] - a[0];
      const dy = p[1] - a[1];
      const dz = p[2] - a[2];
      this.positions.push(p[0], p[1], p[2]);
      this.normals.push(nx, ny, nz);
      this.uvs.push(dx * u[0] + dy * u[1] + dz * u[2] + uvOffset[0], dx * v[0] + dy * v[1] + dz * v[2] + uvOffset[1]);
    };
    for (let i = 1; i < points.length - 1; i++) {
      push(points[0]);
      push(points[i]);
      push(points[i + 1]);
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(this.uvs, 2));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

export interface ModelPart {
  material: string;
  geometry: BufferGeometry;
}

// A model under construction: faces are grouped by material name, and each
// group becomes a single mesh. A whole building is a handful of draw calls
// however much detail it carries.
//
// Compass helpers: north is -z, south is +z, east is +x, west is -x.
export class ModelBuilder {
  private parts = new Map<string, PartBuilder>();
  private origin: Vec3 = [0, 0, 0];

  // Shifts everything added afterwards.
  setOrigin(x: number, y: number, z: number) {
    this.origin = [x, y, z];
  }

  polygon(material: string, points: Vec3[], uvOffset?: [number, number]) {
    let part = this.parts.get(material);
    if (!part) {
      part = new PartBuilder();
      this.parts.set(material, part);
    }
    const [ox, oy, oz] = this.origin;
    part.polygon(
      points.map(([x, y, z]): Vec3 => [x + ox, y + oy, z + oz]),
      uvOffset,
    );
  }

  // Vertical faces at a fixed z or x, between x0..x1 / z0..z1 and y0..y1.
  south(material: string, x0: number, x1: number, y0: number, y1: number, z: number) {
    this.polygon(material, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]);
  }

  north(material: string, x0: number, x1: number, y0: number, y1: number, z: number) {
    this.polygon(material, [[x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z]]);
  }

  east(material: string, z0: number, z1: number, y0: number, y1: number, x: number) {
    this.polygon(material, [[x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1]]);
  }

  west(material: string, z0: number, z1: number, y0: number, y1: number, x: number) {
    this.polygon(material, [[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]]);
  }

  // Horizontal faces at a fixed y.
  top(material: string, x0: number, x1: number, z0: number, z1: number, y: number) {
    this.polygon(material, [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]);
  }

  bottom(material: string, x0: number, x1: number, z0: number, z1: number, y: number) {
    this.polygon(material, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]);
  }

  // A flat horizontal area of any outline, concave included: corners [x, z]
  // in order, either way round.
  floor(material: string, outline: [number, number][], y: number) {
    const contour = outline.map(([x, z]) => new Vector2(x, z));
    for (const [a, b, c] of ShapeUtils.triangulateShape(contour, [])) {
      const pa = outline[a];
      const pb = outline[b];
      const pc = outline[c];
      // Faces up when the corners run anticlockwise seen from above, which
      // in (x, z) is a negative signed area.
      const area = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pc[0] - pa[0]) * (pb[1] - pa[1]);
      const tri = area < 0 ? [pa, pb, pc] : [pa, pc, pb];
      this.polygon(material, tri.map(([x, z]): Vec3 => [x, y, z]));
    }
  }

  // A box of the given thickness standing on the line from a to b ([x, z]),
  // between heights y0 and y1, in any direction.
  wall(material: string, a: [number, number], b: [number, number], y0: number, y1: number, thickness: number) {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const length = Math.hypot(dx, dz) || 1;
    // Half-thickness offset to the left and right of the line.
    const ox = (-dz / length) * (thickness / 2);
    const oz = (dx / length) * (thickness / 2);
    const corners: [number, number][] = [
      [a[0] - ox, a[1] - oz],
      [b[0] - ox, b[1] - oz],
      [b[0] + ox, b[1] + oz],
      [a[0] + ox, a[1] + oz],
    ];
    for (let i = 0; i < 4; i++) {
      const [x0, z0] = corners[i];
      const [x1, z1] = corners[(i + 1) % 4];
      this.polygon(material, [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]]);
      this.polygon(material, [[x1, y0, z1], [x0, y0, z0], [x0, y1, z0], [x1, y1, z1]]);
    }
    this.floor(material, corners, y1);
  }

  // A thin square bar between two points in space, at any angle (wires,
  // leaning posts). Only the four long sides are drawn.
  bar(material: string, from: Vec3, to: Vec3, thickness: number) {
    const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const length = Math.hypot(...d) || 1;
    const dir: Vec3 = [d[0] / length, d[1] / length, d[2] / length];
    // Any vector not parallel to the bar, to build two perpendicular axes.
    const helper: Vec3 = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const norm = (a: Vec3): Vec3 => {
      const l = Math.hypot(...a) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    };
    const p = norm(cross(dir, helper));
    const q = norm(cross(dir, p));
    const h = thickness / 2;
    const offsets: [number, number][] = [[h, h], [-h, h], [-h, -h], [h, -h]];
    const at = (base: Vec3, [a, b]: [number, number]): Vec3 => [
      base[0] + p[0] * a + q[0] * b,
      base[1] + p[1] * a + q[1] * b,
      base[2] + p[2] * a + q[2] * b,
    ];
    for (let i = 0; i < 4; i++) {
      const o0 = offsets[i];
      const o1 = offsets[(i + 1) % 4];
      this.polygon(material, [at(from, o0), at(to, o0), at(to, o1), at(from, o1)]);
    }
  }

  // Axis-aligned box from its centre and size. The underside is left out
  // unless asked for, since most boxes stand on something.
  box(material: string, center: Vec3, size: Vec3, withBottom = false) {
    const [cx, cy, cz] = center;
    const x0 = cx - size[0] / 2;
    const x1 = cx + size[0] / 2;
    const y0 = cy - size[1] / 2;
    const y1 = cy + size[1] / 2;
    const z0 = cz - size[2] / 2;
    const z1 = cz + size[2] / 2;
    this.south(material, x0, x1, y0, y1, z1);
    this.north(material, x0, x1, y0, y1, z0);
    this.east(material, z0, z1, y0, y1, x1);
    this.west(material, z0, z1, y0, y1, x0);
    this.top(material, x0, x1, z0, z1, y1);
    if (withBottom) this.bottom(material, x0, x1, z0, z1, y0);
  }

  build(): ModelPart[] {
    return [...this.parts].map(([material, part]) => ({ material, geometry: part.build() }));
  }
}
