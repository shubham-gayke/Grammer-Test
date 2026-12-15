(() => {
  const PAGE_SIZE = 5;
  const STORAGE_KEY = 'cloud_exam_session';

  const lockedView = document.getElementById('cloud-locked-view');
  const lockHeading = document.getElementById('cloud-lock-heading');
  const entryView = document.getElementById('entry-view');
  const examView = document.getElementById('exam-view');
  const resultView = document.getElementById('result-view');

  const entryForm = document.getElementById('entry-form');
  const entryAlert = document.getElementById('entry-alert');
  const startExamBtn = document.getElementById('start-exam-btn');

  const topbarSectionLabel = document.getElementById('topbar-section-label');
  const topbarStudentName = document.getElementById('topbar-student-name');
  const violationBadge = document.getElementById('violation-badge');
  const violationCountEl = document.getElementById('violation-count');
  const topbarTimer = document.getElementById('topbar-timer');
  const topbarTimerText = document.getElementById('topbar-timer-text');
  const overallProgressBar = document.getElementById('overall-progress-bar');

  const secTabBtns = document.querySelectorAll('.sec-tab-btn');
  const mcqSection = document.getElementById('mcq-section');
  const mcqSecBadge = document.getElementById('mcq-sec-badge');
  const mcqSecHeading = document.getElementById('mcq-sec-heading');
  const mcqSecDesc = document.getElementById('mcq-sec-desc');
  const mcqAnsweredBadge = document.getElementById('mcq-answered-badge');
  const mcqPills = document.getElementById('mcq-pills');
  const mcqContainer = document.getElementById('mcq-questions-container');

  const descriptiveSection = document.getElementById('descriptive-section');
  const descriptiveContainer = document.getElementById('descriptive-container');

  const finalSection = document.getElementById('final-section');
  const finalQuestionPrompt = document.getElementById('final-question-prompt');
  const finalAnswerInput = document.getElementById('final-answer-input');
  const finalWordCount = document.getElementById('final-word-count');
  const autosaveStatus = document.getElementById('autosave-status');

  const prevBtn = document.getElementById('prev-btn');
  const nextBtn = document.getElementById('next-btn');
  const bottomIndicator = document.getElementById('bottom-page-indicator');

  const warningDialog = document.getElementById('warning-dialog');
  const warningTitle = document.getElementById('warning-title');
  const warningBody = document.getElementById('warning-body');
  const warningCounterBanner = document.getElementById('warning-counter-banner');

  const confirmSubmitDialog = document.getElementById('confirm-submit-dialog');
  const submitModalSummary = document.getElementById('submit-modal-summary');
  const resultCard = document.getElementById('result-card');

  let sessionToken = null;
  let student = null;
  let questions = null;
  let currentSection = 1; // 1=Cloud, 2=AWS, 3=IAM, 4=Descriptive 5x5, 5=Final 25M
  let mcqPage = { 1: 0, 2: 0, 3: 0 };

  let mcqAnswers = {};
  let descriptiveAnswers = {};
  let finalAnswer = '';
  let remainingSeconds = 7200;
  let timerInterval = null;
  let autosaveTimer = null;
  let submitting = false;

  function formatHMS(secs) {
    const s = Math.max(0, Math.floor(secs));
    const hh = String(Math.floor(s / 3600)).padStart(2, '0');
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  function countWords(text) {
    return String(text || '').trim().split(/\s+/).filter((w) => /[a-zA-Z0-9]/.test(w)).length;
  }

  function getMcqsForSection(sec) {
    if (sec === 1) return questions.cloudMcqs;
    if (sec === 2) return questions.awsMcqs;
    return questions.iamMcqs;
  }

  function isMcqAnswered(q) {
    const val = mcqAnswers[q.id];
    if (q.type === 'multi') return Array.isArray(val) && val.length > 0;
    return val !== undefined && val !== null && val !== '';
  }

  function updateOverallProgress() {
    const allMcqs = [...questions.cloudMcqs, ...questions.awsMcqs, ...questions.iamMcqs];
    const mcqDone = allMcqs.filter(isMcqAnswered).length;
    const descDone = questions.descriptiveQuestions.filter((q) => countWords(descriptiveAnswers[q.id]) >= 5).length;
    const finalDone = countWords(finalAnswer) >= 10 ? 1 : 0;
    const pct = Math.round(((mcqDone + descDone + finalDone) / 46) * 100);
    overallProgressBar.style.width = `${Math.max(4, pct)}%`;
  }

  function updateViolationUI(count) {
    violationCountEl.textContent = String(count);
    violationBadge.classList.remove('text-bg-secondary', 'text-bg-warning', 'text-bg-danger');
    if (count === 0) violationBadge.classList.add('text-bg-secondary');
    else if (count < 3) violationBadge.classList.add('text-bg-warning');
    else violationBadge.classList.add('text-bg-danger');
  }

  function showWarningModal(data) {
    const count = data.violations || 1;
    if (count === 1) {
      warningTitle.textContent = 'Strict Proctor Warning (1 of 3)';
      warningBody.textContent = 'Tab or window switch detected. Staying on the exam screen is mandatory.';
      warningCounterBanner.textContent = 'Warning #1: 2 switches remaining before exceeding the limit (0 marks).';
    } else if (count === 2) {
      warningTitle.textContent = 'Strict Proctor Warning (2 of 3)';
      warningBody.textContent = 'Second tab/app switch detected! Do not leave this exam page.';
      warningCounterBanner.textContent = 'Warning #2: Only 1 switch remaining before final limit!';
    } else {
      warningTitle.textContent = 'Final Limit Reached (3 of 3)';
      warningBody.textContent = 'You reached 3 switches. One more switch will immediately terminate your exam with 0 marks.';
      warningCounterBanner.textContent = 'CRITICAL: Next switch = Immediate Termination & 0 Marks!';
    }
    if (!warningDialog.open) warningDialog.showModal();
  }

  async function saveProgress() {
    if (!sessionToken || submitting) return;
    if (autosaveStatus) autosaveStatus.textContent = 'Saving...';
    try {
      const res = await fetch('/api/cloud-exam/save-progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken,
          currentSection,
          mcqAnswers,
          descriptiveAnswers,
          finalAnswer
        })
      });
      const data = await res.json();
      if (data.status === 'terminated') {
        window.ExamProctor.stop();
        renderResult({
          studentName: student.name,
          email: student.email,
          status: 'terminated',
          totalScore: 0,
          maxTotalScore: questions.maxScores.total,
          violations: 4,
          terminatedReason: 'Exceeded maximum allowed tab/window switches (>3)'
        });
        return;
      }
      if (typeof data.remainingSeconds === 'number') {
        remainingSeconds = data.remainingSeconds;
      }
      if (autosaveStatus) autosaveStatus.textContent = 'Saved';
    } catch {
      if (autosaveStatus) autosaveStatus.textContent = 'Offline (queued)';
    }
  }

  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(saveProgress, 900);
  }

  function startCountdown() {
    clearInterval(timerInterval);
    const syncDisplay = () => {
      topbarTimerText.textContent = formatHMS(remainingSeconds);
      const urgent = remainingSeconds <= 300; // Last 5 minutes pulse red
      topbarTimer.classList.toggle('is-urgent', urgent);
      if (urgent) {
        topbarTimer.classList.remove('text-bg-warning', 'text-dark');
        topbarTimer.classList.add('text-bg-danger', 'text-white');
      }
    };
    syncDisplay();
    timerInterval = setInterval(() => {
      remainingSeconds -= 1;
      syncDisplay();
      if (remainingSeconds <= 0) {
        clearInterval(timerInterval);
        submitExam(true);
      }
    }, 1000);
  }

  function renderMcqSection() {
    const list = getMcqsForSection(currentSection);
    const page = mcqPage[currentSection] || 0;
    const startIdx = page * PAGE_SIZE;
    const slice = list.slice(startIdx, startIdx + PAGE_SIZE);

    const meta = {
      1: { badge: 'Section 1 • 10 Marks', title: 'Cloud Computing MCQs', desc: 'Questions marked Multi-Select use checkboxes—select all correct options!' },
      2: { badge: 'Section 2 • 10 Marks', title: 'AWS Introduction MCQs', desc: 'Choose the most accurate answer for each AWS fundamentals question.' },
      3: { badge: 'Section 3 • 20 Marks', title: 'AWS IAM Service MCQs', desc: 'Users, Groups, Policy Types (AWS Managed, Customer Managed, Inline), JSON & Visual Editor.' }
    }[currentSection];

    mcqSecBadge.textContent = meta.badge;
    mcqSecHeading.textContent = meta.title;
    mcqSecDesc.textContent = meta.desc;

    const answeredCount = list.filter(isMcqAnswered).length;
    mcqAnsweredBadge.textContent = `${answeredCount} / ${list.length} answered`;

    // Pills
    const pillNodes = list.map((q, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'q-pill';
      if (isMcqAnswered(q)) btn.classList.add('is-answered');
      if (idx >= startIdx && idx < startIdx + PAGE_SIZE) btn.classList.add('is-current');
      btn.textContent = String(idx + 1);
      btn.addEventListener('click', () => {
        mcqPage[currentSection] = Math.floor(idx / PAGE_SIZE);
        renderMcqSection();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      return btn;
    });
    mcqPills.replaceChildren(...pillNodes);

    // Question cards
    const cards = slice.map((q, offset) => {
      const num = startIdx + offset + 1;
      const card = document.createElement('article');
      card.className = 'question-card';
      if (isMcqAnswered(q)) card.classList.add('answered');

      const fieldset = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.className = 'fs-6 fw-semibold mb-3';

      const headerRow = document.createElement('div');
      headerRow.className = 'd-flex align-items-center justify-content-between flex-wrap gap-2 mb-2';

      const leftGrp = document.createElement('div');
      leftGrp.className = 'd-flex align-items-center gap-2';
      const qBadge = document.createElement('span');
      qBadge.className = 'q-badge';
      qBadge.textContent = `Q${num}`;

      const typeBadge = document.createElement('span');
      typeBadge.className = q.type === 'multi'
        ? 'badge text-bg-info text-dark'
        : 'badge text-bg-light border text-secondary';
      typeBadge.textContent = q.type === 'multi' ? 'Multi-Select (Checkboxes)' : 'Single Choice';
      leftGrp.append(qBadge, typeBadge);

      const markBadge = document.createElement('span');
      markBadge.className = 'small text-muted';
      markBadge.textContent = '1 Mark';

      headerRow.append(leftGrp, markBadge);
      legend.appendChild(headerRow);

      const qText = document.createElement('div');
      qText.textContent = q.question;
      legend.appendChild(qText);
      fieldset.appendChild(legend);

      const optsWrap = document.createElement('div');
      optsWrap.className = 'd-flex flex-column gap-2';
      const letters = ['A', 'B', 'C', 'D'];

      q.options.forEach((optText, optIdx) => {
        const label = document.createElement('label');
        label.className = 'option-card';

        const input = document.createElement('input');
        input.type = q.type === 'multi' ? 'checkbox' : 'radio';
        input.name = `q-${q.id}`;
        input.value = String(optIdx);

        if (q.type === 'multi') {
          const currentArr = Array.isArray(mcqAnswers[q.id]) ? mcqAnswers[q.id] : [];
          input.checked = currentArr.includes(optIdx);
          input.addEventListener('change', () => {
            const set = new Set(Array.isArray(mcqAnswers[q.id]) ? mcqAnswers[q.id] : []);
            if (input.checked) set.add(optIdx);
            else set.delete(optIdx);
            mcqAnswers[q.id] = [...set].sort((a, b) => a - b);
            card.classList.toggle('answered', isMcqAnswered(q));
            mcqAnsweredBadge.textContent = `${list.filter(isMcqAnswered).length} / ${list.length} answered`;
            updateOverallProgress();
            renderPillsOnly();
            scheduleAutosave();
          });
        } else {
          input.checked = Number(mcqAnswers[q.id]) === optIdx;
          input.addEventListener('change', () => {
            mcqAnswers[q.id] = optIdx;
            card.classList.add('answered');
            mcqAnsweredBadge.textContent = `${list.filter(isMcqAnswered).length} / ${list.length} answered`;
            updateOverallProgress();
            renderPillsOnly();
            scheduleAutosave();
          });
        }

        const span = document.createElement('span');
        span.textContent = `${letters[optIdx]}. ${optText}`;
        label.append(input, span);
        optsWrap.appendChild(label);
      });

      fieldset.appendChild(optsWrap);
      card.appendChild(fieldset);
      return card;
    });

    function renderPillsOnly() {
      const updated = list.map((q, idx) => {
        const btn = mcqPills.children[idx];
        if (!btn) return;
        btn.classList.toggle('is-answered', isMcqAnswered(q));
      });
      return updated;
    }

    mcqContainer.replaceChildren(...cards);
    updateOverallProgress();
    updateNavControls();
  }

  function renderDescriptiveSection() {
    const nodes = questions.descriptiveQuestions.map((q) => {
      const card = document.createElement('article');
      card.className = 'question-card';
      if (countWords(descriptiveAnswers[q.id]) >= 5) card.classList.add('answered');

      const header = document.createElement('div');
      header.className = 'd-flex justify-content-between align-items-center flex-wrap gap-2 mb-2';
      const badge = document.createElement('span');
      badge.className = 'q-badge';
      badge.textContent = `Q${q.number}`;
      const marks = document.createElement('span');
      marks.className = 'badge text-bg-warning text-dark';
      marks.textContent = `${q.maxMarks} Marks • Trainer Checked`;
      header.append(badge, marks);

      const title = document.createElement('h2');
      title.className = 'h6 fw-bold mb-1';
      title.textContent = q.title;

      const prompt = document.createElement('p');
      prompt.className = 'small text-secondary mb-3';
      prompt.style.whiteSpace = 'pre-line';
      prompt.textContent = q.question;

      const labelRow = document.createElement('div');
      labelRow.className = 'd-flex justify-content-between align-items-center mb-1';
      const lbl = document.createElement('label');
      lbl.className = 'form-label small fw-semibold mb-0';
      lbl.setAttribute('for', `desc-${q.id}`);
      lbl.textContent = 'Your Answer (in your own words)';
      const wc = document.createElement('span');
      wc.className = 'small text-muted';
      wc.textContent = `${countWords(descriptiveAnswers[q.id])} words`;
      labelRow.append(lbl, wc);

      const textarea = document.createElement('textarea');
      textarea.id = `desc-${q.id}`;
      textarea.className = 'form-control';
      textarea.rows = 6;
      textarea.maxLength = 15000;
      textarea.placeholder = 'Write your explanation clearly here...';
      textarea.value = descriptiveAnswers[q.id] || '';
      textarea.addEventListener('input', () => {
        descriptiveAnswers[q.id] = textarea.value;
        wc.textContent = `${countWords(textarea.value)} words`;
        card.classList.toggle('answered', countWords(textarea.value) >= 5);
        updateOverallProgress();
        scheduleAutosave();
      });

      card.append(header, title, prompt, labelRow, textarea);
      return card;
    });

    descriptiveContainer.replaceChildren(...nodes);
    updateOverallProgress();
    updateNavControls();
  }

  function renderFinalSection() {
    finalQuestionPrompt.textContent = questions.finalQuestion.question;
    finalAnswerInput.value = finalAnswer || '';
    finalWordCount.textContent = `${countWords(finalAnswer)} words`;
    updateOverallProgress();
    updateNavControls();
  }

  function switchSection(sec) {
    currentSection = sec;
    secTabBtns.forEach((btn) => {
      const bSec = Number(btn.dataset.sec);
      btn.className = bSec === sec
        ? 'btn btn-sm btn-primary sec-tab-btn fw-semibold'
        : 'btn btn-sm btn-outline-secondary sec-tab-btn';
    });

    const labels = {
      1: 'Section 1 of 5 • Cloud Computing',
      2: 'Section 2 of 5 • AWS Introduction',
      3: 'Section 3 of 5 • AWS IAM Service',
      4: 'Section 4 of 5 • Written Questions (5×5)',
      5: 'Section 5 of 5 • Final Question (25 Marks)'
    };
    topbarSectionLabel.textContent = labels[sec];

    mcqSection.classList.toggle('d-none', sec > 3);
    descriptiveSection.classList.toggle('d-none', sec !== 4);
    finalSection.classList.toggle('d-none', sec !== 5);

    if (sec <= 3) renderMcqSection();
    else if (sec === 4) renderDescriptiveSection();
    else renderFinalSection();

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateNavControls() {
    if (currentSection <= 3) {
      const list = getMcqsForSection(currentSection);
      const totalPages = Math.ceil(list.length / PAGE_SIZE);
      const page = mcqPage[currentSection] || 0;

      prevBtn.disabled = currentSection === 1 && page === 0;
      prevBtn.innerHTML = '<i class="bi bi-arrow-left me-1" aria-hidden="true"></i> Previous';
      bottomIndicator.textContent = `Sec ${currentSection} • Page ${page + 1}/${totalPages}`;

      nextBtn.className = 'btn btn-primary fw-semibold px-3';
      nextBtn.innerHTML = page < totalPages - 1
        ? 'Next <i class="bi bi-arrow-right ms-1" aria-hidden="true"></i>'
        : `Go to Sec ${currentSection + 1} <i class="bi bi-arrow-right ms-1" aria-hidden="true"></i>`;
    } else if (currentSection === 4) {
      prevBtn.disabled = false;
      prevBtn.innerHTML = '<i class="bi bi-arrow-left me-1" aria-hidden="true"></i> Sec 3 (IAM)';
      bottomIndicator.textContent = 'Sec 4 • 5 Written Questions';
      nextBtn.className = 'btn btn-warning text-dark fw-semibold px-3';
      nextBtn.innerHTML = 'Final Question (25M) <i class="bi bi-arrow-right ms-1" aria-hidden="true"></i>';
    } else {
      prevBtn.disabled = false;
      prevBtn.innerHTML = '<i class="bi bi-arrow-left me-1" aria-hidden="true"></i> Sec 4 (Written)';
      bottomIndicator.textContent = 'Sec 5 • Final 25-Mark';
      nextBtn.className = 'btn btn-success fw-semibold px-3';
      nextBtn.innerHTML = '<i class="bi bi-check2-circle me-1" aria-hidden="true"></i> Submit Exam';
    }
  }

  secTabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchSection(Number(btn.dataset.sec));
      scheduleAutosave();
    });
  });

  prevBtn.addEventListener('click', () => {
    if (currentSection <= 3) {
      if (mcqPage[currentSection] > 0) {
        mcqPage[currentSection] -= 1;
        renderMcqSection();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (currentSection > 1) {
        const prevSec = currentSection - 1;
        mcqPage[prevSec] = Math.ceil(getMcqsForSection(prevSec).length / PAGE_SIZE) - 1;
        switchSection(prevSec);
      }
    } else if (currentSection === 4) {
      mcqPage[3] = Math.ceil(getMcqsForSection(3).length / PAGE_SIZE) - 1;
      switchSection(3);
    } else {
      switchSection(4);
    }
  });

  nextBtn.addEventListener('click', () => {
    if (currentSection <= 3) {
      const totalPages = Math.ceil(getMcqsForSection(currentSection).length / PAGE_SIZE);
      if (mcqPage[currentSection] < totalPages - 1) {
        mcqPage[currentSection] += 1;
        renderMcqSection();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        switchSection(currentSection + 1);
      }
    } else if (currentSection === 4) {
      switchSection(5);
    } else {
      const allMcqs = [...questions.cloudMcqs, ...questions.awsMcqs, ...questions.iamMcqs];
      const mcqDone = allMcqs.filter(isMcqAnswered).length;
      const descDone = questions.descriptiveQuestions.filter((q) => countWords(descriptiveAnswers[q.id]) > 0).length;
      const finalWords = countWords(finalAnswer);
      submitModalSummary.textContent =
        `Answered ${mcqDone}/40 MCQs, ${descDone}/5 descriptive questions, and ${finalWords} words on the Final 25-mark question. Submit now?`;
      confirmSubmitDialog.showModal();
    }
  });

  confirmSubmitDialog.addEventListener('close', () => {
    const val = confirmSubmitDialog.returnValue;
    confirmSubmitDialog.returnValue = '';
    if (val === 'submit') submitExam(false);
  });

  finalAnswerInput.addEventListener('input', () => {
    finalAnswer = finalAnswerInput.value;
    finalWordCount.textContent = `${countWords(finalAnswer)} words`;
    updateOverallProgress();
    scheduleAutosave();
  });

  async function submitExam(timeUp = false) {
    if (submitting) return;
    submitting = true;
    clearInterval(timerInterval);
    clearTimeout(autosaveTimer);
    nextBtn.disabled = true;

    try {
      const res = await fetch('/api/cloud-exam/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken,
          mcqAnswers,
          descriptiveAnswers,
          finalAnswer,
          timeUp
        })
      });
      const result = await res.json();
      window.ExamProctor.stop();
      if (warningDialog.open) warningDialog.close();
      renderResult(result);
    } catch {
      submitting = false;
      nextBtn.disabled = false;
      alert('Network error while submitting. Please tap Submit again.');
    }
  }

  function renderResult(result) {
    clearInterval(timerInterval);
    clearTimeout(autosaveTimer);
    localStorage.removeItem(STORAGE_KEY);

    lockedView.classList.add('d-none');
    entryView.classList.add('d-none');
    examView.classList.add('d-none');
    resultView.classList.remove('d-none');

    const isTerminated = result.status === 'terminated';
    const isGraded = result.reviewStatus === 'graded';
    const wrap = document.createElement('div');

    if (result.timeUp && !isTerminated) {
      const timeUpAlert = document.createElement('div');
      timeUpAlert.className = 'alert alert-warning fw-bold mb-3';
      timeUpAlert.textContent = 'Time Up! Your 120-minute (2-hour) exam ended and was automatically submitted.';
      wrap.appendChild(timeUpAlert);
    }

    const icon = document.createElement('i');
    icon.className = isTerminated
      ? 'bi bi-x-octagon-fill text-danger display-3 mb-3'
      : 'bi bi-check-circle-fill text-success display-3 mb-3';
    icon.setAttribute('aria-hidden', 'true');

    const heading = document.createElement('h1');
    heading.className = 'h3 fw-bold mb-2';
    heading.textContent = isTerminated
      ? 'Exam Terminated (0 Marks)'
      : result.timeUp
        ? 'Time Up — Exam Submitted'
        : 'Exam Submitted Successfully';

    const sub = document.createElement('p');
    sub.className = 'text-secondary mb-4';
    sub.textContent = isTerminated
      ? (result.terminatedReason || 'More than 3 tab/window switches were detected. Score recorded as 0.')
      : isGraded
        ? `Thank you, ${result.studentName}. Your Trainer has completed checking your written answers.`
        : `Thank you, ${result.studentName}. Your 40 MCQs are graded; your 5 written questions (25 marks) & Final Main Question (25 marks) will be checked and marked by your Trainer.`;

    const metaBox = document.createElement('div');
    metaBox.className = 'p-3 rounded-3 bg-light border text-start mb-4';

    const addRow = (labelText, valueText, bold = false) => {
      const row = document.createElement('div');
      row.className = `d-flex justify-content-between py-1 ${bold ? 'fw-bold border-top mt-2 pt-2 fs-5' : 'small'}`;
      const k = document.createElement('span');
      k.className = 'text-secondary';
      k.textContent = labelText;
      const v = document.createElement('span');
      v.textContent = valueText;
      row.append(k, v);
      metaBox.appendChild(row);
    };

    addRow('Student Name', result.studentName);
    addRow('Email', result.email);
    addRow('Tab/Window Switches', `${result.violations ?? 0} / 3`);
    addRow('Sec 1: Cloud Computing MCQs', `${result.cloudScore ?? 0} / 10`);
    addRow('Sec 2: AWS Introduction MCQs', `${result.awsScore ?? 0} / 10`);
    addRow('Sec 3: AWS IAM Service MCQs', `${result.iamScore ?? 0} / 20`);
    addRow('Auto-Graded MCQ Total', `${result.mcqScore ?? 0} / 40`);
    addRow(
      'Sec 4: Written (5 × 5 Marks)',
      isTerminated ? '0 / 25' : (result.descriptiveScore !== null && result.descriptiveScore !== undefined ? `${result.descriptiveScore} / 25` : 'Pending Trainer Review (/25)')
    );
    addRow(
      'Sec 5: Final Main Question',
      isTerminated ? '0 / 25' : (result.finalScore !== null && result.finalScore !== undefined ? `${result.finalScore} / 25` : 'Pending Trainer Review (/25)')
    );
    addRow(
      'Total Marks',
      isTerminated
        ? '0 / 90'
        : isGraded
          ? `${result.totalScore} / 90`
          : `${result.mcqScore ?? 0} / 40 (+ 50 Pending Trainer)`,
      true
    );

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn-outline-primary';
    backBtn.textContent = 'Done';
    backBtn.addEventListener('click', () => window.location.reload());

    wrap.append(icon, heading, sub, metaBox, backBtn);
    resultCard.replaceChildren(wrap);
  }

  function enterExam(data) {
    sessionToken = data.sessionToken;
    student = data.student;
    questions = data.questions;

    const st = data.state;
    mcqAnswers = st.mcqAnswers || {};
    descriptiveAnswers = st.descriptiveAnswers || {};
    finalAnswer = st.finalAnswer || '';
    remainingSeconds = typeof st.remainingSeconds === 'number'
      ? st.remainingSeconds
      : questions.durationSeconds;

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ name: student.name, email: student.email }));
    topbarStudentName.textContent = student.name;
    updateViolationUI(st.violations || 0);

    entryView.classList.add('d-none');
    resultView.classList.add('d-none');
    examView.classList.remove('d-none');

    window.ExamProctor.start({
      token: sessionToken,
      student,
      initialViolations: st.violations || 0,
      limit: st.maxAllowedSwitches || 3,
      endpoint: '/api/cloud-exam/violation',
      onWarning: (info) => {
        updateViolationUI(info.violations);
        showWarningModal(info);
      },
      onTerminated: (info) => {
        clearInterval(timerInterval);
        if (warningDialog.open) warningDialog.close();
        renderResult({
          studentName: student.name,
          email: student.email,
          status: 'terminated',
          cloudScore: 0,
          awsScore: 0,
          iamScore: 0,
          mcqScore: 0,
          descriptiveScore: 0,
          finalScore: 0,
          totalScore: 0,
          maxTotalScore: questions.maxScores.total,
          violations: info.violations,
          terminatedReason: 'More than 3 tab/window switches detected in Proctor Mode.'
        });
      }
    });

    if (remainingSeconds <= 0) {
      switchSection(st.currentSection || 1);
      submitExam(true);
      return;
    }

    startCountdown();
    switchSection(st.currentSection || 1);
  }

  entryForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    entryAlert.classList.add('d-none');

    if (!entryForm.checkValidity()) {
      entryForm.reportValidity();
      const firstInvalid = entryForm.querySelector(':invalid');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    const name = document.getElementById('student-name').value.trim();
    const email = document.getElementById('student-email').value.trim();
    startExamBtn.disabled = true;
    startExamBtn.textContent = 'Starting 120-Minute Session...';

    try {
      const res = await fetch('/api/cloud-exam/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          deviceInfo: `${navigator.userAgent.slice(0, 120)} (${window.innerWidth}x${window.innerHeight})`
        })
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.locked) {
          entryView.classList.add('d-none');
          lockedView.classList.remove('d-none');
          if (lockHeading) lockHeading.textContent = data.error || 'Exam End !';
          return;
        }
        entryAlert.textContent = data.error || 'Could not start exam.';
        entryAlert.classList.remove('d-none');
        startExamBtn.disabled = false;
        startExamBtn.innerHTML = '<i class="bi bi-play-circle-fill me-2" aria-hidden="true"></i> Start 120-Minute Proctored Exam';
        return;
      }

      if (!data.allowed) {
        renderResult(data.result);
        return;
      }

      enterExam(data);
    } catch {
      entryAlert.textContent = 'Connection error. Please check internet and try again.';
      entryAlert.classList.remove('d-none');
      startExamBtn.disabled = false;
      startExamBtn.innerHTML = '<i class="bi bi-play-circle-fill me-2" aria-hidden="true"></i> Start 120-Minute Proctored Exam';
    }
  });

  // Check lock status on load
  fetch('/api/exam/status')
    .then((r) => r.json())
    .then((cfg) => {
      if (cfg.cloudExamLocked) {
        if (lockHeading) lockHeading.textContent = cfg.cloudLockMessage || 'Exam End !';
        lockedView.classList.remove('d-none');
      } else {
        entryView.classList.remove('d-none');
      }
    })
    .catch(() => {
      entryView.classList.remove('d-none');
    });

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved?.name) document.getElementById('student-name').value = saved.name;
    if (saved?.email) document.getElementById('student-email').value = saved.email;
  } catch {
    // ignore
  }
})();
