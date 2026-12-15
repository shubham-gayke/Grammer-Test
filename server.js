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
const {
  CLOUD_EXAM_DURATION_SECONDS,
  CLOUD_MCQS,
  AWS_MCQS,
  IAM_MCQS,
  ALL_MCQS,
  DESCRIPTIVE_QUESTIONS,
  FINAL_MAIN_QUESTION,
  gradeCloudMcqs
} = require('./data/cloudQuestions');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MAX_ALLOWED_SWITCHES = 3;
const TOTAL_MAX_SCORE = PART1_QUESTIONS.length + PART2_QUESTIONS.length + PART3_CONFIG.maxMarks; // 25 + 20 + 20 = 65
const CLOUD_MAX_MCQ = ALL_MCQS.length; // 40
const CLOUD_MAX_DESC = DESCRIPTIVE_QUESTIONS.length * 5; // 25
const CLOUD_MAX_FINAL = FINAL_MAIN_QUESTION.maxMarks; // 25
const CLOUD_MAX_TOTAL = CLOUD_MAX_MCQ + CLOUD_MAX_DESC + CLOUD_MAX_FINAL; // 90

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

function getClientCloudQuestions() {
  const stripMcq = ({ id, section, type, question, options }) => ({ id, section, type, question, options });
  return {
    durationSeconds: CLOUD_EXAM_DURATION_SECONDS,
    cloudMcqs: CLOUD_MCQS.map(stripMcq),
    awsMcqs: AWS_MCQS.map(stripMcq),
    iamMcqs: IAM_MCQS.map(stripMcq),
    descriptiveQuestions: DESCRIPTIVE_QUESTIONS.map(({ id, number, maxMarks, title, question }) => ({
      id,
      number,
      maxMarks,
      title,
      question
    })),
    finalQuestion: { ...FINAL_MAIN_QUESTION },
    maxScores: {
      mcq: CLOUD_MAX_MCQ,
      descriptive: CLOUD_MAX_DESC,
      final: CLOUD_MAX_FINAL,
      total: CLOUD_MAX_TOTAL
    }
  };
}

async function getExamSettings() {
  const db = getDB();
  const doc = await db.collection('exam_settings').findOne({ _id: 'config' });
  return {
    grammarExamLocked: doc ? Boolean(doc.grammarExamLocked) : true,
    grammarLockMessage: doc?.grammarLockMessage || 'Exam End !',
    cloudExamLocked: doc ? Boolean(doc.cloudExamLocked) : false,
    cloudLockMessage: doc?.cloudLockMessage || 'Exam End !'
  };
}

function computeCloudRemaining(attempt) {
  if (!attempt.startedAt) return CLOUD_EXAM_DURATION_SECONDS;
  const elapsed = Math.floor((Date.now() - new Date(attempt.startedAt).getTime()) / 1000);
  return Math.max(0, CLOUD_EXAM_DURATION_SECONDS - elapsed);
}

// ---------- Page Routes ----------
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get(['/cloud-exam', '/aws-exam'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'cloud-exam.html'));
});

app.get('/grammar', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/api/exam/status', async (req, res) => {
  try {
    const settings = await getExamSettings();
    res.json(settings);
  } catch (err) {
    console.error('Error in /api/exam/status:', err);
    res.status(500).json({ error: 'Unable to load exam status.' });
  }
});

