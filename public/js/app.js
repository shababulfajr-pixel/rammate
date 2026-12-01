(function () {
  const RU_FACULTIES = [
    'คณะนิติศาสตร์',
    'คณะบริหารธุรกิจ',
    'คณะมนุษยศาสตร์',
    'คณะศึกษาศาสตร์',
    'คณะวิทยาศาสตร์',
    'คณะรัฐศาสตร์',
    'คณะเศรษฐศาสตร์',
    'คณะสื่อสารมวลชน',
    'คณะวิศวกรรมศาสตร์',
    'คณะศิลปกรรมศาสตร์',
    'คณะพัฒนาทรัพยากรมนุษย์',
    'คณะสาธารณสุขศาสตร์',
    'คณะทัศนมาตรศาสตร์',
    'คณะธุรกิจการบริการ',
  ];

  const INTENT_LABELS = {
    all: 'เพื่อน / คนคุย',
    friend: 'หาเพื่อน',
    dating: 'หาคนคุย',
    study: 'หาเพื่อนติว',
  };

  const PRESET_INTERESTS = [
    'หอสมุดกลาง',
    'คาเฟ่หน้าม.',
    'ตลาดนัดกกท.',
    'ราม2บางนา',
    'ติวสอบ',
    'ชีทสรุป',
    'LAW1101',
    'RAM1111',
    'ENG1001',
    'หมาล่าซอย24',
    'วิ่งกกท.',
    'ดูหนัง',
    'ฟังเพลงอินดี้',
    'เล่นเกม',
    'บอร์ดเกม',
    'ถ่ายรูปฟิล์ม',
  ];

  const RU_ICEBREAKERS = [
    'ปกติเข้าเรียนที่มอ หรือสายอ่านชีทดูเทปย้อนหลังอยู่หอ?',
    'มีร้านเด็ดหน้าราม หรือแถวราม 2 แนะนำไหม เผื่อไปตามรอย',
    'เทอมนี้ลงไว้กี่วิชา มีตัวไหนโหดสุดไหม?',
    'ตอนเย็นหลังเรียนเสร็จชอบไปเดินตลาดนัด กกท. หรือแวะคาเฟ่ไหนบ่อย?',
    'เข้ามาเล่นแอปนี้ตั้งใจหาเพื่อนกินข้าว เพื่อนติว หรือหาคนคุย?',
    'ลองทายไหมว่าเราเรียนคณะอะไร ทายถูกเดี๋ยวเลี้ยงน้ำแก้วนึง',
  ];

  const STUDIO_PARTS = [
    { key: 'outfit', label: 'ชุดเสื้อผ้า' },
    { key: 'hairStyle', label: 'ทรงผม' },
    { key: 'hairColor', label: 'สีผม' },
    { key: 'eyes', label: 'ดวงตา' },
    { key: 'mouth', label: 'ปาก' },
    { key: 'accessory', label: 'พร็อพเสริม' },
    { key: 'skin', label: 'สีผิว' },
    { key: 'bg', label: 'พื้นหลัง' },
  ];

  const SVG_HEART_OUTLINE =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>';
  const SVG_HEART_SOLID =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>';
  const SVG_COMMENT =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

  const DISCOVER_PAGE_SIZE = 24;
  const POSTS_PAGE_SIZE = 20;

  const state = {
    user: null,
    currentView: 'chat',
    rooms: [],
    roomFilter: 'all',
    roomQuery: '',
    activeRoomId: null,
    activeRoom: null,
    messages: [],
    blindMode: 'all',
    blindCampus: 'all',
    inBlindQueue: false,
    blindQueueStartedAt: 0,
    blindClockTimer: null,
    onlineCount: 0,
    queueCount: 0,
    discoverUsers: [],
    discoverHasMore: false,
    discoverLoading: false,
    posts: [],
    postsHasMore: false,
    postsNextCursor: null,
    postsLoading: false,
    postCategory: 'ทั้งหมด',
    registerAvatar: window.RamAvatar.random(),
    studioAvatar: null,
    studioPart: 'outfit',
    profileInterests: [],
    profileDirty: false,
    typingTimer: null,
    partnerTypingTimer: null,
    searchTimer: null,
    unreadByRoom: {},
    soundEnabled: true,
    baseTitle: document.title,
    pendingReportTarget: { targetUserId: null, targetPostId: null },
  };

  let audioCtx = null;

  const $ = (id) => document.getElementById(id);

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseISO(iso) {
    if (!iso) return null;
    const raw = String(iso);
    const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
    const d = new Date(normalized);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function formatClockTime(iso) {
    const d = parseISO(iso);
    if (!d) return '';
    return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  }

  function formatRoomTime(iso) {
    const d = parseISO(iso);
    if (!d) return '';
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);
    if (diffSec < 45) return 'เมื่อกี้';

    const sameDay =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();
    if (sameDay) {
      return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
    }

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday =
      d.getDate() === yesterday.getDate() &&
      d.getMonth() === yesterday.getMonth() &&
      d.getFullYear() === yesterday.getFullYear();
    if (isYesterday) return 'เมื่อวาน';

    return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
  }

  function formatRelativeTime(iso) {
    const d = parseISO(iso);
    if (!d) return '';
    const now = new Date();
    const diffSec = Math.max(0, Math.floor((now.getTime() - d.getTime()) / 1000));
    if (diffSec < 45) return 'เมื่อกี้';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} นาทีที่แล้ว`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} ชม.ที่แล้ว`;

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday =
      d.getDate() === yesterday.getDate() &&
      d.getMonth() === yesterday.getMonth() &&
      d.getFullYear() === yesterday.getFullYear();
    if (isYesterday) {
      return `เมื่อวาน ${d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}`;
    }
    return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
  }

  function verifiedBadgeHTML(isVerified) {
    return isVerified
      ? '<span class="verified-badge" title="ยืนยันตัวตนแล้ว" aria-label="ยืนยันตัวตนแล้ว">✓</span>'
      : '';
  }

  function showToast(message, type = 'default') {
    const container = $('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  window.RamToast = showToast;

  function unlockAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playMessageChime() {
    if (!state.soundEnabled) return;
    try {
      unlockAudio();
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      const playNote = (freq, start, dur, vol) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(vol, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      };
      playNote(880, now, 0.13, 0.065);
      playNote(1174.66, now + 0.085, 0.17, 0.055);
    } catch {}
  }

  function showMessagePopup(room, previewText) {
    const container = $('msg-popup-container');
    if (!container || !room) return;
    while (container.children.length >= 2) {
      container.firstElementChild.remove();
    }

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'msg-popup';
    card.innerHTML = `
      <div class="avatar-slot sm">${window.RamAvatar.renderSVG(room.partner.avatar)}</div>
      <div class="msg-popup-body">
        <div class="msg-popup-head">
          <span class="msg-popup-name">${escapeHTML(room.partner.nickname)}</span>
          <span class="msg-popup-tag">${room.is_blind_locked ? 'Blind Chat' : 'ข้อความใหม่'}</span>
        </div>
        <div class="msg-popup-text">${escapeHTML(previewText)}</div>
      </div>
    `;

    const dismiss = () => {
      card.style.opacity = '0';
      card.style.transform = 'translateY(-10px)';
      card.style.transition = 'all 0.18s ease';
      setTimeout(() => card.remove(), 200);
    };

    const timer = setTimeout(dismiss, 4500);
    card.addEventListener('click', async () => {
      clearTimeout(timer);
      card.remove();
      switchView('chat');
      await openRoom(room.id);
    });

    container.appendChild(card);
  }

  function notifyIncomingMessage(room, message) {
    if (!room || !message || !state.user) return;
    if (Number(message.sender_id) === Number(state.user.id) || message.msg_type === 'system') return;

    const preview =
      message.msg_type === 'sticker' ? 'ส่งสติกเกอร์อวตาร์' : message.content;

    const isMobile = window.innerWidth <= 820;
    const threadVisibleOnMobile = document
      .querySelector('.chat-workspace')
      ?.classList.contains('thread-open');
    const isViewingThisRoom =
      !document.hidden &&
      state.currentView === 'chat' &&
      state.activeRoomId === room.id &&
      (!isMobile || threadVisibleOnMobile);

    playMessageChime();

    if (!isViewingThisRoom) {
      state.unreadByRoom[room.id] = (state.unreadByRoom[room.id] || 0) + 1;
      updateChatBadge();
      renderRoomList();
      showMessagePopup(room, preview);
    }

    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const n = new Notification(`${room.partner.nickname} • RamMate`, {
          body: preview,
          tag: `rammate-room-${room.id}`,
        });
        n.onclick = () => {
          window.focus();
          switchView('chat');
          openRoom(room.id);
          n.close();
        };
      } catch {}
    }
  }

  function populateFacultySelects() {
    const optionsHTML = RU_FACULTIES.map(
      (f) => `<option value="${escapeHTML(f)}">${escapeHTML(f)}</option>`
    ).join('');
    if ($('reg-faculty')) $('reg-faculty').innerHTML = optionsHTML;
    if ($('prof-faculty')) $('prof-faculty').innerHTML = optionsHTML;
  }

  function renderAuthShowcaseAvatars() {
    const samples = [
      { bg: 'blush', skin: 'ivory', hairStyle: 'long', hairColor: 'chestnut', eyes: 'sparkle', mouth: 'smile', outfit: 'cardigan', accessory: 'ribbon' },
      { bg: 'sky', skin: 'warm', hairStyle: 'curtain', hairColor: 'black', eyes: 'almond', mouth: 'smirk', outfit: 'ru_uniform', accessory: 'glasses' },
      { bg: 'peach', skin: 'porcelain', hairStyle: 'bob', hairColor: 'caramel', eyes: 'wink', mouth: 'cat', outfit: 'street', accessory: 'headphones' },
      { bg: 'navy', skin: 'honey', hairStyle: 'wolf', hairColor: 'navy', eyes: 'chill', mouth: 'grin', outfit: 'workshop', accessory: 'none' },
      { bg: 'gold', skin: 'tan', hairStyle: 'short', hairColor: 'black', eyes: 'round', mouth: 'smile', outfit: 'denim', accessory: 'cap' },
    ];
    if ($('auth-avatar-strip')) {
      $('auth-avatar-strip').innerHTML = samples
        .map((cfg) => `<div class="auth-preview-item">${window.RamAvatar.renderSVG(cfg)}</div>`)
        .join('');
    }
    if ($('register-avatar-preview')) {
      $('register-avatar-preview').innerHTML = window.RamAvatar.renderSVG(state.registerAvatar);
    }
  }

  // ---------------- Session & Shell ----------------
  async function bootstrap() {
    populateFacultySelects();
    renderAuthShowcaseAvatars();
    bindEvents();
    bindRealtimeEvents();

    try {
      const { user } = await window.RamAPI.get('/api/auth/me');
      if (user) {
        await onAuthenticated(user);
      } else {
        showAuthScreen();
      }
    } catch {
      showAuthScreen();
    }
  }

  function showAuthScreen() {
    stopBlindQueueClock();
    state.user = null;
    state.inBlindQueue = false;
    state.activeRoomId = null;
    state.activeRoom = null;
    state.rooms = [];
    state.unreadByRoom = {};
    document.title = state.baseTitle;
    window.RamAPI.ws.disconnect();
    document.body.classList.remove('in-app', 'keyboard-open');
    $('app-shell')?.classList.add('hidden');
    $('auth-view')?.classList.remove('hidden');
    syncBlindQueueUI();
  }

  function showAnnouncementBanner(ann) {
    const banner = $('announcement-banner');
    if (!banner) return;
    if (!ann) {
      banner.classList.add('hidden');
      return;
    }
    try {
      const dismissedId = sessionStorage.getItem('rammate_dismissed_ann');
      if (dismissedId && dismissedId === String(ann.id)) {
        banner.classList.add('hidden');
        return;
      }
    } catch {}
    $('announcement-title').textContent = ann.title;
    $('announcement-message').textContent = ann.message;
    banner.dataset.annId = String(ann.id);
    banner.classList.remove('hidden');
  }

  async function loadActiveAnnouncements() {
    try {
      const { announcements } = await window.RamAPI.get('/api/announcements/active');
      showAnnouncementBanner(announcements && announcements[0] ? announcements[0] : null);
    } catch {}
  }

  async function onAuthenticated(user) {
    state.user = user;
    state.studioAvatar = { ...user.avatar };
    state.profileInterests = [...(user.interests || [])];

    $('auth-view')?.classList.add('hidden');
    $('app-shell')?.classList.remove('hidden');
    document.body.classList.add('in-app');
    if (typeof window.__syncRamViewport === 'function') window.__syncRamViewport();

    const isAdmin = user.role === 'admin';
    $('nav-admin')?.classList.toggle('hidden', !isAdmin);
    $('btn-goto-admin-from-profile')?.classList.toggle('hidden', !isAdmin);

    syncUserUI();
    window.RamAPI.ws.connect();
    loadActiveAnnouncements();

    if (isAdmin) {
      window.RamAdmin?.refreshBadge();
    }

    await loadRooms();
    if (isAdmin && state.rooms.length === 0) {
      switchView('admin');
    } else if (state.rooms.length > 0 && !state.activeRoomId) {
      switchView('chat');
      if (window.innerWidth > 820) {
        await openRoom(state.rooms[0].id);
      } else {
        renderEmptyChatIllustration();
      }
    } else {
      switchView('chat');
      renderEmptyChatIllustration();
    }
  }

  function syncUserUI() {
    if (!state.user) return;
    const avatarSVG = window.RamAvatar.renderSVG(state.user.avatar);
    if ($('rail-user-avatar')) $('rail-user-avatar').innerHTML = avatarSVG;
    if ($('rail-user-nick')) $('rail-user-nick').textContent = state.user.nickname;
    if ($('rail-user-sub')) $('rail-user-sub').textContent = `${state.user.campus} · ${state.user.year_label}`;
    if ($('blind-my-avatar')) $('blind-my-avatar').innerHTML = avatarSVG;
    if ($('composer-my-avatar')) $('composer-my-avatar').innerHTML = avatarSVG;
    if ($('composer-mini-avatar')) $('composer-mini-avatar').innerHTML = avatarSVG;
    renderEmptyChatIllustration();
    renderStickerDrawer();
  }

  function renderEmptyChatIllustration() {
    if (!state.user || !$('chat-empty-avatar')) return;
    $('chat-empty-avatar').innerHTML = window.RamAvatar.renderSVG(state.user.avatar);
  }

  function closeThreadMoreMenu() {
    $('thread-more-menu')?.classList.add('hidden');
  }

  function switchView(viewName) {
    state.currentView = viewName;
    closeThreadMoreMenu();

    document.querySelectorAll('.stage-view').forEach((el) => {
      el.classList.toggle('active', el.id === `view-${viewName}`);
    });
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    const mobileTabTarget =
      viewName === 'avatar' || viewName === 'admin' ? 'profile' : viewName;
    document.querySelectorAll('.mnav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === mobileTabTarget);
    });

    syncBlindQueueUI();

    if (viewName === 'chat') loadRooms();
    if (viewName === 'discover') loadDiscover(true);
    if (viewName === 'community') loadPosts(true);
    if (viewName === 'avatar') renderAvatarStudio();
    if (viewName === 'profile') renderProfileEditor();
    if (viewName === 'admin' && state.user?.role === 'admin') window.RamAdmin?.open();
  }

  // ---------------- Presence & Blind Queue Bar ----------------
  function updatePresenceUI() {
    const online = state.onlineCount;
    const queued = state.queueCount;
    if ($('online-count-label')) {
      $('online-count-label').textContent = online > 0 ? `ออนไลน์ ${online} คน` : 'เชื่อมต่อแล้ว';
    }
    if ($('blind-live-stats')) {
      $('blind-live-stats').textContent =
        queued > 0
          ? `ออนไลน์ ${online} · รอจับคู่ ${queued} คน`
          : online > 0
            ? `ออนไลน์ ${online} คน`
            : 'พร้อมจับคู่';
    }
  }

  function formatElapsedClock(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const ss = String(totalSec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function updateBlindClockText() {
    if (!state.inBlindQueue || !state.blindQueueStartedAt) return;
    const label = formatElapsedClock(Date.now() - state.blindQueueStartedAt);
    if ($('blind-wait-clock')) $('blind-wait-clock').textContent = label;
    if ($('global-queue-timer')) $('global-queue-timer').textContent = label;
  }

  function startBlindQueueClock() {
    if (!state.blindQueueStartedAt) state.blindQueueStartedAt = Date.now();
    clearInterval(state.blindClockTimer);
    updateBlindClockText();
    state.blindClockTimer = setInterval(updateBlindClockText, 1000);
  }

  function stopBlindQueueClock() {
    clearInterval(state.blindClockTimer);
    state.blindClockTimer = null;
    state.blindQueueStartedAt = 0;
    if ($('blind-wait-clock')) $('blind-wait-clock').textContent = '00:00';
    if ($('global-queue-timer')) $('global-queue-timer').textContent = '00:00';
  }

  function syncBlindQueueUI() {
    const queued = Boolean(state.inBlindQueue);
    $('blind-queue-panel')?.classList.toggle('hidden', !queued);
    $('btn-start-blind-queue')?.classList.toggle('hidden', queued);
    $('blind-mystery-ring')?.classList.toggle('searching', queued);
    $('global-queue-bar')?.classList.toggle('hidden', !(queued && state.currentView !== 'blind'));
  }

  // ---------------- Chat & Blind Chat ----------------
  async function loadRooms() {
    try {
      const { rooms } = await window.RamAPI.get('/api/rooms');
      state.rooms = rooms || [];
      renderRoomList();
      updateChatBadge();
    } catch (err) {
      console.error(err);
    }
  }

  function updateChatBadge() {
    const unreadTotal = Object.values(state.unreadByRoom).reduce((s, n) => s + (Number(n) || 0), 0);

    const badge = $('nav-chat-badge');
    const mBadge = $('mnav-chat-badge');
    if (badge) {
      if (unreadTotal > 0) {
        badge.textContent = String(unreadTotal > 99 ? '99+' : unreadTotal);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }
    if (mBadge) {
      if (unreadTotal > 0) {
        mBadge.textContent = String(unreadTotal > 99 ? '99+' : unreadTotal);
        mBadge.classList.remove('hidden');
      } else {
        mBadge.classList.add('hidden');
      }
    }
    document.title = unreadTotal > 0 ? `(${unreadTotal}) ข้อความใหม่ • RamMate` : state.baseTitle;
  }

  function renderRoomList() {
    const listEl = $('room-list');
    if (!listEl) return;

    const q = state.roomQuery.trim().toLowerCase();
    const filtered = state.rooms.filter((r) => {
      if (state.roomFilter === 'blind' && !r.is_blind_locked) return false;
      if (state.roomFilter === 'direct' && r.is_blind_locked) return false;
      if (q) {
        const hay = `${r.partner.nickname || ''} ${r.partner.faculty || ''} ${r.last_message?.content || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      const emptyMsg = q
        ? 'ไม่พบห้องแชทที่ตรงกับคำค้นหา'
        : state.roomFilter === 'blind'
          ? 'ยังไม่มีห้องสุ่มคุยที่ยังไม่เปิดหน้า'
          : state.roomFilter === 'direct'
            ? 'ยังไม่มีแชทที่เปิดโปรไฟล์แล้ว'
            : 'ยังไม่มีรายการแชท ลองสุ่มคุยหรือทักเพื่อนใหม่ได้เลย';
      listEl.innerHTML = `
        <div style="padding:32px 16px;text-align:center;color:var(--ink-muted);font-size:13.5px;line-height:1.6;">
          ${escapeHTML(emptyMsg)}
        </div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map((r) => {
        const isActive = r.id === state.activeRoomId;
        const unread = Number(state.unreadByRoom[r.id] || 0);
        const preview = r.last_message
          ? r.last_message.msg_type === 'sticker'
            ? 'ส่งสติกเกอร์อวตาร์'
            : r.last_message.content
          : 'เริ่มทักทายกันได้เลย';

        const miniBadge =
          r.type === 'blind'
            ? r.is_blind_locked
              ? '<span class="room-tag-mini blind">Blind</span>'
              : '<span class="room-tag-mini unlocked">เปิดชื่อแล้ว</span>'
            : '';

        const verified = !r.is_blind_locked ? verifiedBadgeHTML(r.partner.is_verified) : '';

        return `
          <button type="button" class="room-item ${isActive ? 'active' : ''} ${unread > 0 ? 'has-unread' : ''}" data-room-id="${r.id}">
            <div class="room-avatar-wrap">
              <div class="avatar-slot sm">${window.RamAvatar.renderSVG(r.partner.avatar)}</div>
              ${r.partner.is_online ? '<span class="online-dot"></span>' : ''}
            </div>
            <div class="room-info">
              <div class="room-top">
                <span class="room-name">${escapeHTML(r.partner.nickname)}${verified}</span>
                <span class="room-time">${formatRoomTime(r.last_message?.created_at || r.updated_at)}</span>
              </div>
              <div class="room-preview-row">
                ${miniBadge}
                <span class="room-preview">${escapeHTML(preview)}</span>
                ${unread > 0 ? `<span class="room-unread-badge">${unread > 99 ? '99+' : unread}</span>` : ''}
              </div>
            </div>
          </button>
        `;
      })
      .join('');
  }

  async function openRoom(roomId, { silentSync = false } = {}) {
    try {
      const { room, messages } = await window.RamAPI.get(`/api/rooms/${roomId}/messages`);
      state.activeRoomId = room.id;
      state.activeRoom = room;
      state.messages = messages || [];
      if (state.unreadByRoom[room.id]) {
        delete state.unreadByRoom[room.id];
      }

      const idx = state.rooms.findIndex((r) => r.id === room.id);
      if (idx >= 0) state.rooms[idx] = room;
      else state.rooms.unshift(room);

      $('chat-empty-state')?.classList.add('hidden');
      $('chat-active-panel')?.classList.remove('hidden');
      if (!silentSync) {
        document.querySelector('.chat-workspace')?.classList.add('thread-open');
        closeThreadMoreMenu();
      }
      $('typing-indicator')?.classList.add('hidden');

      renderRoomList();
      updateChatBadge();
      renderActiveRoomHeader();
      renderMessages();
      if (!silentSync && window.innerWidth > 820) $('chat-input')?.focus();
    } catch (err) {
      if (!silentSync) showToast(err.message, 'error');
    }
  }

  function renderActiveRoomHeader() {
    const r = state.activeRoom;
    if (!r) return;

    $('thread-avatar').innerHTML = window.RamAvatar.renderSVG(r.partner.avatar);
    $('thread-name').innerHTML = `${escapeHTML(r.partner.nickname)}${!r.is_blind_locked ? verifiedBadgeHTML(r.partner.is_verified) : ''}`;

    const partnerTrigger = $('thread-partner-trigger');
    const modeTag = $('thread-mode-tag');
    const revealBtn = $('btn-reveal-profile');
    const viewProfileBtn = $('btn-view-partner-profile');
    const endBlindBtn = $('btn-end-blind');
    const banner = $('blind-status-banner');

    if (r.is_blind_locked) {
      partnerTrigger?.classList.add('locked');
      if (partnerTrigger) partnerTrigger.title = 'ต้องเปิดโปรไฟล์ตรงกันทั้งคู่ก่อนจึงจะดูโปรไฟล์เต็มได้';
      modeTag.textContent = 'ไม่เปิดหน้า';
      modeTag.className = 'mode-tag blind';
      $('thread-subtitle').textContent = `วิทยาเขต${r.partner.campus} · โค้ดเนมคุณ: ${r.my_codename || '-'}`;

      revealBtn.classList.remove('hidden');
      viewProfileBtn.classList.add('hidden');
      endBlindBtn.classList.remove('hidden');
      banner.classList.remove('hidden');

      if (r.my_revealed && !r.partner_revealed) {
        revealBtn.textContent = 'รออีกฝ่ายตกลง...';
        revealBtn.disabled = true;
        $('blind-banner-title').textContent = 'ส่งคำขอเปิดโปรไฟล์แล้ว';
        $('blind-banner-desc').textContent = 'รอให้อีกฝ่ายกดตอบรับ ระบบจะเปิดชื่อและคณะของทั้งคู่พร้อมกัน';
      } else if (!r.my_revealed && r.partner_revealed) {
        revealBtn.textContent = 'ตกลงเปิดโปรไฟล์';
        revealBtn.disabled = false;
        $('blind-banner-title').textContent = 'อีกฝ่ายขอเปิดโปรไฟล์กับคุณ';
        $('blind-banner-desc').textContent = 'กดปุ่ม "ตกลงเปิดโปรไฟล์" ด้านขวาบนเพื่อทำความรู้จักตัวจริงกันได้เลย';
      } else {
        revealBtn.textContent = 'ขอเปิดโปรไฟล์';
        revealBtn.disabled = false;
        $('blind-banner-title').textContent = 'โหมดไม่เปิดหน้า';
        $('blind-banner-desc').textContent = 'คุยผ่านอวตาร์ไปก่อน ถ้าคุยถูกคอค่อยกดขอเปิดโปรไฟล์พร้อมกัน';
      }

      const hints = (r.partner.interests || [])
        .map((t) => `<span class="mini-chip">#${escapeHTML(t)}</span>`)
        .join('');
      $('blind-banner-interests').innerHTML = hints;
    } else {
      partnerTrigger?.classList.remove('locked');
      if (partnerTrigger) partnerTrigger.title = 'แตะเพื่อดูข้อมูลโปรไฟล์';
      banner.classList.add('hidden');
      revealBtn.classList.add('hidden');
      endBlindBtn.classList.add('hidden');
      viewProfileBtn.classList.remove('hidden');

      if (r.type === 'blind') {
        modeTag.textContent = 'เปิดโปรไฟล์แล้ว';
        modeTag.className = 'mode-tag unlocked';
      } else {
        modeTag.className = 'mode-tag hidden';
      }

      const onlineText = r.partner.is_online ? 'ออนไลน์ · ' : '';
      $('thread-subtitle').textContent = `${onlineText}${r.partner.faculty} · ${r.partner.campus} · ${r.partner.year_label}`;
    }
  }

  function isSameCluster(mA, mB) {
    if (!mA || !mB) return false;
    if (mA.msg_type === 'system' || mB.msg_type === 'system') return false;
    if (Number(mA.sender_id) !== Number(mB.sender_id)) return false;
    const dA = parseISO(mA.created_at);
    const dB = parseISO(mB.created_at);
    if (!dA || !dB) return false;
    return Math.abs(dB.getTime() - dA.getTime()) < 180000;
  }

  function renderMessages() {
    const feed = $('message-feed');
    const r = state.activeRoom;
    if (!feed || !r || !state.user) return;

    const list = state.messages;
    feed.innerHTML = list
      .map((m, idx) => {
        if (m.msg_type === 'system') {
          return `<div class="msg-system">${escapeHTML(m.content)}</div>`;
        }
        const isMine = Number(m.sender_id) === Number(state.user.id);
        const senderAvatar = isMine ? state.user.avatar : r.partner.avatar;
        const groupedWithPrev = isSameCluster(list[idx - 1], m);
        const groupedWithNext = isSameCluster(m, list[idx + 1]);

        let bodyHTML = '';
        if (m.msg_type === 'sticker') {
          bodyHTML = window.RamAvatar.renderSticker(senderAvatar, m.content);
        } else {
          const extraCls = [
            m.msg_type === 'icebreaker' ? 'icebreaker' : '',
            m.pending ? 'pending' : '',
          ]
            .filter(Boolean)
            .join(' ');
          bodyHTML = `<div class="msg-bubble ${extraCls}">${escapeHTML(m.content)}</div>`;
        }

        const avatarCell = !isMine
          ? !groupedWithNext
            ? `<div class="avatar-slot xs">${window.RamAvatar.renderSVG(senderAvatar)}</div>`
            : '<div class="msg-avatar-spacer"></div>'
          : '';

        const timeLabel = m.pending
          ? '<span class="msg-time">กำลังส่ง...</span>'
          : !groupedWithNext
            ? `<span class="msg-time">${formatClockTime(m.created_at)}</span>`
            : '';

        return `
          <div class="msg-row ${isMine ? 'mine' : 'theirs'} ${groupedWithPrev ? 'grouped' : ''}">
            ${avatarCell}
            <div class="msg-bubble-col">
              ${bodyHTML}
              ${timeLabel}
            </div>
          </div>
        `;
      })
      .join('');

    feed.scrollTop = feed.scrollHeight;
  }

  async function sendChatMessage(content, msgType = 'text', { restoreInputOnFail = false } = {}) {
    const roomId = state.activeRoomId;
    const clean = String(content || '').trim();
    if (!roomId || !clean || !state.user) return;

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimisticMsg = {
      id: tempId,
      room_id: roomId,
      sender_id: state.user.id,
      content: clean,
      msg_type: msgType,
      created_at: new Date().toISOString(),
      pending: true,
    };

    state.messages.push(optimisticMsg);
    renderMessages();

    try {
      const { message, room } = await window.RamAPI.post(`/api/rooms/${roomId}/messages`, {
        content: clean,
        msg_type: msgType,
      });
      state.messages = state.messages.filter((m) => m.id !== tempId);
      appendMessageIfNew(room, message);
    } catch (err) {
      state.messages = state.messages.filter((m) => m.id !== tempId);
      renderMessages();
      if (restoreInputOnFail && $('chat-input')) {
        const input = $('chat-input');
        input.value = input.value ? `${clean} ${input.value}` : clean;
        input.focus();
      }
      showToast(err.message || 'ส่งข้อความไม่สำเร็จ กรุณาลองใหม่', 'error');
    }
  }

  function appendMessageIfNew(room, message) {
    if (!room || !message) return;
    const idx = state.rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) state.rooms.splice(idx, 1);
    state.rooms.unshift(room);
    renderRoomList();
    updateChatBadge();

    if (state.activeRoomId === room.id) {
      state.activeRoom = room;
      if (!state.messages.some((m) => Number(m.id) === Number(message.id))) {
        state.messages.push(message);
      }
      renderMessages();
      renderActiveRoomHeader();
    }
  }

  function renderStickerDrawer() {
    if (!state.user || !$('sticker-grid')) return;
    $('sticker-grid').innerHTML = window.RamAvatar.STICKERS.map(
      (st) => `
        <button type="button" class="sticker-pick-btn" data-sticker-id="${st.id}" title="${escapeHTML(st.label)}">
          ${window.RamAvatar.renderSticker(state.user.avatar, st.id)}
        </button>
      `
    ).join('');
  }

  function renderIcebreakerDrawer() {
    if (!$('icebreaker-list')) return;
    $('icebreaker-list').innerHTML = RU_ICEBREAKERS.map(
      (q) => `<button type="button" class="icebreaker-btn" data-icebreaker="${escapeHTML(q)}">${escapeHTML(q)}</button>`
    ).join('');
  }

  function openPartnerProfileModal(partner, opts = {}) {
    if (!partner || partner.is_hidden) return;
    const interestsHTML = (partner.interests || [])
      .map((t) => `<span class="interest-chip">#${escapeHTML(t)}</span>`)
      .join('');

    const canDirectChat =
      partner.id &&
      state.user &&
      Number(partner.id) !== Number(state.user.id) &&
      !opts.inRoomId;

    $('modal-body').innerHTML = `
      <div class="modal-profile-center">
        <div class="avatar-slot xl">${window.RamAvatar.renderSVG(partner.avatar)}</div>
        <h2 id="modal-partner-name">${escapeHTML(partner.nickname)}${verifiedBadgeHTML(partner.is_verified)}</h2>
        <p>${escapeHTML(partner.faculty || '')} · ${escapeHTML(partner.campus || '')}${partner.year_label ? ` · ${escapeHTML(partner.year_label)}` : ''}</p>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:center;">
          <span class="intent-badge ${escapeHTML(partner.intent || 'all')}">${escapeHTML(INTENT_LABELS[partner.intent] || 'เพื่อน / คนคุย')}</span>
          ${partner.is_online ? '<span class="status-pill resolved">ออนไลน์ตอนนี้</span>' : ''}
        </div>
        ${partner.bio ? `<p style="margin-top:6px;">${escapeHTML(partner.bio)}</p>` : ''}
        ${interestsHTML ? `<div class="tag-row" style="justify-content:center;margin-top:6px;">${interestsHTML}</div>` : ''}
        ${partner.social_handle ? `<div class="modal-social-box">ช่องทางติดต่อ: ${escapeHTML(partner.social_handle)}</div>` : ''}
        ${
          canDirectChat
            ? `<div style="display:flex;gap:8px;width:100%;margin-top:12px;">
                <button type="button" class="btn btn-primary btn-block" id="btn-modal-start-chat" data-uid="${partner.id}">ทักแชทเลย</button>
                <button type="button" class="btn btn-secondary" id="btn-modal-report-user" data-uid="${partner.id}">แจ้งปัญหา</button>
              </div>`
            : ''
        }
      </div>
    `;
    $('profile-modal').classList.remove('hidden');

    $('btn-modal-start-chat')?.addEventListener('click', async () => {
      $('profile-modal').classList.add('hidden');
      try {
        const { room } = await window.RamAPI.post('/api/rooms/direct', {
          targetUserId: Number(partner.id),
        });
        switchView('chat');
        await openRoom(room.id);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    $('btn-modal-report-user')?.addEventListener('click', () => {
      $('profile-modal').classList.add('hidden');
      openReportModal({ targetUserId: Number(partner.id), targetPostId: null });
    });
  }

  async function openUserProfileById(userId) {
    if (!userId) return;
    try {
      const { user } = await window.RamAPI.get(`/api/users/${Number(userId)}`);
      if (user) openPartnerProfileModal(user);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openReportModal(target) {
    state.pendingReportTarget = target;
    $('report-modal')?.classList.remove('hidden');
  }

  // ---------------- Blind Chat Queue ----------------
  async function startBlindQueue() {
    state.inBlindQueue = true;
    state.blindQueueStartedAt = Date.now();
    startBlindQueueClock();
    syncBlindQueueUI();

    const sent = window.RamAPI.ws.send({
      type: 'blind_join',
      mode: state.blindMode,
      campus: state.blindCampus,
    });

    if (!sent) {
      try {
        const res = await window.RamAPI.post('/api/blind/match', {
          mode: state.blindMode,
          campus: state.blindCampus,
        });
        if (res.room) {
          state.inBlindQueue = false;
          stopBlindQueueClock();
          syncBlindQueueUI();
          showToast(`จับคู่สำเร็จ พบกับ ${res.room.partner.nickname}`, 'gold');
          switchView('chat');
          await openRoom(res.room.id);
        }
      } catch (err) {
        cancelBlindQueue();
        showToast(err.message, 'error');
      }
    }
  }

  function cancelBlindQueue() {
    state.inBlindQueue = false;
    stopBlindQueueClock();
    syncBlindQueueUI();
    window.RamAPI.ws.send({ type: 'blind_leave' });
  }

  // ---------------- Discover (Friends / Study / Dating) ----------------
  async function loadDiscover(reset = true) {
    if (state.discoverLoading) return;
    state.discoverLoading = true;

    const intent = $('discover-intent-filter')?.value || 'all';
    const campus = $('discover-campus-filter')?.value || 'all';
    const q = $('discover-search')?.value.trim() || '';
    const offset = reset ? 0 : state.discoverUsers.length;

    const params = new URLSearchParams({
      intent,
      campus,
      q,
      limit: String(DISCOVER_PAGE_SIZE),
      offset: String(offset),
    });

    try {
      const { users, has_more } = await window.RamAPI.get(`/api/users/discover?${params.toString()}`);
      state.discoverUsers = reset ? users : [...state.discoverUsers, ...users];
      state.discoverHasMore = Boolean(has_more);
      renderDiscoverGrid();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.discoverLoading = false;
    }
  }

  function renderDiscoverGrid() {
    const grid = $('discover-grid');
    const moreBtn = $('btn-discover-more');
    if (!grid) return;

    moreBtn?.classList.toggle('hidden', !state.discoverHasMore);

    if (!state.discoverUsers.length) {
      grid.innerHTML = `
        <div style="grid-column:1/-1;padding:36px 16px;text-align:center;color:var(--ink-muted);">
          ไม่พบเพื่อนนักศึกษาตามตัวกรองนี้ ลองล้างคำค้นหาหรือเลือกทุกวิทยาเขตดูนะ
        </div>`;
      return;
    }

    grid.innerHTML = state.discoverUsers
      .map((u) => {
        const tags = (u.interests || [])
          .slice(0, 4)
          .map((t) => `<span class="interest-chip">#${escapeHTML(t)}</span>`)
          .join('');

        const primaryFriendMode = u.intent === 'study' ? 'study' : 'friend';
        const primaryFriendLabel = u.intent === 'study' ? 'ชวนติวสอบ' : 'ทักหาเพื่อน';

        const actionsHTML = u.waved_by_me
          ? `<button type="button" class="btn btn-primary btn-sm btn-open-direct" data-uid="${u.id}">เปิดห้องแชท</button>`
          : `
              <button type="button" class="btn btn-secondary btn-sm btn-wave" data-uid="${u.id}" data-mode="${primaryFriendMode}">
                ${primaryFriendLabel}
              </button>
              <button type="button" class="btn btn-rose btn-sm btn-wave" data-uid="${u.id}" data-mode="dating">
                ชวนคุย
              </button>
            `;

        return `
          <article class="person-card">
            <button type="button" class="person-head-btn" data-view-uid="${u.id}" title="ดูโปรไฟล์เต็ม">
              <div class="room-avatar-wrap">
                <div class="avatar-slot md">${window.RamAvatar.renderSVG(u.avatar)}</div>
                ${u.is_online ? '<span class="online-dot"></span>' : ''}
              </div>
              <div style="min-width:0;flex:1;">
                <div class="person-title">
                  <h3>${escapeHTML(u.nickname)}${verifiedBadgeHTML(u.is_verified)}</h3>
                  <span class="intent-badge ${escapeHTML(u.intent)}">${escapeHTML(INTENT_LABELS[u.intent] || 'เพื่อน / คนคุย')}</span>
                </div>
                <div class="person-meta">${escapeHTML(u.faculty)} · ${escapeHTML(u.campus)} (${escapeHTML(u.year_label)})</div>
              </div>
            </button>
            <p class="person-bio">${escapeHTML(u.bio || 'ยังไม่ได้เขียนคำแนะนำตัว — ทักมาคุยทำความรู้จักกันได้นะ')}</p>
            ${tags ? `<div class="tag-row">${tags}</div>` : ''}
            <div class="person-actions">${actionsHTML}</div>
          </article>
        `;
      })
      .join('');
  }

  // ---------------- Community Board ----------------
  function expandComposer() {
    $('composer-collapsed-bar')?.classList.add('hidden');
    $('post-composer')?.classList.remove('hidden');
    if (state.postCategory !== 'ทั้งหมด' && $('post-category')) {
      $('post-category').value = state.postCategory;
    }
    setTimeout(() => $('post-content')?.focus(), 40);
  }

  function collapseComposer() {
    $('post-composer')?.classList.add('hidden');
    $('composer-collapsed-bar')?.classList.remove('hidden');
  }

  async function loadPosts(reset = true) {
    if (state.postsLoading) return;
    state.postsLoading = true;

    const params = new URLSearchParams({
      category: state.postCategory,
      limit: String(POSTS_PAGE_SIZE),
    });
    if (!reset && state.postsNextCursor) {
      params.set('before', String(state.postsNextCursor));
    }

    try {
      const { posts, has_more, next_cursor } = await window.RamAPI.get(
        `/api/posts?${params.toString()}`
      );
      state.posts = reset ? posts : [...state.posts, ...posts];
      state.postsHasMore = Boolean(has_more);
      state.postsNextCursor = next_cursor || null;
      renderPosts();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.postsLoading = false;
    }
  }

  function renderPosts() {
    const feed = $('community-feed');
    const moreBtn = $('btn-posts-more');
    if (!feed || !state.user) return;

    moreBtn?.classList.toggle('hidden', !state.postsHasMore);

    if (!state.posts.length) {
      feed.innerHTML = `
        <div style="text-align:center;color:var(--ink-muted);padding:36px 16px;">
          ยังไม่มีโพสต์ในหมวดนี้ ลองเขียนโพสต์ชวนเพื่อนคุยด้านล่างได้เลย
        </div>`;
      return;
    }

    feed.innerHTML = state.posts
      .map((p) => {
        const isAnon = Boolean(p.author.is_anonymous);
        const authorClickable = !isAnon && p.author.id;
        const canChatAuthor = !isAnon && p.author.id && Number(p.author.id) !== Number(state.user.id);

        const commentsHTML = (p.comments || [])
          .map(
            (c) => `
              <div class="comment-item">
                <div class="avatar-slot xs">${window.RamAvatar.renderSVG(c.author.avatar)}</div>
                <div class="comment-content">
                  <strong>${escapeHTML(c.author.nickname)}${verifiedBadgeHTML(c.author.is_verified)}</strong>
                  <span>${escapeHTML(c.content)}</span>
                </div>
              </div>
            `
          )
          .join('');

        return `
          <article class="post-card" data-post-id="${p.id}">
            <div class="post-header">
              <button type="button" class="post-author-btn ${authorClickable ? '' : 'static'}" ${authorClickable ? `data-view-uid="${p.author.id}"` : ''}>
                <div class="avatar-slot sm">${window.RamAvatar.renderSVG(p.author.avatar)}</div>
                <div>
                  <div class="post-author-name">${escapeHTML(p.author.nickname)}${verifiedBadgeHTML(p.author.is_verified)}</div>
                  <div class="post-author-meta">${escapeHTML(p.author.faculty)} · ${escapeHTML(p.author.campus)} · ${formatRelativeTime(p.created_at)}</div>
                </div>
              </button>
              <div class="post-head-right">
                <span class="post-cat-tag">${escapeHTML(p.category)}</span>
              </div>
            </div>
            <p class="post-body">${escapeHTML(p.content)}</p>
            <div class="post-actions">
              <button type="button" class="post-action-btn btn-like-post ${p.liked_by_me ? 'liked' : ''}" data-post-id="${p.id}">
                ${p.liked_by_me ? SVG_HEART_SOLID : SVG_HEART_OUTLINE}
                <span>ถูกใจ ${p.like_count > 0 ? p.like_count : ''}</span>
              </button>
              <button type="button" class="post-action-btn btn-focus-comment" data-post-id="${p.id}">
                ${SVG_COMMENT}
                <span>ความเห็น ${p.comments.length > 0 ? p.comments.length : ''}</span>
              </button>
              ${
                canChatAuthor
                  ? `<button type="button" class="post-action-btn btn-chat-author" data-uid="${p.author.id}" style="margin-left:auto;color:var(--ru-navy);">ทักแชท</button>`
                  : ''
              }
              ${
                p.can_delete
                  ? `<button type="button" class="post-action-btn danger btn-delete-post" data-post-id="${p.id}" style="${canChatAuthor ? '' : 'margin-left:auto;'}">ลบโพสต์</button>`
                  : `<button type="button" class="post-action-btn btn-report-post" data-post-id="${p.id}" style="${canChatAuthor ? '' : 'margin-left:auto;'}font-weight:500;color:var(--ink-muted);">แจ้งปัญหา</button>`
              }
            </div>
            <div class="post-comments">
              ${commentsHTML}
              <form class="comment-form" data-post-id="${p.id}">
                <input type="text" placeholder="แสดงความคิดเห็น..." maxlength="300" required />
                <button type="submit" class="btn btn-secondary btn-sm">ส่ง</button>
              </form>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // ---------------- Avatar Studio ----------------
  function renderAvatarStudio() {
    if (!state.user) return;
    if (!state.studioAvatar) state.studioAvatar = { ...state.user.avatar };

    $('studio-live-avatar').innerHTML = window.RamAvatar.renderSVG(state.studioAvatar);
    $('studio-preview-name').textContent = state.user.nickname;
    $('studio-preview-sub').textContent = `${state.user.faculty} · ${state.user.campus}`;

    const isDirty = JSON.stringify(state.studioAvatar) !== JSON.stringify(state.user.avatar);
    if ($('btn-studio-save')) {
      $('btn-studio-save').textContent = isDirty ? 'บันทึกการเปลี่ยนแปลง' : 'บันทึกอวตาร์';
    }

    if ($('studio-sticker-samples')) {
      $('studio-sticker-samples').innerHTML = window.RamAvatar.STICKERS.map((st) =>
        window.RamAvatar.renderSticker(state.studioAvatar, st.id)
      ).join('');
    }

    $('studio-part-tabs').innerHTML = STUDIO_PARTS.map(
      (part) => `
        <button type="button" class="part-tab ${state.studioPart === part.key ? 'active' : ''}" data-part="${part.key}">
          ${part.label}
        </button>
      `
    ).join('');

    const items = window.RamAvatar.PALETTES[state.studioPart] || [];
    const currentVal = state.studioAvatar[state.studioPart];
    const isSwatchOnly = ['bg', 'skin', 'hairColor'].includes(state.studioPart);

    $('studio-options-panel').innerHTML = items
      .map((item) => {
        const selected = item.id === currentVal;
        const visual = isSwatchOnly
          ? `<span class="swatch-circle" style="background:${item.fill}"></span>`
          : `<div class="option-mini-preview">${window.RamAvatar.renderSVG({
              ...state.studioAvatar,
              [state.studioPart]: item.id,
            })}</div>`;
        return `
          <button type="button" class="studio-option-btn ${selected ? 'selected' : ''}" data-part="${state.studioPart}" data-val="${item.id}">
            ${visual}
            <span>${escapeHTML(item.label)}</span>
          </button>
        `;
      })
      .join('');
  }

  // ---------------- Profile Editor ----------------
  function setProfileDirty(dirty, savedMessage) {
    state.profileDirty = dirty;
    const hint = $('prof-dirty-hint');
    if (!hint) return;
    if (dirty) {
      hint.textContent = 'มีการแก้ไขที่ยังไม่ได้บันทึก';
      hint.classList.add('unsaved');
    } else {
      hint.textContent = savedMessage || 'ข้อมูลโปรไฟล์เป็นปัจจุบัน';
      hint.classList.remove('unsaved');
    }
  }

  function updateBioCounter() {
    const bio = $('prof-bio');
    const counter = $('prof-bio-count');
    if (bio && counter) {
      counter.textContent = `${bio.value.length}/280`;
    }
  }

  function renderProfileEditor() {
    const u = state.user;
    if (!u) return;
    state.profileInterests = [...(u.interests || [])];

    $('profile-avatar-preview').innerHTML = window.RamAvatar.renderSVG(u.avatar);
    $('profile-display-nick').innerHTML = `${escapeHTML(u.nickname)}${verifiedBadgeHTML(u.is_verified)}`;
    $('profile-display-meta').textContent = `${u.faculty} · ${u.campus} · ${u.year_label}`;
    $('profile-display-handle').textContent = `@${u.username}${u.email ? ` · ${u.email}` : ''}`;

    $('prof-nickname').value = u.nickname || '';
    $('prof-faculty').value = u.faculty || RU_FACULTIES[0];
    $('prof-campus').value = u.campus || 'หัวหมาก';
    $('prof-year').value = u.year_label || 'รหัส 67';
    $('prof-intent').value = u.intent || 'all';
    $('prof-social').value = u.social_handle || '';
    $('prof-bio').value = u.bio || '';
    $('prof-allow-blind').checked = Boolean(u.allow_blind_chat);

    updateBioCounter();
    renderProfileInterestTags();
    setProfileDirty(false);
  }

  function renderProfileInterestTags() {
    const allTags = Array.from(new Set([...PRESET_INTERESTS, ...state.profileInterests]));
    $('prof-interests-tags').innerHTML = allTags
      .map((tag) => {
        const active = state.profileInterests.includes(tag);
        return `<button type="button" class="tag-toggle ${active ? 'active' : ''}" data-tag="${escapeHTML(tag)}">#${escapeHTML(tag)}</button>`;
      })
      .join('');
  }

  // ---------------- Realtime WebSocket Handlers ----------------
  function bindRealtimeEvents() {
    window.RamAPI.ws.on('open', () => {
      if (!state.user) return;
      if (state.inBlindQueue) {
        window.RamAPI.ws.send({
          type: 'blind_join',
          mode: state.blindMode,
          campus: state.blindCampus,
        });
      }
      loadRooms();
      if (state.activeRoomId) {
        openRoom(state.activeRoomId, { silentSync: true });
      }
    });

    window.RamAPI.ws.on('presence', (data) => {
      state.onlineCount = Number(data.online_count || 0);
      state.queueCount = Number(data.queue_count || 0);
      updatePresenceUI();
    });

    window.RamAPI.ws.on('blind_queue_status', (data) => {
      if (typeof data.queue_count === 'number') {
        state.queueCount = data.queue_count;
        updatePresenceUI();
      }
    });

    window.RamAPI.ws.on('blind_matched', async (data) => {
      state.inBlindQueue = false;
      stopBlindQueueClock();
      syncBlindQueueUI();

      playMessageChime();
      showMessagePopup(data.room, 'จับคู่สุ่มคุยสำเร็จ แตะเพื่อเริ่มทักทาย');
      switchView('chat');
      await openRoom(data.room.id);
    });

    window.RamAPI.ws.on('blind_timeout', (data) => {
      cancelBlindQueue();
      showToast(data.message || 'ยังไม่พบคู่สุ่มในขณะนี้', 'error');
    });

    window.RamAPI.ws.on('new_message', (data) => {
      appendMessageIfNew(data.room, data.message);
      notifyIncomingMessage(data.room, data.message);
    });

    window.RamAPI.ws.on('typing', (data) => {
      if (data.room_id !== state.activeRoomId || data.user_id === state.user?.id) return;
      const el = $('typing-indicator');
      if (!el) return;
      if (data.is_typing) {
        $('typing-text').textContent = `${state.activeRoom?.partner.nickname || 'อีกฝ่าย'} กำลังพิมพ์...`;
        el.classList.remove('hidden');
        clearTimeout(state.partnerTypingTimer);
        state.partnerTypingTimer = setTimeout(() => el.classList.add('hidden'), 3500);
      } else {
        el.classList.add('hidden');
      }
    });

    window.RamAPI.ws.on('profile_revealed', (data) => {
      const idx = state.rooms.findIndex((r) => r.id === data.room.id);
      if (idx >= 0) state.rooms[idx] = data.room;
      renderRoomList();
      updateChatBadge();
      if (state.activeRoomId === data.room.id) {
        state.activeRoom = data.room;
        renderActiveRoomHeader();
        showToast(`เปิดโปรไฟล์สำเร็จ ยินดีที่ได้รู้จัก ${data.room.partner.nickname}`, 'success');
        openPartnerProfileModal(data.room.partner, { inRoomId: data.room.id });
      }
    });

    window.RamAPI.ws.on('room_updated', (data) => {
      const idx = state.rooms.findIndex((r) => r.id === data.room.id);
      if (idx >= 0) state.rooms[idx] = data.room;
      renderRoomList();
      if (state.activeRoomId === data.room.id) {
        state.activeRoom = data.room;
        renderActiveRoomHeader();
      }
    });

    window.RamAPI.ws.on('room_ended', (data) => {
      state.rooms = state.rooms.filter((r) => r.id !== data.room.id);
      delete state.unreadByRoom[data.room.id];
      renderRoomList();
      updateChatBadge();
      if (state.activeRoomId === data.room.id) {
        state.activeRoomId = null;
        state.activeRoom = null;
        $('chat-active-panel')?.classList.add('hidden');
        $('chat-empty-state')?.classList.remove('hidden');
        document.querySelector('.chat-workspace')?.classList.remove('thread-open');
        showToast('ห้องสุ่มคุยนี้สิ้นสุดลงแล้ว');
      }
    });

    window.RamAPI.ws.on('announcement', (data) => {
      if (data.announcement) {
        try {
          sessionStorage.removeItem('rammate_dismissed_ann');
        } catch {}
        showAnnouncementBanner(data.announcement);
        showToast(`ประกาศ: ${data.announcement.title}`, 'gold');
      }
    });

    window.RamAPI.ws.on('announcement_removed', (data) => {
      if ($('announcement-banner')?.dataset.annId === String(data.id)) {
        $('announcement-banner').classList.add('hidden');
      }
    });

    window.RamAPI.ws.on('account_banned', (data) => {
      showToast(data.reason || 'บัญชีของคุณถูกระงับการใช้งานโดยแอดมิน', 'error');
      showAuthScreen();
    });
  }

  // ---------------- DOM Event Wiring ----------------
  function bindEvents() {
    renderIcebreakerDrawer();

    const activateAuthTab = (mode) => {
      const isLogin = mode === 'login';
      $('tab-login')?.classList.toggle('active', isLogin);
      $('tab-login')?.setAttribute('aria-selected', String(isLogin));
      $('tab-register')?.classList.toggle('active', !isLogin);
      $('tab-register')?.setAttribute('aria-selected', String(!isLogin));
      $('login-form')?.classList.toggle('hidden', !isLogin);
      $('register-form')?.classList.toggle('hidden', isLogin);
    };

    $('tab-login')?.addEventListener('click', () => activateAuthTab('login'));
    $('tab-register')?.addEventListener('click', () => activateAuthTab('register'));
    $('link-goto-register')?.addEventListener('click', () => {
      activateAuthTab('register');
      $('reg-nickname')?.focus();
    });

    document.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = $(btn.dataset.togglePw);
        if (!input) return;
        const reveal = input.type === 'password';
        input.type = reveal ? 'text' : 'password';
        btn.textContent = reveal ? 'ซ่อนรหัส' : 'แสดงรหัส';
      });
    });

    $('btn-register-random-avatar')?.addEventListener('click', () => {
      state.registerAvatar = window.RamAvatar.random();
      $('register-avatar-preview').innerHTML = window.RamAvatar.renderSVG(state.registerAvatar);
    });

    // Login submit
    $('login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      $('login-error').classList.add('hidden');
      const btn = $('btn-login-submit');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'กำลังเข้าสู่ระบบ...';
      }
      try {
        const { user } = await window.RamAPI.post('/api/auth/login', {
          identifier: $('login-identifier').value,
          password: $('login-password').value,
        });
        showToast(`ยินดีต้อนรับกลับมา ${user.nickname}`, 'success');
        await onAuthenticated(user);
      } catch (err) {
        $('login-error').textContent = err.message;
        $('login-error').classList.remove('hidden');
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'เข้าสู่ระบบ';
        }
      }
    });

    // Register submit
    $('register-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      $('register-error').classList.add('hidden');
      const btn = $('btn-register-submit');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'กำลังสร้างโปรไฟล์...';
      }
      try {
        const { user } = await window.RamAPI.post('/api/auth/register', {
          nickname: $('reg-nickname').value,
          username: $('reg-username').value,
          email: $('reg-email').value,
          password: $('reg-password').value,
          faculty: $('reg-faculty').value,
          campus: $('reg-campus').value,
          year_label: $('reg-year').value,
          intent: $('reg-intent').value,
          avatar: state.registerAvatar,
        });
        showToast(`สร้างโปรไฟล์เรียบร้อย ยินดีต้อนรับ ${user.nickname}`, 'success');
        await onAuthenticated(user);
      } catch (err) {
        $('register-error').textContent = err.message;
        $('register-error').classList.remove('hidden');
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'สร้างโปรไฟล์เข้าใช้งาน';
        }
      }
    });

    $('btn-dismiss-announcement')?.addEventListener('click', () => {
      const banner = $('announcement-banner');
      if (banner?.dataset.annId) {
        try {
          sessionStorage.setItem('rammate_dismissed_ann', banner.dataset.annId);
        } catch {}
      }
      banner?.classList.add('hidden');
    });

    // Logout (both desktop rail and mobile profile top bar)
    const handleLogout = async () => {
      try {
        await window.RamAPI.post('/api/auth/logout', {});
      } catch {}
      showToast('ออกจากระบบเรียบร้อยแล้ว');
      showAuthScreen();
    };
    $('btn-logout')?.addEventListener('click', handleLogout);
    $('btn-profile-logout')?.addEventListener('click', handleLogout);

    // Navigation & View Shortcuts
    document.querySelectorAll('.nav-item, .mnav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    $('rail-user-card')?.addEventListener('click', () => switchView('profile'));
    $('btn-quick-blind')?.addEventListener('click', () => switchView('blind'));
    $('btn-empty-start-blind')?.addEventListener('click', () => switchView('blind'));
    $('btn-empty-discover')?.addEventListener('click', () => switchView('discover'));
    $('btn-goto-avatar-from-profile')?.addEventListener('click', () => switchView('avatar'));
    $('btn-avatar-shortcut')?.addEventListener('click', () => switchView('avatar'));
    $('btn-blind-edit-avatar')?.addEventListener('click', () => switchView('avatar'));
    $('btn-avatar-back-profile')?.addEventListener('click', () => switchView('profile'));
    $('btn-goto-admin-from-profile')?.addEventListener('click', () => switchView('admin'));

    // Global Blind Queue Bar
    $('btn-global-queue-view')?.addEventListener('click', () => switchView('blind'));
    $('btn-global-queue-cancel')?.addEventListener('click', () => {
      cancelBlindQueue();
      showToast('ยกเลิกคิวสุ่มคุยแล้ว');
    });

    // Chat sidebar search & filters
    $('room-search')?.addEventListener('input', (e) => {
      state.roomQuery = e.target.value || '';
      renderRoomList();
    });

    document.querySelectorAll('[data-room-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-room-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.roomFilter = btn.dataset.roomFilter;
        renderRoomList();
      });
    });

    $('room-list')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.room-item');
      if (btn) openRoom(Number(btn.dataset.roomId));
    });

    $('btn-mobile-back-rooms')?.addEventListener('click', () => {
      closeThreadMoreMenu();
      document.querySelector('.chat-workspace')?.classList.remove('thread-open');
    });

    // Thread header partner click & popover menu
    $('thread-partner-trigger')?.addEventListener('click', () => {
      if (!state.activeRoom) return;
      if (state.activeRoom.is_blind_locked) {
        showToast('ยังอยู่ในโหมดไม่เปิดหน้า กด "ขอเปิดโปรไฟล์" เมื่อทั้งคู่พร้อมได้เลย');
        return;
      }
      openPartnerProfileModal(state.activeRoom.partner, { inRoomId: state.activeRoom.id });
    });

    $('btn-thread-more')?.addEventListener('click', (e) => {
      e.stopPropagation();
      $('thread-more-menu')?.classList.toggle('hidden');
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.menu-anchor')) {
        closeThreadMoreMenu();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeThreadMoreMenu();
        $('profile-modal')?.classList.add('hidden');
        $('report-modal')?.classList.add('hidden');
      }
    });

    // Safety Report & Block controls
    $('btn-report-partner')?.addEventListener('click', () => {
      closeThreadMoreMenu();
      if (!state.activeRoom) return;
      openReportModal({ targetUserId: state.activeRoom.partner.id, targetPostId: null });
    });

    $('btn-close-report')?.addEventListener('click', () => $('report-modal').classList.add('hidden'));
    $('report-modal')?.addEventListener('click', (e) => {
      if (e.target === $('report-modal')) $('report-modal').classList.add('hidden');
    });
    $('report-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await window.RamAPI.post('/api/reports', {
          ...state.pendingReportTarget,
          reason: $('report-reason').value,
          details: $('report-details').value,
        });
        $('report-details').value = '';
        $('report-modal').classList.add('hidden');
        showToast('ส่งเรื่องให้แอดมินตรวจสอบเรียบร้อยแล้ว ขอบคุณที่ช่วยดูแลคอมมูนิตี้', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    $('btn-block-partner')?.addEventListener('click', async () => {
      closeThreadMoreMenu();
      if (!state.activeRoom) return;
      if (!window.confirm('ต้องการบล็อกผู้ใช้นี้ใช่ไหม? ห้องแชทจะถูกปิดและคุณจะไม่เห็นผู้ใช้นี้อีก')) return;
      try {
        const blockedRoomId = state.activeRoomId;
        await window.RamAPI.post(`/api/users/${state.activeRoom.partner.id}/block`, {});
        state.rooms = state.rooms.filter((r) => r.id !== blockedRoomId);
        delete state.unreadByRoom[blockedRoomId];
        state.activeRoomId = null;
        state.activeRoom = null;
        $('chat-active-panel').classList.add('hidden');
        $('chat-empty-state').classList.remove('hidden');
        document.querySelector('.chat-workspace')?.classList.remove('thread-open');
        renderRoomList();
        updateChatBadge();
        showToast('บล็อกผู้ใช้เรียบร้อยแล้ว');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Chat composer
    $('chat-composer')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = $('chat-input');
      const val = input.value;
      if (!val.trim()) return;
      input.value = '';
      $('sticker-drawer').classList.add('hidden');
      $('icebreaker-drawer').classList.add('hidden');
      window.RamAPI.ws.send({ type: 'typing', room_id: state.activeRoomId, is_typing: false });
      await sendChatMessage(val, 'text', { restoreInputOnFail: true });
    });

    $('chat-input')?.addEventListener('input', () => {
      if (!state.activeRoomId) return;
      window.RamAPI.ws.send({ type: 'typing', room_id: state.activeRoomId, is_typing: true });
      clearTimeout(state.typingTimer);
      state.typingTimer = setTimeout(() => {
        window.RamAPI.ws.send({ type: 'typing', room_id: state.activeRoomId, is_typing: false });
      }, 1400);
    });

    // Stickers & Icebreakers
    $('btn-toggle-stickers')?.addEventListener('click', () => {
      $('icebreaker-drawer').classList.add('hidden');
      $('sticker-drawer').classList.toggle('hidden');
    });
    $('btn-close-stickers')?.addEventListener('click', () => $('sticker-drawer').classList.add('hidden'));

    $('sticker-grid')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('.sticker-pick-btn');
      if (!btn) return;
      $('sticker-drawer').classList.add('hidden');
      await sendChatMessage(btn.dataset.stickerId, 'sticker');
    });

    $('btn-toggle-icebreakers')?.addEventListener('click', () => {
      $('sticker-drawer').classList.add('hidden');
      $('icebreaker-drawer').classList.toggle('hidden');
    });
    $('btn-close-icebreakers')?.addEventListener('click', () => $('icebreaker-drawer').classList.add('hidden'));

    $('icebreaker-list')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('.icebreaker-btn');
      if (!btn) return;
      $('icebreaker-drawer').classList.add('hidden');
      await sendChatMessage(btn.dataset.icebreaker, 'icebreaker');
    });

    // Reveal Profile / View Partner / End Blind
    $('btn-reveal-profile')?.addEventListener('click', async () => {
      if (!state.activeRoomId) return;
      try {
        const { room, unlocked_now } = await window.RamAPI.post(`/api/rooms/${state.activeRoomId}/reveal`, {});
        state.activeRoom = room;
        renderActiveRoomHeader();
        if (unlocked_now || room.is_revealed) {
          await openRoom(room.id, { silentSync: true });
          showToast(`เปิดโปรไฟล์สำเร็จ ยินดีที่ได้รู้จัก ${room.partner.nickname}`, 'success');
          openPartnerProfileModal(room.partner, { inRoomId: room.id });
        } else {
          showToast('ส่งคำขอเปิดโปรไฟล์แล้ว รออีกฝ่ายกดตกลง', 'gold');
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    $('btn-view-partner-profile')?.addEventListener('click', () => {
      closeThreadMoreMenu();
      if (state.activeRoom) {
        openPartnerProfileModal(state.activeRoom.partner, { inRoomId: state.activeRoom.id });
      }
    });

    $('btn-end-blind')?.addEventListener('click', async () => {
      closeThreadMoreMenu();
      if (!state.activeRoomId) return;
      if (!window.confirm('ต้องการจบการสุ่มคุยห้องนี้ใช่ไหม? เมื่อจบแล้วจะไม่สามารถกลับมาคุยต่อในห้องเดิมได้')) {
        return;
      }
      try {
        await window.RamAPI.post(`/api/rooms/${state.activeRoomId}/end`, {});
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Blind lobby choices
    $('blind-mode-choices')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-blind-mode]');
      if (!btn) return;
      $('blind-mode-choices').querySelectorAll('.choice-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.blindMode = btn.dataset.blindMode;
    });

    $('blind-campus-choices')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-blind-campus]');
      if (!btn) return;
      $('blind-campus-choices').querySelectorAll('.choice-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.blindCampus = btn.dataset.blindCampus;
    });

    $('btn-start-blind-queue')?.addEventListener('click', startBlindQueue);
    $('btn-cancel-blind')?.addEventListener('click', cancelBlindQueue);

    // Discover filters, Quick Tags, Pagination & Actions
    $('discover-intent-filter')?.addEventListener('change', () => loadDiscover(true));
    $('discover-campus-filter')?.addEventListener('change', () => loadDiscover(true));
    $('discover-search')?.addEventListener('input', (e) => {
      const val = (e.target.value || '').trim();
      $('discover-quick-tags')
        ?.querySelectorAll('[data-qtag]')
        .forEach((b) => b.classList.toggle('active', b.dataset.qtag === val));
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(() => loadDiscover(true), 250);
    });

    $('discover-quick-tags')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-qtag]');
      if (!btn) return;
      $('discover-quick-tags').querySelectorAll('[data-qtag]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      if ($('discover-search')) $('discover-search').value = btn.dataset.qtag;
      loadDiscover(true);
    });

    $('btn-discover-more')?.addEventListener('click', () => loadDiscover(false));

    $('discover-grid')?.addEventListener('click', async (e) => {
      const viewBtn = e.target.closest('[data-view-uid]');
      if (viewBtn) {
        await openUserProfileById(Number(viewBtn.dataset.viewUid));
        return;
      }

      const openDirectBtn = e.target.closest('.btn-open-direct');
      if (openDirectBtn) {
        try {
          const { room } = await window.RamAPI.post('/api/rooms/direct', {
            targetUserId: Number(openDirectBtn.dataset.uid),
          });
          switchView('chat');
          await openRoom(room.id);
        } catch (err) {
          showToast(err.message, 'error');
        }
        return;
      }

      const waveBtn = e.target.closest('.btn-wave');
      if (!waveBtn) return;
      waveBtn.disabled = true;
      try {
        const { room } = await window.RamAPI.post(`/api/users/${waveBtn.dataset.uid}/wave`, {
          mode: waveBtn.dataset.mode,
        });
        showToast('ส่งคำทักทายและเปิดห้องแชทแล้ว', 'success');
        switchView('chat');
        await openRoom(room.id);
      } catch (err) {
        waveBtn.disabled = false;
        showToast(err.message, 'error');
      }
    });

    // Community Collapsible Composer & Feed
    $('btn-expand-composer')?.addEventListener('click', expandComposer);
    $('btn-expand-composer-cta')?.addEventListener('click', expandComposer);
    $('btn-collapse-composer')?.addEventListener('click', collapseComposer);
    $('btn-posts-more')?.addEventListener('click', () => loadPosts(false));

    $('post-composer')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const content = $('post-content').value.trim();
      if (!content) return;
      const submitBtn = $('btn-submit-post');
      if (submitBtn) submitBtn.disabled = true;
      try {
        await window.RamAPI.post('/api/posts', {
          category: $('post-category').value,
          content,
          is_anonymous: $('post-anonymous').checked,
        });
        $('post-content').value = '';
        $('post-anonymous').checked = false;
        collapseComposer();
        showToast('เผยแพร่โพสต์บนบอร์ด ม.ราม แล้ว', 'success');
        await loadPosts(true);
        const scrollBody = $('community-scroll-body');
        if (scrollBody) scrollBody.scrollTop = 0;
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    $('community-categories')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      $('community-categories').querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.postCategory = btn.dataset.cat;
      loadPosts(true);
    });

    $('community-feed')?.addEventListener('click', async (e) => {
      const authorBtn = e.target.closest('[data-view-uid]');
      if (authorBtn) {
        await openUserProfileById(Number(authorBtn.dataset.viewUid));
        return;
      }

      const likeBtn = e.target.closest('.btn-like-post');
      if (likeBtn) {
        if (likeBtn.disabled) return;
        likeBtn.disabled = true;
        try {
          const { post } = await window.RamAPI.post(`/api/posts/${likeBtn.dataset.postId}/like`, {});
          const idx = state.posts.findIndex((p) => p.id === post.id);
          if (idx >= 0) state.posts[idx] = post;
          renderPosts();
        } catch (err) {
          showToast(err.message, 'error');
          likeBtn.disabled = false;
        }
        return;
      }

      const focusCommentBtn = e.target.closest('.btn-focus-comment');
      if (focusCommentBtn) {
        const card = focusCommentBtn.closest('.post-card');
        card?.querySelector('.comment-form input')?.focus();
        return;
      }

      const chatBtn = e.target.closest('.btn-chat-author');
      if (chatBtn) {
        try {
          const { room } = await window.RamAPI.post('/api/rooms/direct', {
            targetUserId: Number(chatBtn.dataset.uid),
          });
          switchView('chat');
          await openRoom(room.id);
        } catch (err) {
          showToast(err.message, 'error');
        }
        return;
      }

      const delBtn = e.target.closest('.btn-delete-post');
      if (delBtn) {
        if (!window.confirm('ต้องการลบโพสต์นี้ใช่ไหม?')) return;
        try {
          const postId = Number(delBtn.dataset.postId);
          await window.RamAPI.del(`/api/posts/${postId}`);
          state.posts = state.posts.filter((p) => p.id !== postId);
          renderPosts();
          showToast('ลบโพสต์เรียบร้อยแล้ว');
        } catch (err) {
          showToast(err.message, 'error');
        }
        return;
      }

      const reportBtn = e.target.closest('.btn-report-post');
      if (reportBtn) {
        openReportModal({ targetUserId: null, targetPostId: Number(reportBtn.dataset.postId) });
      }
    });

    $('community-feed')?.addEventListener('submit', async (e) => {
      const form = e.target.closest('.comment-form');
      if (!form) return;
      e.preventDefault();
      const input = form.querySelector('input');
      const content = input.value.trim();
      if (!content) return;
      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        const { post } = await window.RamAPI.post(`/api/posts/${form.dataset.postId}/comments`, {
          content,
        });
        const idx = state.posts.findIndex((p) => p.id === post.id);
        if (idx >= 0) state.posts[idx] = post;
        renderPosts();
      } catch (err) {
        showToast(err.message, 'error');
        if (btn) btn.disabled = false;
      }
    });

    // Avatar Studio
    $('studio-part-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.part-tab');
      if (!btn) return;
      state.studioPart = btn.dataset.part;
      renderAvatarStudio();
    });

    $('studio-options-panel')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.studio-option-btn');
      if (!btn) return;
      state.studioAvatar[btn.dataset.part] = btn.dataset.val;
      renderAvatarStudio();
    });

    $('btn-studio-random')?.addEventListener('click', () => {
      state.studioAvatar = window.RamAvatar.random();
      renderAvatarStudio();
    });

    $('btn-studio-save')?.addEventListener('click', async () => {
      const btn = $('btn-studio-save');
      if (btn) btn.disabled = true;
      try {
        const { user } = await window.RamAPI.put('/api/avatar', {
          avatar: state.studioAvatar,
        });
        state.user = user;
        state.studioAvatar = { ...user.avatar };
        syncUserUI();
        renderAvatarStudio();
        if (state.activeRoom) renderMessages();
        showToast('บันทึกอวตาร์เรียบร้อยแล้ว', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    // Profile Editor
    const addCustomInterestTag = () => {
      const input = $('prof-custom-tag');
      if (!input) return;
      const val = input.value.trim().replace(/^#+/, '');
      if (!val) return;
      if (state.profileInterests.length >= 10 && !state.profileInterests.includes(val)) {
        showToast('เลือกแท็กได้สูงสุด 10 รายการ', 'error');
        return;
      }
      if (!state.profileInterests.includes(val)) {
        state.profileInterests.push(val);
        setProfileDirty(true);
      }
      input.value = '';
      renderProfileInterestTags();
    };

    $('prof-interests-tags')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.tag-toggle');
      if (!btn) return;
      const tag = btn.dataset.tag;
      if (state.profileInterests.includes(tag)) {
        state.profileInterests = state.profileInterests.filter((t) => t !== tag);
      } else if (state.profileInterests.length < 10) {
        state.profileInterests.push(tag);
      } else {
        showToast('เลือกแท็กได้สูงสุด 10 รายการ', 'error');
        return;
      }
      setProfileDirty(true);
      renderProfileInterestTags();
    });

    $('btn-add-tag')?.addEventListener('click', addCustomInterestTag);
    $('prof-custom-tag')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCustomInterestTag();
      }
    });

    $('prof-bio')?.addEventListener('input', () => {
      updateBioCounter();
      setProfileDirty(true);
    });

    ['prof-nickname', 'prof-faculty', 'prof-campus', 'prof-year', 'prof-intent', 'prof-social', 'prof-allow-blind'].forEach(
      (id) => {
        $(id)?.addEventListener('input', () => setProfileDirty(true));
        $(id)?.addEventListener('change', () => setProfileDirty(true));
      }
    );

    $('profile-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const saveBtn = $('btn-save-profile');
      if (saveBtn) saveBtn.disabled = true;
      try {
        const { user } = await window.RamAPI.put('/api/profile', {
          nickname: $('prof-nickname').value,
          faculty: $('prof-faculty').value,
          campus: $('prof-campus').value,
          year_label: $('prof-year').value,
          intent: $('prof-intent').value,
          social_handle: $('prof-social').value,
          bio: $('prof-bio').value,
          interests: state.profileInterests,
          allow_blind_chat: $('prof-allow-blind').checked,
        });
        state.user = user;
        syncUserUI();
        renderProfileEditor();
        setProfileDirty(false, 'บันทึกข้อมูลเรียบร้อยแล้ว');
        showToast('บันทึกโปรไฟล์เรียบร้อยแล้ว', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        if (saveBtn) saveBtn.disabled = false;
      }
    });

    // Modal
    $('btn-close-modal')?.addEventListener('click', () => $('profile-modal').classList.add('hidden'));
    $('profile-modal')?.addEventListener('click', (e) => {
      if (e.target === $('profile-modal')) $('profile-modal').classList.add('hidden');
    });

    // Unlock gentle notification sound on first user gesture
    document.addEventListener('pointerdown', unlockAudio, { once: true });

    // Service Worker & Real Mobile Push Notification setup (Android Chrome & iOS 16.4+ PWA)
    let swRegistration = null;

    function urlBase64ToUint8Array(base64String) {
      const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
      const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
      const rawData = window.atob(base64);
      const outputArray = new Uint8Array(rawData.length);
      for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
      return outputArray;
    }

    async function registerServiceWorker() {
      if (!('serviceWorker' in navigator)) return null;
      try {
        swRegistration = await navigator.serviceWorker.register('/sw.js');
        navigator.serviceWorker.addEventListener('message', (event) => {
          if (event.data?.type === 'open_room' && event.data.roomId) {
            switchView('chat');
            openRoom(Number(event.data.roomId));
          }
        });
        return swRegistration;
      } catch (err) {
        console.warn('SW register failed:', err);
        return null;
      }
    }
    registerServiceWorker();

    function isIOSDevice() {
      return (
        /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      );
    }

    function isStandalonePWA() {
      return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    }

    function showIOSInstallModal() {
      $('modal-body').innerHTML = `
        <div class="modal-profile-center" style="text-align:left;align-items:stretch;">
          <h2 style="margin:0 0 6px;font-size:18px;">วิธีเปิดแจ้งเตือนบน iPhone / iPad</h2>
          <p style="font-size:13.5px;color:var(--ink-secondary);">ระบบ iOS รองรับการแจ้งเตือนเมื่อเพิ่มเว็บ RamMate ไว้บนหน้าจอโฮม ทำตาม 3 ขั้นตอนนี้ได้เลย:</p>
          <ol style="margin:6px 0 10px 18px;padding:0;font-size:13.5px;display:flex;flex-direction:column;gap:8px;">
            <li>แตะปุ่ม <strong>แชร์ (Share)</strong> ที่แถบด้านล่างของ Safari</li>
            <li>เลื่อนลงแล้วเลือก <strong>"เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen)</strong></li>
            <li>เปิด <strong>RamMate</strong> จากไอคอนบนหน้าจอโฮม แล้วกดปุ่ม <strong>เปิดแจ้งเตือน</strong> อีกครั้ง</li>
          </ol>
          <p style="font-size:12.5px;color:var(--ink-muted);">เมื่อเปิดแล้ว เวลามีเพื่อนทักหรือสุ่มเจอคู่ ระบบจะเด้งแจ้งเตือนขึ้นจอมือถือแม้พับหน้าจออยู่</p>
        </div>
      `;
      $('profile-modal').classList.remove('hidden');
    }

    const updateNotifBtn = async (forceSubscribed = false) => {
      const btn = $('btn-notif-toggle');
      const svgOn = $('notif-svg-on');
      const svgOff = $('notif-svg-off');
      const profBtn = $('btn-profile-push');
      const profStatus = $('prof-push-status');

      let subscribed = forceSubscribed;
      if (!subscribed && 'serviceWorker' in navigator && 'PushManager' in window) {
        try {
          const reg = await navigator.serviceWorker.getRegistration('/sw.js');
          const sub = reg ? await reg.pushManager.getSubscription() : null;
          subscribed = Boolean(sub);
        } catch {}
      }

      if (svgOn && svgOff) {
        svgOn.classList.toggle('hidden', !subscribed);
        svgOff.classList.toggle('hidden', subscribed);
      }
      if (btn) {
        btn.title = subscribed
          ? 'เปิดแจ้งเตือนมือถืออยู่ (แตะเพื่อทดสอบแจ้งเตือน)'
          : 'แตะเพื่อเปิดแจ้งเตือนผ่านมือถือ';
      }
      if (profBtn) {
        profBtn.textContent = subscribed ? 'ทดสอบแจ้งเตือน' : 'เปิดแจ้งเตือน';
      }
      if (profStatus && subscribed) {
        profStatus.textContent = 'เปิดแจ้งเตือนบนอุปกรณ์นี้เรียบร้อยแล้ว';
      }
    };

    async function subscribeMobilePush(sendTest = true) {
      unlockAudio();
      if (isIOSDevice() && !isStandalonePWA()) {
        showIOSInstallModal();
        return false;
      }
      if (!('Notification' in window) || !('PushManager' in window)) {
        showToast('เบราว์เซอร์นี้ไม่รองรับแจ้งเตือนพื้นหลัง แต่เสียงและแถบแจ้งเตือนในแอปยังทำงานตามปกติ', 'gold');
        return false;
      }
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          showToast('กรุณากดอนุญาต (Allow) การแจ้งเตือนในเบราว์เซอร์ก่อน', 'error');
          return false;
        }
        const reg = swRegistration || (await registerServiceWorker());
        if (!reg) {
          showToast('ไม่สามารถลงทะเบียนระบบแจ้งเตือนได้', 'error');
          return false;
        }
        const readyReg = await navigator.serviceWorker.ready;
        let sub = await readyReg.pushManager.getSubscription();
        if (!sub) {
          const { publicKey } = await window.RamAPI.get('/api/push/vapid-key');
          sub = await readyReg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey),
          });
        }
        await window.RamAPI.post('/api/push/subscribe', { subscription: sub.toJSON() });
        state.soundEnabled = true;
        playMessageChime();
        await updateNotifBtn(true);
        showToast('เปิดแจ้งเตือนผ่านมือถือเรียบร้อยแล้ว', 'success');
        if (sendTest) {
          await window.RamAPI.post('/api/push/test', {}).catch(() => {});
        }
        return true;
      } catch (err) {
        showToast(err.message || 'เปิดแจ้งเตือนไม่สำเร็จ', 'error');
        return false;
      }
    }

    updateNotifBtn();
    $('btn-notif-toggle')?.addEventListener('click', () => subscribeMobilePush(true));
    $('btn-profile-push')?.addEventListener('click', () => subscribeMobilePush(true));

    // Handle deep-link from clicking a mobile push notification (/?room=123)
    const urlRoom = new URLSearchParams(window.location.search).get('room');
    if (urlRoom) {
      const checkAndOpen = setInterval(() => {
        if (state.user) {
          clearInterval(checkAndOpen);
          switchView('chat');
          openRoom(Number(urlRoom));
          window.history.replaceState({}, '', '/');
        }
      }, 300);
      setTimeout(() => clearInterval(checkAndOpen), 8000);
    }

    // Strict visualViewport lock: prevents top/bottom headers from ever scrolling or drifting on iOS/iPadOS/Android
    const scrollFeedToBottom = () => {
      const feed = $('message-feed');
      if (feed) feed.scrollTop = feed.scrollHeight;
    };

    const syncViewport = () => {
      const vv = window.visualViewport;
      const h = vv ? Math.round(vv.height) : window.innerHeight;
      document.documentElement.style.setProperty('--app-height', `${h}px`);

      const isKeyboard = vv ? window.innerHeight - vv.height > 120 : false;
      document.body.classList.toggle('keyboard-open', isKeyboard);

      if (document.body.classList.contains('in-app')) {
        window.scrollTo(0, 0);
      }
      if (state.currentView === 'chat' && state.activeRoomId) {
        scrollFeedToBottom();
      }
    };
    window.__syncRamViewport = syncViewport;

    syncViewport();
    window.addEventListener('resize', syncViewport);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncViewport);
      window.visualViewport.addEventListener('scroll', () => {
        if (document.body.classList.contains('in-app')) {
          window.scrollTo(0, 0);
        }
      });
    }
    $('app-shell')?.addEventListener('focusin', (e) => {
      const el = e.target;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
        setTimeout(() => {
          syncViewport();
          if (el.id !== 'chat-input' && el.id !== 'post-content') {
            el.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }
        }, 160);
      }
    });
    $('app-shell')?.addEventListener('focusout', () => {
      setTimeout(syncViewport, 140);
    });
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
