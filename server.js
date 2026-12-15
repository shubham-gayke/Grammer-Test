require('dotenv').config();
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { ObjectId } = require('mongodb');
const { connectDB, getDB, verifyPassword } = require('./db/mongo');
const {
  TENSE_OPTIONS,
  PART1_QUESTIONS,
  PART2_QUESTIONS,
  PART3_CONFIG,
  scoreLinuxEssay
} = require('./data/questions');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MAX_ALLOWED_SWITCHES = 3;
const TOTAL_MAX_SCORE = PART1_QUESTIONS.length + PART2_QUESTIONS.length + PART3_CONFIG.maxMarks; // 25 + 20 + 20 = 65

// Derive signing secret from env or MONGODB_URI hash so sessions survive restarts consistently
const SESSION_SECRET = process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update(process.env.MONGODB_URI || 'fallback-dev-secret').digest('hex');

app.use(express.json({ limit: '1mb' }));

// Security headers (allow self assets only)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Serve static assets from public/ (includes public/vendor/bootstrap & bootstrap-icons)
app.use(express.static(path.join(__dirname, 'public')));

// Ensure MongoDB Atlas is connected on every API request (required for Vercel serverless cold starts)
app.use('/api', async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('Database connection error:', err);
    res.status(500).json({ error: 'Database connection failed. Please try again.' });
  }
});

