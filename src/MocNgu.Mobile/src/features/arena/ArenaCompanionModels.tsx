/* eslint-disable react/no-unknown-property -- React Three Fiber mesh properties. */
import React, { useEffect, useMemo } from 'react';
import { DoubleSide, PlaneGeometry } from 'three';
import { useArenaTexture } from './ArenaModelCanvas';

type Volume = [x: number, y: number, width: number, height: number, depth: number];

interface CompanionSurface {
  artwork: number;
  volumes: Volume[];
}

const SURFACES: Record<'Bong' | 'ForestStag', CompanionSurface> = {
  Bong: {
    artwork: require('../../../assets/arena/pet-bong-hd.png'),
    volumes: [
      [0.48, 0.68, 0.43, 0.30, 0.30],
      [0.73, 0.46, 0.25, 0.29, 0.34],
      [0.87, 0.43, 0.21, 0.13, 0.20],
      [0.24, 0.40, 0.24, 0.27, 0.27],
      [0.28, 0.80, 0.23, 0.17, 0.17],
      [0.71, 0.84, 0.23, 0.18, 0.20],
    ],
  },
  ForestStag: {
    artwork: require('../../../assets/arena/pet-foreststag-hd.png'),
    volumes: [
      [0.66, 0.58, 0.34, 0.24, 0.35],
      [0.40, 0.55, 0.24, 0.30, 0.33],
      [0.29, 0.38, 0.23, 0.20, 0.23],
      [0.48, 0.17, 0.36, 0.23, 0.10],
      [0.40, 0.81, 0.15, 0.20, 0.14],
      [0.77, 0.81, 0.15, 0.20, 0.14],
    ],
  },
};

export function ArenaCompanionModel({ id }: { id: keyof typeof SURFACES }) {
  const { artwork, volumes } = SURFACES[id];
  const texture = useArenaTexture(artwork);
  const aspect = texture.image.width / texture.image.height;

  const surface = useMemo(() => {
    const width = 2.64 * Math.min(1, aspect);
    const height = 2.64 * Math.min(1, 1 / aspect);
    const geometry = new PlaneGeometry(width, height, 44, 44);
    const positions = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let index = 0; index < positions.count; index += 1) {
      const u = uv.getX(index);
      const v = 1 - uv.getY(index);
      let depth = 0;
      for (const [x, y, rx, ry, rise] of volumes) {
        const radius = ((u - x) / rx) ** 2 + ((v - y) / ry) ** 2;
        depth = Math.max(depth, rise * Math.max(0, 1 - radius) ** 1.5);
      }
      positions.setZ(index, depth);
    }
    geometry.computeVertexNormals();
    geometry.translate(0, height / 2 - 0.10, 0);
    return geometry;
  }, [aspect, volumes]);

  useEffect(() => () => surface.dispose(), [surface]);

  return (
    <mesh geometry={surface}>
      <meshBasicMaterial
        map={texture}
        alphaTest={0.28}
        side={DoubleSide}
        toneMapped={false}
      />
    </mesh>
  );
}
