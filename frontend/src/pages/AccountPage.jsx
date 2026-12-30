import { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle, DeviceMobile, SignOut, UserCircle, WarningCircle } from '@phosphor-icons/react';
import { AuthContext } from '../App';
import { apiService } from '../services/apiService';
import { Button, Card, Input } from '../components/ui';

function formatDate(value) {
  return value ? new Date(value).toLocaleString('vi-VN') : 'Chưa có';
}

function paymentStatusLabel(status) {
  if (status === 'paid') return 'Thành công';
  if (status === 'cancelled') return 'Đã hủy';
  return 'Đang chờ';
}

function progressStatusLabel(status) {
  if (status === 'completed') return 'Hoàn thành';
  if (status === 'locked') return 'Chưa mở khóa';
  return 'Đang học';
}

export default function AccountPage() {
  const { onLogout, updateUser } = useContext(AuthContext);
  const [profile, setProfile] = useState(null);
  const [devices, setDevices] = useState([]);
  const [devicesAvailable, setDevicesAvailable] = useState(true);
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [name, setName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      apiService.getAccountProfile(),
      apiService.getAccountDevices(),
      apiService.getAccountHistory(),
    ]).then(([profileResult, devicesResult, historyResult]) => {
      if (!active) return;
      setProfile(profileResult.user);
      setName(profileResult.user.name);
      setNewEmail(profileResult.user.email);
      setDevices(devicesResult.devices || []);
      setDevicesAvailable(devicesResult.available);
      setHistory(historyResult);
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Không thể tải thông tin tài khoản.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const showNotice = (message, type = 'success') => {
    setNotice({ message, type });
    setError('');
  };

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    setBusy('profile');
    setError('');
    try {
      const result = await apiService.updateAccountProfile({ name });
      setProfile(result.user);
      setName(result.user.name);
      updateUser(result.user);
      showNotice('Đã cập nhật hồ sơ.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  };

  const handleRequestEmailChange = async (event) => {
    event.preventDefault();
    setBusy('email');
    setError('');
    setNotice(null);
    try {
      const result = await apiService.requestEmailChange({ email: newEmail });
      setPendingEmail(result.email);
      setEmailOtp('');
      showNotice(result.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  };

  const handleVerifyEmailChange = async (event) => {
    event.preventDefault();
    setBusy('verify-email');
    setError('');
    try {
      const result = await apiService.verifyEmailChange({ otp: emailOtp });
      setProfile(result.user);
      setNewEmail(result.user.email);
      setPendingEmail('');
      setEmailOtp('');
      updateUser(result.user);
      showNotice(result.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setBusy('password');
    setError('');
    try {
      const result = await apiService.changeAccountPassword({
        currentPassword,
        newPassword,
      });
      setProfile((previous) => ({ ...previous, hasPassword: true }));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showNotice(result.message);
      const devicesResult = await apiService.getAccountDevices();
      setDevices(devicesResult.devices || []);
      setDevicesAvailable(devicesResult.available);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  };

  const handleRevokeDevice = async (device) => {
    if (!window.confirm(`Đăng xuất thiết bị "${device.name}"?`)) return;
    setBusy(`device-${device.id}`);
    setError('');
    try {
      await apiService.revokeAccountDevice(device.id);
      const result = await apiService.getAccountDevices();
      setDevices(result.devices || []);
      showNotice(`Đã đăng xuất thiết bị "${device.name}".`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  };

  if (loading) {
    return <main className="mx-auto max-w-5xl px-4 py-10 text-center text-sm text-slate-500">Đang tải tài khoản...</main>;
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10">
        <Card>
          <p className="text-danger-600 dark:text-danger-400" role="alert">{error || 'Không thể tải tài khoản.'}</p>
          <Link to="/trang-chu" className="mt-4 inline-block text-sm font-semibold text-primary-600">Quay về trang chủ</Link>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <Card padding="md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <UserCircle size={32} weight="duotone" className="text-primary-600" />
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Tài khoản của tôi</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">{profile.email}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Link to="/trang-chu"><Button variant="secondary" size="sm"><ArrowLeft size={16} /> Trang chủ</Button></Link>
            <Button variant="primary" size="sm" onClick={onLogout}><SignOut size={16} /> Đăng xuất</Button>
          </div>
        </div>
      </Card>

      {(error || notice) && (
        <div
          role={error ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-2xl px-4 py-3 text-sm ${
            error
              ? 'bg-danger-50 text-danger-700 dark:bg-danger-900/30 dark:text-danger-300'
              : 'bg-success-50 text-success-700 dark:bg-success-900/30 dark:text-success-300'
          }`}
        >
          {error ? <WarningCircle size={18} weight="fill" /> : <CheckCircle size={18} weight="fill" />}
          {error || notice?.message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Hồ sơ cá nhân</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Tạo tài khoản: {formatDate(profile.createdAt)} · Đăng nhập gần nhất: {formatDate(profile.lastLogin)}
          </p>
          <form className="mt-5 space-y-4" onSubmit={handleSaveProfile}>
            <Input label="Họ và tên" value={name} onChange={(event) => setName(event.target.value)} maxLength={150} required />
            <div className="text-sm text-slate-600 dark:text-slate-300">
              Vai trò: {profile.role} · Điểm hiện có: {history?.points ?? profile.points}
            </div>
            <Button type="submit" loading={busy === 'profile'}>Lưu hồ sơ</Button>
          </form>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Email đăng nhập</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Email hiện tại: {profile.email}
            {profile.emailVerified ? ' · Đã xác thực' : ' · Chưa xác thực'}
          </p>
          <form className="mt-5 space-y-4" onSubmit={handleRequestEmailChange}>
            <Input
              label="Email mới"
              type="email"
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
              maxLength={255}
              required
            />
            <Button type="submit" variant="secondary" loading={busy === 'email'}>Gửi mã xác nhận</Button>
          </form>
          {pendingEmail && (
            <form className="mt-5 space-y-4 border-t border-slate-200 pt-5 dark:border-slate-700" onSubmit={handleVerifyEmailChange}>
              <p className="text-sm text-slate-600 dark:text-slate-300">Nhập mã 6 số đã gửi đến {pendingEmail}.</p>
              <Input
                label="Mã xác nhận"
                value={emailOtp}
                onChange={(event) => setEmailOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
              />
              <Button type="submit" loading={busy === 'verify-email'}>Xác nhận email mới</Button>
            </form>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {profile.hasPassword ? 'Đổi mật khẩu' : 'Tạo mật khẩu'}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {profile.hasPassword
              ? 'Nhập mật khẩu hiện tại để xác nhận thay đổi.'
              : 'Tài khoản Google chưa có mật khẩu. Bạn có thể tạo mật khẩu để đăng nhập bằng email.'}
          </p>
          <form className="mt-5 space-y-4" onSubmit={handleChangePassword}>
            {profile.hasPassword && (
              <Input label="Mật khẩu hiện tại" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
            )}
            <Input label="Mật khẩu mới" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={6} maxLength={128} required />
            <Input label="Xác nhận mật khẩu mới" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={6} maxLength={128} required />
            <Button type="submit" loading={busy === 'password'}>Cập nhật mật khẩu</Button>
          </form>
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
            <DeviceMobile size={20} /> Thiết bị đăng nhập
          </h2>
          {devicesAvailable ? (
            devices.length ? (
              <ul className="mt-4 space-y-3">
                {devices.map((device) => (
                  <li key={device.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-700/50">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {device.name} {device.current && <span className="text-xs text-success-600 dark:text-success-400">· Thiết bị hiện tại</span>}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {device.type === 'mobile' ? 'Điện thoại' : 'Máy tính'} · Đăng ký {formatDate(device.createdAt)}
                      </p>
                    </div>
                    {!device.current && (
                      <Button
                        variant="danger"
                        size="sm"
                        loading={busy === `device-${device.id}`}
                        onClick={() => handleRevokeDevice(device)}
                      >
                        Đăng xuất
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Chưa ghi nhận thiết bị đăng nhập.</p>
            )
          ) : (
            <p className="mt-4 text-sm text-warning-700 dark:text-warning-300">
              Cần chạy migration <code>backend/db/migration-user-devices.sql</code> để bật quản lý thiết bị.
            </p>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Lịch sử tài khoản</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Giao dịch nạp điểm và các môn học đã mở khóa/đang học.</p>
        <section className="mt-6">
          <h3 className="font-semibold text-slate-800 dark:text-slate-200">Giao dịch nạp điểm</h3>
          {!history?.paymentsAvailable ? (
            <p className="mt-3 text-sm text-warning-700 dark:text-warning-300">
              Lịch sử thanh toán chưa được cấu hình. Cần chạy <code>backend/db/migration-payment-history.sql</code>.
            </p>
          ) : history.payments.length ? (
            <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-700">
              {history.payments.map((payment) => (
                <li key={payment.order_code} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-slate-100">Nạp {payment.points} điểm · {Number(payment.amount).toLocaleString('vi-VN')} ₫</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Mã đơn {payment.order_code} · {formatDate(payment.created_at)}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    payment.status === 'paid'
                      ? 'bg-success-50 text-success-700 dark:bg-success-900/30 dark:text-success-300'
                      : payment.status === 'cancelled'
                        ? 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                        : 'bg-warning-50 text-warning-700 dark:bg-warning-900/30 dark:text-warning-300'
                  }`}>
                    {paymentStatusLabel(payment.status)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Chưa có giao dịch nạp điểm.</p>
          )}
        </section>

        <section className="mt-7">
          <h3 className="font-semibold text-slate-800 dark:text-slate-200">Tiến độ và môn học</h3>
          {history?.progress.length ? (
            <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-700">
              {history.progress.map((item) => (
                <li key={item.courseId} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-slate-100">{item.courseTitle}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Cập nhật {formatDate(item.updatedAt)}</p>
                  </div>
                  <div className="text-right text-sm text-slate-600 dark:text-slate-300">
                    <p>{item.status !== 'locked' ? 'Đã mở khóa' : progressStatusLabel(item.status)}</p>
                    <p>{progressStatusLabel(item.status)} · Điểm {item.score}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Chưa có tiến độ học tập.</p>
          )}
        </section>
      </Card>
    </main>
  );
}
