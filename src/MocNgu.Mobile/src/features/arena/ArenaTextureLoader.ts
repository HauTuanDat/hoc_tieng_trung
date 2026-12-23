import { SRGBColorSpace, TextureLoader } from 'three';

export class ArenaTextureLoader extends TextureLoader {
  override load(...args: Parameters<TextureLoader['load']>) {
    const texture = super.load(...args);
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }
}
