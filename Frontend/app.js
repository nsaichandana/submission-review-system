const API_URL = 'https://submission-review-system-4lh1.onrender.com/api';

function togglePassword(inputId, btn) {
  const input = document.getElementById(inputId);
  if (input.type === 'password') {
    input.type = 'text';
    btn.textContent = '🙈';
  } else {
    input.type = 'password';
    btn.textContent = '👁️';
  }
}

function navigate(hash) {
  window.location.hash = hash;
}

function guardRoutes() {
  const token = localStorage.getItem('token');
  const role = localStorage.getItem('role');
  const name = localStorage.getItem('name');
  const hash = window.location.hash || '#/login';

  if (!token) {
    document.getElementById('authSection').classList.remove('hidden');
    document.getElementById('userControls').classList.add('hidden');
    document.getElementById('contributorDashboard').classList.add('hidden');
    document.getElementById('reviewerDashboard').classList.add('hidden');

    const isReg = hash === '#/register';
    document.getElementById('authError').textContent = '';
    document.getElementById('loginForm').classList.toggle('hidden', isReg);
    document.getElementById('registerForm').classList.toggle('hidden', !isReg);
    document.getElementById('loginTab').classList.toggle('active', !isReg);
    document.getElementById('registerTab').classList.toggle('active', isReg);
    return;
  }

  if (role === 'CONTRIBUTOR' && hash !== '#/contributor/dashboard') {
    window.location.hash = '#/contributor/dashboard';
    return;
  }
  if (role === 'REVIEWER' && hash !== '#/reviewer/dashboard') {
    window.location.hash = '#/reviewer/dashboard';
    return;
  }

  document.getElementById('authSection').classList.add('hidden');
  document.getElementById('userControls').classList.remove('hidden');
  document.getElementById('userBadge').textContent = name + ' (' + role + ')';
  document.getElementById('contributorDashboard').classList.toggle('hidden', role !== 'CONTRIBUTOR');
  document.getElementById('reviewerDashboard').classList.toggle('hidden', role !== 'REVIEWER');

  loadSubmissions();
}

window.addEventListener('hashchange', guardRoutes);

document.getElementById('registerForm').addEventListener('submit', async function(e) {
  e.preventDefault();
  document.getElementById('authError').textContent = '';
  try {
    const res = await fetch(API_URL + '/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: document.getElementById('regName').value,
        email: document.getElementById('regEmail').value,
        password: document.getElementById('regPassword').value,
        role: document.getElementById('regRole').value
      })
    });
    const data = await res.json();
    if (!res.ok) {
      document.getElementById('authError').textContent = data.message || data.error;
      return;
    }
    alert('Account created! Please log in.');
    e.target.reset();
    navigate('#/login');
  } catch (err) {
    document.getElementById('authError').textContent = 'Server waking up, please click Create Account again in a few seconds.';
  }
});

document.getElementById('loginForm').addEventListener('submit', async function(e) {
  e.preventDefault();
  document.getElementById('authError').textContent = '';
  try {
    const res = await fetch(API_URL + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: document.getElementById('loginEmail').value,
        password: document.getElementById('loginPassword').value
      })
    });
    const data = await res.json();
    if (!res.ok) {
      document.getElementById('authError').textContent = data.message || data.error;
      return;
    }

    localStorage.setItem('token', data.token);
    localStorage.setItem('role', data.role);
    localStorage.setItem('name', data.name);
    e.target.reset();
    navigate(data.role === 'REVIEWER' ? '#/reviewer/dashboard' : '#/contributor/dashboard');
  } catch (err) {
    document.getElementById('authError').textContent = 'Server waking up, please click Log In again in a few seconds.';
  }
});

function logout() {
  localStorage.clear();
  navigate('#/login');
}

document.getElementById('articleForm').addEventListener('submit', async function(e) {
  e.preventDefault();
  const res = await fetch(API_URL + '/submissions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + localStorage.getItem('token')
    },
    body: JSON.stringify({
      title: document.getElementById('artTitle').value,
      category: document.getElementById('artCategory').value,
      content: document.getElementById('artContent').value
    })
  });
  const data = await res.json();
  if (!res.ok) {
    alert(data.message || data.error || 'Failed to submit article.');
    return;
  }
  e.target.reset();
  loadSubmissions();
});

async function loadSubmissions(retryCount) {
  const attempt = retryCount || 0;
  const role = localStorage.getItem('role');
  const containerId = role === 'REVIEWER' ? 'reviewerList' : 'contributorList';
  const container = document.getElementById(containerId);
  container.textContent = 'Loading articles from database...';

  try {
    const endpoint = role === 'REVIEWER' ? '/submissions' : '/submissions/my';
    const res = await fetch(API_URL + endpoint, {
      headers: { 'Authorization': 'Bearer ' + localStorage.getItem('token') }
    });
    const articles = await res.json();

    if (!res.ok) {
      if (res.status === 401) {
        logout();
        return;
      }
      container.textContent = articles.message || 'Failed to load articles.';
      return;
    }

    if (role === 'CONTRIBUTOR') {
      renderContributorList(articles);
    } else if (role === 'REVIEWER') {
      renderReviewerList(articles);
    }
  } catch (err) {
    if (attempt < 2) {
      container.textContent = 'Waking up server, retrying...';
      setTimeout(function() {
        loadSubmissions(attempt + 1);
      }, 3000);
    } else {
      container.textContent = 'Could not reach server. Please refresh the page.';
    }
  }
}

