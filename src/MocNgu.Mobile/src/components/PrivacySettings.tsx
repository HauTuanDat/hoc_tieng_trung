import React, { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { getServerUrl } from '../services/storageAndClient';
import { deleteMyAccount } from '../services/authApi';
import type { UserProfile } from '../types';

export function PrivacySettings({ user, onDeleted }: { user?: UserProfile; onDeleted?: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    if (!user || !onDeleted || busy) return;
    setBusy(true);
    try {
      await deleteMyAccount(user, password);
      await onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa tài khoản. Hãy kiểm tra kết nối.');
    } finally {
      setBusy(false);
    }
  }
  return <View style={{ marginVertical: 8 }}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={styles.row}>
      <Text style={styles.title}>Chính sách quyền riêng tư  {open ? '−' : '+'}</Text>
    </Pressable>
    {open && <View style={styles.notice}>
      <Text style={styles.body}>Bạn có thể học với tư cách khách. Tiến độ khách, sổ tay và lịch sử dịch được lưu trên thiết bị. Khi có kết nối, ứng dụng có thể tải tranh và âm thanh từ máy chủ.</Text>
      <Text style={styles.body}>Khi đăng ký, Mộc Ngữ lưu tên đăng nhập, thông tin hồ sơ, thông tin xác thực và kết quả học để đồng bộ. Tên hiển thị và điểm thi đấu có thể xuất hiện trên bảng xếp hạng.</Text>
      <Text style={styles.body}>Micro chỉ dùng khi bạn chọn thu âm. Khi dùng nhận dạng hoặc chấm trực tuyến, âm thanh được gửi đến máy chủ Mộc Ngữ để xử lý. Máy chủ dọn tệp tạm sau khi xử lý. Từ luyện nói và kết quả được ghi vào tiến độ.</Text>
      <Text style={styles.body}>Khi dùng tính năng trực tuyến, từ tra cứu, câu cần dịch hoặc nội dung trò chuyện cùng các lượt gần đây có thể được gửi đến máy chủ để trả lời. Tránh nhập thông tin riêng tư.</Text>
      <Text style={styles.body}>Bạn có thể từ chối micro trong cài đặt thiết bị, xóa lịch sử ở Dịch thuật hoặc xóa tài khoản và tiến độ trên máy chủ trong Hồ sơ → Cài đặt tài khoản. Gỡ ứng dụng không xóa tài khoản trên máy chủ.</Text>
      <Pressable accessibilityRole="link" style={styles.row} onPress={() => {
        const url = process.env.EXPO_PUBLIC_PRIVACY_URL;
        void Linking.openURL(url?.startsWith('https://') ? url : getServerUrl() + '/privacy.html')
          .catch(() => Alert.alert('Chưa mở được trang chính sách. Hãy thử lại khi có mạng.'));
      }}>
        <Text style={[styles.title, { textDecorationLine: 'underline' }]}>Đọc chính sách trên web</Text>
      </Pressable>
      <Text style={styles.title}>Nguồn dữ liệu</Text>
      <Text style={styles.body}>Danh mục HSK từ marpalo/hsk-vocabulary-dataset (CC BY 4.0). Một phần nghĩa Việt được biên tập từ CVDICT 1.0.1 của Phong Phan và CC-CEDICT (cc-cedict.org), theo CC BY-SA 4.0. Dữ liệu nét chữ từ Make Me a Hanzi.</Text>
    </View>}
    {user && !user.isOffline && onDeleted && (confirm ?
      <View style={styles.notice}>
        <Text style={styles.danger}>Xóa vĩnh viễn tài khoản {user.username}?</Text>
        <Text style={styles.body}>Hồ sơ, tiến độ học, tài liệu riêng và kết quả thi đấu trên máy chủ sẽ bị xóa trên tất cả nền tảng. Không thể hoàn tác.</Text>
        <TextInput value={password} onChangeText={setPassword} secureTextEntry editable={!busy}
          placeholder="Nhập mật khẩu hiện tại" accessibilityLabel="Mật khẩu xác nhận xóa" style={styles.input} />
        {!!error && <Text accessibilityRole="alert" style={styles.danger}>{error}</Text>}
        <Pressable accessibilityRole="button" style={styles.row} disabled={busy} onPress={() => { setPassword(''); setConfirm(false); setError(''); }}><Text style={styles.title}>Giữ tài khoản</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={busy || !password.trim()} onPress={remove}
          style={[styles.row, { opacity: password.trim() ? 1 : 0.45 }]}>
          <Text style={styles.danger}>{busy ? 'Đang xóa…' : 'Xác nhận xóa vĩnh viễn'}</Text>
        </Pressable>
      </View> :
      <Pressable accessibilityRole="button" style={styles.row} onPress={() => setConfirm(true)}><Text style={styles.danger}>Xóa tài khoản</Text></Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  row: { minHeight: 46, justifyContent: 'center', alignItems: 'center' },
  title: { fontWeight: '700', fontSize: 15, color: '#155E57' },
  body: { fontSize: 15, lineHeight: 22, color: '#253D4D' },
  danger: { fontWeight: '700', color: '#A42830', fontSize: 15 },
  notice: { backgroundColor: '#F6FAF9', borderRadius: 16, padding: 16, gap: 12 },
  input: { color: '#152739', padding: 12, borderWidth: 1, borderColor: '#ABBFBD', borderRadius: 12 },
});
