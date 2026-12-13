import { useContext } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from '../App';
import { Button, Card } from '../components/ui';
import {
  ArrowLeft,
  BookOpen,
  ChartLineUp,
  Palette,
  PushPin,
  SignOut,
  Users,
} from '@phosphor-icons/react';

const adminSections = [
  {
    to: '/admin/stats',
    title: 'Thống kê tổng quan',
    description: 'Theo dõi tài khoản, học tập và thanh toán.',
    icon: ChartLineUp,
    color: 'bg-sky-50 text-sky-600 dark:bg-sky-900/30 dark:text-sky-400',
  },
  {
    to: '/admin/users',
    title: 'Quản lý tài khoản',
    description: 'Cập nhật tài khoản, điểm và thiết bị đăng nhập.',
    icon: Users,
    color: 'bg-primary-50 text-primary-600 dark:bg-primary-900/30 dark:text-primary-400',
  },
  {
    to: '/admin/courses',
    title: 'Môn học & câu hỏi',
    description: 'Quản lý môn học và ngân hàng câu hỏi.',
    icon: BookOpen,
    color: 'bg-success-50 text-success-600 dark:bg-success-900/30 dark:text-success-400',
  },
  {
    to: '/admin/note',
    title: 'Quản lý lưu ý',
    description: 'Chỉnh sửa thông báo hiển thị trên trang.',
    icon: PushPin,
    color: 'bg-warning-50 text-warning-600 dark:bg-warning-900/30 dark:text-warning-400',
  },
  {
    to: '/admin/appearance',
    title: 'Quản lý giao diện',
    description: 'Chọn giao diện cho Noel, Tết và các dịp lễ.',
    icon: Palette,
    color: 'bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400',
  },
];

export default function AdminDashboard() {
  const { onLogout } = useContext(AuthContext);

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <Card padding="md" className="mb-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Khu vực quản trị</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Chọn chức năng quản lý.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/trang-chu">
              <Button variant="secondary" size="sm">
                <ArrowLeft size={16} weight="bold" />
                Về trang chủ
              </Button>
            </Link>
            <Button variant="primary" size="sm" onClick={onLogout}>
              <SignOut size={16} weight="bold" />
              Đăng xuất
            </Button>
          </div>
        </div>
      </Card>

      <section aria-label="Chức năng quản trị" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {adminSections.map(({ to, title, description, icon: Icon, color }) => (
          <Link key={to} to={to} className="block">
            <Card padding="md" hover className="h-full">
              <div className="flex items-start gap-4">
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${color}`}>
                  <Icon size={24} weight="fill" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{description}</p>
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </section>
    </main>
  );
}
