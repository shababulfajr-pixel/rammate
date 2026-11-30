(function () {
  const adminState = {
    tab: 'overview',
    userPage: 1,
    userQuery: '',
    userFilter: 'all',
    reportStatus: 'open',
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  function formatDateTime(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('th-TH', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatUptime(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return `${h} ชม. ${m} นาที`;
  }

  async function loadOverview() {
    try {
      const data = await window.RamAPI.get('/api/admin/stats');
      const m = data.metrics;
      const sys = data.system;

      const badge = $('nav-report-badge');
      if (m.open_reports > 0) {
        badge.textContent = String(m.open_reports);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }

      const kpis = [
        { label: 'สมาชิกทั้งหมด', val: m.total_users.toLocaleString(), sub: `ยืนยันแล้ว ${m.verified_users} คน` },
        { label: 'ออนไลน์ขณะนี้', val: m.online_users.toLocaleString(), sub: `${m.active_sockets} WebSockets` },
        { label: 'คิวสุ่ม Blind Chat', val: m.blind_queue.toLocaleString(), sub: `ห้อง Blind ที่กำลังคุย ${m.active_blind_rooms}` },
        { label: 'ข้อความแชททั้งหมด', val: m.total_messages.toLocaleString(), sub: `ห้องแชทที่เปิดอยู่ ${m.active_rooms}` },
        { label: 'โพสต์ในคอมมู', val: m.total_posts.toLocaleString(), sub: 'รวมโพสต์ทั้งหมด' },
        { label: 'แจ้งรายงานค้างอยู่', val: m.open_reports.toLocaleString(), sub: `บัญชีที่ถูกแบน ${m.banned_users} คน` },
      ];

      $('admin-kpi-grid').innerHTML = kpis
        .map(
          (k) => `
            <div class="kpi-card">
              <div class="kpi-label">${k.label}</div>
              <div class="kpi-value">${k.val}</div>
              <div class="kpi-sub">${k.sub}</div>
            </div>
          `
        )
        .join('');

      const maxCampus = Math.max(...data.campus_breakdown.map((x) => x.count), 1);
      const maxFac = Math.max(...data.faculty_breakdown.map((x) => x.count), 1);

      $('admin-breakdowns').innerHTML = `
        <div style="margin-bottom:14px;">
          <div style="font-size:12px;font-weight:700;color:var(--ink-muted);margin-bottom:8px;">แยกตามวิทยาเขต</div>
          ${data.campus_breakdown
            .map(
              (c) => `
                <div class="bar-row">
                  <span class="bar-label">${esc(c.campus)}</span>
                  <div class="bar-track"><div class="bar-fill" style="width:${Math.round((c.count / maxCampus) * 100)}%"></div></div>
                  <span class="bar-count">${c.count}</span>
                </div>
              `
            )
            .join('')}
        </div>
        <div>
          <div style="font-size:12px;font-weight:700;color:var(--ink-muted);margin-bottom:8px;">คณะยอดนิยม</div>
          ${data.faculty_breakdown
            .map(
              (f) => `
                <div class="bar-row">
                  <span class="bar-label">${esc(f.faculty)}</span>
                  <div class="bar-track"><div class="bar-fill" style="width:${Math.round((f.count / maxFac) * 100)}%;background:var(--ru-gold);"></div></div>
                  <span class="bar-count">${f.count}</span>
                </div>
              `
            )
            .join('')}
        </div>
      `;

      $('admin-system-info').innerHTML = `
        <div class="sys-row"><span>Database Engine</span><strong>${sys.db_engine === 'postgresql' ? 'PostgreSQL Pool (Production)' : 'SQLite WAL (Local Dev)'}</strong></div>
        <div class="sys-row"><span>Redis Multi-Node Pub/Sub</span><strong>${sys.redis_enabled ? 'เชื่อมต่อแล้ว (Scale Ready)' : 'Single-Node Memory Mode'}</strong></div>
        <div class="sys-row"><span>หน่วยความจำ RAM (RSS / Heap)</span><strong>${sys.memory_rss_mb} MB / ${sys.memory_heap_mb} MB</strong></div>
        <div class="sys-row"><span>Node.js Runtime</span><strong>${esc(sys.node_version)}</strong></div>
        <div class="sys-row"><span>เวลาทำงานต่อเนื่อง (Uptime)</span><strong>${formatUptime(sys.uptime_seconds)}</strong></div>
      `;
    } catch (err) {
      window.RamToast?.(err.message, 'error');
    }
  }

  async function loadUsers() {
    try {
      const params = new URLSearchParams({
        q: adminState.userQuery,
        filter: adminState.userFilter,
        page: String(adminState.userPage),
        limit: '20',
      });
      const data = await window.RamAPI.get(`/api/admin/users?${params.toString()}`);
      const rowsHTML = data.users
        .map((u) => {
          const badges = [];
          if (u.role === 'admin') badges.push('<span class="status-pill admin">Admin</span>');
          if (u.is_verified) badges.push('<span class="status-pill resolved">Verified ✓</span>');
          if (u.is_banned) badges.push('<span class="status-pill banned">ถูกแบน</span>');
          if (u.is_online) badges.push('<span class="status-pill resolved">ออนไลน์</span>');

          return `
            <tr>
              <td>
                <div style="display:flex;align-items:center;gap:10px;">
                  <div class="avatar-slot xs">${window.RamAvatar.renderSVG(u.avatar)}</div>
                  <div>
                    <strong>${esc(u.nickname)}</strong>
                    <div style="font-size:11.5px;color:var(--ink-muted);">@${esc(u.username)} • ${esc(u.email || '')}</div>
                  </div>
                </div>
              </td>
              <td>
                <div>${esc(u.faculty)}</div>
                <div style="font-size:11.5px;color:var(--ink-muted);">${esc(u.campus)} • ${esc(u.year_label)}</div>
              </td>
              <td><div style="display:flex;gap:4px;flex-wrap:wrap;">${badges.join('') || '<span style="color:var(--ink-muted);font-size:12px;">สมาชิกทั่วไป</span>'}</div></td>
              <td>
                <div class="admin-actions-cell">
                  <button type="button" class="btn btn-secondary btn-sm btn-adm-verify" data-uid="${u.id}" data-val="${u.is_verified ? '0' : '1'}">
                    ${u.is_verified ? 'ถอดป้าย ✓' : 'ให้ป้าย ✓'}
                  </button>
                  <button type="button" class="btn ${u.is_banned ? 'btn-gold' : 'btn-rose'} btn-sm btn-adm-ban" data-uid="${u.id}" data-val="${u.is_banned ? '0' : '1'}">
                    ${u.is_banned ? 'ปลดแบน' : 'แบนผู้ใช้'}
                  </button>
                  <button type="button" class="btn btn-secondary btn-sm btn-adm-role" data-uid="${u.id}" data-role="${u.role === 'admin' ? 'user' : 'admin'}">
                    ${u.role === 'admin' ? 'ลดสิทธิ์' : 'ตั้งแอดมิน'}
                  </button>
                </div>
              </td>
            </tr>
          `;
        })
        .join('');

      $('admin-user-table-wrap').innerHTML = `
        <table class="admin-table">
          <thead>
            <tr>
              <th>สมาชิก</th>
              <th>คณะ / วิทยาเขต</th>
              <th>สถานะ</th>
              <th>จัดการ</th>
            </tr>
          </thead>
          <tbody>${rowsHTML || '<tr><td colspan="4" style="text-align:center;color:var(--ink-muted);">ไม่พบข้อมูลสมาชิก</td></tr>'}</tbody>
        </table>
      `;

      $('admin-user-pagination').innerHTML = `
        <span>ทั้งหมด ${data.total.toLocaleString()} คน (หน้า ${data.page} / ${data.total_pages})</span>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-secondary btn-sm" id="adm-prev-page" ${data.page <= 1 ? 'disabled' : ''}>← ก่อนหน้า</button>
          <button type="button" class="btn btn-secondary btn-sm" id="adm-next-page" ${data.page >= data.total_pages ? 'disabled' : ''}>ถัดไป →</button>
        </div>
      `;

      $('adm-prev-page')?.addEventListener('click', () => {
        adminState.userPage = Math.max(1, adminState.userPage - 1);
        loadUsers();
      });
      $('adm-next-page')?.addEventListener('click', () => {
        adminState.userPage += 1;
        loadUsers();
      });
    } catch (err) {
      window.RamToast?.(err.message, 'error');
    }
  }

  async function loadReports() {
    try {
      const { reports } = await window.RamAPI.get(`/api/admin/reports?status=${adminState.reportStatus}`);
      if (!reports.length) {
        $('admin-reports-list').innerHTML = `<div class="admin-card" style="text-align:center;color:var(--ink-muted);">ไม่มีรายการแจ้งรายงานในสถานะนี้ 🎉</div>`;
        return;
      }
      $('admin-reports-list').innerHTML = reports
        .map(
          (r) => `
            <div class="admin-item-card">
              <div class="admin-item-head">
                <div>
                  <strong>#${r.id} • ${esc(r.reason)}</strong>
                  <div style="font-size:12px;color:var(--ink-muted);">
                    ผู้แจ้ง: ${esc(r.reporter?.nickname || '-')} (@${esc(r.reporter?.username || '-')}) • ${formatDateTime(r.created_at)}
                  </div>
                </div>
                <span class="status-pill ${esc(r.status)}">${esc(r.status)}</span>
              </div>
              ${r.target_user ? `<div style="font-size:13px;">เป้าหมายผู้ใช้: <strong>${esc(r.target_user.nickname)}</strong> (@${esc(r.target_user.username)}) • ${esc(r.target_user.faculty)}</div>` : ''}
              ${r.target_post ? `<div style="font-size:13px;background:var(--bg-canvas);padding:8px 12px;border-radius:10px;">โพสต์ที่ถูกรายงาน (#${r.target_post.id}): "${esc(r.target_post.content)}"</div>` : ''}
              ${r.details ? `<div style="font-size:13px;color:var(--ink-secondary);">รายละเอียด: ${esc(r.details)}</div>` : ''}
              ${
                r.status === 'open'
                  ? `<div class="admin-item-actions">
                      ${r.target_user ? `<button type="button" class="btn btn-rose btn-sm btn-rep-act" data-rid="${r.id}" data-act="ban_user">🚫 แบนผู้ใช้ทันที</button>` : ''}
                      ${r.target_post ? `<button type="button" class="btn btn-rose btn-sm btn-rep-act" data-rid="${r.id}" data-act="delete_post">🗑️ ลบโพสต์นี้</button>` : ''}
                      <button type="button" class="btn btn-primary btn-sm btn-rep-act" data-rid="${r.id}" data-act="resolve">✓ ปิดเคส (จัดการแล้ว)</button>
                      <button type="button" class="btn btn-secondary btn-sm btn-rep-act" data-rid="${r.id}" data-act="dismiss">ยกฟ้อง</button>
                    </div>`
                  : `<div style="font-size:12px;color:var(--ink-muted);">ดำเนินการแล้ว: ${esc(r.admin_note || '-')}</div>`
              }
            </div>
          `
        )
        .join('');
    } catch (err) {
      window.RamToast?.(err.message, 'error');
    }
  }

  async function loadAdminPosts() {
    try {
      const { posts } = await window.RamAPI.get('/api/admin/posts');
      $('admin-posts-list').innerHTML = posts
        .map(
          (p) => `
            <div class="admin-item-card">
              <div class="admin-item-head">
                <div>
                  <strong>#${p.id} • [${esc(p.category)}]</strong>
                  ${p.is_anonymous ? '<span class="status-pill admin" style="margin-left:6px;">โพสต์ไม่ระบุตัวตน</span>' : ''}
                  <div style="font-size:12px;color:var(--ink-muted);">
                    เจ้าของโพสต์จริง: <strong>${esc(p.real_author?.nickname || '-')}</strong> (@${esc(p.real_author?.username || '-')}) • ${formatDateTime(p.created_at)}
                  </div>
                </div>
                <button type="button" class="btn btn-rose btn-sm btn-adm-del-post" data-pid="${p.id}">🗑️ ลบโพสต์</button>
              </div>
              <div style="font-size:13.5px;white-space:pre-wrap;">${esc(p.content)}</div>
            </div>
          `
        )
        .join('');
    } catch (err) {
      window.RamToast?.(err.message, 'error');
    }
  }

  async function loadAnnouncements() {
    try {
      const { announcements } = await window.RamAPI.get('/api/admin/announcements');
      $('admin-announcements-list').innerHTML = announcements
        .map(
          (a) => `
            <div class="admin-item-card">
              <div class="admin-item-head">
                <div>
                  <strong>📣 ${esc(a.title)}</strong>
                  <div style="font-size:12px;color:var(--ink-muted);">${formatDateTime(a.created_at)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <span class="status-pill ${a.is_active ? 'resolved' : 'dismissed'}">${a.is_active ? 'กำลังแสดงผล' : 'ปิดแล้ว'}</span>
                  ${a.is_active ? `<button type="button" class="btn btn-secondary btn-sm btn-adm-del-ann" data-aid="${a.id}">ปิดประกาศ</button>` : ''}
                </div>
              </div>
              <div style="font-size:13.5px;">${esc(a.message)}</div>
            </div>
          `
        )
        .join('');
    } catch (err) {
      window.RamToast?.(err.message, 'error');
    }
  }

  async function loadLogs() {
    try {
      const { logs } = await window.RamAPI.get('/api/admin/logs');
      $('admin-logs-list').innerHTML = logs.length
        ? logs
            .map(
              (l) => `
                <div class="admin-item-card" style="padding:12px 16px;">
                  <div class="admin-item-head">
                    <div>
                      <span class="status-pill admin">${esc(l.action)}</span>
                      <strong style="margin-left:8px;">${esc(l.target_info)}</strong>
                    </div>
                    <span style="font-size:12px;color:var(--ink-muted);">โดย ${esc(l.admin_nickname || l.admin_username || 'Admin')} • ${formatDateTime(l.created_at)}</span>
                  </div>
                </div>
              `
            )
            .join('')
        : '<div class="admin-card" style="text-align:center;color:var(--ink-muted);">ยังไม่มีประวัติการทำงานของแอดมิน</div>';
    } catch (err) {
      window.RamToast?.(err.message, 'error');
    }
  }

  function switchAdminTab(tab) {
    adminState.tab = tab;
    $('admin-subtabs')
      .querySelectorAll('.filter-pill')
      .forEach((b) => b.classList.toggle('active', b.dataset.adminTab === tab));
    document.querySelectorAll('.admin-panel').forEach((p) => {
      p.classList.toggle('hidden', p.id !== `admin-tab-${tab}`);
    });
    refreshCurrentTab();
  }

  function refreshCurrentTab() {
    if (adminState.tab === 'overview') loadOverview();
    if (adminState.tab === 'users') loadUsers();
    if (adminState.tab === 'reports') loadReports();
    if (adminState.tab === 'posts') loadAdminPosts();
    if (adminState.tab === 'announcements') loadAnnouncements();
    if (adminState.tab === 'logs') loadLogs();
  }

  function bindAdminEvents() {
    $('admin-subtabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-admin-tab]');
      if (btn) switchAdminTab(btn.dataset.adminTab);
    });

    $('btn-admin-refresh')?.addEventListener('click', refreshCurrentTab);

    let searchTimer;
    $('admin-user-search')?.addEventListener('input', (e) => {
      adminState.userQuery = e.target.value;
      adminState.userPage = 1;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(loadUsers, 250);
    });

    $('admin-user-filter')?.addEventListener('change', (e) => {
      adminState.userFilter = e.target.value;
      adminState.userPage = 1;
      loadUsers();
    });

    $('admin-user-table-wrap')?.addEventListener('click', async (e) => {
      const vBtn = e.target.closest('.btn-adm-verify');
      if (vBtn) {
        await window.RamAPI.post(`/api/admin/users/${vBtn.dataset.uid}/verify`, {
          verified: vBtn.dataset.val === '1',
        });
        window.RamToast?.('อัปเดตสถานะยืนยันตัวตนแล้ว', 'success');
        loadUsers();
        loadOverview();
        return;
      }
      const bBtn = e.target.closest('.btn-adm-ban');
      if (bBtn) {
        const ban = bBtn.dataset.val === '1';
        const reason = ban ? window.prompt('ระบุเหตุผลการระงับบัญชี:', 'ละเมิดกฎคอมมูนิตี้ ม.ราม') : '';
        if (ban && reason === null) return;
        await window.RamAPI.post(`/api/admin/users/${bBtn.dataset.uid}/ban`, { ban, reason });
        window.RamToast?.(ban ? 'ระงับบัญชีและตัดการเชื่อมต่อแล้ว' : 'ปลดแบนบัญชีแล้ว', 'success');
        loadUsers();
        loadOverview();
        return;
      }
      const rBtn = e.target.closest('.btn-adm-role');
      if (rBtn) {
        await window.RamAPI.post(`/api/admin/users/${rBtn.dataset.uid}/role`, {
          role: rBtn.dataset.role,
        });
        window.RamToast?.('อัปเดตสิทธิ์ผู้ใช้แล้ว', 'success');
        loadUsers();
      }
    });

    $('admin-report-status')?.addEventListener('change', (e) => {
      adminState.reportStatus = e.target.value;
      loadReports();
    });

    $('admin-reports-list')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('.btn-rep-act');
      if (!btn) return;
      await window.RamAPI.post(`/api/admin/reports/${btn.dataset.rid}/resolve`, {
        action: btn.dataset.act,
      });
      window.RamToast?.('ดำเนินการจัดการรายงานเรียบร้อย', 'success');
      loadReports();
      loadOverview();
    });

    $('admin-posts-list')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('.btn-adm-del-post');
      if (!btn) return;
      await window.RamAPI.del(`/api/admin/posts/${btn.dataset.pid}`);
      window.RamToast?.('ลบโพสต์เรียบร้อย', 'success');
      loadAdminPosts();
      loadOverview();
    });

    $('admin-announcement-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await window.RamAPI.post('/api/admin/announcements', {
        title: $('ann-title').value,
        message: $('ann-message').value,
      });
      $('ann-title').value = '';
      $('ann-message').value = '';
      window.RamToast?.('ส่งประกาศสดถึงผู้ใช้ทุกคนแล้ว! 📣', 'success');
      loadAnnouncements();
    });

    $('admin-announcements-list')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('.btn-adm-del-ann');
      if (!btn) return;
      await window.RamAPI.del(`/api/admin/announcements/${btn.dataset.aid}`);
      window.RamToast?.('ปิดประกาศแล้ว');
      loadAnnouncements();
    });
  }

  document.addEventListener('DOMContentLoaded', bindAdminEvents);

  window.RamAdmin = {
    open: () => {
      loadOverview();
      refreshCurrentTab();
    },
    refreshBadge: loadOverview,
  };
})();