// Strip answer keys before sending exam questions to the client
function getClientQuestions() {
  return {
    tenseOptions: TENSE_OPTIONS,
    part1: PART1_QUESTIONS.map(({ id, sentence }) => ({ id, sentence })),
    part2: PART2_QUESTIONS.map(({ id, sentence, options }) => ({ id, sentence, options })),
    part3: { ...PART3_CONFIG },
    maxScores: {
      part1: PART1_QUESTIONS.length,
      part2: PART2_QUESTIONS.length,
      part3: PART3_CONFIG.maxMarks,
      total: TOTAL_MAX_SCORE
    }
  };
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

function signSession(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifySession(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function requireAdmin(req, res, next) {
  const cookies = parseCookies(req);
  const session = verifySession(cookies.admin_session);
  if (!session || session.role !== 'admin') {
    return res.status(401).json({ error: 'Unauthorized. Please sign in as admin.' });
  }
  req.admin = session;
  next();
}

function computePart3Remaining(attempt) {
  if (!attempt.part3StartedAt) return PART3_CONFIG.durationSeconds;
  const elapsed = Math.floor((Date.now() - new Date(attempt.part3StartedAt).getTime()) / 1000);
  return Math.max(0, PART3_CONFIG.durationSeconds - elapsed);
}

function gradeAttempt(part1Answers = {}, part2Answers = {}, part3Text = '') {
  let part1Score = 0;
  for (const q of PART1_QUESTIONS) {
    if (part1Answers && part1Answers[q.id] === q.answer) {
      part1Score += 1;
    }
  }

  let part2Score = 0;
  for (const q of PART2_QUESTIONS) {
    const chosen = part2Answers ? Number(part2Answers[q.id]) : NaN;
    if (Number.isInteger(chosen) && chosen === q.answerIndex) {
      part2Score += 1;
    }
  }

  const linuxEval = scoreLinuxEssay(part3Text);
  const part3Score = linuxEval.marks;
  const totalScore = part1Score + part2Score + part3Score;
  const percentage = Number(((totalScore / TOTAL_MAX_SCORE) * 100).toFixed(1));

  return {
    part1Score,
    part2Score,
    part3Score,
    part3WordCount: linuxEval.wordCount,
    part3EffectiveWords: linuxEval.effectiveWordCount,
    totalScore,
    maxTotalScore: TOTAL_MAX_SCORE,
    percentage
  };
}

// ---------- Page Routes ----------
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// ---------- Student Exam API ----------
app.post('/api/exam/start', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const emailRaw = String(req.body?.email || '').trim();
    const emailNormalized = emailRaw.toLowerCase();
    const deviceInfo = String(req.body?.deviceInfo || '').slice(0, 200);

    if (name.length < 2 || name.length > 100) {
      return res.status(400).json({ error: 'Please enter a valid full name (2-100 characters).' });
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(emailNormalized) || emailNormalized.length > 150) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const db = getDB();
    const attemptsCol = db.collection('attempts');
    const existing = await attemptsCol.findOne({ emailNormalized });

    if (existing) {
      if (existing.status === 'completed' || existing.status === 'terminated') {
        return res.status(200).json({
          allowed: false,
          status: existing.status,
          result: {
            studentName: existing.studentName,
            email: existing.email,
            status: existing.status,
            part1Score: existing.part1Score,
            part2Score: existing.part2Score,
            part3Score: existing.part3Score,
            totalScore: existing.totalScore,
            maxTotalScore: TOTAL_MAX_SCORE,
            percentage: existing.percentage,
            violations: existing.violations,
            terminatedReason: existing.terminatedReason || null,
            submittedAt: existing.submittedAt
          }
        });
      }

      // Resume in-progress attempt without resetting violation count or timer
      const part3RemainingSeconds = computePart3Remaining(existing);
      return res.json({
        allowed: true,
        resumed: true,
        sessionToken: existing.sessionToken,
        student: { name: existing.studentName, email: existing.email },
        state: {
          currentPart: existing.currentPart || 1,
          part1Answers: existing.part1Answers || {},
          part2Answers: existing.part2Answers || {},
          part3Text: existing.part3Text || '',
          part3Started: Boolean(existing.part3StartedAt),
          part3RemainingSeconds,
          violations: existing.violations || 0,
          maxAllowedSwitches: MAX_ALLOWED_SWITCHES
        },
        questions: getClientQuestions()
      });
    }

    const sessionToken = crypto.randomBytes(24).toString('hex');
    const now = new Date();
    const newAttempt = {
      sessionToken,
      studentName: name,
      email: emailRaw,
      emailNormalized,
      deviceInfo,
      status: 'in_progress',
      currentPart: 1,
      part1Answers: {},
      part2Answers: {},
      part3Text: '',
      part3StartedAt: null,
      part1Score: 0,
      part2Score: 0,
      part3Score: 0,
      part3WordCount: 0,
      totalScore: 0,
      maxTotalScore: TOTAL_MAX_SCORE,
      percentage: 0,
      violations: 0,
      violationLogs: [],
      terminatedReason: null,
      startedAt: now,
      updatedAt: now,
      submittedAt: null
    };

    await attemptsCol.insertOne(newAttempt);

    return res.status(201).json({
      allowed: true,
      resumed: false,
      sessionToken,
      student: { name: newAttempt.studentName, email: newAttempt.email },
      state: {
        currentPart: 1,
        part1Answers: {},
        part2Answers: {},
        part3Text: '',
        part3Started: false,
        part3RemainingSeconds: PART3_CONFIG.durationSeconds,
        violations: 0,
        maxAllowedSwitches: MAX_ALLOWED_SWITCHES
      },
      questions: getClientQuestions()
    });
  } catch (err) {
    console.error('Error in /api/exam/start:', err);
    return res.status(500).json({ error: 'Unable to start exam right now. Please try again.' });
  }
});

app.post('/api/exam/save-progress', async (req, res) => {
  try {
    const { sessionToken, currentPart, part1Answers, part2Answers, part3Text, startPart3 } = req.body || {};
    if (!sessionToken) return res.status(400).json({ error: 'Missing session token.' });

    const db = getDB();
    const attemptsCol = db.collection('attempts');
    const attempt = await attemptsCol.findOne({ sessionToken });
    if (!attempt) return res.status(404).json({ error: 'Exam session not found.' });
    if (attempt.status !== 'in_progress') {
      return res.json({ status: attempt.status, locked: true });
    }

    const update = {
      updatedAt: new Date()
    };
    if ([1, 2, 3].includes(Number(currentPart))) {
      update.currentPart = Number(currentPart);
    }
    if (part1Answers && typeof part1Answers === 'object') {
      update.part1Answers = part1Answers;
    }
    if (part2Answers && typeof part2Answers === 'object') {
      update.part2Answers = part2Answers;
    }
    if (typeof part3Text === 'string') {
      update.part3Text = part3Text.slice(0, 30000);
    }
    if (startPart3 && !attempt.part3StartedAt) {
      update.part3StartedAt = new Date();
      update.currentPart = 3;
    }

    await attemptsCol.updateOne({ _id: attempt._id }, { $set: update });

    const updatedAttempt = { ...attempt, ...update };
    return res.json({
      ok: true,
      status: 'in_progress',
      part3Started: Boolean(updatedAttempt.part3StartedAt),
      part3RemainingSeconds: computePart3Remaining(updatedAttempt)
    });
  } catch (err) {
    console.error('Error in /api/exam/save-progress:', err);
    return res.status(500).json({ error: 'Failed to save progress.' });
  }
});

app.post('/api/exam/violation', async (req, res) => {
  try {
    const { sessionToken, reason } = req.body || {};
    if (!sessionToken) return res.status(400).json({ error: 'Missing session token.' });

    const db = getDB();
    const attemptsCol = db.collection('attempts');
    const attempt = await attemptsCol.findOne({ sessionToken });
    if (!attempt) return res.status(404).json({ error: 'Exam session not found.' });

    if (attempt.status === 'terminated') {
      return res.json({
        terminated: true,
        violations: attempt.violations,
        maxAllowed: MAX_ALLOWED_SWITCHES,
        totalScore: 0
      });
    }
    if (attempt.status === 'completed') {
      return res.json({ terminated: false, alreadyCompleted: true });
    }

    const newViolations = (attempt.violations || 0) + 1;
    const logEntry = {
      count: newViolations,
      reason: String(reason || 'Tab/Window switch detected').slice(0, 150),
      timestamp: new Date()
    };

    const exceeded = newViolations > MAX_ALLOWED_SWITCHES;
    const updateDoc = {
      $set: {
        violations: newViolations,
        updatedAt: new Date()
      },
      $push: { violationLogs: logEntry }
    };

    if (exceeded) {
      updateDoc.$set.status = 'terminated';
      updateDoc.$set.part1Score = 0;
      updateDoc.$set.part2Score = 0;
      updateDoc.$set.part3Score = 0;
      updateDoc.$set.part3WordCount = 0;
      updateDoc.$set.totalScore = 0;
      updateDoc.$set.percentage = 0;
      updateDoc.$set.terminatedReason = 'More than 3 tab/window switches detected in Proctor Mode';
      updateDoc.$set.submittedAt = new Date();
    }

    await attemptsCol.updateOne({ _id: attempt._id }, updateDoc);

    return res.json({
      terminated: exceeded,
      violations: newViolations,
      maxAllowed: MAX_ALLOWED_SWITCHES,
      totalScore: exceeded ? 0 : undefined
    });
  } catch (err) {
    console.error('Error in /api/exam/violation:', err);
    return res.status(500).json({ error: 'Failed to record violation.' });
  }
});

app.post('/api/exam/submit', async (req, res) => {
  try {
    const { sessionToken, part1Answers, part2Answers, part3Text, autoSubmitted } = req.body || {};
    if (!sessionToken) return res.status(400).json({ error: 'Missing session token.' });

    const db = getDB();
    const attemptsCol = db.collection('attempts');
    const attempt = await attemptsCol.findOne({ sessionToken });
    if (!attempt) return res.status(404).json({ error: 'Exam session not found.' });

    if (attempt.status === 'terminated' || attempt.status === 'completed') {
      return res.json({
        studentName: attempt.studentName,
        email: attempt.email,
        status: attempt.status,
        part1Score: attempt.part1Score,
        part2Score: attempt.part2Score,
        part3Score: attempt.part3Score,
        part3WordCount: attempt.part3WordCount,
        totalScore: attempt.totalScore,
        maxTotalScore: TOTAL_MAX_SCORE,
        percentage: attempt.percentage,
        violations: attempt.violations,
        terminatedReason: attempt.terminatedReason || null,
        submittedAt: attempt.submittedAt
      });
    }

    const finalP1 = part1Answers && typeof part1Answers === 'object' ? part1Answers : attempt.part1Answers || {};
    const finalP2 = part2Answers && typeof part2Answers === 'object' ? part2Answers : attempt.part2Answers || {};
    const finalP3 = typeof part3Text === 'string' ? part3Text.slice(0, 30000) : attempt.part3Text || '';

    const scores = gradeAttempt(finalP1, finalP2, finalP3);
    const now = new Date();

    await attemptsCol.updateOne(
      { _id: attempt._id },
      {
        $set: {
          status: 'completed',
          part1Answers: finalP1,
          part2Answers: finalP2,
          part3Text: finalP3,
          ...scores,
          autoSubmitted: Boolean(autoSubmitted),
          submittedAt: now,
          updatedAt: now
        }
      }
    );

    return res.json({
      studentName: attempt.studentName,
      email: attempt.email,
      status: 'completed',
      ...scores,
      violations: attempt.violations || 0,
      submittedAt: now
    });
  } catch (err) {
    console.error('Error in /api/exam/submit:', err);
    return res.status(500).json({ error: 'Failed to submit exam.' });
  }
});

// ---------- Admin API ----------
app.post('/api/admin/login', async (req, res) => {
  try {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const db = getDB();
    const admin = await db.collection('admins').findOne({ username });
    if (!admin || !verifyPassword(password, admin.passwordHash)) {
      return res.status(401).json({ error: 'Invalid admin username or password.' });
    }

    const token = signSession({
      username: admin.username,
      displayName: admin.displayName || 'Administrator',
      role: 'admin',
      exp: Date.now() + 12 * 60 * 60 * 1000 // 12 hours
    });

    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader(
      'Set-Cookie',
      `admin_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200${isHttps ? '; Secure' : ''}`
    );

    return res.json({
      ok: true,
      admin: { username: admin.username, displayName: admin.displayName }
    });
  } catch (err) {
    console.error('Error in /api/admin/login:', err);
    return res.status(500).json({ error: 'Login failed.' });
  }
});

app.post('/api/admin/logout', (req, res) => {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader('Set-Cookie', `admin_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${isHttps ? '; Secure' : ''}`);
  res.json({ ok: true });
});

app.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({
    authenticated: true,
    admin: { username: req.admin.username, displayName: req.admin.displayName }
  });
});

