import { saveSessionToken } from './sessionStorage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProfile } from '../types';
import {
  STORAGE_KEYS,
  ensureAuthHydrated,
  currentAccountId,
  fetchJson,
  getCachedToken,
  setCachedToken,
  setStoredUser,
} from './storageAndClient';
import { flushPendingOfflineSync } from './offlineSync';
import { clearAllMemoryCache } from './memoryCache';

type AuthResponse = { token: string; user: UserProfile };

async function openAuthenticatedSession(result: AuthResponse): Promise<UserProfile> {
  if (typeof result?.token !== 'string' || !result.token ||
      !Number.isSafeInteger(result.user?.id) || result.user.id <= 0 ||
      typeof result.user.username !== 'string' || !result.user.username) {
    throw new Error('Máy chủ không trả về phiên đăng nhập hợp lệ. Hãy kiểm tra kết nối.');
  }

  clearAllMemoryCache();
  await saveSessionToken(result.token);
  await setStoredUser(result.user);
  setCachedToken(result.token, result.user.id);
  void flushPendingOfflineSync();
  return result.user;
}

export async function loginAccount(
  usernameOrEmail: string,
  password: string
): Promise<UserProfile> {
  const res = await fetchJson<AuthResponse>(
    '/api/mobile/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: usernameOrEmail, password }),
    }
  );
  return openAuthenticatedSession(res);
}

export async function registerAccount(input: {
  email: string;
  username: string;
  password: string;
  confirmPassword: string;
}): Promise<UserProfile> {
  const res = await fetchJson<AuthResponse>(
    '/api/mobile/auth/register',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }
  );
  return openAuthenticatedSession(res);
}

export async function startOfflineSession(): Promise<UserProfile> {
  const guest: UserProfile = {
    id: 0,
    username: 'hocvien_offline',
    fullName: 'Học viên Mộc Ngữ',
    email: 'offline@mocngu.edu.vn',
    currentLevel: 'HSK 1',
    isOffline: true,
  };
  clearAllMemoryCache();
  setCachedToken(null, 0);
  await saveSessionToken(null);
  await setStoredUser(guest);
  return guest;
}

export async function logoutSession(): Promise<void> {
  clearAllMemoryCache();
  setCachedToken(null, null);
  await saveSessionToken(null);
  await AsyncStorage.multiRemove([
    STORAGE_KEYS.AUTH_TOKEN,
    STORAGE_KEYS.AUTH_USER,
  ]);
}

export async function updateUserProfile(
  user: UserProfile,
  fullName: string,
  email?: string
): Promise<{ message: string; user: UserProfile }> {
  await ensureAuthHydrated();
  const trimmedName = fullName.trim();
  if (trimmedName.length < 2) {
    throw new Error('Họ và tên cần có ít nhất 2 ký tự.');
  }

  if (user.isOffline || !getCachedToken()) {
    const updated: UserProfile = {
      ...user,
      fullName: trimmedName,
      email: email?.trim() || user.email,
    };
    await setStoredUser(updated);
    return {
      message: 'Đã cập nhật tên hiển thị trên thiết bị!',
      user: updated,
    };
  }

  const res = await fetchJson<{ message: string; user: UserProfile }>(
    '/api/mobile/profile/update',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: trimmedName, email: email?.trim() }),
    }
  );
  if (res.user && currentAccountId() === user.id) {
    await setStoredUser(res.user);
  }
  return res;
}

export async function changeUserPassword(
  oldPassword: string,
  newPassword: string
): Promise<{ message: string }> {
  await ensureAuthHydrated();
  if (!getCachedToken()) {
    throw new Error(
      'Bạn cần đăng nhập tài khoản trực tuyến để đổi mật khẩu đồng bộ.'
    );
  }
  return fetchJson<{ message: string }>('/api/mobile/profile/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldPassword, newPassword }),
  });
}

export async function deleteMyAccount(user: UserProfile, password: string) {
  if (user.id !== currentAccountId() || !getCachedToken() || user.isOffline || !password.trim()) throw new Error('Nhập mật khẩu hiện tại.');
  const response = await fetchJson<{ deleted: boolean }>('/api/mobile/profile/delete', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  }, 15000);
  if (response?.deleted !== true) throw new Error('Chưa nhận được xác nhận xóa tài khoản.');
  const id = user.id;
  const prefixes = ['@mocngu/user/' + id + '/', '@mocngu/guidedLesson_v1:' + id + ':',
    'mocngu.specialty.learned.v1:' + id + ':', 'mocngu.home.progress.v1:' + id + ':'];
  const exact = ['dictRecent_v1', 'guidedSrs_v1', 'bongProgress_v1', 'translationHistory_v1']
    .map(key => '@mocngu/' + key + ':' + id);
  const owned = (await AsyncStorage.getAllKeys()).filter(k =>
    exact.includes(k) || prefixes.some(prefix => k.startsWith(prefix)));
  if (owned.length) await AsyncStorage.multiRemove(owned);
}
