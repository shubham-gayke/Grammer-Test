(() => {
  const loginView = document.getElementById('admin-login-view');
  const dashboardView = document.getElementById('admin-dashboard-view');
  const loginForm = document.getElementById('admin-login-form');
  const loginError = document.getElementById('login-error');
  const loginSubmitBtn = document.getElementById('login-submit-btn');

  const passwordInput = document.getElementById('admin-password');
  const togglePasswordBtn = document.getElementById('toggle-password');

  const statTotal = document.getElementById('stat-total');
  const statCompleted = document.getElementById('stat-completed');
  const statTerminated = document.getElementById('stat-terminated');
  const statScores = document.getElementById('stat-scores');

  const searchInput = document.getElementById('search-input');
  const statusFilter = document.getElementById('status-filter');
  const clearFiltersBtn = document.getElementById('clear-filters-btn');
  const refreshBtn = document.getElementById('refresh-btn');
  const logoutBtn = document.getElementById('logout-btn');

  const attemptsTbody = document.getElementById('attempts-tbody');
  const visibleCountLabel = document.getElementById('visible-count-label');

  const detailDialog = document.getElementById('detail-dialog');
  const detailTitle = document.getElementById('detail-title');
  const detailSubtitle = document.getElementById('detail-subtitle');
  const detailBody = document.getElementById('detail-body');

  let allAttempts = [];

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

  function makeStatusBadge(status) {
    const span = document.createElement('span');
    span.className = 'badge ';
    if (status === 'completed') {
      span.className += 'text-bg-success';
      span.textContent = 'Completed';
    } else if (status === 'terminated') {
      span.className += 'text-bg-danger';
      span.textContent = 'Terminated (0)';
    } else {
      span.className += 'text-bg-warning text-dark';
      span.textContent = 'In Progress';
    }
    return span;
  }

  function renderAttemptsTable() {
    const q = searchInput.value.trim().toLowerCase();
    const st = statusFilter.value;

    const filtered = allAttempts.filter((a) => {
      const matchesQuery =
        !q ||
        a.studentName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q);
      const matchesStatus = st === 'all' || a.status === st;
      return matchesQuery && matchesStatus;
    });

    visibleCountLabel.textContent = `${filtered.length} ${filtered.length === 1 ? 'record' : 'records'}`;

    if (filtered.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 10;
      td.className = 'text-center py-4 text-secondary';
      td.textContent = allAttempts.length === 0
        ? 'No student submissions yet.'
        : 'No matching student records found.';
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
        if (typeof content === 'string' || typeof content === 'number') {
          td.textContent = String(content);
        } else {
          td.appendChild(content);
        }
        return td;
      };

      const switchesBadge = document.createElement('span');
      switchesBadge.className = a.violations > 3
        ? 'badge text-bg-danger'
        : a.violations > 0
          ? 'badge text-bg-warning text-dark'
          : 'badge text-bg-light border text-dark';
      switchesBadge.textContent = `${a.violations}/3`;

      const totalStrong = document.createElement('strong');
      totalStrong.textContent = `${a.totalScore} / ${a.maxTotalScore} (${a.percentage}%)`;

      const actionWrap = document.createElement('div');
      actionWrap.className = 'd-flex gap-1 justify-content-end';

      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'btn btn-sm btn-outline-primary';
      viewBtn.textContent = 'View';
      viewBtn.addEventListener('click', () => openAttemptDetails(a.id));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-sm btn-outline-danger';
      delBtn.setAttribute('aria-label', `Delete attempt for ${a.studentName}`);
      delBtn.innerHTML = '<i class="bi bi-trash" aria-hidden="true"></i>';
      delBtn.addEventListener('click', () => deleteAttempt(a.id, a.studentName));

      actionWrap.append(viewBtn, delBtn);

      tr.append(
        th,
        addCell('Email', a.email),
        addCell('Status', makeStatusBadge(a.status)),
        addCell('Tenses (/25)', `${a.part1Score}/25`),
        addCell('Voice (/20)', `${a.part2Score}/20`),
        addCell('Linux (/20)', `${a.part3Score}/20 (${a.part3WordCount}w)`),
        addCell('Total (/65)', totalStrong),
        addCell('Switches', switchesBadge),
        addCell('Submitted', formatDate(a.submittedAt || a.updatedAt)),
        addCell('Actions', actionWrap)
      );

      return tr;
    });

    attemptsTbody.replaceChildren(...rows);
  }

  async function loadAttempts() {
    try {
      const res = await fetch('/api/admin/attempts');
      if (res.status === 401) {
        showLogin();
        return;
      }
      const data = await res.json();
      if (!res.ok) return;

      const s = data.stats;
      statTotal.textContent = String(s.totalStudents);
      statCompleted.textContent = String(s.completedCount);
      statTerminated.textContent = String(s.terminatedCount);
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
    if (!window.confirm(`Delete exam record for "${studentName}"? They will be allowed to retake the exam.`)) {
      return;
    }
    const res = await fetch(`/api/admin/attempts/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (res.ok) {
      await loadAttempts();
    }
  }

  async function openAttemptDetails(id) {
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

      // Summary Row
      const summaryCard = document.createElement('div');
      summaryCard.className = 'p-3 rounded-3 bg-light border mb-3';
      summaryCard.innerHTML = '';
      const summaryGrid = document.createElement('div');
      summaryGrid.className = 'row g-2 small';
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
        summaryGrid.appendChild(col);
      });
      summaryCard.appendChild(summaryGrid);
      frag.appendChild(summaryCard);

      // Linux Essay & Admin Score Adjustment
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

      if (d.status === 'completed') {
        const adjustForm = document.createElement('form');
        adjustForm.className = 'd-flex align-items-center gap-2 flex-wrap';
        const adjLabel = document.createElement('label');
        adjLabel.className = 'small fw-semibold';
        adjLabel.setAttribute('for', 'adjust-linux-input');
        adjLabel.textContent = 'Adjust Linux Score (0-20):';

        const adjInput = document.createElement('input');
        adjInput.id = 'adjust-linux-input';
        adjInput.type = 'number';
        adjInput.min = '0';
        adjInput.max = '20';
        adjInput.value = String(d.part3Score);
        adjInput.className = 'form-control form-control-sm';
        adjInput.style.width = '90px';

        const adjBtn = document.createElement('button');
        adjBtn.type = 'submit';
        adjBtn.className = 'btn btn-sm btn-primary';
        adjBtn.textContent = 'Update Score';

        const adjMsg = document.createElement('span');
        adjMsg.className = 'small text-success fw-semibold';

        adjustForm.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          adjBtn.disabled = true;
          const r = await fetch(`/api/admin/attempts/${encodeURIComponent(d.id)}/linux-score`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ part3Score: Number(adjInput.value) })
          });
          adjBtn.disabled = false;
          if (r.ok) {
            adjMsg.textContent = 'Updated!';
            await loadAttempts();
          } else {
            adjMsg.className = 'small text-danger fw-semibold';
            adjMsg.textContent = 'Failed';
          }
        });

        adjustForm.append(adjLabel, adjInput, adjBtn, adjMsg);
        linuxBox.appendChild(adjustForm);
      }
      frag.appendChild(linuxBox);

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
          const reasonSpan = document.createElement('span');
          reasonSpan.textContent = `#${v.count}: ${v.reason}`;
          const timeSpan = document.createElement('span');
          timeSpan.className = 'text-muted text-nowrap';
          timeSpan.textContent = formatDate(v.timestamp);
          li.append(reasonSpan, timeSpan);
          ul.appendChild(li);
        });
        logBox.appendChild(ul);
      }
      frag.appendChild(logBox);

      // Part 1 & Part 2 Answer Breakdown (collapsible)
      const detailsEl = document.createElement('details');
      detailsEl.className = 'border rounded-3 p-2 bg-light';
      const summaryEl = document.createElement('summary');
      summaryEl.className = 'fw-semibold small p-1';
      summaryEl.style.cursor = 'pointer';
      summaryEl.textContent = 'View Answer-by-Answer Breakdown (Part 1 & Part 2)';
      detailsEl.appendChild(summaryEl);

      const listDiv = document.createElement('div');
      listDiv.className = 'mt-2 d-flex flex-column gap-2 small';

      const addGroup = (title, rows) => {
        const h = document.createElement('div');
        h.className = 'fw-bold mt-2';
        h.textContent = title;
        listDiv.appendChild(h);
        rows.forEach((item) => {
          const row = document.createElement('div');
          row.className = `p-2 rounded border ${item.isCorrect ? 'bg-success-subtle border-success-subtle' : 'bg-white'}`;
          const qLine = document.createElement('div');
          qLine.className = 'fw-semibold';
          qLine.textContent = `${item.number}. ${item.sentence}`;
          const aLine = document.createElement('div');
          aLine.textContent = `Student: ${item.studentAnswer || '(Unanswered)'} • Correct: ${item.correctAnswer}`;
          row.append(qLine, aLine);
          listDiv.appendChild(row);
        });
      };

      addGroup('Part 1: 12 Sub-Tenses', d.part1Breakdown || []);
      addGroup('Part 2: Active → Passive Voice', d.part2Breakdown || []);
      detailsEl.appendChild(listDiv);
      frag.appendChild(detailsEl);

      detailBody.replaceChildren(frag);
    } catch {
      detailTitle.textContent = 'Error';
      detailBody.textContent = 'Unable to load student attempt details.';
    }
  }

  function showDashboard() {
    loginView.classList.add('d-none');
    dashboardView.classList.remove('d-none');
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
        loginSubmitBtn.disabled = false;
        loginSubmitBtn.innerHTML = '<i class="bi bi-box-arrow-in-right me-2" aria-hidden="true"></i> Sign In';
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

  refreshBtn.addEventListener('click', loadAttempts);
  searchInput.addEventListener('input', renderAttemptsTable);
  statusFilter.addEventListener('change', renderAttemptsTable);
  clearFiltersBtn.addEventListener('click', () => {
    searchInput.value = '';
    statusFilter.value = 'all';
    renderAttemptsTable();
  });

  // Check if already authenticated
  fetch('/api/admin/me')
    .then((r) => (r.ok ? showDashboard() : showLogin()))
    .catch(() => showLogin());
})();