app.get('/api/admin/attempts', requireAdmin, async (req, res) => {
  try {
    const db = getDB();
    const attempts = await db
      .collection('attempts')
      .find(
        {},
        {
          projection: {
            sessionToken: 0,
            part1Answers: 0,
            part2Answers: 0
          }
        }
      )
      .sort({ updatedAt: -1 })
      .toArray();

    const finished = attempts.filter((a) => a.status === 'completed' || a.status === 'terminated');
    const completedCount = attempts.filter((a) => a.status === 'completed').length;
    const terminatedCount = attempts.filter((a) => a.status === 'terminated').length;
    const inProgressCount = attempts.filter((a) => a.status === 'in_progress').length;

    const avgScore = finished.length
      ? Number((finished.reduce((sum, a) => sum + (a.totalScore || 0), 0) / finished.length).toFixed(1))
      : 0;
    const highestScore = finished.length
      ? Math.max(...finished.map((a) => a.totalScore || 0))
      : 0;

    return res.json({
      stats: {
        totalStudents: attempts.length,
        completedCount,
        terminatedCount,
        inProgressCount,
        avgScore,
        highestScore,
        maxTotalScore: TOTAL_MAX_SCORE
      },
      attempts: attempts.map((a) => ({
        id: a._id.toString(),
        studentName: a.studentName,
        email: a.email,
        status: a.status,
        part1Score: a.part1Score || 0,
        part2Score: a.part2Score || 0,
        part3Score: a.part3Score || 0,
        part3WordCount: a.part3WordCount || 0,
        totalScore: a.totalScore || 0,
        maxTotalScore: TOTAL_MAX_SCORE,
        percentage: a.percentage || 0,
        violations: a.violations || 0,
        terminatedReason: a.terminatedReason || null,
        startedAt: a.startedAt,
        submittedAt: a.submittedAt,
        updatedAt: a.updatedAt
      }))
    });
  } catch (err) {
    console.error('Error in /api/admin/attempts:', err);
    return res.status(500).json({ error: 'Failed to load student attempts.' });
  }
});

