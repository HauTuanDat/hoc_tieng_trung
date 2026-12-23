import { useLoader } from '@react-three/fiber';
import { Asset } from 'expo-asset';
import { ArenaTextureLoader } from './ArenaTextureLoader';

export { Canvas, useFrame } from '@react-three/fiber';

export function useArenaTexture(source: number) {
  return useLoader(ArenaTextureLoader, Asset.fromModule(source).uri);
}
