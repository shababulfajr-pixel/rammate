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
    all: 'เพื่อน / คุย / คอมมู',
    friend: 'หาเพื่อน',
    dating: 'หาคนคุย / หาคู่',
    study: 'หาเพื่อนติวสอบ',
  };

  const PRESET_INTERESTS = [
    'คาเฟ่หน้าม.',
    'หมาล่า',
    'ติวสอบ',
    'วิ่งกกท.',
    'ตลาดนัดกกท.',
    'ราม2บางนา',
    'ดูหนัง',
    'ฟังเพลงอินดี้',
    'เล่นเกม',
    'บอร์ดเกม',
    'ถ่ายรูปฟิล์ม',
    'ชาบู',
    'ชีทสรุป',
    'ดนตรีสด',
    'แมว',
  ];

  const RU_ICEBREAKERS = [
    'ปกติเข้าเรียนที่ตึกไหนบ่อยสุด หรือสายดูคลิปย้อนหลังอยู่หอ? 🏛️',
    'แนะนำร้านของอร่อยหน้าม.ราม หรือตลาดนัมเบอร์วันที่ชอบที่สุดหน่อย! 🍜',
    'เทอมนี้ลงกี่หน่วยกิต มีวิชาไหนที่โหดสุดไหม? 📚',
    'ตอนเย็นหลังเลิกเรียนชอบทำอะไร เดินตลาดนัด กกท. หรือไปนั่งคาเฟ่? ☕',
    'ถ้าเลือกได้ 1 อย่าง อยากได้เพื่อนกินข้าว เพื่อนติว หรือคนคุยตอนดึก? ✨',
    'มาสุ่มแชทเพราะเหงา หรือแค่อยากหาเพื่อนต่างคณะคุยเล่น? 🎭',
  ];

  const STUDIO_PARTS = [
    { key: 'outfit', label: 'ชุดเสื้อผ้า' },
    { key: 'hairStyle', label: 'ทรงผม' },
    { key: 'hairColor', label: 'สีผม' },
    { key: 'eyes', label: 'ดวงตา' },
    { key: 'mouth', label: 'ปาก' },
    { key: 'accessory', label: 'เครื่องประดับ' },
    { key: 'skin', label: 'สีผิว' },
    { key: 'bg', label: 'พื้นหลัง' },
  ];

  const state = {
    user: null,
    currentView: 'chat',
    rooms: [],
    roomFilter: 'all',
    activeRoomId: null,
    activeRoom: null,
    messages: [],
    blindMode: 'all',
    blindCampus: 'all',
    inBlindQueue: false,
    discoverUsers: [],
    posts: [],
    postCategory: 'ทั้งหมด',
    registerAvatar: window.RamAvatar.random(),
    studioAvatar: null,
    studioPart: 'outfit',
    profileInterests: [],
    typingTimer: null,
    partnerTypingTimer: null,
    unreadByRoom: {},
    soundEnabled: true,
    baseTitle: document.title,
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

  function formatTime(iso) {
    if (!iso) return '';
    const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  }

  function showToast(message, type = 'default') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    $('toast-container').appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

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
      playNote(880, now, 0.14, 0.08);
      playNote(1174.66, now + 0.09, 0.18, 0.07);
    } catch {}
  }

  function showMessagePopup(room, previewText) {
    const container = $('msg-popup-container');
    if (!container || !room) return;
    // Keep at most 2 pop-ups stacked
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
          <span class="msg-popup-tag">${room.is_blind_locked ? '🎭 Blind' : '💬 แชทใหม่'}</span>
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
    if (message.sender_id === state.user.id || message.msg_type === 'system') return;

    const preview =
      message.msg_type === 'sticker' ? 'ส่งสติกเกอร์อวตาร์ ✨' : message.content;

    const isMobile = window.innerWidth <= 820;
    const threadVisibleOnMobile = document.querySelector('.chat-workspace')?.classList.contains('thread-open');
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
    $('reg-faculty').innerHTML = optionsHTML;
    $('prof-faculty').innerHTML = optionsHTML;
  }

  function renderAuthShowcaseAvatars() {
    const samples = [
      { bg: 'blush', skin: 'ivory', hairStyle: 'long', hairColor: 'chestnut', eyes: 'sparkle', mouth: 'smile', outfit: 'cardigan', accessory: 'ribbon' },
      { bg: 'sky', skin: 'warm', hairStyle: 'curtain', hairColor: 'black', eyes: 'almond', mouth: 'smirk', outfit: 'ru_uniform', accessory: 'glasses' },
      { bg: 'peach', skin: 'porcelain', hairStyle: 'bob', hairColor: 'caramel', eyes: 'wink', mouth: 'cat', outfit: 'street', accessory: 'headphones' },
      { bg: 'navy', skin: 'honey', hairStyle: 'wolf', hairColor: 'navy', eyes: 'chill', mouth: 'grin', outfit: 'workshop', accessory: 'none' },
      { bg: 'gold', skin: 'tan', hairStyle: 'short', hairColor: 'black', eyes: 'round', mouth: 'smile', outfit: 'denim', accessory: 'cap' },
    ];
    $('auth-avatar-strip').innerHTML = samples
      .map((cfg) => `<div class="auth-preview-item">${window.RamAvatar.renderSVG(cfg)}</div>`)
      .join('');
    $('register-avatar-preview').innerHTML = window.RamAvatar.renderSVG(state.registerAvatar);
  }

  // ---------------- Session & Shell ----------------
  async function bootstrap() {
    populateFacultySelects();
    renderAuthShowcaseAvatars();
    bindEvents();
    bindRealtimeEvents();

    try {
      const health = await window.RamAPI.get('/api/health');
      if (health && health.demo_admin_enabled === false) {
        $('btn-demo-admin')?.classList.add('hidden');
        const hint = document.querySelector('.auth-hint');
        if (hint) hint.textContent = 'เข้าสู่ระบบด้วยชื่อผู้ใช้/อีเมล หรือสมัครสมาชิกใหม่ได้ทันที';
      }
    } catch {}

    try {
      const { user } = await window.RamAPI.get('/api/auth/me');
      if (user) {
        onAuthenticated(user);
      } else {
        showAuthScreen();
      }
    } catch {
      showAuthScreen();
    }
  }

  function showAuthScreen() {
    state.user = null;
    window.RamAPI.ws.disconnect();
    document.body.classList.remove('in-app', 'keyboard-open');
    $('app-shell').classList.add('hidden');
    $('auth-view').classList.remove('hidden');
  }

  window.RamToast = showToast;

  function showAnnouncementBanner(ann) {
    if (!ann) {
      $('announcement-banner').classList.add('hidden');
      return;
    }
    $('announcement-title').textContent = ann.title;
    $('announcement-message').textContent = ann.message;
    $('announcement-banner').dataset.annId = String(ann.id);
    $('announcement-banner').classList.remove('hidden');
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

    $('auth-view').classList.add('hidden');
    $('app-shell').classList.remove('hidden');
    document.body.classList.add('in-app');
    if (typeof window.__syncRamViewport === 'function') window.__syncRamViewport();

    const isAdmin = user.role === 'admin';
    $('nav-admin').classList.toggle('hidden', !isAdmin);
    $('mnav-admin').classList.toggle('hidden', !isAdmin);
    $('mobile-bottom-nav').classList.toggle('has-admin', isAdmin);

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
      await openRoom(state.rooms[0].id);
    } else {
      renderEmptyChatIllustration();
    }
  }

  function syncUserUI() {
    if (!state.user) return;
    const avatarSVG = window.RamAvatar.renderSVG(state.user.avatar);
    $('rail-user-avatar').innerHTML = avatarSVG;
    $('rail-user-nick').textContent = state.user.nickname;
    $('rail-user-sub').textContent = `${state.user.campus} • ${state.user.year_label}`;
    $('blind-my-avatar').innerHTML = avatarSVG;
    $('composer-my-avatar').innerHTML = avatarSVG;
    renderEmptyChatIllustration();
    renderStickerDrawer();
  }

  function renderEmptyChatIllustration() {
    if (!state.user) return;
    $('chat-empty-avatar').innerHTML = window.RamAvatar.renderSVG(state.user.avatar);
  }

  function switchView(viewName) {
    state.currentView = viewName;
    document.querySelectorAll('.stage-view').forEach((el) => {
      el.classList.toggle('active', el.id === `view-${viewName}`);
    });
    document.querySelectorAll('.nav-item, .mnav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    if (viewName === 'chat') loadRooms();
    if (viewName === 'discover') loadDiscover();
    if (viewName === 'community') loadPosts();
    if (viewName === 'avatar') renderAvatarStudio();
    if (viewName === 'profile') renderProfileEditor();
    if (viewName === 'admin' && state.user?.role === 'admin') window.RamAdmin?.open();
  }

  // ---------------- Chat & Blind Chat ----------------
  async function loadRooms() {
    try {
      const { rooms } = await window.RamAPI.get('/api/rooms');
      state.rooms = rooms;
      renderRoomList();
      updateChatBadge();
    } catch (err) {
      console.error(err);
    }
  }

  function updateChatBadge() {
    const unreadTotal = Object.values(state.unreadByRoom).reduce((s, n) => s + (Number(n) || 0), 0);
    const blindCount = state.rooms.filter((r) => r.is_blind_locked).length;
    const displayNum = unreadTotal > 0 ? unreadTotal : blindCount;

    const badge = $('nav-chat-badge');
    const mBadge = $('mnav-chat-badge');
    if (displayNum > 0) {
      badge.textContent = String(displayNum > 99 ? '99+' : displayNum);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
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
    const filtered = state.rooms.filter((r) => {
      if (state.roomFilter === 'blind') return r.type === 'blind';
      if (state.roomFilter === 'direct') return r.type === 'direct';
      return true;
    });

    if (!filtered.length) {
      listEl.innerHTML = `
        <div style="padding:28px 14px;text-align:center;color:var(--ink-muted);font-size:13.5px;">
          ยังไม่มีห้องแชทในหมวดนี้<br/>ลองกด <strong>🎭 สุ่มแชท</strong> ด้านบนได้เลย!
        </div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map((r) => {
        const isActive = r.id === state.activeRoomId;
        const unread = Number(state.unreadByRoom[r.id] || 0);
        const preview = r.last_message
          ? r.last_message.msg_type === 'sticker'
            ? 'ส่งสติกเกอร์อวตาร์ ✨'
            : r.last_message.content
          : 'เริ่มบทสนทนาแรกกันเลย';

        const miniBadge =
          r.type === 'blind'
            ? r.is_blind_locked
              ? '<span class="room-tag-mini blind">Blind</span>'
              : '<span class="room-tag-mini unlocked">ปลดล็อก</span>'
            : '';

        return `
          <button type="button" class="room-item ${isActive ? 'active' : ''}" data-room-id="${r.id}">
            <div class="room-avatar-wrap">
              <div class="avatar-slot sm">${window.RamAvatar.renderSVG(r.partner.avatar)}</div>
              ${r.partner.is_online ? '<span class="online-dot"></span>' : ''}
            </div>
            <div class="room-info">
              <div class="room-top">
                <span class="room-name">${escapeHTML(r.partner.nickname)}</span>
                <span class="room-time">${formatTime(r.last_message?.created_at || r.updated_at)}</span>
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

  async function openRoom(roomId) {
    try {
      const { room, messages } = await window.RamAPI.get(`/api/rooms/${roomId}/messages`);
      state.activeRoomId = room.id;
      state.activeRoom = room;
      state.messages = messages;
      if (state.unreadByRoom[room.id]) {
        delete state.unreadByRoom[room.id];
      }

      // Update local rooms cache
      const idx = state.rooms.findIndex((r) => r.id === room.id);
      if (idx >= 0) state.rooms[idx] = room;
      else state.rooms.unshift(room);

      $('chat-empty-state').classList.add('hidden');
      $('chat-active-panel').classList.remove('hidden');
      document.querySelector('.chat-workspace').classList.add('thread-open');
      $('typing-indicator').classList.add('hidden');

      renderRoomList();
      updateChatBadge();
      renderActiveRoomHeader();
      renderMessages();
      if (window.innerWidth > 820) $('chat-input').focus();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderActiveRoomHeader() {
    const r = state.activeRoom;
    if (!r) return;

    $('thread-avatar').innerHTML = window.RamAvatar.renderSVG(r.partner.avatar);
    $('thread-name').textContent = r.partner.nickname;

    const modeTag = $('thread-mode-tag');
    const revealBtn = $('btn-reveal-profile');
    const viewProfileBtn = $('btn-view-partner-profile');
    const endBlindBtn = $('btn-end-blind');
    const banner = $('blind-status-banner');

    if (r.is_blind_locked) {
      modeTag.textContent = '🎭 Blind Chat';
      modeTag.className = 'mode-tag blind';
      $('thread-subtitle').textContent = `วิทยาเขต${r.partner.campus} • โค้ดเนมของคุณ: ${r.my_codename || '-'}`;

      revealBtn.classList.remove('hidden');
      viewProfileBtn.classList.add('hidden');
      endBlindBtn.classList.remove('hidden');
      banner.classList.remove('hidden');

      if (r.my_revealed && !r.partner_revealed) {
        revealBtn.textContent = '⏳ รออีกฝ่ายตกลง...';
        revealBtn.disabled = true;
        $('blind-banner-title').textContent = 'คุณส่งคำขอเปิดโปรไฟล์แล้ว!';
        $('blind-banner-desc').textContent = 'รออีกฝ่ายกดตกลงเพื่อปลดล็อกตัวตนจริงพร้อมกัน';
      } else if (!r.my_revealed && r.partner_revealed) {
        revealBtn.textContent = '✨ กดตกลงเปิดโปรไฟล์!';
        revealBtn.disabled = false;
        $('blind-banner-title').textContent = 'อีกฝ่ายส่งคำขอเปิดโปรไฟล์แล้ว!';
        $('blind-banner-desc').textContent = 'กดปุ่ม "กดตกลงเปิดโปรไฟล์" เพื่อดูโปรไฟล์จริงของกันและกันทันที';
      } else {
        revealBtn.textContent = '🔓 ขอเปิดโปรไฟล์';
        revealBtn.disabled = false;
        $('blind-banner-title').textContent = 'โหมดสุ่มแชทไม่เปิดหน้า (Blind Chat)';
        $('blind-banner-desc').textContent = 'ซ่อนชื่อจริง คณะ และ IG/LINE อยู่ — คุยจนคลิกแล้วค่อยกดปลดล็อกพร้อมกัน';
      }

      const hints = (r.partner.interests || [])
        .map((t) => `<span class="mini-chip">#${escapeHTML(t)}</span>`)
        .join('');
      $('blind-banner-interests').innerHTML = hints;
    } else {
      banner.classList.add('hidden');
      revealBtn.classList.add('hidden');
      endBlindBtn.classList.add('hidden');
      viewProfileBtn.classList.remove('hidden');

      if (r.type === 'blind') {
        modeTag.textContent = '🔓 ปลดล็อกแล้ว';
        modeTag.className = 'mode-tag unlocked';
      } else {
        modeTag.className = 'mode-tag hidden';
      }

      $('thread-subtitle').textContent = `${r.partner.faculty} • ${r.partner.campus} • ${r.partner.year_label}`;
    }
  }

  function renderMessages() {
    const feed = $('message-feed');
    const r = state.activeRoom;
    if (!r) return;

    feed.innerHTML = state.messages
      .map((m) => {
        if (m.msg_type === 'system') {
          return `<div class="msg-system">${escapeHTML(m.content)}</div>`;
        }
        const isMine = m.sender_id === state.user.id;
        const senderAvatar = isMine ? state.user.avatar : r.partner.avatar;

        let bodyHTML = '';
        if (m.msg_type === 'sticker') {
          bodyHTML = window.RamAvatar.renderSticker(senderAvatar, m.content);
        } else {
          bodyHTML = `<div class="msg-bubble ${m.msg_type === 'icebreaker' ? 'icebreaker' : ''}">${escapeHTML(m.content)}</div>`;
        }

        return `
          <div class="msg-row ${isMine ? 'mine' : 'theirs'}">
            ${!isMine ? `<div class="avatar-slot xs">${window.RamAvatar.renderSVG(senderAvatar)}</div>` : ''}
            <div class="msg-bubble-col">
              ${bodyHTML}
              <span class="msg-time">${formatTime(m.created_at)}</span>
            </div>
          </div>
        `;
      })
      .join('');

    feed.scrollTop = feed.scrollHeight;
  }

  async function sendChatMessage(content, msgType = 'text') {
    if (!state.activeRoomId || !content.trim()) return;
    try {
      const { message, peer_reply, room } = await window.RamAPI.post(
        `/api/rooms/${state.activeRoomId}/messages`,
        { content: content.trim(), msg_type: msgType }
      );
      appendMessageIfNew(room, message);
      if (peer_reply) {
        setTimeout(() => appendMessageIfNew(room, peer_reply), 450);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function appendMessageIfNew(room, message) {
    // Update rooms list order
    const idx = state.rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) state.rooms.splice(idx, 1);
    state.rooms.unshift(room);
    renderRoomList();
    updateChatBadge();

    if (state.activeRoomId === room.id) {
      state.activeRoom = room;
      if (!state.messages.some((m) => m.id === message.id)) {
        state.messages.push(message);
        renderMessages();
      }
      renderActiveRoomHeader();
    }
  }

  function renderStickerDrawer() {
    if (!state.user) return;
    $('sticker-grid').innerHTML = window.RamAvatar.STICKERS.map(
      (st) => `
        <button type="button" class="sticker-pick-btn" data-sticker-id="${st.id}" title="${escapeHTML(st.label)}">
          ${window.RamAvatar.renderSticker(state.user.avatar, st.id)}
        </button>
      `
    ).join('');
  }

  function renderIcebreakerDrawer() {
    $('icebreaker-list').innerHTML = RU_ICEBREAKERS.map(
      (q) => `<button type="button" class="icebreaker-btn" data-icebreaker="${escapeHTML(q)}">${escapeHTML(q)}</button>`
    ).join('');
  }

  function openPartnerProfileModal(partner) {
    if (!partner || partner.is_hidden) return;
    const interestsHTML = (partner.interests || [])
      .map((t) => `<span class="interest-chip">#${escapeHTML(t)}</span>`)
      .join('');

    $('modal-body').innerHTML = `
      <div class="modal-profile-center">
        <div class="avatar-slot xl">${window.RamAvatar.renderSVG(partner.avatar)}</div>
        <h2 id="modal-partner-name">${escapeHTML(partner.nickname)}</h2>
        <p>${escapeHTML(partner.faculty)} • ${escapeHTML(partner.campus)} • ${escapeHTML(partner.year_label)}</p>
        <span class="intent-badge ${escapeHTML(partner.intent)}">${escapeHTML(INTENT_LABELS[partner.intent] || 'เพื่อน / คุย')}</span>
        ${partner.bio ? `<p style="margin-top:6px;">${escapeHTML(partner.bio)}</p>` : ''}
        ${interestsHTML ? `<div class="tag-row" style="justify-content:center;margin-top:4px;">${interestsHTML}</div>` : ''}
        ${partner.social_handle ? `<div class="modal-social-box">ช่องทางติดต่อ: ${escapeHTML(partner.social_handle)}</div>` : ''}
      </div>
    `;
    $('profile-modal').classList.remove('hidden');
  }

  // ---------------- Blind Chat Queue ----------------
  async function startBlindQueue() {
    state.inBlindQueue = true;
    $('blind-queue-panel').classList.remove('hidden');
    $('btn-start-blind-queue').classList.add('hidden');
    $('blind-mystery-ring').classList.add('searching');

    const sent = window.RamAPI.ws.send({
      type: 'blind_join',
      mode: state.blindMode,
      campus: state.blindCampus,
    });
    if (!sent) {
      // Serverless HTTP fallback (e.g., on Vercel)
      try {
        const res = await window.RamAPI.post('/api/blind/match', {
          mode: state.blindMode,
          campus: state.blindCampus,
        });
        state.inBlindQueue = false;
        $('blind-queue-panel').classList.add('hidden');
        $('btn-start-blind-queue').classList.remove('hidden');
        $('blind-mystery-ring').classList.remove('searching');
        if (res.room) {
          showToast(`จับคู่ Blind Chat สำเร็จ! พบกับ ${res.room.partner.nickname} 🎭`, 'gold');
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
    $('blind-queue-panel').classList.add('hidden');
    $('btn-start-blind-queue').classList.remove('hidden');
    $('blind-mystery-ring').classList.remove('searching');
    window.RamAPI.ws.send({ type: 'blind_leave' });
  }

  // ---------------- Discover (Friends / Dating) ----------------
  async function loadDiscover() {
    const intent = $('discover-intent-filter').value;
    const campus = $('discover-campus-filter').value;
    const q = $('discover-search').value.trim();

    const params = new URLSearchParams({ intent, campus, q });
    try {
      const { users } = await window.RamAPI.get(`/api/users/discover?${params.toString()}`);
      state.discoverUsers = users;
      renderDiscoverGrid();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderDiscoverGrid() {
    const grid = $('discover-grid');
    if (!state.discoverUsers.length) {
      grid.innerHTML = `<p style="color:var(--ink-muted);">ไม่พบเพื่อนนักศึกษาตามตัวกรองนี้ ลองเปลี่ยนวิทยาเขตหรือเป้าหมายดูนะ</p>`;
      return;
    }

    grid.innerHTML = state.discoverUsers
      .map((u) => {
        const tags = (u.interests || [])
          .slice(0, 4)
          .map((t) => `<span class="interest-chip">#${escapeHTML(t)}</span>`)
          .join('');
        return `
          <article class="person-card">
            <div class="person-head">
              <div class="room-avatar-wrap">
                <div class="avatar-slot md">${window.RamAvatar.renderSVG(u.avatar)}</div>
                ${u.is_online ? '<span class="online-dot"></span>' : ''}
              </div>
              <div>
                <div class="person-title">
                  <h3>${escapeHTML(u.nickname)}</h3>
                  <span class="intent-badge ${escapeHTML(u.intent)}">${escapeHTML(INTENT_LABELS[u.intent] || 'ได้หมด')}</span>
                </div>
                <div class="person-meta">${escapeHTML(u.faculty)} • ${escapeHTML(u.campus)} (${escapeHTML(u.year_label)})</div>
              </div>
            </div>
            <p class="person-bio">${escapeHTML(u.bio || 'ยังไม่ได้เขียนแนะนำตัว')}</p>
            <div class="tag-row">${tags}</div>
            <div class="person-actions">
              <button type="button" class="btn btn-secondary btn-sm btn-wave" data-uid="${u.id}" data-mode="friend">
                👋 หาเพื่อน
              </button>
              <button type="button" class="btn btn-rose btn-sm btn-wave" data-uid="${u.id}" data-mode="dating">
                💛 ส่งหัวใจ
              </button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // ---------------- Community Feed ----------------
  async function loadPosts() {
    try {
      const { posts } = await window.RamAPI.get(
        `/api/posts?category=${encodeURIComponent(state.postCategory)}`
      );
      state.posts = posts;
      renderPosts();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderPosts() {
    const feed = $('community-feed');
    if (!state.posts.length) {
      feed.innerHTML = `<p style="text-align:center;color:var(--ink-muted);padding:28px;">ยังไม่มีโพสต์ในหมวดนี้ มาเป็นคนแรกที่โพสต์กันเลย!</p>`;
      return;
    }

    feed.innerHTML = state.posts
      .map((p) => {
        const canChatAuthor = !p.author.is_anonymous && p.author.id && p.author.id !== state.user.id;
        const commentsHTML = (p.comments || [])
          .map(
            (c) => `
              <div class="comment-item">
                <div class="avatar-slot xs">${window.RamAvatar.renderSVG(c.author.avatar)}</div>
                <div class="comment-content">
                  <strong>${escapeHTML(c.author.nickname)}</strong>
                  <span>${escapeHTML(c.content)}</span>
                </div>
              </div>
            `
          )
          .join('');

        return `
          <article class="post-card" data-post-id="${p.id}">
            <div class="post-header">
              <div class="post-author">
                <div class="avatar-slot sm">${window.RamAvatar.renderSVG(p.author.avatar)}</div>
                <div>
                  <div class="post-author-name">${escapeHTML(p.author.nickname)}</div>
                  <div class="post-author-meta">${escapeHTML(p.author.faculty)} • ${escapeHTML(p.author.campus)} • ${formatTime(p.created_at)}</div>
                </div>
              </div>
              <span class="post-cat-tag">${escapeHTML(p.category)}</span>
            </div>
            <p class="post-body">${escapeHTML(p.content)}</p>
            <div class="post-actions">
              <button type="button" class="post-action-btn btn-like-post ${p.liked_by_me ? 'liked' : ''}" data-post-id="${p.id}">
                ${p.liked_by_me ? '❤️' : '🤍'} <span>${p.like_count}</span>
              </button>
              <span class="post-action-btn" style="cursor:default;">💬 ${p.comments.length} ความคิดเห็น</span>
              ${
                canChatAuthor
                  ? `<button type="button" class="post-action-btn btn-chat-author" data-uid="${p.author.id}" style="margin-left:auto;color:var(--ru-navy);">ทักแชท →</button>`
                  : ''
              }
            </div>
            <div class="post-comments">
              ${commentsHTML}
              <form class="comment-form" data-post-id="${p.id}">
                <input type="text" placeholder="เขียนความคิดเห็น..." required />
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
    if (!state.studioAvatar) state.studioAvatar = { ...state.user.avatar };

    $('studio-live-avatar').innerHTML = window.RamAvatar.renderSVG(state.studioAvatar);
    $('studio-preview-name').textContent = state.user.nickname;
    $('studio-preview-sub').textContent = `${state.user.faculty} • ${state.user.campus}`;

    $('studio-sticker-samples').innerHTML = window.RamAvatar.STICKERS.map((st) =>
      window.RamAvatar.renderSticker(state.studioAvatar, st.id)
    ).join('');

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
  function renderProfileEditor() {
    const u = state.user;
    if (!u) return;
    state.profileInterests = [...(u.interests || [])];

    $('profile-avatar-preview').innerHTML = window.RamAvatar.renderSVG(u.avatar);
    $('profile-display-nick').textContent = u.nickname;
    $('profile-display-meta').textContent = `${u.faculty} • ${u.campus} • ${u.year_label}`;
    $('profile-display-handle').textContent = `@${u.username} • ${u.email || ''}`;

    $('prof-nickname').value = u.nickname || '';
    $('prof-faculty').value = u.faculty || RU_FACULTIES[0];
    $('prof-campus').value = u.campus || 'หัวหมาก';
    $('prof-year').value = u.year_label || 'รหัส 67';
    $('prof-intent').value = u.intent || 'all';
    $('prof-social').value = u.social_handle || '';
    $('prof-bio').value = u.bio || '';
    $('prof-allow-blind').checked = Boolean(u.allow_blind_chat);

    renderProfileInterestTags();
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
    window.RamAPI.ws.on('presence', (data) => {
      $('online-count-label').textContent = `ออนไลน์ ${data.online_count} คน`;
    });

    window.RamAPI.ws.on('blind_matched', async (data) => {
      state.inBlindQueue = false;
      $('blind-queue-panel').classList.add('hidden');
      $('btn-start-blind-queue').classList.remove('hidden');
      $('blind-mystery-ring').classList.remove('searching');

      playMessageChime();
      showMessagePopup(data.room, 'จับคู่สุ่มแชท Blind Chat สำเร็จ! แตะเพื่อเริ่มคุย 🎭');
      switchView('chat');
      await openRoom(data.room.id);
    });

    window.RamAPI.ws.on('blind_timeout', (data) => {
      cancelBlindQueue();
      showToast(data.message || 'ไม่พบคู่สุ่มในขณะนี้', 'error');
    });

    window.RamAPI.ws.on('new_message', (data) => {
      appendMessageIfNew(data.room, data.message);
      notifyIncomingMessage(data.room, data.message);
    });

    window.RamAPI.ws.on('typing', (data) => {
      if (data.room_id !== state.activeRoomId || data.user_id === state.user?.id) return;
      const el = $('typing-indicator');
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
        showToast(`ปลดล็อกโปรไฟล์สำเร็จ! ยินดีที่ได้รู้จัก ${data.room.partner.nickname} 🎉`, 'success');
        openPartnerProfileModal(data.room.partner);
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
      renderRoomList();
      updateChatBadge();
      if (state.activeRoomId === data.room.id) {
        state.activeRoomId = null;
        state.activeRoom = null;
        $('chat-active-panel').classList.add('hidden');
        $('chat-empty-state').classList.remove('hidden');
        document.querySelector('.chat-workspace').classList.remove('thread-open');
        showToast('ห้องสุ่มแชทนี้จบลงแล้ว', 'default');
      }
    });

    window.RamAPI.ws.on('announcement', (data) => {
      if (data.announcement) {
        showAnnouncementBanner(data.announcement);
        showToast(`📣 ประกาศใหม่: ${data.announcement.title}`, 'gold');
      }
    });

    window.RamAPI.ws.on('announcement_removed', (data) => {
      if ($('announcement-banner').dataset.annId === String(data.id)) {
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

    // Auth tabs
    $('tab-login').addEventListener('click', () => {
      $('tab-login').classList.add('active');
      $('tab-register').classList.remove('active');
      $('login-form').classList.remove('hidden');
      $('register-form').classList.add('hidden');
    });
    $('tab-register').addEventListener('click', () => {
      $('tab-register').classList.add('active');
      $('tab-login').classList.remove('active');
      $('register-form').classList.remove('hidden');
      $('login-form').classList.add('hidden');
    });

    $('btn-register-random-avatar').addEventListener('click', () => {
      state.registerAvatar = window.RamAvatar.random();
      $('register-avatar-preview').innerHTML = window.RamAvatar.renderSVG(state.registerAvatar);
    });

    // Login submit
    $('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('login-error').classList.add('hidden');
      try {
        const { user } = await window.RamAPI.post('/api/auth/login', {
          identifier: $('login-identifier').value,
          password: $('login-password').value,
        });
        showToast(`ยินดีต้อนรับกลับมานะ ${user.nickname}!`, 'success');
        onAuthenticated(user);
      } catch (err) {
        $('login-error').textContent = err.message;
        $('login-error').classList.remove('hidden');
      }
    });

    $('btn-dismiss-announcement')?.addEventListener('click', () => {
      $('announcement-banner').classList.add('hidden');
    });

    // Safety Report & Block controls
    let pendingReportTarget = { targetUserId: null, targetPostId: null };
    $('btn-report-partner')?.addEventListener('click', () => {
      if (!state.activeRoom) return;
      pendingReportTarget = { targetUserId: state.activeRoom.partner.id, targetPostId: null };
      $('report-modal').classList.remove('hidden');
    });
    $('btn-close-report')?.addEventListener('click', () => $('report-modal').classList.add('hidden'));
    $('report-modal')?.addEventListener('click', (e) => {
      if (e.target === $('report-modal')) $('report-modal').classList.add('hidden');
    });
    $('report-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await window.RamAPI.post('/api/reports', {
          ...pendingReportTarget,
          reason: $('report-reason').value,
          details: $('report-details').value,
        });
        $('report-details').value = '';
        $('report-modal').classList.add('hidden');
        showToast('ส่งรายงานถึงแอดมินเรียบร้อย ขอบคุณที่ช่วยดูแลคอมมูครับ 🛡️', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    $('btn-block-partner')?.addEventListener('click', async () => {
      if (!state.activeRoom) return;
      if (!window.confirm('ต้องการบล็อกผู้ใช้นี้ใช่ไหม? ระบบจะปิดห้องแชทและซ่อนผู้ใช้นี้ออกจากแอปของคุณ')) return;
      try {
        await window.RamAPI.post(`/api/users/${state.activeRoom.partner.id}/block`, {});
        state.rooms = state.rooms.filter((r) => r.id !== state.activeRoomId);
        state.activeRoomId = null;
        state.activeRoom = null;
        $('chat-active-panel').classList.add('hidden');
        $('chat-empty-state').classList.remove('hidden');
        renderRoomList();
        showToast('บล็อกผู้ใช้เรียบร้อยแล้ว');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Register submit
    $('register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('register-error').classList.add('hidden');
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
        showToast(`สร้างบัญชีสำเร็จ! ยินดีต้อนรับ ${user.nickname} 🎉`, 'success');
        onAuthenticated(user);
      } catch (err) {
        $('register-error').textContent = err.message;
        $('register-error').classList.remove('hidden');
      }
    });

    // Logout
    $('btn-logout').addEventListener('click', async () => {
      await window.RamAPI.post('/api/auth/logout', {});
      state.activeRoomId = null;
      state.activeRoom = null;
      state.rooms = [];
      showToast('ออกจากระบบเรียบร้อย');
      showAuthScreen();
    });

    // Navigation
    document.querySelectorAll('.nav-item, .mnav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    $('rail-user-card').addEventListener('click', () => switchView('profile'));
    $('btn-quick-blind').addEventListener('click', () => switchView('blind'));
    $('btn-empty-start-blind').addEventListener('click', () => switchView('blind'));
    $('btn-empty-discover').addEventListener('click', () => switchView('discover'));
    $('btn-goto-avatar-from-profile').addEventListener('click', () => switchView('avatar'));

    // Chat filters & room click
    document.querySelectorAll('[data-room-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-room-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.roomFilter = btn.dataset.roomFilter;
        renderRoomList();
      });
    });

    $('room-list').addEventListener('click', (e) => {
      const btn = e.target.closest('.room-item');
      if (btn) openRoom(Number(btn.dataset.roomId));
    });

    $('btn-mobile-back-rooms').addEventListener('click', () => {
      document.querySelector('.chat-workspace').classList.remove('thread-open');
    });

    // Chat composer
    $('chat-composer').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = $('chat-input');
      const val = input.value;
      if (!val.trim()) return;
      input.value = '';
      $('sticker-drawer').classList.add('hidden');
      $('icebreaker-drawer').classList.add('hidden');
      window.RamAPI.ws.send({ type: 'typing', room_id: state.activeRoomId, is_typing: false });
      await sendChatMessage(val, 'text');
    });

    $('chat-input').addEventListener('input', () => {
      if (!state.activeRoomId) return;
      window.RamAPI.ws.send({ type: 'typing', room_id: state.activeRoomId, is_typing: true });
      clearTimeout(state.typingTimer);
      state.typingTimer = setTimeout(() => {
        window.RamAPI.ws.send({ type: 'typing', room_id: state.activeRoomId, is_typing: false });
      }, 1400);
    });

    // Stickers & Icebreakers
    $('btn-toggle-stickers').addEventListener('click', () => {
      $('icebreaker-drawer').classList.add('hidden');
      $('sticker-drawer').classList.toggle('hidden');
    });
    $('btn-close-stickers').addEventListener('click', () => $('sticker-drawer').classList.add('hidden'));

    $('sticker-grid').addEventListener('click', async (e) => {
      const btn = e.target.closest('.sticker-pick-btn');
      if (!btn) return;
      $('sticker-drawer').classList.add('hidden');
      await sendChatMessage(btn.dataset.stickerId, 'sticker');
    });

    $('btn-toggle-icebreakers').addEventListener('click', () => {
      $('sticker-drawer').classList.add('hidden');
      $('icebreaker-drawer').classList.toggle('hidden');
    });
    $('btn-close-icebreakers').addEventListener('click', () => $('icebreaker-drawer').classList.add('hidden'));

    $('icebreaker-list').addEventListener('click', async (e) => {
      const btn = e.target.closest('.icebreaker-btn');
      if (!btn) return;
      $('icebreaker-drawer').classList.add('hidden');
      await sendChatMessage(btn.dataset.icebreaker, 'icebreaker');
    });

    // Reveal Profile / View Partner / End Blind
    $('btn-reveal-profile').addEventListener('click', async () => {
      if (!state.activeRoomId) return;
      try {
        const { room, unlocked_now } = await window.RamAPI.post(`/api/rooms/${state.activeRoomId}/reveal`, {});
        state.activeRoom = room;
        renderActiveRoomHeader();
        if (unlocked_now || room.is_revealed) {
          await openRoom(room.id);
          showToast(`ปลดล็อกโปรไฟล์สำเร็จ! ยินดีที่ได้รู้จัก ${room.partner.nickname} 🎉`, 'success');
          openPartnerProfileModal(room.partner);
        } else {
          showToast('ส่งคำขอเปิดโปรไฟล์แล้ว รออีกฝ่ายกดตกลงนะ 🔓', 'gold');
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    $('btn-view-partner-profile').addEventListener('click', () => {
      if (state.activeRoom) openPartnerProfileModal(state.activeRoom.partner);
    });

    $('btn-end-blind').addEventListener('click', async () => {
      if (!state.activeRoomId) return;
      try {
        await window.RamAPI.post(`/api/rooms/${state.activeRoomId}/end`, {});
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Blind lobby choices
    $('blind-mode-choices').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-blind-mode]');
      if (!btn) return;
      $('blind-mode-choices').querySelectorAll('.choice-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.blindMode = btn.dataset.blindMode;
    });

    $('blind-campus-choices').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-blind-campus]');
      if (!btn) return;
      $('blind-campus-choices').querySelectorAll('.choice-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.blindCampus = btn.dataset.blindCampus;
    });

    $('btn-start-blind-queue').addEventListener('click', startBlindQueue);
    $('btn-cancel-blind').addEventListener('click', cancelBlindQueue);

    // Discover filters & Wave
    $('discover-intent-filter').addEventListener('change', loadDiscover);
    $('discover-campus-filter').addEventListener('change', loadDiscover);
    $('discover-search').addEventListener('input', () => {
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(loadDiscover, 250);
    });

    $('discover-grid').addEventListener('click', async (e) => {
      const btn = e.target.closest('.btn-wave');
      if (!btn) return;
      try {
        const { room } = await window.RamAPI.post(`/api/users/${btn.dataset.uid}/wave`, {
          mode: btn.dataset.mode,
        });
        showToast('เปิดห้องแชทเรียบร้อย เริ่มคุยกันได้เลย!', 'success');
        switchView('chat');
        await openRoom(room.id);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Community
    $('post-composer').addEventListener('submit', async (e) => {
      e.preventDefault();
      const content = $('post-content').value.trim();
      if (!content) return;
      try {
        await window.RamAPI.post('/api/posts', {
          category: $('post-category').value,
          content,
          is_anonymous: $('post-anonymous').checked,
        });
        $('post-content').value = '';
        $('post-anonymous').checked = false;
        showToast('โพสต์ลงคอมมู ม.ราม แล้ว!', 'success');
        await loadPosts();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    $('community-categories').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      $('community-categories').querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.postCategory = btn.dataset.cat;
      loadPosts();
    });

    $('community-feed').addEventListener('click', async (e) => {
      const likeBtn = e.target.closest('.btn-like-post');
      if (likeBtn) {
        const { post } = await window.RamAPI.post(`/api/posts/${likeBtn.dataset.postId}/like`, {});
        const idx = state.posts.findIndex((p) => p.id === post.id);
        if (idx >= 0) state.posts[idx] = post;
        renderPosts();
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
      }
    });

    $('community-feed').addEventListener('submit', async (e) => {
      const form = e.target.closest('.comment-form');
      if (!form) return;
      e.preventDefault();
      const input = form.querySelector('input');
      const content = input.value.trim();
      if (!content) return;
      try {
        const { post } = await window.RamAPI.post(`/api/posts/${form.dataset.postId}/comments`, {
          content,
        });
        const idx = state.posts.findIndex((p) => p.id === post.id);
        if (idx >= 0) state.posts[idx] = post;
        renderPosts();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Avatar Studio
    $('studio-part-tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.part-tab');
      if (!btn) return;
      state.studioPart = btn.dataset.part;
      renderAvatarStudio();
    });

    $('studio-options-panel').addEventListener('click', (e) => {
      const btn = e.target.closest('.studio-option-btn');
      if (!btn) return;
      state.studioAvatar[btn.dataset.part] = btn.dataset.val;
      renderAvatarStudio();
    });

    $('btn-studio-random').addEventListener('click', () => {
      state.studioAvatar = window.RamAvatar.random();
      renderAvatarStudio();
    });

    $('btn-studio-save').addEventListener('click', async () => {
      try {
        const { user } = await window.RamAPI.put('/api/avatar', {
          avatar: state.studioAvatar,
        });
        state.user = user;
        syncUserUI();
        if (state.activeRoom) renderMessages();
        showToast('บันทึกอวตาร์ใหม่เรียบร้อย! ✨', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Profile Editor
    $('prof-interests-tags').addEventListener('click', (e) => {
      const btn = e.target.closest('.tag-toggle');
      if (!btn) return;
      const tag = btn.dataset.tag;
      if (state.profileInterests.includes(tag)) {
        state.profileInterests = state.profileInterests.filter((t) => t !== tag);
      } else if (state.profileInterests.length < 10) {
        state.profileInterests.push(tag);
      } else {
        showToast('เลือกความสนใจได้สูงสุด 10 แท็ก', 'error');
        return;
      }
      renderProfileInterestTags();
    });

    $('btn-add-tag').addEventListener('click', () => {
      const val = $('prof-custom-tag').value.trim().replace(/^#/, '');
      if (!val) return;
      if (!state.profileInterests.includes(val) && state.profileInterests.length < 10) {
        state.profileInterests.push(val);
      }
      $('prof-custom-tag').value = '';
      renderProfileInterestTags();
    });

    $('profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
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
        showToast('บันทึกข้อมูลโปรไฟล์แล้ว!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Modal
    $('btn-close-modal').addEventListener('click', () => $('profile-modal').classList.add('hidden'));
    $('profile-modal').addEventListener('click', (e) => {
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
      return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    }

    function isStandalonePWA() {
      return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    }

    function showIOSInstallModal() {
      $('modal-body').innerHTML = `
        <div class="modal-profile-center" style="text-align:left;align-items:stretch;">
          <h2 style="margin:0 0 6px;font-size:18px;">📱 วิธีเปิดแจ้งเตือนมือถือบน iPhone / iPad</h2>
          <p style="font-size:13.5px;color:var(--ink-secondary);">ระบบ iOS/iPadOS รองรับแจ้งเตือนเด้งขึ้นจอมือถือเมื่อเพิ่ม RamMate ไว้ที่หน้าจอโฮมครับ ทำตาม 3 ขั้นตอนสั้นๆ นี้เลย:</p>
          <ol style="margin:6px 0 10px 18px;padding:0;font-size:13.5px;display:flex;flex-direction:column;gap:8px;">
            <li>แตะปุ่ม <strong>แชร์ (⬆️)</strong> ที่แถบเครื่องมือ Safari</li>
            <li>เลื่อนลงแล้วเลือก <strong>"เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen)</strong> → กด <strong>เพิ่ม</strong></li>
            <li>เปิดแอป <strong>RamMate</strong> จากไอคอนบนหน้าจอโฮม แล้วแตะปุ่ม <strong>🔔 เปิดแจ้งเตือนมือถือ</strong> อีกครั้ง!</li>
          </ol>
          <p style="font-size:12.5px;color:var(--ink-muted);">หลังจากนั้นเมื่อเพื่อนส่งแชทหรือจับคู่ Blind Chat จะมีแจ้งเตือนเด้งขึ้นจอมือถือเหมือนแอปจริงแม้พับจออยู่ครับ 🔔</p>
        </div>
      `;
      $('profile-modal').classList.remove('hidden');
    }

    async function subscribeMobilePush(sendTest = true) {
      unlockAudio();
      if (isIOSDevice() && !isStandalonePWA()) {
        showIOSInstallModal();
        return false;
      }
      if (!('Notification' in window) || !('PushManager' in window)) {
        showToast('เบราว์เซอร์นี้ยังไม่รองรับ Mobile Push — แต่เสียงและแถบเด้งในแอปยังทำงานปกติครับ', 'gold');
        return false;
      }
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          showToast('กรุณากดอนุญาต (Allow) การแจ้งเตือนในการตั้งค่าเบราว์เซอร์', 'error');
          return false;
        }
        const reg = swRegistration || (await registerServiceWorker());
        if (!reg) {
          showToast('ไม่สามารถลงทะเบียน Service Worker ได้', 'error');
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
        updateNotifBtn(true);
        showToast('เปิดแจ้งเตือนผ่านมือถือเรียบร้อย! 🔔', 'success');
        if (sendTest) {
          await window.RamAPI.post('/api/push/test', {}).catch(() => {});
        }
        return true;
      } catch (err) {
        showToast(err.message || 'เปิดแจ้งเตือนมือถือไม่สำเร็จ', 'error');
        return false;
      }
    }

    const updateNotifBtn = async (forceSubscribed = false) => {
      const btn = $('btn-notif-toggle');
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
      if (btn) {
        btn.textContent = subscribed ? '🔔' : '🔕';
        btn.title = subscribed ? 'เปิดแจ้งเตือนมือถืออยู่ (แตะเพื่อทดสอบแจ้งเตือน)' : 'แตะเพื่อเปิดแจ้งเตือนผ่านมือถือ';
      }
      if (profBtn) {
        profBtn.textContent = subscribed ? '🔔 ทดสอบส่งแจ้งเตือน' : 'เปิดแจ้งเตือนมือถือ';
      }
      if (profStatus && subscribed) {
        profStatus.textContent = 'เปิดแจ้งเตือนผ่านมือถือบนอุปกรณ์นี้เรียบร้อยแล้ว ✓';
      }
    };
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
