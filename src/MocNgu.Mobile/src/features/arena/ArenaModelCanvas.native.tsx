import { useLoader } from '@react-three/fiber/native';
import { ArenaTextureLoader } from './ArenaTextureLoader';

export { Canvas, useFrame } from '@react-three/fiber/native';

export function useArenaTexture(source: number) {
  // Fiber's native texture loader accepts Metro asset IDs despite its shared string type.
  return useLoader(ArenaTextureLoader, source as unknown as string);
}
