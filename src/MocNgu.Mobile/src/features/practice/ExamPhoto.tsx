import React from 'react';
import { Image, View } from 'react-native';
import { HskPhotoView } from '../vocab/HskPhotoView';
import { scenes, type Scene } from './examScenes';

export function ExamPhoto({ id, size, label }: { id: Scene; size?: number; label?: string }) {
  const scene = scenes[id];
  return (
    <View accessible={!!label} accessibilityLabel={label} accessibilityRole="image"
      style={{ width: '100%', aspectRatio: 1, maxWidth: size, alignSelf: 'center', borderRadius: 10, overflow: 'hidden' }}>
      {'photo' in scene
        ? <HskPhotoView visual={{ photo: scene.photo, usage: 'scene' }} hanzi="" />
        : <Image source={scene.source} style={{ width: '100%', height: '100%' }} resizeMode="contain" accessible={false} />}
    </View>
  );
}
