import { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext, ThemeContext } from '../App';
import { apiService } from '../services/apiService';
import { Button, Card, Toast } from '../components/ui';
import { ArrowLeft, FloppyDisk, SignOut } from '@phosphor-icons/react';
import { SEASONAL_THEMES } from '../constants/seasonalThemes';

const previewClasses = {
  christmas: 'border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-100',
  'lunar-new-year': 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100',
  halloween: 'border-purple-200 bg-purple-50 text-purple-900 dark:border-purple-900 dark:bg-purple-950/40 dark:text-purple-100',
  'mid-autumn': 'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-100',
  default: 'border-slate-200 bg-stone-50 text-slate-800 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100',
};

export default function AdminAppearance() {
  const { onLogout } = useContext(AuthContext);
  const { seasonalTheme, setSeasonalTheme } = useContext(ThemeContext);
  const [selectedTheme, setSelectedTheme] = useState(seasonalTheme);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    setSelectedTheme(seasonalTheme);
  }, [seasonalTheme]);

  const saveTheme = async () => {
    setSaving(true);
    try {
      const result = await apiService.updateSeasonalTheme(selectedTheme);
      setSeasonalTheme(result.theme);
      setToast({ message: 'Đã cập nhật giao diện toàn hệ thống.', type: 'success' });
    } catch (error) {
      setToast({ message: error.message || 'Không thể lưu giao diện.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const previewTheme = SEASONAL_THEMES.find((theme) => theme.id === selectedTheme) || SEASONAL_THEMES[0];

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <Card padding="md" className="mb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Quản lý giao diện theo dịp lễ</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Giao diện được áp dụng cho toàn bộ người dùng.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/admin">
              <Button variant="secondary" size="sm">
                <ArrowLeft size={16} weight="bold" />
                Quay lại Admin
              </Button>
            </Link>
            <Button variant="primary" size="sm" onClick={onLogout}>
              <SignOut size={16} weight="bold" />
              Đăng xuất
            </Button>
          </div>
        </div>
      </Card>

      <Card padding="md" className="mb-6">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Chọn giao diện</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Lựa chọn sẽ có hiệu lực ngay sau khi lưu và được đồng bộ cho người đang truy cập trong khoảng một phút.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SEASONAL_THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => setSelectedTheme(theme.id)}
              aria-pressed={selectedTheme === theme.id}
              className={`rounded-2xl border p-4 text-left transition ${
                selectedTheme === theme.id
                  ? 'border-primary-500 bg-primary-50 ring-2 ring-primary-200 dark:border-primary-400 dark:bg-primary-900/20 dark:ring-primary-800'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-500'
              }`}
            >
              <span className="text-3xl" aria-hidden="true">{theme.symbol}</span>
              <span className="mt-3 flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100">{theme.name}</span>
                {seasonalTheme === theme.id && (
                  <span className="rounded-full bg-success-100 px-2 py-1 text-xs font-medium text-success-700 dark:bg-success-900/40 dark:text-success-300">
                    Đang áp dụng
                  </span>
                )}
              </span>
              <span className="mt-2 block text-sm text-slate-600 dark:text-slate-400">{theme.description}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card padding="md" className="mb-6">
        <h2 className="mb-3 text-lg font-semibold text-slate-900 dark:text-slate-100">Xem trước</h2>
        <div className={`rounded-2xl border p-5 ${previewClasses[selectedTheme] || previewClasses.default}`}>
          <p className="text-lg font-semibold">
            <span className="mr-2" aria-hidden="true">{previewTheme.symbol}</span>
            {previewTheme.name}
            <span className="ml-2" aria-hidden="true">{previewTheme.symbol}</span>
          </p>
          <p className="mt-2 text-sm">
            {previewTheme.message || 'Giao diện tiêu chuẩn sẽ không hiển thị lời chúc theo mùa.'}
          </p>
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            variant="primary"
            onClick={saveTheme}
            loading={saving}
            disabled={selectedTheme === seasonalTheme}
          >
            <FloppyDisk size={16} weight="bold" />
            Lưu giao diện
          </Button>
        </div>
      </Card>

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onDismiss={() => setToast(null)}
        />
      )}
    </main>
  );
}