app.get('/api/admin/attempts/:id', requireAdmin, async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid attempt ID.' });
    }
    const db = getDB();
    const attempt = await db.collection('attempts').findOne({ _id: new ObjectId(req.params.id) });
    if (!attempt) return res.status(404).json({ error: 'Student attempt not found.' });

    const part1Breakdown = PART1_QUESTIONS.map((q, idx) => {
      const chosen = attempt.part1Answers?.[q.id] || null;
      return {
        number: idx + 1,
        sentence: q.sentence,
        correctAnswer: q.answer,
        studentAnswer: chosen,
        isCorrect: chosen === q.answer
      };
    });

    const part2Breakdown = PART2_QUESTIONS.map((q, idx) => {
      const chosenIdx = attempt.part2Answers?.[q.id];
      const hasChoice = chosenIdx !== undefined && chosenIdx !== null && chosenIdx !== '';
      const chosenNum = hasChoice ? Number(chosenIdx) : null;
      return {
        number: idx + 1,
        sentence: q.sentence,
        correctAnswer: q.options[q.answerIndex],
        studentAnswer: chosenNum !== null && q.options[chosenNum] ? q.options[chosenNum] : null,
        isCorrect: chosenNum === q.answerIndex
      };
    });

    return res.json({
      id: attempt._id.toString(),
      studentName: attempt.studentName,
      email: attempt.email,
      deviceInfo: attempt.deviceInfo || '',
      status: attempt.status,
      part1Score: attempt.part1Score || 0,
      part2Score: attempt.part2Score || 0,
      part3Score: attempt.part3Score || 0,
      part3WordCount: attempt.part3WordCount || 0,
      part3Text: attempt.part3Text || '',
      totalScore: attempt.totalScore || 0,
      maxTotalScore: TOTAL_MAX_SCORE,
      percentage: attempt.percentage || 0,
      violations: attempt.violations || 0,
      violationLogs: attempt.violationLogs || [],
      terminatedReason: attempt.terminatedReason || null,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      part1Breakdown,
      part2Breakdown
    });
  } catch (err) {
    console.error('Error in /api/admin/attempts/:id:', err);
    return res.status(500).json({ error: 'Failed to load attempt details.' });
  }
});

