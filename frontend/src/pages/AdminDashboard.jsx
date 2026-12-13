import { useCallback, useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from '../App';
import { apiService } from '../services/apiService';
import { Button, Card } from '../components/ui';
import {
  ArrowClockwise,
  ArrowLeft,
  BookOpen,
  CheckCircle,
  Clock,
  CurrencyDollar,
  Question,
  SignOut,
  Users,
} from '@phosphor-icons/react';

const numberFormat = new Intl.NumberFormat('vi-VN');
const currencyFormat = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('vi-VN');
}

function MetricCard({ icon: Icon, label, value, detail, color }) {
  return (
    <Card padding="md" className="h-full">
      <div className="flex items-start gap-4">
        <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${color}`}>
          <Icon size={24} weight="fill" />
        </div>
        <div className="min-w-0">
          <p className="text-sm text-slate-600 dark:text-slate-400">{label}</p>
          <p className="mt-1 break-words text-2xl font-semibold text-slate-900 dark:text-slate-100">{value}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{detail}</p>
        </div>
      </div>
    </Card>
  );
}

function paymentStatusLabel(status) {
  if (status === 'paid') return 'Thành công';
  if (status === 'pending') return 'Đang chờ';
  if (status === 'cancelled') return 'Đã huỷ';
  return status || 'Không rõ';
}

function paymentStatusClass(status) {
  if (status === 'paid') return 'bg-success-50 text-success-700 dark:bg-success-900/30 dark:text-success-300';
  if (status === 'pending') return 'bg-warning-50 text-warning-700 dark:bg-warning-900/30 dark:text-warning-300';
  return 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300';
}

export default function AdminDashboard() {
  const { onLogout } = useContext(AuthContext);
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setDashboard(await apiService.getAdminStats());
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải thống kê Admin.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const stats = dashboard?.stats;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <Card padding="md" className="mb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Admin Dashboard</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Tổng quan tài khoản, học tập và thanh toán.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/trang-chu">
              <Button variant="secondary" size="sm">
                <ArrowLeft size={16} weight="bold" />
                Về trang chủ
              </Button>
            </Link>
            <Button variant="secondary" size="sm" onClick={loadStats} loading={loading}>
              <ArrowClockwise size={16} weight="bold" />
              Làm mới
            </Button>
            <Button variant="primary" size="sm" onClick={onLogout}>
              <SignOut size={16} weight="bold" />
              Đăng xuất
            </Button>
          </div>
        </div>
      </Card>

      {error && (
        <Card padding="md" className="mb-6 border border-danger-200 dark:border-danger-800" role="alert">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-danger-700 dark:text-danger-300">{error}</p>
            <Button variant="secondary" size="sm" onClick={loadStats}>Thử lại</Button>
          </div>
        </Card>
      )}

      {loading && !stats && (
        <Card padding="md" className="mb-6 text-center text-sm text-slate-500 dark:text-slate-400">
          Đang tải thống kê...
        </Card>
      )}

      {stats && (
        <>
          <section aria-label="Thống kê tổng quan" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              icon={Users}
              label="Tổng tài khoản"
              value={numberFormat.format(stats.totalUsers)}
              detail={`+${numberFormat.format(stats.newUsersLast30Days)} trong 30 ngày qua`}
              color="bg-primary-50 text-primary-600 dark:bg-primary-900/30 dark:text-primary-400"
            />
            <MetricCard
              icon={BookOpen}
              label="Môn học đang hiển thị"
              value={numberFormat.format(stats.visibleCourses)}
              detail={`${numberFormat.format(stats.totalCourses - stats.visibleCourses)} môn đang ẩn`}
              color="bg-success-50 text-success-600 dark:bg-success-900/30 dark:text-success-400"
            />
            <MetricCard
              icon={Question}
              label="Câu hỏi"
              value={numberFormat.format(stats.totalQuestions)}
              detail="Tổng câu hỏi trong ngân hàng"
              color="bg-sky-50 text-sky-600 dark:bg-sky-900/30 dark:text-sky-400"
            />
            <MetricCard
              icon={CheckCircle}
              label="Môn học hoàn thành"
              value={numberFormat.format(stats.completedProgress)}
              detail={`${numberFormat.format(stats.learningProgress)} tiến độ đang học`}
              color="bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400"
            />
            <MetricCard
              icon={CurrencyDollar}
              label="Doanh thu thanh toán"
              value={stats.paidRevenue === null ? '—' : currencyFormat.format(stats.paidRevenue)}
              detail={stats.paidPayments === null
                ? 'Chưa cấu hình lịch sử thanh toán'
                : `${numberFormat.format(stats.paidPayments)} giao dịch thành công`}
              color="bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400"
            />
            <MetricCard
              icon={Clock}
              label="Thanh toán đang chờ"
              value={stats.pendingPayments === null ? '—' : numberFormat.format(stats.pendingPayments)}
              detail={stats.pendingPayments === null
                ? 'Cần áp dụng migration lịch sử thanh toán'
                : 'Đơn chưa được xác nhận thanh toán'}
              color="bg-orange-50 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400"
            />
          </section>

          <section className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card padding="md">
              <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-slate-100">Tài khoản mới</h2>
              {dashboard.recentUsers.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có tài khoản nào.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                  {dashboard.recentUsers.map((user) => (
                    <li key={user.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{user.name}</p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                      </div>
                      <time className="text-xs text-slate-500 dark:text-slate-400">{formatDate(user.created_at)}</time>
                    </li>
                  ))}
                </ul>
              )}
              <Link to="/admin/users" className="mt-4 inline-block text-sm font-semibold text-primary-600 hover:text-primary-700 dark:text-primary-400">
                Quản lý tài khoản →
              </Link>
            </Card>

            <Card padding="md">
              <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-slate-100">Thanh toán gần đây</h2>
              {!dashboard.paymentsAvailable ? (
                <p className="text-sm text-warning-700 dark:text-warning-300">Bảng lịch sử thanh toán chưa được cài đặt.</p>
              ) : dashboard.recentPayments.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có giao dịch nào.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                  {dashboard.recentPayments.map((payment) => (
                    <li key={payment.order_code} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {payment.buyer_name || 'Người dùng'} · {currencyFormat.format(Number(payment.amount))}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Đơn #{payment.order_code} · {numberFormat.format(Number(payment.points))} điểm · {formatDate(payment.created_at)}
                        </p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${paymentStatusClass(payment.status)}`}>
                        {paymentStatusLabel(payment.status)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>
        </>
      )}

      <section aria-label="Quản lý nội dung Admin" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link to="/admin/users">
          <Card padding="md" hover className="h-full">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Quản lý tài khoản</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Cập nhật tài khoản, điểm và thiết bị đăng nhập.</p>
          </Card>
        </Link>
        <Link to="/admin/courses">
          <Card padding="md" hover className="h-full">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Môn học & câu hỏi</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Quản lý môn học và ngân hàng câu hỏi.</p>
          </Card>
        </Link>
        <Link to="/admin/note">
          <Card padding="md" hover className="h-full">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Quản lý lưu ý</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Chỉnh sửa thông báo hiển thị trên trang.</p>
          </Card>
        </Link>
      </section>
    </main>
  );
}