// ---------- Student Exam API (Grammar & Linux) ----------
app.post('/api/exam/start', async (req, res) => {
  try {
    const settings = await getExamSettings();
    if (settings.grammarExamLocked) {
      return res.status(403).json({
        locked: true,
        error: settings.grammarLockMessage || 'Exam End !'
      });
    }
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

// ---------- Student Exam API (Cloud Computing, AWS Intro & IAM Service) ----------
app.post('/api/cloud-exam/start', async (req, res) => {
  try {
    const settings = await getExamSettings();
    if (settings.cloudExamLocked) {
      return res.status(403).json({
        locked: true,
        error: settings.cloudLockMessage || 'Exam End !'
      });
    }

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
    const col = db.collection('cloud_attempts');
    const existing = await col.findOne({ emailNormalized });

    if (existing) {
      if (existing.status === 'completed' || existing.status === 'terminated') {
        return res.status(200).json({
          allowed: false,
          status: existing.status,
          result: {
            studentName: existing.studentName,
            email: existing.email,
            status: existing.status,
            reviewStatus: existing.reviewStatus || 'pending_review',
            cloudScore: existing.cloudScore || 0,
            awsScore: existing.awsScore || 0,
            iamScore: existing.iamScore || 0,
            mcqScore: existing.mcqScore || 0,
            descriptiveScore: existing.descriptiveScore,
            finalScore: existing.finalScore,
            totalScore: existing.totalScore,
            maxTotalScore: CLOUD_MAX_TOTAL,
            violations: existing.violations || 0,
            timeUp: Boolean(existing.timeUp),
            terminatedReason: existing.terminatedReason || null,
            submittedAt: existing.submittedAt
          }
        });
      }

      return res.json({
        allowed: true,
        resumed: true,
        sessionToken: existing.sessionToken,
        student: { name: existing.studentName, email: existing.email },
        state: {
          currentSection: existing.currentSection || 1,
          mcqAnswers: existing.mcqAnswers || {},
          descriptiveAnswers: existing.descriptiveAnswers || {},
          finalAnswer: existing.finalAnswer || '',
          remainingSeconds: computeCloudRemaining(existing),
          violations: existing.violations || 0,
          maxAllowedSwitches: MAX_ALLOWED_SWITCHES
        },
        questions: getClientCloudQuestions()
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
      reviewStatus: 'pending_review',
      currentSection: 1,
      mcqAnswers: {},
      descriptiveAnswers: {},
      finalAnswer: '',
      cloudScore: 0,
      awsScore: 0,
      iamScore: 0,
      mcqScore: 0,
      descriptiveMarksMap: {},
      descriptiveScore: null,
      finalScore: null,
      totalScore: 0,
      maxTotalScore: CLOUD_MAX_TOTAL,
      percentage: 0,
      trainerFeedback: '',
      violations: 0,
      violationLogs: [],
      timeUp: false,
      terminatedReason: null,
      startedAt: now,
      updatedAt: now,
      submittedAt: null,
      gradedAt: null
    };

    await col.insertOne(newAttempt);

    return res.status(201).json({
      allowed: true,
      resumed: false,
      sessionToken,
      student: { name: newAttempt.studentName, email: newAttempt.email },
      state: {
        currentSection: 1,
        mcqAnswers: {},
        descriptiveAnswers: {},
        finalAnswer: '',
        remainingSeconds: CLOUD_EXAM_DURATION_SECONDS,
        violations: 0,
        maxAllowedSwitches: MAX_ALLOWED_SWITCHES
      },
      questions: getClientCloudQuestions()
    });
  } catch (err) {
    console.error('Error in /api/cloud-exam/start:', err);
    return res.status(500).json({ error: 'Unable to start Cloud Exam right now.' });
  }
});

app.post('/api/cloud-exam/save-progress', async (req, res) => {
  try {
    const { sessionToken, currentSection, mcqAnswers, descriptiveAnswers, finalAnswer } = req.body || {};
    if (!sessionToken) return res.status(400).json({ error: 'Missing session token.' });

    const db = getDB();
    const col = db.collection('cloud_attempts');
    const attempt = await col.findOne({ sessionToken });
    if (!attempt) return res.status(404).json({ error: 'Exam session not found.' });
    if (attempt.status !== 'in_progress') {
      return res.json({ status: attempt.status, locked: true });
    }

    const update = { updatedAt: new Date() };
    if ([1, 2, 3, 4, 5].includes(Number(currentSection))) {
      update.currentSection = Number(currentSection);
    }
    if (mcqAnswers && typeof mcqAnswers === 'object') {
      update.mcqAnswers = mcqAnswers;
    }
    if (descriptiveAnswers && typeof descriptiveAnswers === 'object') {
      const cleaned = {};
      for (const q of DESCRIPTIVE_QUESTIONS) {
        if (typeof descriptiveAnswers[q.id] === 'string') {
          cleaned[q.id] = descriptiveAnswers[q.id].slice(0, 15000);
        }
      }
      update.descriptiveAnswers = cleaned;
    }
    if (typeof finalAnswer === 'string') {
      update.finalAnswer = finalAnswer.slice(0, 30000);
    }

    await col.updateOne({ _id: attempt._id }, { $set: update });
    return res.json({
      ok: true,
      status: 'in_progress',
      remainingSeconds: computeCloudRemaining(attempt)
    });
  } catch (err) {
    console.error('Error in /api/cloud-exam/save-progress:', err);
    return res.status(500).json({ error: 'Failed to save progress.' });
  }
});

app.post('/api/cloud-exam/violation', async (req, res) => {
  try {
    const { sessionToken, reason } = req.body || {};
    if (!sessionToken) return res.status(400).json({ error: 'Missing session token.' });

    const db = getDB();
    const col = db.collection('cloud_attempts');
    const attempt = await col.findOne({ sessionToken });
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
      $set: { violations: newViolations, updatedAt: new Date() },
      $push: { violationLogs: logEntry }
    };

    if (exceeded) {
      updateDoc.$set.status = 'terminated';
      updateDoc.$set.reviewStatus = 'terminated';
      updateDoc.$set.cloudScore = 0;
      updateDoc.$set.awsScore = 0;
      updateDoc.$set.iamScore = 0;
      updateDoc.$set.mcqScore = 0;
      updateDoc.$set.descriptiveScore = 0;
      updateDoc.$set.finalScore = 0;
      updateDoc.$set.totalScore = 0;
      updateDoc.$set.percentage = 0;
      updateDoc.$set.terminatedReason = 'More than 3 tab/window switches detected in Proctor Mode';
      updateDoc.$set.submittedAt = new Date();
    }

    await col.updateOne({ _id: attempt._id }, updateDoc);

    return res.json({
      terminated: exceeded,
      violations: newViolations,
      maxAllowed: MAX_ALLOWED_SWITCHES,
      totalScore: exceeded ? 0 : undefined
    });
  } catch (err) {
    console.error('Error in /api/cloud-exam/violation:', err);
    return res.status(500).json({ error: 'Failed to record violation.' });
  }
});

app.post('/api/cloud-exam/submit', async (req, res) => {
  try {
    const { sessionToken, mcqAnswers, descriptiveAnswers, finalAnswer, timeUp } = req.body || {};
    if (!sessionToken) return res.status(400).json({ error: 'Missing session token.' });

    const db = getDB();
    const col = db.collection('cloud_attempts');
    const attempt = await col.findOne({ sessionToken });
    if (!attempt) return res.status(404).json({ error: 'Exam session not found.' });

    if (attempt.status === 'terminated' || attempt.status === 'completed') {
      return res.json({
        studentName: attempt.studentName,
        email: attempt.email,
        status: attempt.status,
        reviewStatus: attempt.reviewStatus || 'pending_review',
        cloudScore: attempt.cloudScore || 0,
        awsScore: attempt.awsScore || 0,
        iamScore: attempt.iamScore || 0,
        mcqScore: attempt.mcqScore || 0,
        descriptiveScore: attempt.descriptiveScore,
        finalScore: attempt.finalScore,
        totalScore: attempt.totalScore,
        maxTotalScore: CLOUD_MAX_TOTAL,
        violations: attempt.violations || 0,
        timeUp: Boolean(attempt.timeUp),
        terminatedReason: attempt.terminatedReason || null,
        submittedAt: attempt.submittedAt
      });
    }

    const finalMcqs = mcqAnswers && typeof mcqAnswers === 'object' ? mcqAnswers : attempt.mcqAnswers || {};
    const finalDescRaw = descriptiveAnswers && typeof descriptiveAnswers === 'object'
      ? descriptiveAnswers
      : attempt.descriptiveAnswers || {};
    const finalDesc = {};
    for (const q of DESCRIPTIVE_QUESTIONS) {
      finalDesc[q.id] = typeof finalDescRaw[q.id] === 'string' ? finalDescRaw[q.id].slice(0, 15000) : '';
    }
    const finalMain = typeof finalAnswer === 'string'
      ? finalAnswer.slice(0, 30000)
      : attempt.finalAnswer || '';

    const mcqScores = gradeCloudMcqs(finalMcqs);
    const now = new Date();
    const percentage = Number(((mcqScores.mcqTotal / CLOUD_MAX_TOTAL) * 100).toFixed(1));

    await col.updateOne(
      { _id: attempt._id },
      {
        $set: {
          status: 'completed',
          reviewStatus: 'pending_review',
          mcqAnswers: finalMcqs,
          descriptiveAnswers: finalDesc,
          finalAnswer: finalMain,
          cloudScore: mcqScores.cloudScore,
          awsScore: mcqScores.awsScore,
          iamScore: mcqScores.iamScore,
          mcqScore: mcqScores.mcqTotal,
          totalScore: mcqScores.mcqTotal, // Updates once trainer grades descriptive + final
          percentage,
          timeUp: Boolean(timeUp),
          submittedAt: now,
          updatedAt: now
        }
      }
    );

    return res.json({
      studentName: attempt.studentName,
      email: attempt.email,
      status: 'completed',
      reviewStatus: 'pending_review',
      cloudScore: mcqScores.cloudScore,
      awsScore: mcqScores.awsScore,
      iamScore: mcqScores.iamScore,
      mcqScore: mcqScores.mcqTotal,
      descriptiveScore: null,
      finalScore: null,
      totalScore: mcqScores.mcqTotal,
      maxTotalScore: CLOUD_MAX_TOTAL,
      violations: attempt.violations || 0,
      timeUp: Boolean(timeUp),
      submittedAt: now
    });
  } catch (err) {
    console.error('Error in /api/cloud-exam/submit:', err);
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

// ---------- Admin API (Exam Settings & Cloud/AWS/IAM Grading) ----------
app.get('/api/admin/settings', requireAdmin, async (req, res) => {
  try {
    res.json(await getExamSettings());
  } catch (err) {
    console.error('Error loading settings:', err);
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

app.patch('/api/admin/settings', requireAdmin, async (req, res) => {
  try {
    const update = { updatedAt: new Date() };
    if (typeof req.body?.grammarExamLocked === 'boolean') {
      update.grammarExamLocked = req.body.grammarExamLocked;
    }
    if (typeof req.body?.grammarLockMessage === 'string' && req.body.grammarLockMessage.trim()) {
      update.grammarLockMessage = req.body.grammarLockMessage.trim().slice(0, 120);
    }
    if (typeof req.body?.cloudExamLocked === 'boolean') {
      update.cloudExamLocked = req.body.cloudExamLocked;
    }
    if (typeof req.body?.cloudLockMessage === 'string' && req.body.cloudLockMessage.trim()) {
      update.cloudLockMessage = req.body.cloudLockMessage.trim().slice(0, 120);
    }

    const db = getDB();
    await db.collection('exam_settings').updateOne(
      { _id: 'config' },
      { $set: update },
      { upsert: true }
    );
    res.json(await getExamSettings());
  } catch (err) {
    console.error('Error updating settings:', err);
    res.status(500).json({ error: 'Failed to update settings.' });
  }
});

app.get('/api/admin/cloud-attempts', requireAdmin, async (req, res) => {
  try {
    const db = getDB();
    const attempts = await db
      .collection('cloud_attempts')
      .find({}, { projection: { sessionToken: 0, mcqAnswers: 0, descriptiveAnswers: 0, finalAnswer: 0 } })
      .sort({ updatedAt: -1 })
      .toArray();

    const finished = attempts.filter((a) => a.status === 'completed' || a.status === 'terminated');
    const completedCount = attempts.filter((a) => a.status === 'completed').length;
    const terminatedCount = attempts.filter((a) => a.status === 'terminated').length;
    const pendingReviewCount = attempts.filter(
      (a) => a.status === 'completed' && a.reviewStatus !== 'graded'
    ).length;

    const avgScore = finished.length
      ? Number((finished.reduce((sum, a) => sum + (a.totalScore || 0), 0) / finished.length).toFixed(1))
      : 0;
    const highestScore = finished.length ? Math.max(...finished.map((a) => a.totalScore || 0)) : 0;

    res.json({
      stats: {
        totalStudents: attempts.length,
        completedCount,
        terminatedCount,
        pendingReviewCount,
        avgScore,
        highestScore,
        maxTotalScore: CLOUD_MAX_TOTAL
      },
      attempts: attempts.map((a) => ({
        id: a._id.toString(),
        studentName: a.studentName,
        email: a.email,
        status: a.status,
        reviewStatus: a.reviewStatus || 'pending_review',
        cloudScore: a.cloudScore || 0,
        awsScore: a.awsScore || 0,
        iamScore: a.iamScore || 0,
        mcqScore: a.mcqScore || 0,
        descriptiveScore: a.descriptiveScore ?? null,
        finalScore: a.finalScore ?? null,
        totalScore: a.totalScore || 0,
        maxTotalScore: CLOUD_MAX_TOTAL,
        percentage: a.percentage || 0,
        violations: a.violations || 0,
        timeUp: Boolean(a.timeUp),
        startedAt: a.startedAt,
        submittedAt: a.submittedAt,
        updatedAt: a.updatedAt
      }))
    });
  } catch (err) {
    console.error('Error in /api/admin/cloud-attempts:', err);
    res.status(500).json({ error: 'Failed to load Cloud Exam attempts.' });
  }
});

app.get('/api/admin/cloud-attempts/:id', requireAdmin, async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid attempt ID.' });
    }
    const db = getDB();
    const attempt = await db.collection('cloud_attempts').findOne({ _id: new ObjectId(req.params.id) });
    if (!attempt) return res.status(404).json({ error: 'Student attempt not found.' });

    const mcqBreakdown = ALL_MCQS.map((q, idx) => {
      const raw = attempt.mcqAnswers?.[q.id];
      let chosenLabels = [];
      let isCorrect = false;
      if (q.type === 'multi') {
        const sel = Array.isArray(raw) ? [...new Set(raw.map(Number).filter(Number.isInteger))].sort((a, b) => a - b) : [];
        chosenLabels = sel.map((i) => q.options[i]).filter(Boolean);
        isCorrect = sel.length === q.correctIndices.length && sel.every((v, i) => v === q.correctIndices[i]);
      } else {
        const num = raw !== undefined && raw !== null && raw !== '' ? Number(raw) : NaN;
        if (Number.isInteger(num) && q.options[num]) chosenLabels = [q.options[num]];
        isCorrect = Number.isInteger(num) && num === q.correctIndices[0];
      }
      return {
        number: idx + 1,
        section: q.section,
        type: q.type,
        question: q.question,
        studentAnswer: chosenLabels.join(' | ') || null,
        correctAnswer: q.correctIndices.map((i) => q.options[i]).join(' | '),
        isCorrect
      };
    });

    const descriptiveItems = DESCRIPTIVE_QUESTIONS.map((q) => ({
      id: q.id,
      number: q.number,
      title: q.title,
      question: q.question,
      maxMarks: q.maxMarks,
      answer: attempt.descriptiveAnswers?.[q.id] || '',
      assignedMarks: attempt.descriptiveMarksMap?.[q.id] ?? ''
    }));

    res.json({
      id: attempt._id.toString(),
      studentName: attempt.studentName,
      email: attempt.email,
      deviceInfo: attempt.deviceInfo || '',
      status: attempt.status,
      reviewStatus: attempt.reviewStatus || 'pending_review',
      cloudScore: attempt.cloudScore || 0,
      awsScore: attempt.awsScore || 0,
      iamScore: attempt.iamScore || 0,
      mcqScore: attempt.mcqScore || 0,
      descriptiveScore: attempt.descriptiveScore ?? null,
      finalScore: attempt.finalScore ?? null,
      totalScore: attempt.totalScore || 0,
      maxTotalScore: CLOUD_MAX_TOTAL,
      percentage: attempt.percentage || 0,
      trainerFeedback: attempt.trainerFeedback || '',
      violations: attempt.violations || 0,
      violationLogs: attempt.violationLogs || [],
      timeUp: Boolean(attempt.timeUp),
      terminatedReason: attempt.terminatedReason || null,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      descriptiveItems,
      finalQuestion: {
        ...FINAL_MAIN_QUESTION,
        answer: attempt.finalAnswer || '',
        assignedMarks: attempt.finalScore ?? ''
      },
      mcqBreakdown
    });
  } catch (err) {
    console.error('Error in /api/admin/cloud-attempts/:id:', err);
    res.status(500).json({ error: 'Failed to load Cloud Exam attempt details.' });
  }
});

app.patch('/api/admin/cloud-attempts/:id/grade', requireAdmin, async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid attempt ID.' });
    }
    const db = getDB();
    const col = db.collection('cloud_attempts');
    const attempt = await col.findOne({ _id: new ObjectId(req.params.id) });
    if (!attempt) return res.status(404).json({ error: 'Student attempt not found.' });
    if (attempt.status !== 'completed') {
      return res.status(400).json({ error: 'Only completed exams can be graded by the Trainer.' });
    }

    const incomingDesc = req.body?.descriptiveMarksMap || {};
    const descriptiveMarksMap = {};
    let descriptiveScore = 0;

    for (const q of DESCRIPTIVE_QUESTIONS) {
      const val = Number(incomingDesc[q.id]);
      if (!Number.isFinite(val) || val < 0 || val > q.maxMarks) {
        return res.status(400).json({ error: `Marks for Question ${q.number} must be between 0 and ${q.maxMarks}.` });
      }
      const rounded = Math.round(val * 2) / 2;
      descriptiveMarksMap[q.id] = rounded;
      descriptiveScore += rounded;
    }

    const finalVal = Number(req.body?.finalScore);
    if (!Number.isFinite(finalVal) || finalVal < 0 || finalVal > FINAL_MAIN_QUESTION.maxMarks) {
      return res.status(400).json({ error: `Final Question marks must be between 0 and ${FINAL_MAIN_QUESTION.maxMarks}.` });
    }
    const finalScore = Math.round(finalVal * 2) / 2;
    const trainerFeedback = String(req.body?.trainerFeedback || '').slice(0, 2000);

    const totalScore = Number(((attempt.mcqScore || 0) + descriptiveScore + finalScore).toFixed(1));
    const percentage = Number(((totalScore / CLOUD_MAX_TOTAL) * 100).toFixed(1));

    await col.updateOne(
      { _id: attempt._id },
      {
        $set: {
          descriptiveMarksMap,
          descriptiveScore,
          finalScore,
          totalScore,
          percentage,
          trainerFeedback,
          reviewStatus: 'graded',
          gradedAt: new Date(),
          updatedAt: new Date()
        }
      }
    );

    res.json({
      ok: true,
      reviewStatus: 'graded',
      descriptiveScore,
      finalScore,
      totalScore,
      percentage
    });
  } catch (err) {
    console.error('Error grading Cloud Exam attempt:', err);
    res.status(500).json({ error: 'Failed to save Trainer marks.' });
  }
});

app.delete('/api/admin/cloud-attempts/:id', requireAdmin, async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid attempt ID.' });
    }
    const db = getDB();
    const result = await db.collection('cloud_attempts').deleteOne({ _id: new ObjectId(req.params.id) });
    if (!result.deletedCount) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Error deleting Cloud attempt:', err);
    res.status(500).json({ error: 'Failed to delete attempt.' });
  }
});

app.get('/api/admin/cloud-export-csv', requireAdmin, async (req, res) => {
  try {
    const db = getDB();
    const attempts = await db.collection('cloud_attempts').find({}).sort({ updatedAt: -1 }).toArray();

    const csvEscape = (val) => {
      let s = String(val ?? '');
      if (/^[=+\-@]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Student Name',
      'Email',
      'Status',
      'Review Status',
      'Cloud MCQ (/10)',
      'AWS Intro MCQ (/10)',
      'IAM MCQ (/20)',
      'MCQ Total (/40)',
      '5x5 Descriptive (/25)',
      'Final 25-Mark (/25)',
      'Total Marks (/90)',
      'Percentage (%)',
      'Tab Switches',
      'Auto-Submitted TimeUp',
      'Submitted At'
    ];

    const rows = attempts.map((a) => [
      a.studentName,
      a.email,
      a.status,
      a.reviewStatus || 'pending_review',
      a.cloudScore || 0,
      a.awsScore || 0,
      a.iamScore || 0,
      a.mcqScore || 0,
      a.descriptiveScore ?? 'Pending',
      a.finalScore ?? 'Pending',
      a.totalScore || 0,
      a.percentage || 0,
      a.violations || 0,
      a.timeUp ? 'Yes' : 'No',
      a.submittedAt ? new Date(a.submittedAt).toISOString() : ''
    ].map(csvEscape).join(','));

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="cloud-aws-iam-exam-marks.csv"');
    res.send([headers.map(csvEscape).join(','), ...rows].join('\r\n'));
  } catch (err) {
    console.error('Error exporting Cloud CSV:', err);
    res.status(500).json({ error: 'Failed to export CSV.' });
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