app.patch('/api/admin/attempts/:id/linux-score', requireAdmin, async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid attempt ID.' });
    }
    const newLinuxScore = Number(req.body?.part3Score);
    if (!Number.isFinite(newLinuxScore) || newLinuxScore < 0 || newLinuxScore > PART3_CONFIG.maxMarks) {
      return res.status(400).json({ error: `Linux score must be between 0 and ${PART3_CONFIG.maxMarks}.` });
    }

    const db = getDB();
    const attemptsCol = db.collection('attempts');
    const attempt = await attemptsCol.findOne({ _id: new ObjectId(req.params.id) });
    if (!attempt) return res.status(404).json({ error: 'Student attempt not found.' });
    if (attempt.status !== 'completed') {
      return res.status(400).json({ error: 'Scores can only be adjusted for completed attempts.' });
    }

    const roundedScore = Math.round(newLinuxScore);
    const totalScore = (attempt.part1Score || 0) + (attempt.part2Score || 0) + roundedScore;
    const percentage = Number(((totalScore / TOTAL_MAX_SCORE) * 100).toFixed(1));

    await attemptsCol.updateOne(
      { _id: attempt._id },
      { $set: { part3Score: roundedScore, totalScore, percentage, updatedAt: new Date() } }
    );

    return res.json({ ok: true, part3Score: roundedScore, totalScore, percentage });
  } catch (err) {
    console.error('Error updating Linux score:', err);
    return res.status(500).json({ error: 'Failed to update score.' });
  }
});

app.delete('/api/admin/attempts/:id', requireAdmin, async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid attempt ID.' });
    }
    const db = getDB();
    const result = await db.collection('attempts').deleteOne({ _id: new ObjectId(req.params.id) });
    if (!result.deletedCount) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('Error deleting attempt:', err);
    return res.status(500).json({ error: 'Failed to delete attempt.' });
  }
});

app.get('/api/admin/export-csv', requireAdmin, async (req, res) => {
  try {
    const db = getDB();
    const attempts = await db.collection('attempts').find({}).sort({ updatedAt: -1 }).toArray();

    const csvEscape = (val) => {
      let s = String(val ?? '');
      // Protect spreadsheet formulas from leading = + - @
      if (/^[=+\-@]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Student Name',
      'Email',
      'Status',
      'Part 1 Tenses (/25)',
      'Part 2 Voice (/20)',
      'Part 3 Linux (/20)',
      'Linux Word Count',
      'Total Marks (/65)',
      'Percentage (%)',
      'Tab Switches',
      'Started At',
      'Submitted At'
    ];

    const rows = attempts.map((a) => [
      a.studentName,
      a.email,
      a.status,
      a.part1Score || 0,
      a.part2Score || 0,
      a.part3Score || 0,
      a.part3WordCount || 0,
      a.totalScore || 0,
      a.percentage || 0,
      a.violations || 0,
      a.startedAt ? new Date(a.startedAt).toISOString() : '',
      a.submittedAt ? new Date(a.submittedAt).toISOString() : ''
    ].map(csvEscape).join(','));

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="grammar-exam-marks.csv"');
    res.send([headers.map(csvEscape).join(','), ...rows].join('\r\n'));
  } catch (err) {
    console.error('Error exporting CSV:', err);
    return res.status(500).json({ error: 'Failed to export CSV.' });
  }
});

// Start HTTP server only when executed directly (local dev), export app for Vercel Serverless
if (require.main === module) {
  connectDB()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`Grammar & Linux Exam server running at http://localhost:${PORT}`);
        console.log(`Admin dashboard available at http://localhost:${PORT}/admin`);
      });
    })
    .catch((err) => {
      console.error('Fatal: Could not connect to MongoDB Atlas:', err);
      process.exit(1);
    });
}

module.exports = app;
