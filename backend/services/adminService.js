import bcrypt from 'bcryptjs';
import { query, withTransaction } from './db.js';

function requestError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function positiveId(value, label) {
  if (typeof value !== 'number' &&
      (typeof value !== 'string' || !/^[1-9]\d*$/.test(value.trim()))) {
    throw requestError(`${label} không hợp lệ.`);
  }
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw requestError(`${label} không hợp lệ.`);
  }
  return id;
}

function boundedNumber(value, label, max) {
  if ((typeof value !== 'number' && typeof value !== 'string') ||
      (typeof value === 'string' && !value.trim())) {
    throw requestError(`${label} phải là số hợp lệ.`);
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > max) {
    throw requestError(`${label} phải là số không âm hợp lệ.`);
  }
  return number;
}

function validateCourseData(data, partial = false) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw requestError('Dữ liệu môn học không hợp lệ.');
  }

  if (!partial || data.title !== undefined) {
    if (typeof data.title !== 'string' || !data.title.trim() || data.title.trim().length > 255) {
      throw requestError('Tên môn học phải có từ 1 đến 255 ký tự.');
    }
  }
  if (data.description !== undefined && typeof data.description !== 'string') {
    throw requestError('Mô tả môn học không hợp lệ.');
  }
  if (data.requiredScore !== undefined || !partial) {
    boundedNumber(data.requiredScore === undefined ? 0 : data.requiredScore, 'Điểm mở khóa', 99999999.99);
  }
  if (data.questionType !== undefined && !['choice', 'fill'].includes(data.questionType)) {
    throw requestError('Loại câu hỏi không hợp lệ.');
  }
  if (data.is_hidden !== undefined && typeof data.is_hidden !== 'boolean') {
    throw requestError('Trạng thái ẩn môn học không hợp lệ.');
  }
  if (data.slug !== undefined &&
      (typeof data.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.slug))) {
    throw requestError('Slug môn học không hợp lệ.');
  }
}

function slugify(text) {
  return text
    .toString()
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\-]/g, '')
    .replace(/\-+/g, '-');
}

export async function searchUsers(searchTerm) {
  const term = `%${searchTerm}%`;
  const result = await query(
    `SELECT
       u.id,
       u.name,
       u.email,
       u.role,
       u.points,
       COALESCE(
         json_agg(
           json_build_object(
             'userId', up.user_id,
             'courseId', up.course_id,
             'score', up.score,
             'status', up.status,
             'lastExamId', up.last_exam_id,
             'startedAt', up.started_at,
             'completedAt', up.completed_at,
             'courseTitle', c.title,
             'requiredScore', c.required_points
           ) ORDER BY up.course_id
         ) FILTER (WHERE up.id IS NOT NULL), '[]'
       ) AS progress
     FROM users u
     LEFT JOIN user_progress up ON up.user_id = u.id
     LEFT JOIN courses c ON c.id = up.course_id
     WHERE u.name ILIKE $1 OR u.email ILIKE $1
      GROUP BY u.id
      ORDER BY u.id`,
    [term]
  );
  return result.rows.map((row) => ({
    ...row,
    progress: row.progress || [],
  }));
}

export async function listUsers() {
  const result = await query(
    `SELECT
       u.id,
       u.name,
       u.email,
       u.role,
       u.points,
       COALESCE(
         json_agg(
           json_build_object(
             'userId', up.user_id,
             'courseId', up.course_id,
             'score', up.score,
             'status', up.status,
             'lastExamId', up.last_exam_id,
             'startedAt', up.started_at,
             'completedAt', up.completed_at,
             'courseTitle', c.title,
             'requiredScore', c.required_points
           ) ORDER BY up.course_id
         ) FILTER (WHERE up.id IS NOT NULL), '[]'
       ) AS progress
     FROM users u
     LEFT JOIN user_progress up ON up.user_id = u.id
     LEFT JOIN courses c ON c.id = up.course_id
     GROUP BY u.id
     ORDER BY u.id`
  );
  return result.rows.map((row) => ({
    ...row,
    progress: row.progress || [],
  }));
}

