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
import { BrandLeafIcon } from '../components/Icons';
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
          <View style={styles.logoMark}>
            <Text style={styles.logoChar}>语</Text>
          </View>
          <Text style={styles.brandTitle}>Mộc Ngữ</Text>
          <View style={styles.scrollTagBanner}>
            <Text style={styles.brandSubtitle}>Tiếng Trung HSK 1 – 6</Text>
          </View>
        </View>

        <View style={styles.paperCard}>
          <View style={styles.segmentedTabs}>
            <TouchableOpacity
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
                placeholder="Ví dụ: Minh Đạt"
                placeholderTextColor={Colors.textMuted}
                value={fullName}
                onChangeText={setFullName}
              />
            </>
          )}

          <Text style={styles.label}>Tài khoản / Email</Text>
          <TextInput
            style={styles.input}
            placeholder="Nhập email hoặc tên đăng nhập"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
            keyboardType="email-address"
            value={username}
            onChangeText={setUsername}
          />

          <Text style={styles.label}>Mật khẩu</Text>
          <TextInput
            style={styles.input}
            placeholder={isRegister ? 'Tối thiểu 6 ký tự' : 'Nhập mật khẩu'}
            placeholderTextColor={Colors.textMuted}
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
                {isRegister ? 'Đăng ký' : 'Đăng nhập'}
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
    shadowColor: '#12382B',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  android: {
    elevation: 2,
  },
  default: {},
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.loginMintBg,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 20,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 18,
  },
  logoMark: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  logoChar: {
    fontSize: 30,
    fontWeight: '800',
    color: Colors.white,
  },
  brandTitle: {
    fontSize: 27,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 0.2,
  },
  scrollTagBanner: {
    marginTop: 6,
    backgroundColor: Colors.goldCream,
    borderWidth: 1,
    borderColor: Colors.amberBorder,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  brandSubtitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.amberInk,
    textAlign: 'center',
  },
  paperCard: {
    backgroundColor: Colors.card,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    ...cardShadow,
  },
  segmentedTabs: {
    flexDirection: 'row',
    backgroundColor: Colors.subCard,
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  tabBtn: {
    flex: 1,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 9,
  },
  tabBtnActive: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  tabTextActive: {
    color: Colors.forestDark,
    fontWeight: '800',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.subCard,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 46,
    paddingVertical: 11,
    fontSize: 15,
    color: Colors.textPrimary,
    marginBottom: 14,
  },
  errorBanner: {
    backgroundColor: Colors.dangerSoft,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    borderRadius: 11,
    padding: 11,
    marginBottom: 12,
  },
  errorText: {
    color: Colors.danger,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  primaryBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 13,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  primaryBtnText: {
    color: Colors.white,
    fontSize: 15.5,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: Colors.primarySoft,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    borderRadius: 13,
    minHeight: 45,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  secondaryBtnText: {
    color: Colors.primaryDark,
    fontSize: 13.5,
    fontWeight: '700',
  },
  configLink: {
    marginTop: 15,
    paddingVertical: 4,
    alignItems: 'center',
  },
  configLinkText: {
    fontSize: 12.5,
    color: Colors.textSecondary,
    fontWeight: '700',
  },
  serverPanel: {
    marginTop: 10,
    padding: 12,
    backgroundColor: Colors.subCard,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  serverHint: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  testBtn: {
    backgroundColor: Colors.forestDark,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: 10,
    alignItems: 'center',
  },
  testBtnText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 13,
  },
  serverStatus: {
    marginTop: 8,
    fontSize: 12.5,
    color: Colors.textPrimary,
    fontWeight: '600',
  },
});
