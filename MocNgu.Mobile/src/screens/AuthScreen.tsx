import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Colors } from '../theme';
import { UserProfile } from '../types';
import {
  BambooCardWatermark,
  MocNguBookSproutIcon,
} from '../components/Icons';
import {
  loginAccount,
  registerAccount,
  startOfflineSession,
} from '../services/api';

interface Props {
  onAuthenticated: (user: UserProfile) => void;
}

export function AuthScreen({ onAuthenticated }: Props) {
  const [isRegister, setIsRegister] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async () => {
    setErrorMsg('');
    if (!username.trim() || !password) {
      setErrorMsg('Vui lòng nhập Email / Tên đăng nhập và mật khẩu.');
      return;
    }
    if (isRegister && !fullName.trim()) {
      setErrorMsg('Vui lòng nhập họ và tên người học.');
      return;
    }
    setLoading(true);
    try {
      const user = isRegister
        ? await registerAccount(username.trim(), password, fullName.trim())
        : await loginAccount(username.trim(), password);
      onAuthenticated(user);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          'Chưa kết nối được dịch vụ đồng bộ. Hãy kiểm tra mạng Wi-Fi hoặc chọn Học ngoại tuyến.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOfflineGuest = async () => {
    const guest = await startOfflineSession();
    onAuthenticated(guest);
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brandHeader}>
          <View style={styles.logoMedallion}>
            <MocNguBookSproutIcon size={40} />
          </View>
          <Text style={styles.brandTitle}>Mộc Ngữ</Text>
          <View style={styles.botanicalTagPill}>
            <Text style={styles.brandSubtitle}>
              Học Tiếng Trung HSK 1 – 6
            </Text>
          </View>
        </View>

        <View style={styles.botanicalCard}>
          <View pointerEvents="none" style={styles.watermarkLeft}>
            <BambooCardWatermark side="left" />
          </View>
          <View pointerEvents="none" style={styles.watermarkRight}>
            <BambooCardWatermark side="right" />
          </View>

          <View style={styles.segmentedTabs}>
            <TouchableOpacity
              activeOpacity={0.85}
              style={[styles.tabBtn, !isRegister && styles.tabBtnActive]}
              onPress={() => {
                setIsRegister(false);
                setErrorMsg('');
              }}
            >
              <Text
                style={[styles.tabText, !isRegister && styles.tabTextActive]}
              >
                Đăng nhập
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              style={[styles.tabBtn, isRegister && styles.tabBtnActive]}
              onPress={() => {
                setIsRegister(true);
                setErrorMsg('');
              }}
            >
              <Text
                style={[styles.tabText, isRegister && styles.tabTextActive]}
              >
                Đăng ký
              </Text>
            </TouchableOpacity>
          </View>

          {isRegister && (
            <>
              <Text style={styles.label}>Họ và tên</Text>
              <TextInput
                style={styles.input}
                placeholder="Ví dụ: Hầu Tuấn Đạt"
                placeholderTextColor="#7A9787"
                value={fullName}
                onChangeText={setFullName}
              />
            </>
          )}

          <Text style={styles.label}>Tài khoản / Email</Text>
          <TextInput
            style={styles.input}
            placeholder="Nhập email hoặc tên đăng nhập"
            placeholderTextColor="#7A9787"
            autoCapitalize="none"
            keyboardType="email-address"
            value={username}
            onChangeText={setUsername}
          />

          <Text style={styles.label}>Mật khẩu</Text>
          <TextInput
            style={styles.input}
            placeholder={isRegister ? 'Tối thiểu 6 ký tự' : 'Nhập mật khẩu'}
            placeholderTextColor="#7A9787"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            activeOpacity={0.86}
            style={styles.primaryBtn}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={Colors.white} />
            ) : (
              <Text style={styles.primaryBtnText}>
                {isRegister ? 'Tạo tài khoản →' : 'Đăng nhập →'}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.82}
            style={styles.secondaryBtn}
            onPress={handleOfflineGuest}
          >
            <Text style={styles.secondaryBtnText}>Học ngoại tuyến</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#0A4733',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  android: {
    elevation: 3,
  },
  default: {},
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#EAF5ED',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 22,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 18,
  },
  logoMedallion: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBE3D2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    ...cardShadow,
  },
  brandTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0D4F38',
    letterSpacing: 0.2,
  },
  botanicalTagPill: {
    marginTop: 6,
    backgroundColor: '#DDF0E3',
    borderWidth: 1,
    borderColor: '#BBDAC5',
    borderRadius: 999,
    paddingHorizontal: 15,
    paddingVertical: 5,
  },
  brandSubtitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0A694D',
    textAlign: 'center',
  },
  botanicalCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    padding: 20,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    ...cardShadow,
  },
  watermarkLeft: {
    position: 'absolute',
    left: -6,
    bottom: 8,
    opacity: 0.55,
  },
  watermarkRight: {
    position: 'absolute',
    right: -8,
    top: 26,
    opacity: 0.55,
  },
  segmentedTabs: {
    flexDirection: 'row',
    backgroundColor: '#EEF7F1',
    borderRadius: 999,
    padding: 4,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#D4E8DA',
  },
  tabBtn: {
    flex: 1,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 999,
  },
  tabBtnActive: {
    backgroundColor: '#0A694D',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4B6B5A',
  },
  tabTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  label: {
    fontSize: 13,
    fontWeight: '800',
    color: '#173A2B',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1.2,
    borderColor: '#CFE4D5',
    backgroundColor: '#F5FBF7',
    borderRadius: 15,
    paddingHorizontal: 14,
    minHeight: 47,
    paddingVertical: 11,
    fontSize: 15,
    color: '#133225',
    marginBottom: 14,
  },
  errorBanner: {
    backgroundColor: Colors.dangerSoft,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    borderRadius: 13,
    padding: 11,
    marginBottom: 12,
  },
  errorText: {
    color: Colors.danger,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  primaryBtn: {
    backgroundColor: '#0A694D',
    borderRadius: 24,
    minHeight: 49,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
    ...cardShadow,
  },
  primaryBtnText: {
    color: Colors.white,
    fontSize: 15.5,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: '#EFF8F2',
    borderWidth: 1,
    borderColor: '#C5DFCE',
    borderRadius: 24,
    minHeight: 45,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  secondaryBtnText: {
    color: '#0D5C43',
    fontSize: 13.5,
    fontWeight: '800',
  },
});
