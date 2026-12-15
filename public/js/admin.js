(() => {
  const loginView = document.getElementById('admin-login-view');
  const dashboardView = document.getElementById('admin-dashboard-view');
  const loginForm = document.getElementById('admin-login-form');
  const loginError = document.getElementById('login-error');
  const loginSubmitBtn = document.getElementById('login-submit-btn');

  const passwordInput = document.getElementById('admin-password');
  const togglePasswordBtn = document.getElementById('toggle-password');

  const grammarLockBadge = document.getElementById('grammar-lock-badge');
  const toggleGrammarLockBtn = document.getElementById('toggle-grammar-lock-btn');
  const cloudLockBadge = document.getElementById('cloud-lock-badge');
  const toggleCloudLockBtn = document.getElementById('toggle-cloud-lock-btn');

  const tabCloud = document.getElementById('tab-cloud');
  const tabGrammar = document.getElementById('tab-grammar');
  const exportCsvLink = document.getElementById('export-csv-link');
  const marksTableCaption = document.getElementById('marks-table-caption');

  const statTotal = document.getElementById('stat-total');
  const statLabel2 = document.getElementById('stat-label-2');
  const statCompleted = document.getElementById('stat-completed');
  const statLabel3 = document.getElementById('stat-label-3');
  const statTerminated = document.getElementById('stat-terminated');
  const statScores = document.getElementById('stat-scores');

  const searchInput = document.getElementById('search-input');
  const statusFilter = document.getElementById('status-filter');
  const clearFiltersBtn = document.getElementById('clear-filters-btn');
  const refreshBtn = document.getElementById('refresh-btn');
  const logoutBtn = document.getElementById('logout-btn');

  const attemptsThead = document.getElementById('attempts-thead');
  const attemptsTbody = document.getElementById('attempts-tbody');
  const visibleCountLabel = document.getElementById('visible-count-label');

  const detailDialog = document.getElementById('detail-dialog');
  const detailTitle = document.getElementById('detail-title');
  const detailSubtitle = document.getElementById('detail-subtitle');
  const detailBody = document.getElementById('detail-body');

  let activeTab = 'cloud'; // 'cloud' | 'grammar'
  let allAttempts = [];
  let settings = { grammarExamLocked: true, cloudExamLocked: false };

  togglePasswordBtn.addEventListener('click', () => {
    const showing = passwordInput.type === 'text';
    passwordInput.type = showing ? 'password' : 'text';
    togglePasswordBtn.setAttribute('aria-pressed', String(!showing));
    togglePasswordBtn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    const icon = togglePasswordBtn.querySelector('i');
    const text = togglePasswordBtn.querySelector('span');
    if (icon) icon.className = showing ? 'bi bi-eye me-1' : 'bi bi-eye-slash me-1';
    if (text) text.textContent = showing ? 'Show' : 'Hide';
  });

  function formatDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return String(iso);
    }
  }

  function renderSettingsBar() {
    if (settings.grammarExamLocked) {
      grammarLockBadge.className = 'badge text-bg-danger';
      grammarLockBadge.textContent = `Locked: ${settings.grammarLockMessage || 'Exam End !'}`;
      toggleGrammarLockBtn.textContent = 'Unlock';
      toggleGrammarLockBtn.className = 'btn btn-sm btn-outline-success';
    } else {
      grammarLockBadge.className = 'badge text-bg-success';
      grammarLockBadge.textContent = 'Active';
      toggleGrammarLockBtn.textContent = 'Lock (Exam End !)';
      toggleGrammarLockBtn.className = 'btn btn-sm btn-outline-danger';
    }

    if (settings.cloudExamLocked) {
      cloudLockBadge.className = 'badge text-bg-danger';
      cloudLockBadge.textContent = `Locked: ${settings.cloudLockMessage || 'Exam End !'}`;
      toggleCloudLockBtn.textContent = 'Unlock';
      toggleCloudLockBtn.className = 'btn btn-sm btn-outline-success';
    } else {
      cloudLockBadge.className = 'badge text-bg-success';
      cloudLockBadge.textContent = 'Active';
      toggleCloudLockBtn.textContent = 'Lock (Exam End !)';
      toggleCloudLockBtn.className = 'btn btn-sm btn-outline-danger';
    }
  }

  async function loadSettings() {
    const res = await fetch('/api/admin/settings');
    if (res.ok) {
      settings = await res.json();
      renderSettingsBar();
    }
  }

  toggleGrammarLockBtn.addEventListener('click', async () => {
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grammarExamLocked: !settings.grammarExamLocked,
        grammarLockMessage: 'Exam End !'
      })
    });
    if (res.ok) {
      settings = await res.json();
      renderSettingsBar();
    }
  });

  toggleCloudLockBtn.addEventListener('click', async () => {
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cloudExamLocked: !settings.cloudExamLocked,
        cloudLockMessage: 'Exam End !'
      })
    });
    if (res.ok) {
      settings = await res.json();
      renderSettingsBar();
    }
  });

  function makeCloudStatusBadge(a) {
    const span = document.createElement('span');
    if (a.status === 'terminated') {
      span.className = 'badge text-bg-danger';
      span.textContent = 'Terminated (0)';
    } else if (a.status === 'in_progress') {
      span.className = 'badge text-bg-secondary';
      span.textContent = 'In Progress';
    } else if (a.reviewStatus === 'graded') {
      span.className = 'badge text-bg-success';
      span.textContent = 'Graded';
    } else {
      span.className = 'badge text-bg-warning text-dark';
      span.textContent = a.timeUp ? 'Pending (Time Up)' : 'Pending Review';
    }
    return span;
  }

  function makeGrammarStatusBadge(status) {
    const span = document.createElement('span');
    if (status === 'completed') {
      span.className = 'badge text-bg-success';
      span.textContent = 'Completed';
    } else if (status === 'terminated') {
      span.className = 'badge text-bg-danger';
      span.textContent = 'Terminated (0)';
    } else {
      span.className = 'badge text-bg-warning text-dark';
      span.textContent = 'In Progress';
    }
    return span;
  }

  function renderTableHeaders() {
    const cols = activeTab === 'cloud'
      ? ['Student', 'Email', 'Status', 'MCQs (/40)', '5×5 Written (/25)', 'Final (/25)', 'Total (/90)', 'Switches', 'Submitted', 'Actions']
      : ['Student', 'Email', 'Status', 'Tenses (/25)', 'Voice (/20)', 'Linux (/20)', 'Total (/65)', 'Switches', 'Submitted', 'Actions'];

    const tr = document.createElement('tr');
    cols.forEach((c) => {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = c;
      tr.appendChild(th);
    });
    attemptsThead.replaceChildren(tr);
  }

  function renderAttemptsTable() {
    renderTableHeaders();
    const q = searchInput.value.trim().toLowerCase();
    const st = statusFilter.value;

    const filtered = allAttempts.filter((a) => {
      const matchesQuery =
        !q ||
        a.studentName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q);
      let matchesStatus = st === 'all';
      if (st === 'pending_review') matchesStatus = a.status === 'completed' && a.reviewStatus !== 'graded';
      else if (st === 'graded') matchesStatus = a.status === 'completed' && a.reviewStatus === 'graded';
      else if (st !== 'all') matchesStatus = a.status === st;
      return matchesQuery && matchesStatus;
    });

    visibleCountLabel.textContent = `${filtered.length} ${filtered.length === 1 ? 'record' : 'records'}`;

    if (filtered.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 10;
      td.className = 'text-center py-4 text-secondary';
      td.textContent = allAttempts.length === 0 ? 'No student submissions yet.' : 'No matching student records found.';
      tr.appendChild(td);
      attemptsTbody.replaceChildren(tr);
      return;
    }

    const rows = filtered.map((a) => {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = a.studentName;

      const addCell = (label, content) => {
        const td = document.createElement('td');
        td.setAttribute('data-label', label);
        if (typeof content === 'string' || typeof content === 'number') td.textContent = String(content);
        else td.appendChild(content);
        return td;
      };

      const switchesBadge = document.createElement('span');
      switchesBadge.className = a.violations > 3
        ? 'badge text-bg-danger'
        : a.violations > 0
          ? 'badge text-bg-warning text-dark'
          : 'badge text-bg-light border text-dark';
      switchesBadge.textContent = `${a.violations}/3`;

      const actionWrap = document.createElement('div');
      actionWrap.className = 'd-flex gap-1 justify-content-end';

      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = activeTab === 'cloud' && a.status === 'completed' && a.reviewStatus !== 'graded'
        ? 'btn btn-sm btn-primary'
        : 'btn btn-sm btn-outline-primary';
      viewBtn.textContent = activeTab === 'cloud' ? (a.status === 'completed' ? 'Review / Grade' : 'View') : 'View';
      viewBtn.addEventListener('click', () => (activeTab === 'cloud' ? openCloudDetails(a.id) : openGrammarDetails(a.id)));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-sm btn-outline-danger';
      delBtn.setAttribute('aria-label', `Delete attempt for ${a.studentName}`);
      delBtn.innerHTML = '<i class="bi bi-trash" aria-hidden="true"></i>';
      delBtn.addEventListener('click', () => deleteAttempt(a.id, a.studentName));

      actionWrap.append(viewBtn, delBtn);

      if (activeTab === 'cloud') {
        const totalStrong = document.createElement('strong');
        totalStrong.textContent = `${a.totalScore} / ${a.maxTotalScore} (${a.percentage}%)`;
        tr.append(
          th,
          addCell('Email', a.email),
          addCell('Status', makeCloudStatusBadge(a)),
          addCell('MCQs (/40)', `${a.mcqScore}/40 (${a.cloudScore}+${a.awsScore}+${a.iamScore})`),
          addCell('5×5 Written (/25)', a.status === 'terminated' ? '0/25' : (a.descriptiveScore !== null ? `${a.descriptiveScore}/25` : 'Pending')),
          addCell('Final (/25)', a.status === 'terminated' ? '0/25' : (a.finalScore !== null ? `${a.finalScore}/25` : 'Pending')),
          addCell('Total (/90)', totalStrong),
          addCell('Switches', switchesBadge),
          addCell('Submitted', formatDate(a.submittedAt || a.updatedAt)),
          addCell('Actions', actionWrap)
        );
      } else {
        const totalStrong = document.createElement('strong');
        totalStrong.textContent = `${a.totalScore} / ${a.maxTotalScore} (${a.percentage}%)`;
        tr.append(
          th,
          addCell('Email', a.email),
          addCell('Status', makeGrammarStatusBadge(a.status)),
          addCell('Tenses (/25)', `${a.part1Score}/25`),
          addCell('Voice (/20)', `${a.part2Score}/20`),
          addCell('Linux (/20)', `${a.part3Score}/20 (${a.part3WordCount}w)`),
          addCell('Total (/65)', totalStrong),
          addCell('Switches', switchesBadge),
          addCell('Submitted', formatDate(a.submittedAt || a.updatedAt)),
          addCell('Actions', actionWrap)
        );
      }
      return tr;
    });

    attemptsTbody.replaceChildren(...rows);
  }

  async function loadAttempts() {
    const endpoint = activeTab === 'cloud' ? '/api/admin/cloud-attempts' : '/api/admin/attempts';
    exportCsvLink.href = activeTab === 'cloud' ? '/api/admin/cloud-export-csv' : '/api/admin/export-csv';
    marksTableCaption.textContent = activeTab === 'cloud'
      ? 'Cloud, AWS & IAM Exam — Student Marks & Trainer Review'
      : 'Grammar & Linux Exam (Locked) — Student Marks';

    try {
      const res = await fetch(endpoint);
      if (res.status === 401) {
        showLogin();
        return;
      }
      const data = await res.json();
      if (!res.ok) return;

      const s = data.stats;
      statTotal.textContent = String(s.totalStudents);
      if (activeTab === 'cloud') {
        statLabel2.textContent = 'Completed';
        statCompleted.textContent = String(s.completedCount);
        statLabel3.textContent = 'Pending Trainer Review';
        statTerminated.textContent = String(s.pendingReviewCount);
      } else {
        statLabel2.textContent = 'Completed';
        statCompleted.textContent = String(s.completedCount);
        statLabel3.textContent = 'Terminated (0 Marks)';
        statTerminated.textContent = String(s.terminatedCount);
      }
      statScores.textContent = `${s.avgScore} / ${s.highestScore}`;

      allAttempts = data.attempts || [];
      renderAttemptsTable();
    } catch {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 10;
      td.className = 'text-center py-4 text-danger';
      td.textContent = 'Failed to load attempts. Click Refresh to retry.';
      tr.appendChild(td);
      attemptsTbody.replaceChildren(tr);
    }
  }

  async function deleteAttempt(id, studentName) {
    if (!window.confirm(`Delete exam record for "${studentName}"? They will be allowed to retake the exam.`)) return;
    const base = activeTab === 'cloud' ? '/api/admin/cloud-attempts/' : '/api/admin/attempts/';
    const res = await fetch(`${base}${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) await loadAttempts();
  }

  async function openCloudDetails(id) {
    detailTitle.textContent = 'Loading Student Answers...';
    detailSubtitle.textContent = '';
    detailBody.replaceChildren();
    detailDialog.showModal();

    try {
      const res = await fetch(`/api/admin/cloud-attempts/${encodeURIComponent(id)}`);
      const d = await res.json();
      if (!res.ok) {
        detailTitle.textContent = 'Error';
        detailBody.textContent = d.error || 'Unable to load details.';
        return;
      }

      detailTitle.textContent = d.studentName;
      detailSubtitle.textContent = `${d.email} • Started: ${formatDate(d.startedAt)} • Submitted: ${formatDate(d.submittedAt)}${d.timeUp ? ' (Auto-Submitted: Time Up)' : ''}`;

      const frag = document.createDocumentFragment();

      // Summary Box
      const summary = document.createElement('div');
      summary.className = 'p-3 rounded-3 bg-light border mb-3 row g-2 small mx-0';
      const items = [
        ['MCQ Auto Score', `${d.mcqScore} / 40 (Cloud ${d.cloudScore}/10, AWS ${d.awsScore}/10, IAM ${d.iamScore}/20)`],
        ['5×5 Written Score', d.descriptiveScore !== null ? `${d.descriptiveScore} / 25` : 'Pending'],
        ['Final 25M Score', d.finalScore !== null ? `${d.finalScore} / 25` : 'Pending'],
        ['Total Score', `${d.totalScore} / ${d.maxTotalScore} (${d.percentage}%)`],
        ['Review Status', d.reviewStatus === 'graded' ? 'Graded' : (d.status === 'terminated' ? 'Terminated (0)' : 'Pending Trainer Review')],
        ['Tab Switches', `${d.violations} / 3`]
      ];
      items.forEach(([k, v]) => {
        const col = document.createElement('div');
        col.className = 'col-12 col-md-4';
        const lbl = document.createElement('div');
        lbl.className = 'text-secondary';
        lbl.textContent = k;
        const val = document.createElement('div');
        val.className = 'fw-bold';
        val.textContent = v;
        col.append(lbl, val);
        summary.appendChild(col);
      });
      frag.appendChild(summary);

      // Trainer Grading Form for 5x5 + 25M Final Question
      const gradeForm = document.createElement('form');
      gradeForm.className = 'mb-3';

      const descHeading = document.createElement('h2');
      descHeading.className = 'h6 fw-bold mb-2';
      descHeading.textContent = 'Section 4: 5 Descriptive Questions (5 Marks Each)';
      gradeForm.appendChild(descHeading);

      const descInputs = {};
      (d.descriptiveItems || []).forEach((item) => {
        const box = document.createElement('div');
        box.className = 'p-3 border rounded-3 bg-white mb-2';

        const qHeader = document.createElement('div');
        qHeader.className = 'd-flex justify-content-between align-items-center flex-wrap gap-2 mb-1';
        const qTitle = document.createElement('strong');
        qTitle.className = 'small';
        qTitle.textContent = `Q${item.number}. ${item.title}`;

        const markWrap = document.createElement('div');
        markWrap.className = 'd-flex align-items-center gap-1';
        const markLbl = document.createElement('label');
        markLbl.className = 'small fw-semibold text-primary';
        markLbl.setAttribute('for', `grade-${item.id}`);
        markLbl.textContent = 'Marks (/5):';
        const markInp = document.createElement('input');
        markInp.id = `grade-${item.id}`;
        markInp.type = 'number';
        markInp.min = '0';
        markInp.max = '5';
        markInp.step = '0.5';
        markInp.required = true;
        markInp.className = 'form-control form-control-sm';
        markInp.style.width = '78px';
        markInp.value = item.assignedMarks !== '' ? String(item.assignedMarks) : '0';
        markInp.disabled = d.status !== 'completed';
        descInputs[item.id] = markInp;
        markWrap.append(markLbl, markInp);
        qHeader.append(qTitle, markWrap);

        const ans = document.createElement('div');
        ans.className = 'small p-2 rounded bg-light border mt-2';
        ans.style.whiteSpace = 'pre-wrap';
        ans.textContent = item.answer || '(No answer written)';

        box.append(qHeader, ans);
        gradeForm.appendChild(box);
      });

      // Final 25-Mark Question
      const finalBox = document.createElement('div');
      finalBox.className = 'p-3 border border-warning rounded-3 bg-white mb-3';
      const fHdr = document.createElement('div');
      fHdr.className = 'd-flex justify-content-between align-items-center flex-wrap gap-2 mb-1';
      const fTitle = document.createElement('strong');
      fTitle.className = 'small text-danger';
      fTitle.textContent = d.finalQuestion.title;

      const fMarkWrap = document.createElement('div');
      fMarkWrap.className = 'd-flex align-items-center gap-1';
      const fMarkLbl = document.createElement('label');
      fMarkLbl.className = 'small fw-semibold text-danger';
      fMarkLbl.setAttribute('for', 'grade-final25');
      fMarkLbl.textContent = 'Marks (/25):';
      const fMarkInp = document.createElement('input');
      fMarkInp.id = 'grade-final25';
      fMarkInp.type = 'number';
      fMarkInp.min = '0';
      fMarkInp.max = '25';
      fMarkInp.step = '0.5';
      fMarkInp.required = true;
      fMarkInp.className = 'form-control form-control-sm';
      fMarkInp.style.width = '84px';
      fMarkInp.value = d.finalQuestion.assignedMarks !== '' ? String(d.finalQuestion.assignedMarks) : '0';
      fMarkInp.disabled = d.status !== 'completed';
      fMarkWrap.append(fMarkLbl, fMarkInp);
      fHdr.append(fTitle, fMarkWrap);

      const fAns = document.createElement('div');
      fAns.className = 'small p-2 rounded bg-light border mt-2';
      fAns.style.whiteSpace = 'pre-wrap';
      fAns.textContent = d.finalQuestion.answer || '(No answer written)';
      finalBox.append(fHdr, fAns);
      gradeForm.appendChild(finalBox);

      if (d.status === 'completed') {
        const fbWrap = document.createElement('div');
        fbWrap.className = 'mb-2';
        const fbLbl = document.createElement('label');
        fbLbl.className = 'form-label small fw-semibold';
        fbLbl.setAttribute('for', 'trainer-feedback-input');
        fbLbl.textContent = 'Trainer Remarks (Optional)';
        const fbInp = document.createElement('textarea');
        fbInp.id = 'trainer-feedback-input';
        fbInp.className = 'form-control form-control-sm';
        fbInp.rows = 2;
        fbInp.value = d.trainerFeedback || '';
        fbWrap.append(fbLbl, fbInp);

        const saveRow = document.createElement('div');
        saveRow.className = 'd-flex align-items-center gap-2';
        const saveBtn = document.createElement('button');
        saveBtn.type = 'submit';
        saveBtn.className = 'btn btn-success fw-semibold';
        saveBtn.textContent = 'Save Trainer Marks';
        const saveMsg = document.createElement('span');
        saveMsg.className = 'small fw-semibold';
        saveRow.append(saveBtn, saveMsg);

        gradeForm.append(fbWrap, saveRow);

        gradeForm.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          saveBtn.disabled = true;
          saveMsg.textContent = 'Saving...';
          const descriptiveMarksMap = {};
          Object.keys(descInputs).forEach((k) => {
            descriptiveMarksMap[k] = Number(descInputs[k].value);
          });
          const resGrade = await fetch(`/api/admin/cloud-attempts/${encodeURIComponent(d.id)}/grade`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              descriptiveMarksMap,
              finalScore: Number(fMarkInp.value),
              trainerFeedback: fbInp.value
            })
          });
          const gradeData = await resGrade.json();
          saveBtn.disabled = false;
          if (resGrade.ok) {
            saveMsg.className = 'small fw-semibold text-success';
            saveMsg.textContent = `Saved! Total: ${gradeData.totalScore}/90 (${gradeData.percentage}%)`;
            await loadAttempts();
          } else {
            saveMsg.className = 'small fw-semibold text-danger';
            saveMsg.textContent = gradeData.error || 'Error saving marks';
          }
        });
      }

      frag.appendChild(gradeForm);

      // Proctor Violation Logs
      const logBox = document.createElement('div');
      logBox.className = 'mb-3';
      const logHdr = document.createElement('h2');
      logHdr.className = 'h6 fw-bold mb-2';
      logHdr.textContent = `Proctor Violation Log (${(d.violationLogs || []).length})`;
      logBox.appendChild(logHdr);

      if (!d.violationLogs || d.violationLogs.length === 0) {
        const p = document.createElement('p');
        p.className = 'small text-secondary mb-0';
        p.textContent = 'No tab or window switches recorded.';
        logBox.appendChild(p);
      } else {
        const ul = document.createElement('ul');
        ul.className = 'list-group list-group-flush small border rounded-3';
        d.violationLogs.forEach((v) => {
          const li = document.createElement('li');
          li.className = 'list-group-item d-flex justify-content-between gap-2';
          const rSpan = document.createElement('span');
          rSpan.textContent = `#${v.count}: ${v.reason}`;
          const tSpan = document.createElement('span');
          tSpan.className = 'text-muted text-nowrap';
          tSpan.textContent = formatDate(v.timestamp);
          li.append(rSpan, tSpan);
          ul.appendChild(li);
        });
        logBox.appendChild(ul);
      }
      frag.appendChild(logBox);

      // 40-MCQ Breakdown
      const detailsEl = document.createElement('details');
      detailsEl.className = 'border rounded-3 p-2 bg-light';
      const summaryEl = document.createElement('summary');
      summaryEl.className = 'fw-semibold small p-1';
      summaryEl.style.cursor = 'pointer';
      summaryEl.textContent = 'View Answer-by-Answer Breakdown (40 MCQs)';
      detailsEl.appendChild(summaryEl);

      const listDiv = document.createElement('div');
      listDiv.className = 'mt-2 d-flex flex-column gap-2 small';
      (d.mcqBreakdown || []).forEach((item) => {
        const row = document.createElement('div');
        row.className = `p-2 rounded border ${item.isCorrect ? 'bg-success-subtle border-success-subtle' : 'bg-white'}`;
        const qLine = document.createElement('div');
        qLine.className = 'fw-semibold';
        qLine.textContent = `Q${item.number} [${item.section}]: ${item.question}`;
        const aLine = document.createElement('div');
        aLine.textContent = `Student: ${item.studentAnswer || '(Unanswered)'} • Correct: ${item.correctAnswer}`;
        row.append(qLine, aLine);
        listDiv.appendChild(row);
      });
      detailsEl.appendChild(listDiv);
      frag.appendChild(detailsEl);

      detailBody.replaceChildren(frag);
    } catch {
      detailTitle.textContent = 'Error';
      detailBody.textContent = 'Unable to load Cloud Exam attempt details.';
    }
  }

  async function openGrammarDetails(id) {
    detailTitle.textContent = 'Loading Details...';
    detailSubtitle.textContent = '';
    detailBody.replaceChildren();
    detailDialog.showModal();

    try {
      const res = await fetch(`/api/admin/attempts/${encodeURIComponent(id)}`);
      const d = await res.json();
      if (!res.ok) {
        detailTitle.textContent = 'Error';
        detailBody.textContent = d.error || 'Could not load details.';
        return;
      }

      detailTitle.textContent = d.studentName;
      detailSubtitle.textContent = `${d.email} • Started: ${formatDate(d.startedAt)} • Submitted: ${formatDate(d.submittedAt)}`;

      const frag = document.createDocumentFragment();
      const summaryCard = document.createElement('div');
      summaryCard.className = 'p-3 rounded-3 bg-light border mb-3 row g-2 small mx-0';
      const items = [
        ['Status', d.status.toUpperCase()],
        ['Part 1 (Tenses)', `${d.part1Score} / 25`],
        ['Part 2 (Voice)', `${d.part2Score} / 20`],
        ['Part 3 (Linux)', `${d.part3Score} / 20 (${d.part3WordCount} words)`],
        ['Total Score', `${d.totalScore} / ${d.maxTotalScore} (${d.percentage}%)`],
        ['Tab Switches', `${d.violations} / 3`]
      ];
      items.forEach(([k, v]) => {
        const col = document.createElement('div');
        col.className = 'col-6 col-md-4';
        const lbl = document.createElement('div');
        lbl.className = 'text-secondary';
        lbl.textContent = k;
        const val = document.createElement('div');
        val.className = 'fw-bold';
        val.textContent = v;
        col.append(lbl, val);
        summaryCard.appendChild(col);
      });
      frag.appendChild(summaryCard);

      const linuxBox = document.createElement('div');
      linuxBox.className = 'mb-3';
      const linuxHdr = document.createElement('h2');
      linuxHdr.className = 'h6 fw-bold mb-2';
      linuxHdr.textContent = `Part 3: Linux Essay (${d.part3WordCount} words)`;
      const essayPre = document.createElement('div');
      essayPre.className = 'p-3 rounded-3 border bg-white small mb-2';
      essayPre.style.whiteSpace = 'pre-wrap';
      essayPre.style.maxHeight = '220px';
      essayPre.style.overflowY = 'auto';
      essayPre.textContent = d.part3Text || '(No text written)';
      linuxBox.append(linuxHdr, essayPre);
      frag.appendChild(linuxBox);

      detailBody.replaceChildren(frag);
    } catch {
      detailTitle.textContent = 'Error';
      detailBody.textContent = 'Unable to load student attempt details.';
    }
  }

  function switchTab(tab) {
    activeTab = tab;
    tabCloud.className = tab === 'cloud' ? 'btn btn-primary fw-semibold' : 'btn btn-outline-secondary fw-semibold';
    tabGrammar.className = tab === 'grammar' ? 'btn btn-primary fw-semibold' : 'btn btn-outline-secondary fw-semibold';
    tabCloud.setAttribute('aria-selected', String(tab === 'cloud'));
    tabGrammar.setAttribute('aria-selected', String(tab === 'grammar'));
    loadAttempts();
  }

  tabCloud.addEventListener('click', () => switchTab('cloud'));
  tabGrammar.addEventListener('click', () => switchTab('grammar'));

  function showDashboard() {
    loginView.classList.add('d-none');
    dashboardView.classList.remove('d-none');
    loadSettings();
    loadAttempts();
  }

  function showLogin() {
    dashboardView.classList.add('d-none');
    loginView.classList.remove('d-none');
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.classList.add('d-none');

    if (!loginForm.checkValidity()) {
      loginForm.reportValidity();
      const firstInvalid = loginForm.querySelector(':invalid');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    loginSubmitBtn.disabled = true;
    loginSubmitBtn.textContent = 'Signing in...';

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: document.getElementById('admin-username').value.trim(),
          password: passwordInput.value
        })
      });
      const data = await res.json();
      if (!res.ok) {
        loginError.textContent = data.error || 'Invalid credentials.';
        loginError.classList.remove('d-none');
        return;
      }
      showDashboard();
    } catch {
      loginError.textContent = 'Network error. Please try again.';
      loginError.classList.remove('d-none');
    } finally {
      loginSubmitBtn.disabled = false;
      loginSubmitBtn.innerHTML = '<i class="bi bi-box-arrow-in-right me-2" aria-hidden="true"></i> Sign In';
    }
  });

  logoutBtn.addEventListener('click', async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    passwordInput.value = '';
    showLogin();
  });

  refreshBtn.addEventListener('click', () => {
    loadSettings();
    loadAttempts();
  });
  searchInput.addEventListener('input', renderAttemptsTable);
  statusFilter.addEventListener('change', renderAttemptsTable);
  clearFiltersBtn.addEventListener('click', () => {
    searchInput.value = '';
    statusFilter.value = 'all';
    renderAttemptsTable();
  });

  fetch('/api/admin/me')
    .then((r) => (r.ok ? showDashboard() : showLogin()))
    .catch(() => showLogin());
})();
