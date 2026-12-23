import { PrivacySettings } from '../components/PrivacySettings';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { HitSlop, Zen, ZenRadius, ZenSpace, ZenType } from '../theme';
import { UserProfile } from '../types';
import {
  ArrowRightIcon,
  CloseIcon,
  EyeIcon,
  MocNguBookSproutIcon,
} from '../components/Icons';
import { useSuccessToast } from '../components/feedback/AppStateViews';
import {
  checkServerHealth,
  getServerUrl,
  loginAccount,
  registerAccount,
  setServerUrl,
  startOfflineSession,
} from '../services/api';

interface Props {
  onAuthenticated: (user: UserProfile) => void;
}

function validateRegistration(email: string, username: string, password: string, confirmation: string) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Nhập địa chỉ email hợp lệ.';
  if (!/^[a-zA-Z0-9_.-]{3,100}$/.test(username)) return 'Tên tài khoản từ 3 ký tự. Dùng chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.';
  if (password.trim().length === 0 || password.length < 6) return 'Mật khẩu cần tối thiểu 6 ký tự.';
  if (password !== confirmation) return 'Mật khẩu nhập lại không khớp.';
  return '';
}

export function AuthScreen({ onAuthenticated }: Props) {
  const [isRegister, setIsRegister] = useState(false);
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Optional tucked-away Server URL modal (never shown on front surface)
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [serverBusy, setServerBusy] = useState(false);
  const [checkingConnection, setCheckingConnection] = useState(false);
  const [serverError, setServerError] = useState('');
  const [serverUrlInput, setServerUrlInput] = useState('');

  const requestInFlight = useRef(false);
  const usernameRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const confirmationRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const { showToast, toastElement } = useSuccessToast();

  const handleStartImmediately = async () => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setGuestLoading(true);
    try {
      const guest = await startOfflineSession();
      onAuthenticated(guest);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Chưa mở được chế độ học ngoại tuyến.');
    } finally {
      requestInFlight.current = false;
      setGuestLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (requestInFlight.current) return;
    const trimmedUser = (isRegister ? username : loginIdentifier).trim();
    const trimmedEmail = email.trim();
    const error = isRegister
      ? validateRegistration(trimmedEmail, trimmedUser, password, confirmPassword)
      : !trimmedUser || !password ? 'Nhập email hoặc tên tài khoản và mật khẩu.' : '';
    setErrorMsg(error);
    if (error) return;

    requestInFlight.current = true;
    setLoading(true);
    try {
      const user = isRegister
        ? await registerAccount({ email: trimmedEmail, username: trimmedUser, password, confirmPassword })
        : await loginAccount(trimmedUser, password);
      onAuthenticated(user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Chưa kết nối được máy chủ đồng bộ.');
    } finally {
      requestInFlight.current = false;
      setLoading(false);
    }
  };

  const openServerModal = () => {
    setServerError('');
    setServerUrlInput(getServerUrl());
    setServerModalOpen(true);
  };

  const handleCheckConnection = async () => {
    if (requestInFlight.current || checkingConnection) return;
    setCheckingConnection(true);
    try {
      const result = await checkServerHealth();
      if (result.ok) {
        setErrorMsg('');
        showToast(result.message);
      } else {
        setErrorMsg(result.message);
      }
    } finally {
      setCheckingConnection(false);
    }
  };

  const handleSaveServerUrl = async () => {
    if (serverBusy) return;
    setServerBusy(true);
    setServerError('');
    try {
      const saved = await setServerUrl(serverUrlInput);
      setServerUrlInput(saved);
      setServerModalOpen(false);
      setErrorMsg('');
      showToast('Đã cập nhật địa chỉ máy chủ đồng bộ');
    } catch (e) {
      setServerError(e instanceof Error ? e.message : 'Chưa lưu được cấu hình.');
    } finally { setServerBusy(false); }
  };

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Zero-Friction Hero: Logo + Brand + 1-Tap Start Learning CTA */}
          <View style={styles.heroBlock}>
            <TouchableOpacity
              activeOpacity={0.9}
              delayLongPress={550}
              onLongPress={__DEV__ ? openServerModal : undefined}
              style={styles.logoMedallion}
              accessibilityLabel="Logo Mộc Ngữ"
            >
              <MocNguBookSproutIcon size={36} />
            </TouchableOpacity>

            <Text style={styles.brandTitle}>Mộc Ngữ</Text>
            <Text style={styles.brandSubtitle}>
              Tiếng Trung HSK 1 – 6 chuẩn chiết tự Việt
            </Text>

            <TouchableOpacity
              activeOpacity={0.88}
              style={styles.startCtaBtn}
              onPress={handleStartImmediately}
              disabled={guestLoading || loading}
              accessibilityRole="button"
              accessibilityLabel="Bắt đầu học ngay không cần đăng ký"
            >
              {guestLoading ? (
                <ActivityIndicator color={Zen.onPrimary} />
              ) : (
                <>
                  <Text style={styles.startCtaText}>Bắt đầu học ngay</Text>
                  <ArrowRightIcon size={19} color={Zen.onPrimary} />
                </>
              )}
            </TouchableOpacity>

            <Text style={styles.startHintText}>
              Vào học luôn · Không cần khai báo thông tin
            </Text>
          </View>

          <View style={styles.syncCard}>
            <Text style={styles.syncCardTitle}>
              {isRegister ? 'Tạo tài khoản' : 'Đăng nhập'}
            </Text>

            {isRegister && (
              <>
                <Text style={styles.fieldLabel}>Email</Text>
                <TextInput
                  style={styles.input}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  keyboardType="email-address"
                  maxLength={200}
                  returnKeyType="next"
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);
                    setErrorMsg('');
                  }}
                  onSubmitEditing={() => usernameRef.current?.focus()}
                  accessibilityLabel="Email"
                />
              </>
            )}
            <Text style={styles.fieldLabel}>{isRegister ? 'Tên tài khoản' : 'Email hoặc tên tài khoản'}</Text>
            <TextInput
              ref={usernameRef}
              style={styles.input}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              keyboardType={isRegister ? 'default' : 'email-address'}
              maxLength={isRegister ? 100 : 200}
              returnKeyType="next"
              value={isRegister ? username : loginIdentifier}
              onChangeText={(text) => {
                if (isRegister) setUsername(text);
                else setLoginIdentifier(text);
                if (errorMsg) setErrorMsg('');
              }}
              onSubmitEditing={() => passwordRef.current?.focus()}
              accessibilityLabel={isRegister ? 'Tên tài khoản' : 'Email hoặc tên tài khoản'}
            />
            {isRegister && (
              <Text style={styles.fieldHint}>Từ 3 ký tự. Dùng chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.</Text>
            )}

            <Text style={styles.fieldLabel}>{isRegister ? 'Mật khẩu (6–128 ký tự)' : 'Mật khẩu'}</Text>
            <View style={styles.passwordWrap}>
              <TextInput
                ref={passwordRef}
                style={styles.passwordInput}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                maxLength={isRegister ? 128 : undefined}
                returnKeyType={isRegister ? 'next' : 'done'}
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (errorMsg) setErrorMsg('');
                }}
                onSubmitEditing={isRegister ? () => confirmationRef.current?.focus() : handleSubmit}
                accessibilityLabel="Mật khẩu"
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                hitSlop={HitSlop.md}
                activeOpacity={0.7}
                onPress={() => setShowPassword((prev) => !prev)}
                accessibilityRole="button"
                accessibilityLabel={
                  showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'
                }
              >
                <EyeIcon size={18} color={Zen.inkSubtle} off={showPassword} />
              </TouchableOpacity>
            </View>

            {isRegister && (
              <>
                <Text style={styles.fieldLabel}>Nhập lại mật khẩu</Text>
                <TextInput
                  ref={confirmationRef}
                  style={styles.input}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  maxLength={128}
                  returnKeyType="done"
                  value={confirmPassword}
                  onChangeText={(text) => {
                    setConfirmPassword(text);
                    setErrorMsg('');
                  }}
                  onSubmitEditing={handleSubmit}
                  accessibilityLabel="Nhập lại mật khẩu"
                />
              </>
            )}

            {errorMsg ? (
              <View style={styles.errorBox} accessibilityRole="alert">
                <Text style={styles.errorText}>{errorMsg}</Text>
                <TouchableOpacity
                  disabled={checkingConnection || loading || guestLoading}
                  onPress={handleCheckConnection}
                  accessibilityRole="button"
                >
                  <Text style={styles.serverConfigLinkText}>
                    {checkingConnection ? 'Đang kiểm tra kết nối…' : 'Kiểm tra kết nối máy chủ'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity disabled={loading || guestLoading} onPress={handleStartImmediately} accessibilityRole="button">
                  <Text style={styles.serverConfigLinkText}>Học ngoại tuyến · Lưu bài trên máy</Text>
                </TouchableOpacity>
                {__DEV__ && <TouchableOpacity
                  onPress={openServerModal}
                  hitSlop={HitSlop.sm}
                  style={styles.serverConfigLinkBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.serverConfigLinkText}>
                    Cấu hình máy chủ nâng cao
                  </Text>
                </TouchableOpacity>}
              </View>
            ) : null}

            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.syncSubmitBtn}
              onPress={handleSubmit}
              disabled={loading || guestLoading}
              accessibilityRole="button"
              accessibilityLabel={isRegister ? 'Đăng ký' : 'Đăng nhập'}
            >
              {loading ? (
                <ActivityIndicator color={Zen.onPrimarySoft} />
              ) : (
                <Text style={styles.syncSubmitText}>
                  {isRegister ? 'Đăng ký' : 'Đăng nhập'}
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.75}
              hitSlop={HitSlop.sm}
              style={styles.modeSwitchBtn}
              disabled={loading || guestLoading}
              onPress={() => {
                setIsRegister((prev) => !prev);
                setPassword('');
                setConfirmPassword('');
                setShowPassword(false);
                setErrorMsg('');
              }}
              accessibilityRole="button"
            >
              <Text style={styles.modeSwitchText}>
                {isRegister ? 'Đã có tài khoản · Đăng nhập' : 'Tạo tài khoản mới'}
              </Text>
            </TouchableOpacity>
            <PrivacySettings />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Hidden Advanced Server URL Modal (only opened on demand) */}
      <Modal
        visible={serverModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setServerModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setServerModalOpen(false)}
          />
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Máy chủ đồng bộ</Text>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                hitSlop={HitSlop.md}
                onPress={() => setServerModalOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
              >
                <CloseIcon size={18} color={Zen.inkMuted} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalHint}>
              Địa chỉ API đồng bộ tài khoản (để trống sẽ tự khôi phục mặc định):
            </Text>
            <TextInput
              style={styles.input}
              value={serverUrlInput}
              onChangeText={setServerUrlInput}
              placeholder="https://..."
              placeholderTextColor={Zen.inkSubtle}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            {serverError ? <Text style={styles.errorText}>{serverError}</Text> : null}
            <TouchableOpacity
              disabled={serverBusy}
              activeOpacity={0.86}
              style={styles.modalSaveBtn}
              onPress={handleSaveServerUrl}
              accessibilityRole="button"
            >
              <Text style={styles.modalSaveText}>{serverBusy ? 'Đang kiểm tra…' : 'Kiểm tra và lưu'}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {toastElement}
    </View>
  );
}