export async function updateUser(id, data, actorId) {
  const userId = positiveId(id, 'ID người dùng');
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw requestError('Dữ liệu người dùng không hợp lệ.');
  }

  const allowedFields = new Set(['name', 'role', 'points', 'password']);
  if (Object.keys(data).some((key) => !allowedFields.has(key))) {
    throw requestError('Có trường dữ liệu không được hỗ trợ.');
  }
  if (data.name !== undefined &&
      (typeof data.name !== 'string' || !data.name.trim() || data.name.trim().length > 150)) {
    throw requestError('Tên người dùng phải có từ 1 đến 150 ký tự.');
  }
  if (data.role !== undefined && !['user', 'admin'].includes(data.role)) {
    throw requestError('Vai trò người dùng không hợp lệ.');
  }
  if (data.points !== undefined) {
    boundedNumber(data.points, 'Điểm', 99999999.99);
  }
  if (data.password !== undefined &&
      (typeof data.password !== 'string' || data.password.length < 6 || data.password.length > 128)) {
    throw requestError('Mật khẩu phải có từ 6 đến 128 ký tự.');
  }

  return withTransaction(async (tx) => {
    const adminRows = data.role !== undefined
      ? await tx("SELECT id FROM users WHERE role = 'admin' ORDER BY id FOR UPDATE")
      : null;
    const existing = await tx('SELECT id, role FROM users WHERE id = $1 FOR UPDATE', [userId]);
    if (!existing.rows.length) return null;

    if (Number(actorId) === userId && data.role === 'user') {
      throw requestError('Bạn không thể tự hạ quyền Admin của mình.', 409);
    }
    if (existing.rows[0].role === 'admin' && data.role === 'user' && adminRows.rows.length <= 1) {
      throw requestError('Không thể hạ quyền Admin cuối cùng.', 409);
    }

    const updates = [];
    const values = [userId];
    let index = 2;

    if (data.name !== undefined) {
      updates.push(`name = $${index++}`);
      values.push(data.name.trim());
    }
    if (data.role !== undefined) {
      updates.push(`role = $${index++}`);
      values.push(data.role);
    }
    if (data.points !== undefined) {
      updates.push(`points = $${index++}`);
      values.push(Number(data.points));
    }
    if (data.password !== undefined) {
      const passwordHash = await bcrypt.hash(data.password, 10);
      updates.push(`password_hash = $${index++}`);
      values.push(passwordHash);
    }

    if (!updates.length) {
      const result = await tx('SELECT id, name, email, role, points FROM users WHERE id = $1', [userId]);
      return result.rows[0];
    }

    const result = await tx(
      `UPDATE users SET ${updates.join(', ')}, updated_at = now() WHERE id = $1 RETURNING id, name, email, role, points`,
      values
    );
    return result.rows[0];
  });
}

export async function searchCourses(searchTerm) {
  const term = `%${searchTerm}%`;
  const result = await query(
    'SELECT * FROM courses WHERE title ILIKE $1 ORDER BY id',
    [term]
  );
  return result.rows;
}

export async function listCourses() {
  const result = await query('SELECT * FROM courses ORDER BY id');
  return result.rows;
}

