(() => {
  const PAGE_SIZE = 5;
  const SESSION_STORAGE_KEY = 'grammar_exam_session';

  // DOM References
  const lockedView = document.getElementById('exam-locked-view');
  const lockMessageHeading = document.getElementById('lock-message-heading');
  const entryView = document.getElementById('entry-view');
  const examView = document.getElementById('exam-view');
  const resultView = document.getElementById('result-view');
  const entryForm = document.getElementById('entry-form');
  const entryAlert = document.getElementById('entry-alert');
  const startExamBtn = document.getElementById('start-exam-btn');

  const topbarPartLabel = document.getElementById('topbar-part-label');
  const topbarStudentName = document.getElementById('topbar-student-name');
  const violationBadge = document.getElementById('violation-badge');
  const violationCountEl = document.getElementById('violation-count');
  const topbarTimer = document.getElementById('topbar-timer');
  const topbarTimerText = document.getElementById('topbar-timer-text');
  const overallProgressBar = document.getElementById('overall-progress-bar');

  const part1Section = document.getElementById('part1-section');
  const part2Section = document.getElementById('part2-section');
  const part3Section = document.getElementById('part3-section');

  const part1Container = document.getElementById('part1-questions-container');
  const part2Container = document.getElementById('part2-questions-container');
  const part1Pills = document.getElementById('part1-pills');
  const part2Pills = document.getElementById('part2-pills');
  const part1AnsweredBadge = document.getElementById('part1-answered-badge');
  const part2AnsweredBadge = document.getElementById('part2-answered-badge');

  const linuxEssay = document.getElementById('linux-essay');
  const linuxWordCount = document.getElementById('linux-word-count');
  const linuxProgressBar = document.getElementById('linux-progress-bar');
  const linuxTargetPct = document.getElementById('linux-target-pct');
  const part3TimerBox = document.getElementById('part3-timer-box');
  const part3TimerText = document.getElementById('part3-timer-text');
  const autosaveStatus = document.getElementById('autosave-status');

  const prevBtn = document.getElementById('prev-btn');
  const nextBtn = document.getElementById('next-btn');
  const bottomIndicator = document.getElementById('bottom-page-indicator');

  const warningDialog = document.getElementById('warning-dialog');
  const warningTitle = document.getElementById('warning-title');
  const warningBody = document.getElementById('warning-body');
  const warningCounterBanner = document.getElementById('warning-counter-banner');

  const confirmPart3Dialog = document.getElementById('confirm-part3-dialog');
  const part3ModalSummary = document.getElementById('part3-modal-summary');
  const confirmSubmitDialog = document.getElementById('confirm-submit-dialog');
  const submitModalSummary = document.getElementById('submit-modal-summary');

  const resultCard = document.getElementById('result-card');

  // Exam State
  let sessionToken = null;
  let student = null;
  let questions = null;
  let currentPart = 1;
  let part1Page = 0;
  let part2Page = 0;
  let part1Answers = {};
  let part2Answers = {};
  let part3Text = '';
  let part3Started = false;
  let part3Remaining = 600;
  let timerInterval = null;
  let autosaveTimer = null;
  let submitting = false;

  function formatTime(secs) {
    const s = Math.max(0, Math.floor(secs));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function countWords(text) {
    const words = String(text || '').trim().split(/\s+/).filter((w) => /[a-zA-Z0-9]/.test(w));
    return words.length;
  }

  function showEntryError(msg) {
    entryAlert.textContent = msg;
    entryAlert.classList.remove('d-none');
  }

  function clearEntryError() {
    entryAlert.textContent = '';
    entryAlert.classList.add('d-none');
  }

  function updateViolationUI(count) {
    violationCountEl.textContent = String(count);
    violationBadge.classList.remove('text-bg-secondary', 'text-bg-warning', 'text-bg-danger');
    if (count === 0) {
      violationBadge.classList.add('text-bg-secondary');
    } else if (count < 3) {
      violationBadge.classList.add('text-bg-warning');
    } else {
      violationBadge.classList.add('text-bg-danger');
    }
  }

  function showWarningModal(data) {
    const count = data.violations || 1;
    if (count === 1) {
      warningTitle.textContent = 'Strict Proctor Warning (1 of 3)';
      warningBody.textContent = 'You switched away from the exam tab or window. Switching tabs or apps during the exam is strictly prohibited.';
      warningCounterBanner.textContent = 'Strict Warning #1: You have 2 switches left before exceeding the limit (0 marks).';
    } else if (count === 2) {
      warningTitle.textContent = 'Strict Proctor Warning (2 of 3)';
      warningBody.textContent = 'Second tab/window switch detected! Please stay on this exam screen on your phone or laptop.';
      warningCounterBanner.textContent = 'Strict Warning #2: Only 1 switch remaining before final limit!';
    } else {
      warningTitle.textContent = 'Final Limit Reached (3 of 3)';
      warningBody.textContent = 'You have reached the maximum of 3 allowed switches. One more switch will immediately end your exam with 0 marks.';
      warningCounterBanner.textContent = 'CRITICAL: Next tab/window switch = Automatic Termination & 0 Marks!';
    }
    if (!warningDialog.open) {
      warningDialog.showModal();
    }
  }

  function updateOverallProgress() {
    const p1Done = Object.keys(part1Answers).length;
    const p2Done = Object.keys(part2Answers).length;
    const p3Done = countWords(part3Text) >= 20 ? 1 : 0;
    const pct = Math.round(((p1Done + p2Done + p3Done) / 46) * 100);
    overallProgressBar.style.width = `${Math.max(5, pct)}%`;

    part1AnsweredBadge.textContent = `${p1Done} / ${questions.part1.length} answered`;
    part2AnsweredBadge.textContent = `${p2Done} / ${questions.part2.length} answered`;
  }

  async function saveProgress(startPart3Now = false) {
    if (!sessionToken || submitting) return;
    if (autosaveStatus) autosaveStatus.textContent = 'Saving...';
    try {
      const res = await fetch('/api/exam/save-progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken,
          currentPart,
          part1Answers,
          part2Answers,
          part3Text,
          startPart3: startPart3Now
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
      if (typeof data.part3RemainingSeconds === 'number') {
        part3Remaining = data.part3RemainingSeconds;
      }
      if (data.part3Started) {
        part3Started = true;
      }
      if (autosaveStatus) autosaveStatus.textContent = 'Saved';
    } catch {
      if (autosaveStatus) autosaveStatus.textContent = 'Offline (queued)';
    }
  }

  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      saveProgress(false);
    }, 900);
  }

  function renderPart1Pills() {
    const total = questions.part1.length;
    const startIdx = part1Page * PAGE_SIZE;
    const endIdx = Math.min(total - 1, startIdx + PAGE_SIZE - 1);
    const nodes = [];

    questions.part1.forEach((q, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'q-pill';
      if (part1Answers[q.id]) btn.classList.add('is-answered');
      if (idx >= startIdx && idx <= endIdx) btn.classList.add('is-current');
      btn.textContent = String(idx + 1);
      btn.setAttribute('aria-label', `Jump to Part 1 Question ${idx + 1}`);
      btn.addEventListener('click', () => {
        part1Page = Math.floor(idx / PAGE_SIZE);
        renderPart1();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      nodes.push(btn);
    });
    part1Pills.replaceChildren(...nodes);
  }

  function renderPart1() {
    const startIdx = part1Page * PAGE_SIZE;
    const slice = questions.part1.slice(startIdx, startIdx + PAGE_SIZE);
    const cards = [];

    slice.forEach((q, offset) => {
      const globalNum = startIdx + offset + 1;
      const card = document.createElement('article');
      card.className = 'question-card';
      if (part1Answers[q.id]) card.classList.add('answered');

      const header = document.createElement('div');
      header.className = 'd-flex align-items-center justify-content-between mb-2';
      const badge = document.createElement('span');
      badge.className = 'q-badge';
      badge.textContent = `Q${globalNum}`;
      const markTag = document.createElement('span');
      markTag.className = 'small text-muted';
      markTag.textContent = '1 Mark';
      header.append(badge, markTag);

      const sentenceP = document.createElement('p');
      sentenceP.className = 'fs-6 fw-semibold mb-3';
      sentenceP.textContent = q.sentence;

      const label = document.createElement('label');
      label.className = 'form-label small fw-semibold text-secondary mb-1';
      label.setAttribute('for', `select-${q.id}`);
      label.textContent = 'Select Tense (out of 12 sub-tenses)';

      const select = document.createElement('select');
      select.id = `select-${q.id}`;
      select.className = 'form-select form-select-lg';

      const defaultOpt = document.createElement('option');
      defaultOpt.value = '';
      defaultOpt.textContent = '-- Choose the exact tense --';
      select.appendChild(defaultOpt);

      questions.tenseOptions.forEach((grp) => {
        const optgroup = document.createElement('optgroup');
        optgroup.label = grp.group;
        grp.options.forEach((optText) => {
          const opt = document.createElement('option');
          opt.value = optText;
          opt.textContent = optText;
          if (part1Answers[q.id] === optText) opt.selected = true;
          optgroup.appendChild(opt);
        });
        select.appendChild(optgroup);
      });

      select.addEventListener('change', (e) => {
        if (e.target.value) {
          part1Answers[q.id] = e.target.value;
          card.classList.add('answered');
        } else {
          delete part1Answers[q.id];
          card.classList.remove('answered');
        }
        renderPart1Pills();
        updateOverallProgress();
        scheduleAutosave();
      });

      card.append(header, sentenceP, label, select);
      cards.push(card);
    });

    part1Container.replaceChildren(...cards);
    renderPart1Pills();
    updateOverallProgress();
    updateNavControls();
  }

  function renderPart2Pills() {
    const total = questions.part2.length;
    const startIdx = part2Page * PAGE_SIZE;
    const endIdx = Math.min(total - 1, startIdx + PAGE_SIZE - 1);
    const nodes = [];

    questions.part2.forEach((q, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'q-pill';
      if (part2Answers[q.id] !== undefined) btn.classList.add('is-answered');
      if (idx >= startIdx && idx <= endIdx) btn.classList.add('is-current');
      btn.textContent = String(idx + 1);
      btn.setAttribute('aria-label', `Jump to Part 2 Question ${idx + 1}`);
      btn.addEventListener('click', () => {
        part2Page = Math.floor(idx / PAGE_SIZE);
        renderPart2();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      nodes.push(btn);
    });
    part2Pills.replaceChildren(...nodes);
  }

  function renderPart2() {
    const startIdx = part2Page * PAGE_SIZE;
    const slice = questions.part2.slice(startIdx, startIdx + PAGE_SIZE);
    const cards = [];

    slice.forEach((q, offset) => {
      const globalNum = startIdx + offset + 1;
      const card = document.createElement('article');
      card.className = 'question-card';
      if (part2Answers[q.id] !== undefined) card.classList.add('answered');

      const fieldset = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.className = 'fs-6 fw-semibold mb-3';

      const qBadge = document.createElement('span');
      qBadge.className = 'q-badge me-2';
      qBadge.textContent = `Q${globalNum}`;

      const activeTag = document.createElement('span');
      activeTag.className = 'badge text-bg-light border text-secondary me-2';
      activeTag.textContent = 'Active';

      const textNode = document.createTextNode(q.sentence);
      legend.append(qBadge, activeTag, textNode);
      fieldset.appendChild(legend);

      const optionsWrap = document.createElement('div');
      optionsWrap.className = 'd-flex flex-column gap-2';

      const letters = ['A', 'B', 'C', 'D'];
      q.options.forEach((optText, optIdx) => {
        const label = document.createElement('label');
        label.className = 'option-card';

        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = `voice-${q.id}`;
        radio.value = String(optIdx);
        if (Number(part2Answers[q.id]) === optIdx) {
          radio.checked = true;
        }

        radio.addEventListener('change', () => {
          part2Answers[q.id] = optIdx;
          card.classList.add('answered');
          renderPart2Pills();
          updateOverallProgress();
          scheduleAutosave();
        });

        const span = document.createElement('span');
        span.textContent = `${letters[optIdx]}. ${optText}`;

        label.append(radio, span);
        optionsWrap.appendChild(label);
      });

      fieldset.appendChild(optionsWrap);
      card.appendChild(fieldset);
      cards.push(card);
    });

    part2Container.replaceChildren(...cards);
    renderPart2Pills();
    updateOverallProgress();
    updateNavControls();
  }

  function updateLinuxMetrics() {
    const words = countWords(part3Text);
    linuxWordCount.textContent = `${words} ${words === 1 ? 'word' : 'words'}`;
    const pct = Math.min(100, Math.round((words / 250) * 100));
    linuxTargetPct.textContent = `${pct}%`;
    linuxProgressBar.style.width = `${pct}%`;
    updateOverallProgress();
  }

  function startPart3Countdown() {
    clearInterval(timerInterval);
    topbarTimer.classList.remove('d-none');

    const syncTimerDisplay = () => {
      const formatted = formatTime(part3Remaining);
      topbarTimerText.textContent = formatted;
      part3TimerText.textContent = formatted;
      const urgent = part3Remaining <= 60;
      topbarTimer.classList.toggle('is-urgent', urgent);
      part3TimerBox.classList.toggle('is-urgent', urgent);
      if (urgent) {
        topbarTimer.classList.remove('text-bg-warning', 'text-dark');
        topbarTimer.classList.add('text-bg-danger', 'text-white');
      }
    };

    syncTimerDisplay();
    timerInterval = setInterval(() => {
      part3Remaining -= 1;
      syncTimerDisplay();
      if (part3Remaining <= 0) {
        clearInterval(timerInterval);
        submitExam(true);
      }
    }, 1000);
  }

  function switchPart(partNum) {
    currentPart = partNum;
    part1Section.classList.toggle('d-none', partNum !== 1);
    part2Section.classList.toggle('d-none', partNum !== 2);
    part3Section.classList.toggle('d-none', partNum !== 3);

    if (partNum === 1) {
      topbarPartLabel.textContent = 'Part 1 of 3 • Tense Detection';
      renderPart1();
    } else if (partNum === 2) {
      topbarPartLabel.textContent = 'Part 2 of 3 • Active → Passive';
      renderPart2();
    } else {
      topbarPartLabel.textContent = 'Part 3 of 3 • Linux Topic (Timed)';
      linuxEssay.value = part3Text;
      updateLinuxMetrics();
      updateNavControls();
      if (!part3Started) {
        part3Started = true;
        saveProgress(true).then(() => startPart3Countdown());
      } else {
        startPart3Countdown();
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateNavControls() {
    const p1TotalPages = Math.ceil(questions.part1.length / PAGE_SIZE);
    const p2TotalPages = Math.ceil(questions.part2.length / PAGE_SIZE);

    if (currentPart === 1) {
      prevBtn.disabled = part1Page === 0;
      prevBtn.innerHTML = '<i class="bi bi-arrow-left me-1" aria-hidden="true"></i> Previous';
      bottomIndicator.textContent = `Part 1 • Page ${part1Page + 1} of ${p1TotalPages}`;

      if (part1Page < p1TotalPages - 1) {
        nextBtn.className = 'btn btn-primary fw-semibold px-3';
        nextBtn.innerHTML = 'Next <i class="bi bi-arrow-right ms-1" aria-hidden="true"></i>';
      } else {
        nextBtn.className = 'btn btn-primary fw-semibold px-3';
        nextBtn.innerHTML = 'Go to Part 2 <i class="bi bi-arrow-right ms-1" aria-hidden="true"></i>';
      }
    } else if (currentPart === 2) {
      prevBtn.disabled = part3Started;
      prevBtn.innerHTML = '<i class="bi bi-arrow-left me-1" aria-hidden="true"></i> Previous';
      bottomIndicator.textContent = `Part 2 • Page ${part2Page + 1} of ${p2TotalPages}`;

      if (part2Page < p2TotalPages - 1) {
        nextBtn.className = 'btn btn-primary fw-semibold px-3';
        nextBtn.innerHTML = 'Next <i class="bi bi-arrow-right ms-1" aria-hidden="true"></i>';
      } else {
        nextBtn.className = 'btn btn-warning text-dark fw-semibold px-3';
        nextBtn.innerHTML = 'Start Part 3 <i class="bi bi-stopwatch ms-1" aria-hidden="true"></i>';
      }
    } else {
      prevBtn.disabled = true;
      prevBtn.innerHTML = '<i class="bi bi-lock-fill me-1" aria-hidden="true"></i> Timed Part';
      bottomIndicator.textContent = 'Part 3 • Linux Writing';
      nextBtn.className = 'btn btn-success fw-semibold px-3';
      nextBtn.innerHTML = '<i class="bi bi-check2-circle me-1" aria-hidden="true"></i> Submit Exam';
    }
  }

  prevBtn.addEventListener('click', () => {
    if (currentPart === 1 && part1Page > 0) {
      part1Page -= 1;
      renderPart1();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (currentPart === 2) {
      if (part2Page > 0) {
        part2Page -= 1;
        renderPart2();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (!part3Started) {
        part1Page = Math.ceil(questions.part1.length / PAGE_SIZE) - 1;
        switchPart(1);
        saveProgress(false);
      }
    }
  });

  nextBtn.addEventListener('click', () => {
    const p1TotalPages = Math.ceil(questions.part1.length / PAGE_SIZE);
    const p2TotalPages = Math.ceil(questions.part2.length / PAGE_SIZE);

    if (currentPart === 1) {
      if (part1Page < p1TotalPages - 1) {
        part1Page += 1;
        renderPart1();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        part2Page = 0;
        switchPart(2);
        saveProgress(false);
      }
    } else if (currentPart === 2) {
      if (part2Page < p2TotalPages - 1) {
        part2Page += 1;
        renderPart2();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (part3Started) {
        switchPart(3);
      } else {
        const p1Unanswered = questions.part1.length - Object.keys(part1Answers).length;
        const p2Unanswered = questions.part2.length - Object.keys(part2Answers).length;
        const notes = [];
        if (p1Unanswered > 0) notes.push(`${p1Unanswered} unanswered in Part 1`);
        if (p2Unanswered > 0) notes.push(`${p2Unanswered} unanswered in Part 2`);
        part3ModalSummary.textContent = notes.length
          ? `Note: You still have ${notes.join(' and ')}. Once you enter Part 3, the 10-minute timer starts immediately and you cannot return to Parts 1 & 2.`
          : 'All Part 1 & Part 2 questions are answered! Once you start Part 3, the 10-minute countdown timer begins immediately.';
        confirmPart3Dialog.showModal();
      }
    } else if (currentPart === 3) {
      const words = countWords(part3Text);
      submitModalSummary.textContent = `You have written ${words} words in Part 3. Are you ready to submit your entire exam?`;
      confirmSubmitDialog.showModal();
    }
  });

  confirmPart3Dialog.addEventListener('close', () => {
    const val = confirmPart3Dialog.returnValue;
    confirmPart3Dialog.returnValue = '';
    if (val === 'confirm') {
      switchPart(3);
    }
  });

  confirmSubmitDialog.addEventListener('close', () => {
    const val = confirmSubmitDialog.returnValue;
    confirmSubmitDialog.returnValue = '';
    if (val === 'submit') {
      submitExam(false);
    }
  });

  linuxEssay.addEventListener('input', () => {
    part3Text = linuxEssay.value;
    updateLinuxMetrics();
    scheduleAutosave();
  });

  async function submitExam(autoSubmitted = false) {
    if (submitting) return;
    submitting = true;
    clearInterval(timerInterval);
    clearTimeout(autosaveTimer);
    nextBtn.disabled = true;

    try {
      const res = await fetch('/api/exam/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken,
          part1Answers,
          part2Answers,
          part3Text,
          autoSubmitted
        })
      });
      const result = await res.json();
      window.ExamProctor.stop();
      if (warningDialog.open) warningDialog.close();
      renderResult(result);
    } catch {
      submitting = false;
      nextBtn.disabled = false;
      alert('Network issue while submitting. Please tap Submit again.');
    }
  }

  function renderResult(result) {
    clearInterval(timerInterval);
    clearTimeout(autosaveTimer);
    localStorage.removeItem(SESSION_STORAGE_KEY);

    entryView.classList.add('d-none');
    examView.classList.add('d-none');
    resultView.classList.remove('d-none');

    const isTerminated = result.status === 'terminated';
    const wrap = document.createElement('div');

    const icon = document.createElement('i');
    icon.className = isTerminated
      ? 'bi bi-x-octagon-fill text-danger display-3 mb-3'
      : 'bi bi-award-fill text-success display-3 mb-3';
    icon.setAttribute('aria-hidden', 'true');

    const heading = document.createElement('h1');
    heading.className = 'h3 fw-bold mb-2';
    heading.textContent = isTerminated ? 'Exam Terminated (0 Marks)' : 'Examination Submitted Successfully';

    const sub = document.createElement('p');
    sub.className = 'text-secondary mb-4';
    sub.textContent = isTerminated
      ? (result.terminatedReason || 'More than 3 tab/window switches were detected in Proctor Mode. Your score has been recorded as 0.')
      : `Thank you, ${result.studentName}. Your responses and scores have been saved.`;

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
    addRow('Status', isTerminated ? 'Terminated (Proctor Violation)' : 'Completed');
    addRow('Tab/Window Switches', `${result.violations ?? 0} / 3`);
    addRow('Part 1 (12 Sub-Tenses)', `${result.part1Score ?? 0} / 25`);
    addRow('Part 2 (Active → Passive)', `${result.part2Score ?? 0} / 20`);
    addRow('Part 3 (Linux Topic)', `${result.part3Score ?? 0} / 20${result.part3WordCount ? ` (${result.part3WordCount} words)` : ''}`);
    addRow('Total Marks', `${result.totalScore ?? 0} / ${result.maxTotalScore ?? 65} (${result.percentage ?? 0}%)`, true);

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'btn btn-outline-primary';
    actionBtn.textContent = 'Return to Start Page';
    actionBtn.addEventListener('click', () => {
      window.location.reload();
    });

    wrap.append(icon, heading, sub, metaBox, actionBtn);
    resultCard.replaceChildren(wrap);
  }

  function enterExam(data) {
    sessionToken = data.sessionToken;
    student = data.student;
    questions = data.questions;

    const st = data.state;
    part1Answers = st.part1Answers || {};
    part2Answers = st.part2Answers || {};
    part3Text = st.part3Text || '';
    part3Started = Boolean(st.part3Started);
    part3Remaining = typeof st.part3RemainingSeconds === 'number'
      ? st.part3RemainingSeconds
      : questions.part3.durationSeconds;

    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({
      name: student.name,
      email: student.email
    }));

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
          part1Score: 0,
          part2Score: 0,
          part3Score: 0,
          totalScore: 0,
          maxTotalScore: questions.maxScores.total,
          violations: info.violations,
          terminatedReason: 'More than 3 tab/window switches detected in Proctor Mode.'
        });
      }
    });

    // If Part 3 was already started and timer ran out while disconnected, submit immediately
    if (part3Started && part3Remaining <= 0) {
      switchPart(3);
      submitExam(true);
      return;
    }

    switchPart(st.currentPart || 1);
  }

  entryForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearEntryError();

    if (!entryForm.checkValidity()) {
      entryForm.reportValidity();
      const firstInvalid = entryForm.querySelector(':invalid');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    const name = document.getElementById('student-name').value.trim();
    const email = document.getElementById('student-email').value.trim();

    startExamBtn.disabled = true;
    startExamBtn.textContent = 'Starting Proctor Session...';

    try {
      const res = await fetch('/api/exam/start', {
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
          if (lockMessageHeading) lockMessageHeading.textContent = data.error || 'Exam End !';
          return;
        }
        showEntryError(data.error || 'Could not start the exam.');
        startExamBtn.disabled = false;
        startExamBtn.innerHTML = '<i class="bi bi-play-circle-fill me-2" aria-hidden="true"></i> Start Proctored Exam';
        return;
      }

      if (!data.allowed) {
        renderResult(data.result);
        return;
      }

      enterExam(data);
    } catch {
      showEntryError('Connection error. Please check your internet connection and try again.');
      startExamBtn.disabled = false;
      startExamBtn.innerHTML = '<i class="bi bi-play-circle-fill me-2" aria-hidden="true"></i> Start Proctored Exam';
    }
  });

  // Check exam lock status before showing entry form
  fetch('/api/exam/status')
    .then((r) => r.json())
    .then((cfg) => {
      if (cfg.grammarExamLocked) {
        if (lockMessageHeading) lockMessageHeading.textContent = cfg.grammarLockMessage || 'Exam End !';
        lockedView.classList.remove('d-none');
        entryView.classList.add('d-none');
      } else {
        lockedView.classList.add('d-none');
        entryView.classList.remove('d-none');
      }
    })
    .catch(() => {
      lockedView.classList.remove('d-none');
    });

  // Pre-fill saved name/email if student reloads accidentally
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) || 'null');
    if (saved?.name) document.getElementById('student-name').value = saved.name;
    if (saved?.email) document.getElementById('student-email').value = saved.email;
  } catch {
    // Ignore storage errors
  }
})();
