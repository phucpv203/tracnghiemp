import { Router } from 'express';
import {
  listUsers,
  searchUsers,
  updateUser,
  deleteUser,
  getUserDevices,
  deleteUserDevice,
  listCourses,
  searchCourses,
  getAdminStats,
  createCourse,
  updateCourse,
  deleteCourse,
  addQuestion,
  updateQuestion,
  deleteQuestion,
  updateUserProgress,
  importQuestions,
  deleteAllQuestionsByCourse,
} from '../services/adminService.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

function sendAdminError(res, error) {
  const status = error.statusCode || (
    error.code === '23505' ? 409 :
      error.code === '23503' ? 409 : 500
  );
  const message = error.code === '23505'
    ? 'Dữ liệu đã tồn tại, vui lòng kiểm tra slug hoặc giá trị trùng.'
    : error.message;
  if (status >= 500) console.error('[admin] Request failed:', error);
  return res.status(status).json({ message });
}

// Tất cả API admin đều cần đăng nhập + role admin
router.use(requireAuth, requireAdmin);

// Users
router.get('/stats', async (req, res) => {
  try {
    res.json(await getAdminStats());
  } catch (error) {
    sendAdminError(res, error);
  }
});

router.get('/users', async (req, res) => {
  try {
    const { search } = req.query;
    let users;
    if (search && search.trim()) {
      users = await searchUsers(search.trim());
    } else {
      users = await listUsers();
    }
    res.json({ users });
  } catch (error) {
    sendAdminError(res, error);
  }
});

router.put('/users/:id', async (req, res) => {
  try {
    const user = await updateUser(req.params.id, req.body, req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user });
  } catch (error) {
    sendAdminError(res, error);
  }
});

router.delete('/users/:id', async (req, res) => {
  try {
    const result = await deleteUser(req.params.id, req.user.id);
    if (!result) return res.status(404).json({ message: 'User not found' });
    res.json({ message: 'Đã xoá người dùng thành công.' });
  } catch (error) {
    sendAdminError(res, error);
  }
});

router.get('/users/:id/devices', async (req, res) => {
  try {
    const devices = await getUserDevices(req.params.id);
    res.json({ devices });
  } catch (error) {
    sendAdminError(res, error);
  }
});

router.delete('/users/:id/devices/:deviceId', async (req, res) => {
  try {
    const userId = Number(req.params.id);
    const deviceId = Number(req.params.deviceId);
    if (!Number.isInteger(userId) || userId <= 0 ||
        !Number.isInteger(deviceId) || deviceId <= 0) {
      return res.status(400).json({ message: 'Tham số người dùng hoặc thiết bị không hợp lệ.' });
    }

    const result = await deleteUserDevice(req.params.id, req.params.deviceId);
    if (!result) return res.status(404).json({ message: 'Device not found' });
    res.json({ message: 'Đã xoá thiết bị thành công.' });
  } catch (error) {
    sendAdminError(res, error);
  }
});

router.put('/users/:id/progress/:courseId', async (req, res) => {
  try {
    const updated = await updateUserProgress(req.params.id, req.params.courseId, req.body);
    if (!updated) return res.status(404).json({ message: 'Progress record not found' });
    res.json({ progress: updated });
  } catch (error) {
    sendAdminError(res, error);
  }
});

// Courses
router.get('/courses', async (req, res) => {
  try {
    const { search } = req.query;
    let courses;
    if (search && search.trim()) {
      courses = await searchCourses(search.trim());
    } else {
      courses = await listCourses();
    }
    res.json({ courses });
  } catch (error) {
    sendAdminError(res, error);
  }
});

router.post('/courses', async (req, res) => {
  try {
    const course = await createCourse(req.body);
    res.status(201).json({ course });
  } catch (error) {
    sendAdminError(res, error);
  }
});

router.put('/courses/:id', async (req, res) => {
  try {
    const course = await updateCourse(req.params.id, req.body);
    if (!course) return res.status(404).json({ message: 'Course not found' });
    res.json({ course });
  } catch (error) {
    sendAdminError(res, error);
  }
});

router.delete('/courses/:id', async (req, res) => {
  try {
    const result = await deleteCourse(req.params.id);
    if (!result) return res.status(404).json({ message: 'Course not found' });
    res.json({ message: 'Đã xoá môn học thành công.' });
  } catch (error) {
    sendAdminError(res, error);
  }
});

// Questions
router.post('/questions', async (req, res) => {
  try {
    const q = await addQuestion(req.body);
    res.status(201).json({ question: q });
  } catch (error) {
    sendAdminError(res, error);
  }
});

router.post('/questions/import', async (req, res) => {
  try {
    const { courseId, questions } = req.body;
    const imported = await importQuestions(courseId, questions);
    res.status(201).json({ imported });
  } catch (error) {
    sendAdminError(res, error);
  }
});

router.delete('/questions/:id', async (req, res) => {
  try {
    const result = await deleteQuestion(req.params.id);
    if (!result) return res.status(404).json({ message: 'Question not found' });
    res.json({ message: 'Đã xoá câu hỏi thành công.' });
  } catch (error) {
    sendAdminError(res, error);
  }
});

router.put('/questions/:id', async (req, res) => {
  try {
    const q = await updateQuestion(req.params.id, req.body);
    if (!q) return res.status(404).json({ message: 'Question not found' });
    res.json({ question: q });
  } catch (error) {
    sendAdminError(res, error);
  }
});

router.delete('/courses/:courseId/questions', async (req, res) => {
  try {
    const result = await deleteAllQuestionsByCourse(req.params.courseId);
    if (!result) return res.status(404).json({ message: 'Course not found' });
    res.json({ message: 'Đã xoá toàn bộ câu hỏi của môn học.', result });
  } catch (error) {
    sendAdminError(res, error);
  }
});

export default router;