function renderContributorList(articles) {
  const listEl = document.getElementById('contributorList');
  listEl.innerHTML = '';
  if (!articles.length) {
    listEl.textContent = 'No articles submitted yet.';
    return;
  }

  articles.forEach(function(a) {
    const card = document.createElement('div');
    card.className = 'article-item';

    const titleEl = document.createElement('h3');
    titleEl.textContent = a.title + ' ';
    const badge = document.createElement('span');
    badge.className = 'badge ' + a.status;
    badge.textContent = a.status;
    titleEl.appendChild(badge);

    const meta = document.createElement('p');
    meta.textContent = 'Category: ' + a.category + ' | Resubmissions Used: ' + a.resubmissionCount + '/2';

    const body = document.createElement('p');
    body.textContent = a.content;

    card.append(titleEl, meta, body);

    if (a.status === 'REJECTED') {
      const box = document.createElement('div');
      box.style.marginTop = '12px';
      box.style.borderTop = '1px solid #e2e8f0';
      box.style.paddingTop = '10px';

      if (a.resubmissionCount < 2) {
        const tIn = document.createElement('input');
        tIn.id = 'edit-title-' + a._id;
        tIn.value = a.title;

        const cIn = document.createElement('input');
        cIn.id = 'edit-cat-' + a._id;
        cIn.value = a.category;

        const bIn = document.createElement('textarea');
        bIn.id = 'edit-content-' + a._id;
        bIn.rows = 3;
        bIn.value = a.content;

        const btn = document.createElement('button');
        btn.textContent = 'Edit & Resubmit';
        btn.onclick = function() { resubmitArticle(a._id); };

        box.append(tIn, cIn, bIn, btn);
      } else {
        const lockedBtn = document.createElement('button');
        lockedBtn.disabled = true;
        lockedBtn.textContent = 'Permanently Rejected (2/2 Resubmissions Used)';
        box.appendChild(lockedBtn);
      }
      card.appendChild(box);
    }
    listEl.appendChild(card);
  });
}

function renderReviewerList(articles) {
  const revEl = document.getElementById('reviewerList');
  revEl.innerHTML = '';
  if (!articles.length) {
    revEl.textContent = 'No submissions found.';
    return;
  }

  articles.forEach(function(a) {
    const card = document.createElement('div');
    card.className = 'article-item';

    const titleEl = document.createElement('h3');
    titleEl.textContent = a.title + ' ';
    const badge = document.createElement('span');
    badge.className = 'badge ' + a.status;
    badge.textContent = a.status;
    titleEl.appendChild(badge);

    const meta = document.createElement('p');
    meta.textContent = 'Author: ' + a.contributorName + ' | Category: ' + a.category + ' | Resubmissions Used: ' + a.resubmissionCount + '/2';

    const body = document.createElement('p');
    body.textContent = a.content;

    const actions = document.createElement('div');
    actions.style.marginTop = '10px';

    const appBtn = document.createElement('button');
    appBtn.className = 'btn-approve';
    appBtn.textContent = 'Approve';
    appBtn.disabled = a.status !== 'PENDING';
    appBtn.onclick = function() { reviewArticle(a._id, 'APPROVED'); };

    const rejBtn = document.createElement('button');
    rejBtn.className = 'btn-reject';
    rejBtn.textContent = 'Reject';
    rejBtn.disabled = a.status !== 'PENDING';
    rejBtn.onclick = function() { reviewArticle(a._id, 'REJECTED'); };

    actions.append(appBtn, rejBtn);
    card.append(titleEl, meta, body, actions);
    revEl.appendChild(card);
  });
}

async function resubmitArticle(id) {
  const res = await fetch(API_URL + '/submissions/' + id + '/resubmit', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + localStorage.getItem('token')
    },
    body: JSON.stringify({
    title: document.getElementById('edit-title-' + id).value,
    category: document.getElementById('edit-cat-' + id).value,
    content: document.getElementById('edit-content-' + id).value
    })
  });
  const data = await res.json();
  if (!res.ok) return alert(data.message || 'Resubmission failed');
loadSubmissions();
}
async function reviewArticle(id, status) {
const res = await fetch(API_URL + '/submissions/' + id + '/review', {
method: 'PATCH',
headers: {
'Content-Type': 'application/json',
'Authorization': 'Bearer ' + localStorage.getItem('token')
},
body: JSON.stringify({ status: status })
});
const data = await res.json();
if (!res.ok) return alert(data.message || 'Review action failed');
loadSubmissions();
}
guardRoutes();