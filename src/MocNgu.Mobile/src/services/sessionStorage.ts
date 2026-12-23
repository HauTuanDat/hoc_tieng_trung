import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEY = 'mocngu.session.v2';
const legacy = '@mocngu/authToken';

// A browser session ends when its tab closes. Native tokens live in Keychain / Keystore.
export async function saveSessionToken(token: string | null) {
  if (Platform.OS === 'web') {
    if (token) window.sessionStorage.setItem(KEY, token);
    else window.sessionStorage.removeItem(KEY);
  } else if (token) {
    await SecureStore.setItemAsync(KEY, token);
  } else {
    await SecureStore.deleteItemAsync(KEY);
  }
  await AsyncStorage.removeItem(legacy);
}

export async function readSessionToken() {
  const current = Platform.OS === 'web'
    ? window.sessionStorage.getItem(KEY)
    : await SecureStore.getItemAsync(KEY);
  const old = await AsyncStorage.getItem(legacy);
  if (old) await saveSessionToken(current || old);
  return current || old;
}