export async function getAdminStats() {
  const [statsResult, recentUsersResult, paymentTableResult] = await Promise.all([
    query(
      `SELECT
         (SELECT COUNT(*)::int FROM users) AS "totalUsers",
         (SELECT COUNT(*)::int FROM users WHERE created_at >= now() - interval '30 days') AS "newUsersLast30Days",
         (SELECT COUNT(*)::int FROM courses) AS "totalCourses",
         (SELECT COUNT(*)::int FROM courses WHERE is_hidden = false) AS "visibleCourses",
         (SELECT COUNT(*)::int FROM questions) AS "totalQuestions",
         (SELECT COUNT(*)::int FROM user_progress WHERE status = 'completed') AS "completedProgress",
         (SELECT COUNT(*)::int FROM user_progress WHERE status = 'learning') AS "learningProgress"`
    ),
    query(
      `SELECT id, name, email, created_at
       FROM users
       ORDER BY created_at DESC, id DESC
       LIMIT 5`
    ),
    query(`SELECT to_regclass('payment_history') IS NOT NULL AS available`),
  ]);

  const paymentsAvailable = paymentTableResult.rows[0].available;
  let paymentStats = {
    paidPayments: null,
    pendingPayments: null,
    paidRevenue: null,
  };
  let recentPayments = [];

  if (paymentsAvailable) {
    const [paymentStatsResult, recentPaymentsResult] = await Promise.all([
      query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'paid')::int AS "paidPayments",
           COUNT(*) FILTER (WHERE status = 'pending')::int AS "pendingPayments",
           COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0)::numeric AS "paidRevenue"
         FROM payment_history`
      ),
      query(
        `SELECT order_code, amount, points, status, created_at, buyer_name
         FROM payment_history
         ORDER BY created_at DESC, id DESC
         LIMIT 5`
      ),
    ]);
    paymentStats = paymentStatsResult.rows[0];
    recentPayments = recentPaymentsResult.rows;
  }

  const stats = { ...statsResult.rows[0], ...paymentStats };
  return {
    stats: Object.fromEntries(
      Object.entries(stats).map(([key, value]) => [key, value === null ? null : Number(value)])
    ),
    recentUsers: recentUsersResult.rows,
    recentPayments,
    paymentsAvailable,
  };
}

export async function createCourse(data) {
  validateCourseData(data);
  const slug = data.slug || slugify(data.title);
  if (!slug) throw requestError('Tên môn học không tạo được slug hợp lệ.');
  const required_points = data.requiredScore === undefined ? 0 : Number(data.requiredScore);
  const description = data.description ?? '';
  const question_type = data.questionType ?? 'choice';
  const is_hidden = Boolean(data.is_hidden);
  const result = await query(
    'INSERT INTO courses(title, slug, description, required_points, question_type, is_hidden) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
    [data.title.trim(), slug, description, required_points, question_type, is_hidden]
  );
  return result.rows[0];
}

export async function updateCourse(id, data) {
  const courseId = positiveId(id, 'ID môn học');
  validateCourseData(data, true);
  const updates = [];
  const values = [courseId];
  let index = 2;

  if (data.title !== undefined) {
    updates.push(`title = $${index++}`);
    values.push(data.title.trim());
    const slug = data.slug || slugify(data.title);
    if (!slug) throw requestError('Tên môn học không tạo được slug hợp lệ.');
    updates.push(`slug = $${index++}`);
    values.push(slug);
  } else if (data.slug !== undefined) {
    updates.push(`slug = $${index++}`);
    values.push(data.slug);
  }
  if (data.description !== undefined) {
    updates.push(`description = $${index++}`);
    values.push(data.description);
  }
  if (data.requiredScore !== undefined) {
    updates.push(`required_points = $${index++}`);
    values.push(Number(data.requiredScore));
  }
  if (data.questionType !== undefined) {
    updates.push(`question_type = $${index++}`);
    values.push(data.questionType);
  }
  if (data.is_hidden !== undefined) {
    updates.push(`is_hidden = $${index++}`);
    values.push(Boolean(data.is_hidden));
  }

  if (!updates.length) return null;

  const result = await query(
    `UPDATE courses SET ${updates.join(', ')} WHERE id = $1 RETURNING *`,
    values
  );
  return result.rows[0] || null;
}

export async function deleteAllQuestionsByCourse(courseId) {
  const courseIdNum = positiveId(courseId, 'ID môn học');

  return withTransaction(async (tx) => {
    const existing = await tx('SELECT id FROM courses WHERE id = $1', [courseIdNum]);
    if (!existing.rows.length) return null;

    await tx('DELETE FROM answers WHERE question_id IN (SELECT id FROM questions WHERE course_id = $1)', [courseIdNum]);
    await tx('DELETE FROM questions WHERE course_id = $1', [courseIdNum]);
    return { courseId: courseIdNum, deleted: true };
  });
}

export async function deleteCourse(id) {
  const courseId = positiveId(id, 'ID môn học');

  return withTransaction(async (tx) => {
    const existing = await tx('SELECT id FROM courses WHERE id = $1', [courseId]);
    if (!existing.rows.length) return null;

    await tx('DELETE FROM answers WHERE question_id IN (SELECT id FROM questions WHERE course_id = $1)', [courseId]);
    await tx('DELETE FROM questions WHERE course_id = $1', [courseId]);
    await tx('DELETE FROM user_progress WHERE course_id = $1', [courseId]);
    await tx('DELETE FROM exams WHERE course_id = $1', [courseId]);
    await tx('DELETE FROM course_prerequisites WHERE course_id = $1 OR prerequisite_course_id = $1', [courseId]);
    await tx('DELETE FROM courses WHERE id = $1', [courseId]);

    return { id: courseId, deleted: true };
  });
}

function normalizeContent(value, explanation) {
  if (typeof value === 'string') {
    let output = value;
    if (explanation) {
      output += `\n\n${explanation}`;
    }
    return output;
  }

  if (value && typeof value === 'object') {
    const questionText = value.question || '';
    const explanationText = value.explanation || explanation || '';
    return explanationText ? `${questionText}\n\n${explanationText}` : questionText;
  }

  return explanation ? explanation : '';
}

function validateQuestionData(data, questionType = 'choice') {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw requestError('Dữ liệu câu hỏi không hợp lệ.');
  }

  const content = normalizeContent(data.content ?? data.question, data.explanation);
  if (typeof content !== 'string' || !content.trim()) {
    throw requestError('Nội dung câu hỏi không được để trống.');
  }

  const difficulty = data.difficulty === undefined ? 1 : Number(data.difficulty);
  if ((data.difficulty !== undefined &&
       (typeof data.difficulty !== 'number' &&
        (typeof data.difficulty !== 'string' || !data.difficulty.trim()))) ||
      !Number.isInteger(difficulty) || difficulty < 0 || difficulty > 32767) {
    throw requestError('Độ khó phải là số nguyên hợp lệ.');
  }

  if (data.answers !== undefined) {
    if (!Array.isArray(data.answers) || data.answers.some((answer) => typeof answer !== 'string' || !answer.trim())) {
      throw requestError('Danh sách đáp án không hợp lệ hoặc có đáp án để trống.');
    }

    const minimumAnswers = questionType === 'fill' ? 1 : 2;
    if (data.answers.length < minimumAnswers || (questionType === 'fill' && data.answers.length !== 1)) {
      throw requestError(questionType === 'fill'
        ? 'Câu hỏi điền đáp án cần đúng một đáp án chuẩn.'
        : 'Câu hỏi trắc nghiệm cần ít nhất hai đáp án.');
    }

    const correct = Number(data.correct);
    if ((typeof data.correct !== 'number' &&
         (typeof data.correct !== 'string' || !data.correct.trim())) ||
        !Number.isInteger(correct) || correct < 0 || correct >= data.answers.length) {
      throw requestError('Đáp án đúng không hợp lệ.');
    }
  }

  return { content: content.trim(), difficulty };
}

export async function addQuestion(data) {
  const courseId = positiveId(data?.courseId, 'ID môn học');
  return withTransaction(async (tx) => {
    const course = await tx('SELECT question_type FROM courses WHERE id = $1', [courseId]);
    if (!course.rows.length) throw requestError('Không tìm thấy môn học.', 404);
    const { content, difficulty } = validateQuestionData(data, course.rows[0].question_type);
    if (!Array.isArray(data.answers)) {
      throw requestError('Câu hỏi phải có danh sách đáp án.');
    }

    const result = await tx(
      'INSERT INTO questions(course_id, content, difficulty) VALUES ($1, $2, $3) RETURNING *',
      [courseId, content, difficulty]
    );
    const question = result.rows[0];
    const answersInserted = [];
    for (let i = 0; i < data.answers.length; i++) {
      const answer = await tx(
        'INSERT INTO answers(question_id, answer_text, is_correct) VALUES ($1, $2, $3) RETURNING *',
        [Number(question.id), data.answers[i].trim(), i === Number(data.correct)]
      );
      answersInserted.push(answer.rows[0]);
    }
    question.answers = answersInserted;
    return question;
  });
}

export async function deleteQuestion(id) {
  const questionId = positiveId(id, 'ID câu hỏi');
  return withTransaction(async (tx) => {
    const existing = await tx('SELECT id FROM questions WHERE id = $1', [questionId]);
    if (!existing.rows.length) return null;
    await tx('DELETE FROM answers WHERE question_id = $1', [questionId]);
    await tx('DELETE FROM questions WHERE id = $1', [questionId]);
    return { id: questionId, deleted: true };
  });
}

export async function updateQuestion(id, data) {
  const questionId = positiveId(id, 'ID câu hỏi');
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw requestError('Dữ liệu câu hỏi không hợp lệ.');
  }

  return withTransaction(async (tx) => {
    const existing = await tx(
      'SELECT q.id, q.course_id, c.question_type FROM questions q JOIN courses c ON c.id = q.course_id WHERE q.id = $1 FOR UPDATE OF q',
      [questionId]
    );
    if (!existing.rows.length) return null;

    const courseId = data.courseId === undefined
      ? Number(existing.rows[0].course_id)
      : positiveId(data.courseId, 'ID môn học');
    if (data.courseId !== undefined &&
        courseId !== Number(existing.rows[0].course_id) &&
        !Array.isArray(data.answers)) {
      throw requestError('Khi chuyển câu hỏi sang môn học khác, cần gửi lại danh sách đáp án.');
    }
    const course = await tx('SELECT question_type FROM courses WHERE id = $1', [courseId]);
    if (!course.rows.length) throw requestError('Không tìm thấy môn học.', 404);
    const questionType = course.rows[0].question_type;
    const hasContent = data.content !== undefined || data.question !== undefined;
    const validated = hasContent || data.difficulty !== undefined
      ? validateQuestionData({
        content: data.content ?? data.question ?? 'placeholder',
        difficulty: data.difficulty,
      }, questionType)
      : null;

    if (Array.isArray(data.answers)) {
      validateQuestionData({
        content: data.content ?? data.question ?? 'placeholder',
        answers: data.answers,
        correct: data.correct,
      }, questionType);
    } else if (data.answers !== undefined) {
      throw requestError('Danh sách đáp án không hợp lệ.');
    }

    const updates = [];
    const values = [questionId];
    let index = 2;
    if (data.courseId !== undefined) {
      updates.push(`course_id = $${index++}`);
      values.push(courseId);
    }
    if (hasContent) {
      const content = normalizeContent(data.content ?? data.question, data.explanation);
      if (!content.trim()) throw requestError('Nội dung câu hỏi không được để trống.');
      updates.push(`content = $${index++}`);
      values.push(content.trim());
    }
    if (data.difficulty !== undefined) {
      updates.push(`difficulty = $${index++}`);
      values.push(validated.difficulty);
    }

    let question;
    if (updates.length) {
      const result = await tx(
        `UPDATE questions SET ${updates.join(', ')} WHERE id = $1 RETURNING *`,
        values
      );
      question = result.rows[0];
    } else {
      const result = await tx('SELECT * FROM questions WHERE id = $1', [questionId]);
      question = result.rows[0];
    }

    if (Array.isArray(data.answers)) {
      await tx('DELETE FROM answers WHERE question_id = $1', [questionId]);
      const answersInserted = [];
      for (let i = 0; i < data.answers.length; i++) {
        const answer = await tx(
          'INSERT INTO answers(question_id, answer_text, is_correct) VALUES ($1, $2, $3) RETURNING *',
          [questionId, data.answers[i].trim(), i === Number(data.correct)]
        );
        answersInserted.push(answer.rows[0]);
      }
      question.answers = answersInserted;
    }

    return question;
  });
}

export async function importQuestions(courseId, items) {
  const id = positiveId(courseId, 'ID môn học');
  if (!Array.isArray(items) || items.length === 0) {
    throw requestError('Danh sách câu hỏi cần import không được để trống.');
  }

  return withTransaction(async (tx) => {
    const courseRes = await tx('SELECT id, question_type FROM courses WHERE id = $1', [id]);
    if (!courseRes.rows.length) throw requestError('Không tìm thấy môn học.', 404);
    const questionType = courseRes.rows[0].question_type;
    const validatedItems = items.map((item, index) => {
      try {
        if (!item || typeof item !== 'object' || !Array.isArray(item.answers)) {
          throw requestError('Cần có nội dung và danh sách đáp án hợp lệ.');
        }
        const validated = validateQuestionData({
          content: item.content ?? item.question,
          explanation: item.explanation,
          difficulty: item.difficulty,
          answers: item.answers,
          correct: item.correct,
        }, questionType);
        return { ...validated, answers: item.answers, correct: Number(item.correct) };
      } catch (error) {
        throw requestError(`Câu hỏi thứ ${index + 1}: ${error.message}`);
      }
    });

    const imported = [];
    for (const item of validatedItems) {
      const questionResult = await tx(
        'INSERT INTO questions(course_id, content, difficulty) VALUES ($1, $2, $3) RETURNING *',
        [id, item.content, item.difficulty]
      );
      const question = questionResult.rows[0];
      const answers = [];
      for (let i = 0; i < item.answers.length; i++) {
        const answerResult = await tx(
          'INSERT INTO answers(question_id, answer_text, is_correct) VALUES ($1, $2, $3) RETURNING *',
          [Number(question.id), item.answers[i].trim(), i === item.correct]
        );
        answers.push(answerResult.rows[0]);
      }
      imported.push({ question, answers });
    }
    return imported;
  });
}

export async function deleteUser(id, actorId) {
  const userId = positiveId(id, 'ID người dùng');

  return withTransaction(async (tx) => {
    const admins = await tx("SELECT id FROM users WHERE role = 'admin' ORDER BY id FOR UPDATE");
    const existing = await tx('SELECT id, name, email, role FROM users WHERE id = $1 FOR UPDATE', [userId]);
    if (!existing.rows.length) return null;
    if (Number(actorId) === userId) {
      throw requestError('Bạn không thể tự xoá tài khoản đang đăng nhập.', 409);
    }
    if (existing.rows[0].role === 'admin' && admins.rows.length <= 1) {
      throw requestError('Không thể xoá Admin cuối cùng.', 409);
    }

    await tx('DELETE FROM user_devices WHERE user_id = $1', [userId]);
    await tx('DELETE FROM payment_history WHERE user_id = $1', [userId]);
    await tx('DELETE FROM user_progress WHERE user_id = $1', [userId]);
    await tx('DELETE FROM verification_codes WHERE email = $1', [existing.rows[0].email]);
    await tx('DELETE FROM users WHERE id = $1', [userId]);
    return { id: userId, deleted: true };
  });
}

export async function getUserDevices(userId) {
  const result = await query(
    'SELECT id, device_id, device_name, device_type, created_at, updated_at FROM user_devices WHERE user_id = $1 ORDER BY created_at DESC',
    [Number(userId)]
  );
  return result.rows;
}

export async function deleteUserDevice(userId, deviceId) {
  const numericUserId = Number(userId);
  const numericDeviceId = Number(deviceId);

  if (!Number.isInteger(numericUserId) || numericUserId <= 0 ||
      !Number.isInteger(numericDeviceId) || numericDeviceId <= 0) {
    return null;
  }

  const result = await query(
    'DELETE FROM user_devices WHERE id = $1 AND user_id = $2 RETURNING id',
    [numericDeviceId, numericUserId]
  );

  if (!result.rows.length) return null;
  return { id: result.rows[0].id, deleted: true };
}

export async function updateUserProgress(userId, courseId, data) {
  const values = [Number(userId), Number(courseId), Number(data.score ?? 0), data.status || 'learning', data.lastExamId ?? null];
  const result = await query(
    `INSERT INTO user_progress(user_id, course_id, score, status, last_exam_id)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, course_id)
     DO UPDATE SET score = EXCLUDED.score, status = EXCLUDED.status, last_exam_id = EXCLUDED.last_exam_id, updated_at = now()
     RETURNING *`,
    values
  );
  return result.rows[0];
}
