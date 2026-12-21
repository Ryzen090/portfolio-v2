import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";

const createHexagonShelf = (radius: number, depth: number, shellMat: MeshStandardMaterial): Group => {
  const hex = new Group();

  const apothem = (radius * Math.sqrt(3)) / 2;

  const thickness = 0.036;

  const sideLen = radius + thickness * 0.62;

  for (let i = 0; i < 6; i++) {
    const angle = ((i * 60 + 30) * Math.PI) / 180;

    const wall = new Mesh(new BoxGeometry(sideLen, thickness, depth), shellMat);

    wall.position.set(Math.cos(angle) * apothem, Math.sin(angle) * apothem, depth / 2);

    wall.rotation.z = angle - Math.PI / 2;

    hex.add(wall);
  }

  return hex;
};

export const createGamingShelf = (): Group => {
  const cluster = new Group();

  cluster.name = "honeycomb-floating-shelves";

  cluster.position.set(-2.62, 5.25, 0.25);

  cluster.rotation.y = Math.PI / 2;

  const R = 0.45;

  const H = (R * Math.sqrt(3)) / 2;

  const depth = 0.42;

  const matteWhiteMat = new MeshStandardMaterial({
    color: 0xf0f4f8,

    roughness: 0.34,

    metalness: 0.12,
  });

  const cyanTrimMat = new MeshStandardMaterial({
    color: 0x26e8ff,

    emissive: 0x26e8ff,

    emissiveIntensity: 1.4,

    roughness: 0.25,
  });

  const hexPositions: [number, number][] = [
    [0, 0],

    [0, 2 * H],

    [0, -2 * H],

    [-1.5 * R, H],

    [-1.5 * R, -H],

    [1.5 * R, H],

    [1.5 * R, -H],
  ];

  for (const [hx, hy] of hexPositions) {
    const hex = createHexagonShelf(R, depth, matteWhiteMat);

    hex.position.set(hx, hy, 0.008);

    cluster.add(hex);
  }

  // Subtle cyan edge glow inside the center honeycomb cell
  const centerTrim = createHexagonShelf(R * 0.9, 0.014, cyanTrimMat);
  centerTrim.position.set(0, 0, depth - 0.02);
  cluster.add(centerTrim);

  return cluster;
};