const softCardShadow = Platform.select({
  ios: {
    shadowColor: '#0A3E2C',
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  android: {
    elevation: 2,
  },
  default: {},
});

const ctaShadow = Platform.select({
  ios: {
    shadowColor: '#084C37',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  android: {
    elevation: 3,
  },
  default: {},
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Zen.canvas,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: ZenSpace.xl,
    paddingVertical: ZenSpace.xl,
    gap: ZenSpace.xxl,
  },
  heroBlock: {
    alignItems: 'center',
  },
  logoMedallion: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: Zen.surface,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: ZenSpace.md,
    ...softCardShadow,
  },
  brandTitle: {
    ...ZenType.display,
    fontWeight: '900',
    color: Zen.ink,
    letterSpacing: -0.2,
  },
  brandSubtitle: {
    marginTop: ZenSpace.xs,
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '600',
    color: Zen.inkMuted,
    textAlign: 'center',
  },
  startCtaBtn: {
    marginTop: ZenSpace.xl,
    width: '100%',
    minHeight: 54,
    borderRadius: ZenRadius.pill,
    backgroundColor: Zen.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: ZenSpace.sm,
    paddingHorizontal: ZenSpace.xl,
    ...ctaShadow,
  },
  startCtaText: {
    color: Zen.onPrimary,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '800',
  },
  startHintText: {
    marginTop: ZenSpace.sm,
    ...ZenType.caption,
    color: Zen.inkSubtle,
    textAlign: 'center',
  },
  syncCard: {
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.xl,
    borderWidth: 1,
    borderColor: Zen.border,
    padding: ZenSpace.xl,
    gap: ZenSpace.md,
    ...softCardShadow,
  },
  syncCardTitle: {
    ...ZenType.label,
    color: Zen.inkMuted,
    textAlign: 'center',
    marginBottom: ZenSpace.xxs,
  },
  fieldLabel: {
    color: Zen.ink,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 5,
  },
  fieldHint: {
    color: Zen.inkSubtle,
    fontSize: 12,
    marginTop: -5,
    marginBottom: 9,
  },
  input: {
    minHeight: 48,
    borderRadius: ZenRadius.md,
    borderWidth: 1,
    borderColor: Zen.border,
    backgroundColor: Zen.surfaceSubtle,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: Zen.ink,
  },
  passwordWrap: {
    minHeight: 48,
    borderRadius: ZenRadius.md,
    borderWidth: 1,
    borderColor: Zen.border,
    backgroundColor: Zen.surfaceSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 6,
  },
  passwordInput: {
    flex: 1,
    minHeight: 46,
    paddingVertical: 10,
    fontSize: 15,
    color: Zen.ink,
  },
  eyeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    backgroundColor: Zen.dangerSoft,
    borderWidth: 1,
    borderColor: Zen.dangerBorder,
    borderRadius: ZenRadius.sm,
    paddingHorizontal: ZenSpace.md,
    paddingVertical: 10,
    gap: ZenSpace.xs,
  },
  errorText: {
    color: Zen.danger,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  serverConfigLinkBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
  serverConfigLinkText: {
    color: Zen.inkMuted,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  syncSubmitBtn: {
    minHeight: 48,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.primarySoft,
    borderWidth: 1,
    borderColor: Zen.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: ZenSpace.xxs,
  },
  syncSubmitText: {
    color: Zen.onPrimarySoft,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '800',
  },
  modeSwitchBtn: {
    minHeight: 34,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: ZenSpace.sm,
  },
  modeSwitchText: {
    ...ZenType.label,
    color: Zen.primary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: Zen.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: ZenSpace.xl,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.xl,
    padding: ZenSpace.xl,
    gap: ZenSpace.md,
    borderWidth: 1,
    borderColor: Zen.border,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    ...ZenType.title,
    color: Zen.ink,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Zen.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHint: {
    fontSize: 13,
    lineHeight: 19,
    color: Zen.inkMuted,
    fontWeight: '500',
  },
  modalSaveBtn: {
    minHeight: 48,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveText: {
    color: Zen.onPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
});
