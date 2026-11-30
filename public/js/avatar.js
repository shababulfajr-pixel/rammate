(function () {
  const AVATAR_PALETTES = {
    bg: [
      { id: 'cream', label: 'ครีมอุ่น', fill: '#F7EFE1', accent: '#E8D7B9' },
      { id: 'sky', label: 'ฟ้าสดใส', fill: '#E2EFFB', accent: '#C1DCF7' },
      { id: 'peach', label: 'พีชละมุน', fill: '#FCE8DC', accent: '#F7CCB4' },
      { id: 'mint', label: 'มิ้นต์ชิล', fill: '#DFF4EC', accent: '#B8E5D4' },
      { id: 'gold', label: 'ทองรามคำแหง', fill: '#FBF0D5', accent: '#F0D595' },
      { id: 'lavender', label: 'ลาเวนเดอร์', fill: '#ECE9FA', accent: '#D5CEF3' },
      { id: 'navy', label: 'น้ำเงินม.ราม', fill: '#DCE4F4', accent: '#B8C8E8' },
      { id: 'blush', label: 'ชมพูซากุระ', fill: '#FBE6EB', accent: '#F5C4D0' },
    ],
    skin: [
      { id: 'porcelain', label: 'ขาวอมชมพู', fill: '#FFE7DA', shadow: '#F1C7B3', blush: '#F4A5AE' },
      { id: 'ivory', label: 'ขาวเหลือง', fill: '#FBDCC4', shadow: '#E6BD9E', blush: '#F09D9A' },
      { id: 'warm', label: 'ผิวกลางอุ่น', fill: '#F0C49E', shadow: '#D9A57B', blush: '#E58E86' },
      { id: 'honey', label: 'น้ำผึ้ง', fill: '#DFAA7D', shadow: '#C38B5E', blush: '#D47B73' },
      { id: 'tan', label: 'แทนสวย', fill: '#C68C5F', shadow: '#A86E43', blush: '#BA655F' },
      { id: 'deep', label: 'น้ำตาลเข้ม', fill: '#9C6844', shadow: '#7D4F31', blush: '#9C4D4B' },
    ],
    hairColor: [
      { id: 'black', label: 'ดำขลับ', fill: '#222631', hi: '#3C4254' },
      { id: 'espresso', label: 'น้ำตาลเข้ม', fill: '#3E2B23', hi: '#5C4236' },
      { id: 'chestnut', label: 'น้ำตาลช็อก', fill: '#6B422C', hi: '#8B593E' },
      { id: 'caramel', label: 'คาราเมล', fill: '#A86B3C', hi: '#C68655' },
      { id: 'blonde', label: 'บลอนด์หม่น', fill: '#D4B06A', hi: '#E6C88A' },
      { id: 'navy', label: 'น้ำเงินมิดไนท์', fill: '#223A66', hi: '#37568F' },
      { id: 'burgundy', label: 'แดงไวน์', fill: '#75293A', hi: '#963A4E' },
      { id: 'rose', label: 'ชมพูพาสเทล', fill: '#D47B92', hi: '#E89EB1' },
      { id: 'silver', label: 'เทาหม่น', fill: '#8B95A5', hi: '#AEB7C5' },
    ],
    hairStyle: [
      { id: 'curtain', label: 'แสกกลางเกาหลี' },
      { id: 'short', label: 'สั้นเรียบร้อย' },
      { id: 'fringe', label: 'หน้าม้าชิล' },
      { id: 'wolf', label: 'วูล์ฟคัตเท่ๆ' },
      { id: 'long', label: 'ผมยาวสลวย' },
      { id: 'bob', label: 'บ๊อบประบ่า' },
      { id: 'ponytail', label: 'หางม้าสูง' },
      { id: 'buns', label: 'ดังโงะคู่' },
      { id: 'fade', label: 'สกินเฟด' },
      { id: 'curly', label: 'หยิกฟู' },
    ],
    eyes: [
      { id: 'round', label: 'ตากลมสดใส' },
      { id: 'happy', label: 'ตายิ้ม' },
      { id: 'almond', label: 'ตาคมคูล' },
      { id: 'sparkle', label: 'ตาเป็นประกาย' },
      { id: 'wink', label: 'ขยิบตา' },
      { id: 'chill', label: 'ชิลๆ ง่วงนิดๆ' },
    ],
    mouth: [
      { id: 'smile', label: 'ยิ้มละมุน' },
      { id: 'grin', label: 'ยิ้มกว้าง' },
      { id: 'cat', label: 'ปากแมว :3' },
      { id: 'smirk', label: 'ยิ้มมุมปาก' },
      { id: 'surprise', label: 'ว้าว o' },
      { id: 'laugh', label: 'หัวเราะสดใส' },
    ],
    outfit: [
      { id: 'ru_uniform', label: 'ชุด นศ. ม.ราม', swatch: '#1B3F8B' },
      { id: 'hoodie', label: 'ฮู้ดดี้สายชิล', swatch: '#3B6EA5' },
      { id: 'workshop', label: 'เสื้อช็อปเท่ๆ', swatch: '#7A2633' },
      { id: 'cardigan', label: 'คาร์ดิแกนคาเฟ่', swatch: '#C98A4B' },
      { id: 'street', label: 'สตรีทโอเวอร์ไซส์', swatch: '#283345' },
      { id: 'denim', label: 'แจ็คเก็ตยีนส์', swatch: '#4B6F99' },
    ],
    accessory: [
      { id: 'none', label: 'ไม่ใส่' },
      { id: 'glasses', label: 'แว่นตากลม' },
      { id: 'sunglasses', label: 'แว่นกันแดด' },
      { id: 'headphones', label: 'หูฟังครอบหู' },
      { id: 'cap', label: 'หมวกแก๊ป' },
      { id: 'ribbon', label: 'โบว์ติดผม' },
      { id: 'earring', label: 'ต่างหูห่วง' },
    ],
  };

  const AVATAR_STICKERS = [
    { id: 'wave', label: 'หวัดดี!', emoji: '👋', eyes: 'happy', mouth: 'grin', badgeBg: '#1B3F8B', badgeText: 'หวัดดี!' },
    { id: 'heart', label: 'เขินเลย', emoji: '💛', eyes: 'sparkle', mouth: 'cat', badgeBg: '#D9536A', badgeText: 'เขินเลย 💛' },
    { id: 'study', label: 'สู้สอบ!', emoji: '📚', eyes: 'almond', mouth: 'smirk', badgeBg: '#2563EB', badgeText: 'สู้สอบ! 📚' },
    { id: 'coffee', label: 'ไปคาเฟ่กัน', emoji: '☕', eyes: 'chill', mouth: 'smile', badgeBg: '#8A5A2B', badgeText: 'คาเฟ่ไหม ☕' },
    { id: 'laugh', label: '5555', emoji: '😂', eyes: 'happy', mouth: 'laugh', badgeBg: '#D99B26', badgeText: '5555 😂' },
    { id: 'reveal', label: 'เปิดหน้ากัน?', emoji: '🎭', eyes: 'wink', mouth: 'smirk', badgeBg: '#112240', badgeText: 'เปิดหน้ากัน?' },
  ];

  function findItem(group, id) {
    const arr = AVATAR_PALETTES[group];
    return arr.find((x) => x.id === id) || arr[0];
  }

  function renderHairBack(style, color) {
    const c = color.fill;
    switch (style) {
      case 'long':
        return `<path d="M46 78 C40 112 38 152 46 184 L154 184 C162 152 160 112 154 78 C150 42 130 28 100 28 C70 28 50 42 46 78 Z" fill="${c}"/>`;
      case 'bob':
        return `<path d="M47 76 C42 104 42 134 55 148 L145 148 C158 134 158 104 153 76 C148 44 128 30 100 30 C72 30 52 44 47 76 Z" fill="${c}"/>`;
      case 'wolf':
        return `<path d="M47 74 C42 98 42 126 52 146 L66 138 L70 148 L130 148 L134 138 L148 146 C158 126 158 98 153 74 C148 42 128 28 100 28 C72 28 52 42 47 74 Z" fill="${c}"/>`;
      case 'ponytail':
        return `<path d="M132 48 C162 50 176 80 166 124 C162 136 154 140 148 130 C152 104 148 76 130 68 Z" fill="${c}"/>
                <circle cx="136" cy="54" r="9" fill="#D99B26"/>`;
      case 'buns':
        return `<circle cx="54" cy="48" r="20" fill="${c}"/>
                <circle cx="146" cy="48" r="20" fill="${c}"/>
                <circle cx="54" cy="48" r="10" fill="${color.hi}" opacity="0.35"/>
                <circle cx="146" cy="48" r="10" fill="${color.hi}" opacity="0.35"/>`;
      case 'curly':
        return `<g fill="${c}">
                  <circle cx="58" cy="60" r="22"/><circle cx="142" cy="60" r="22"/>
                  <circle cx="76" cy="42" r="22"/><circle cx="124" cy="42" r="22"/>
                  <circle cx="100" cy="36" r="23"/><circle cx="48" cy="88" r="18"/>
                  <circle cx="152" cy="88" r="18"/><circle cx="52" cy="112" r="15"/>
                  <circle cx="148" cy="112" r="15"/>
                </g>`;
      default:
        return `<path d="M52 72 C52 42 72 30 100 30 C128 30 148 42 148 72 L146 98 L54 98 Z" fill="${c}"/>`;
    }
  }

  function renderHairFront(style, color) {
    const c = color.fill;
    const h = color.hi;
    switch (style) {
      case 'fade':
        return `<path d="M58 76 C58 46 76 34 100 34 C124 34 142 46 142 76 C135 60 122 54 100 54 C78 54 65 60 58 76 Z" fill="${c}"/>`;
      case 'short':
        return `<path d="M54 84 C52 46 72 30 100 30 C128 30 148 46 146 84 C140 66 130 58 118 56 C108 66 90 66 78 58 C66 60 58 70 54 84 Z" fill="${c}"/>
                <path d="M74 44 C88 38 110 38 124 44" stroke="${h}" stroke-width="3" stroke-linecap="round" fill="none" opacity="0.5"/>`;
      case 'curtain':
        return `<path d="M52 94 C50 48 70 30 100 30 C130 30 150 48 148 94 C140 74 134 62 114 58 C108 72 104 78 100 72 C96 78 92 72 86 58 C66 62 60 74 52 94 Z" fill="${c}"/>
                <path d="M72 44 C84 39 94 40 99 45 M128 44 C116 39 106 40 101 45" stroke="${h}" stroke-width="2.5" stroke-linecap="round" fill="none" opacity="0.5"/>`;
      case 'fringe':
        return `<path d="M52 88 C50 48 70 30 100 30 C130 30 150 48 148 88 C142 70 134 68 128 74 L120 64 L112 75 L100 66 L88 76 L78 65 L70 75 C64 68 58 72 52 88 Z" fill="${c}"/>`;
      case 'wolf':
        return `<path d="M50 96 C48 46 70 28 100 28 C130 28 152 46 150 96 C142 76 136 68 126 78 L118 62 L106 78 L98 60 L88 78 L76 62 L68 78 C60 70 56 80 50 96 Z" fill="${c}"/>`;
      case 'long':
      case 'bob':
        return `<path d="M52 98 C50 48 70 30 100 30 C130 30 150 48 148 98 C142 72 132 58 114 56 C106 70 94 74 78 68 C66 68 58 78 52 98 Z" fill="${c}"/>
                <path d="M74 44 C90 37 112 37 126 45" stroke="${h}" stroke-width="3" stroke-linecap="round" fill="none" opacity="0.45"/>`;
      case 'ponytail':
      case 'buns':
        return `<path d="M54 84 C54 46 74 32 100 32 C126 32 146 46 146 84 C138 64 126 56 100 56 C74 56 62 64 54 84 Z" fill="${c}"/>
                <path d="M84 56 C90 66 96 68 100 62 C104 68 110 66 116 56" stroke="${c}" stroke-width="5" stroke-linecap="round" fill="none"/>`;
      case 'curly':
        return `<g fill="${c}">
                  <circle cx="68" cy="54" r="14"/><circle cx="88" cy="48" r="15"/>
                  <circle cx="112" cy="48" r="15"/><circle cx="132" cy="54" r="14"/>
                </g>`;
      default:
        return '';
    }
  }

  function renderEyes(eyes) {
    const ink = '#1A2438';
    switch (eyes) {
      case 'happy':
        return `<path d="M73 102 Q81 94 89 102" stroke="${ink}" stroke-width="3.4" stroke-linecap="round" fill="none"/>
                <path d="M111 102 Q119 94 127 102" stroke="${ink}" stroke-width="3.4" stroke-linecap="round" fill="none"/>`;
      case 'almond':
        return `<ellipse cx="81" cy="100" rx="6.5" ry="4.5" fill="${ink}"/>
                <ellipse cx="119" cy="100" rx="6.5" ry="4.5" fill="${ink}"/>
                <circle cx="83" cy="99" r="1.8" fill="#FFF"/>
                <circle cx="121" cy="99" r="1.8" fill="#FFF"/>
                <path d="M72 91 L89 92 M111 92 L128 91" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;
      case 'sparkle':
        return `<circle cx="81" cy="100" r="6.8" fill="${ink}"/>
                <circle cx="119" cy="100" r="6.8" fill="${ink}"/>
                <circle cx="78.8" cy="97.5" r="2.6" fill="#FFF"/>
                <circle cx="116.8" cy="97.5" r="2.6" fill="#FFF"/>
                <circle cx="83.5" cy="102.8" r="1.3" fill="#FFF"/>
                <circle cx="121.5" cy="102.8" r="1.3" fill="#FFF"/>`;
      case 'wink':
        return `<circle cx="81" cy="100" r="6" fill="${ink}"/>
                <circle cx="79" cy="98" r="2.1" fill="#FFF"/>
                <path d="M111 101 Q119 94 127 101" stroke="${ink}" stroke-width="3.4" stroke-linecap="round" fill="none"/>`;
      case 'chill':
        return `<circle cx="81" cy="101" r="5.5" fill="${ink}"/>
                <circle cx="119" cy="101" r="5.5" fill="${ink}"/>
                <rect x="73" y="94" width="16" height="5.5" rx="2" fill="currentColor" opacity="0"/>
                <path d="M73 97 L89 97 M111 97 L127 97" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`;
      case 'round':
      default:
        return `<circle cx="81" cy="100" r="6" fill="${ink}"/>
                <circle cx="119" cy="100" r="6" fill="${ink}"/>
                <circle cx="79" cy="98" r="2.1" fill="#FFF"/>
                <circle cx="117" cy="98" r="2.1" fill="#FFF"/>`;
    }
  }

  function renderMouth(mouth) {
    const ink = '#1A2438';
    switch (mouth) {
      case 'grin':
        return `<path d="M88 119 Q100 131 112 119 Z" fill="#FFFFFF" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>`;
      case 'cat':
        return `<path d="M89 121 Q94.5 126 100 120 Q105.5 126 111 121" stroke="${ink}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`;
      case 'smirk':
        return `<path d="M92 122 Q103 124 111 118" stroke="${ink}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`;
      case 'surprise':
        return `<ellipse cx="100" cy="122" rx="4.5" ry="5.8" fill="#D46672" stroke="${ink}" stroke-width="2.2"/>`;
      case 'laugh':
        return `<path d="M87 118 Q100 134 113 118 Z" fill="#D46672" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
                <path d="M90 119 L110 119" stroke="#FFF" stroke-width="2.5" stroke-linecap="round"/>`;
      case 'smile':
      default:
        return `<path d="M90 120 Q100 128 110 120" stroke="${ink}" stroke-width="2.8" stroke-linecap="round" fill="none"/>`;
    }
  }

  function renderOutfit(outfit) {
    switch (outfit) {
      case 'ru_uniform':
        // Crisp white university shirt with Royal Navy RU tie & gold RU emblem pin
        return `
          <path d="M40 198 C44 162 66 150 100 150 C134 150 156 162 160 198 Z" fill="#FFFFFF" stroke="#D5DCE8" stroke-width="2"/>
          <path d="M84 150 L100 166 L116 150" fill="#F0F4FA" stroke="#C5D0E3" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M95 162 L105 162 L107 198 L93 198 Z" fill="#1B3F8B"/>
          <polygon points="94,160 106,160 103,167 97,167" fill="#132D66"/>
          <circle cx="124" cy="174" r="5" fill="#D99B26"/>
          <circle cx="124" cy="174" r="2.2" fill="#1B3F8B"/>
        `;
      case 'hoodie':
        return `
          <path d="M38 198 C42 160 64 148 100 148 C136 148 158 160 162 198 Z" fill="#3B6EA5"/>
          <path d="M78 148 C82 162 90 168 100 168 C110 168 118 162 122 148" fill="#2A5380"/>
          <path d="M90 164 L88 184 M110 164 L112 184" stroke="#F8FAFC" stroke-width="2.6" stroke-linecap="round"/>
        `;
      case 'workshop':
        return `
          <path d="M38 198 C42 160 64 148 100 148 C136 148 158 160 162 198 Z" fill="#7A2633"/>
          <path d="M84 149 L100 168 L116 149" fill="#FFFFFF"/>
          <path d="M84 149 L95 168 M116 149 L105 168" stroke="#591923" stroke-width="3"/>
          <rect x="118" y="168" width="18" height="14" rx="2.5" fill="#631C27" stroke="#D99B26" stroke-width="1.3"/>
        `;
      case 'cardigan':
        return `
          <path d="M38 198 C42 160 64 148 100 148 C136 148 158 160 162 198 Z" fill="#C98A4B"/>
          <path d="M84 149 L100 198 L116 149 Z" fill="#FFF9F0"/>
          <circle cx="94" cy="175" r="2.2" fill="#8C5928"/>
          <circle cx="96" cy="187" r="2.2" fill="#8C5928"/>
        `;
      case 'denim':
        return `
          <path d="M38 198 C42 160 64 148 100 148 C136 148 158 160 162 198 Z" fill="#4B6F99"/>
          <path d="M86 149 L100 176 L114 149 Z" fill="#F4F6FA"/>
          <path d="M82 150 L92 176 L86 198 M118 150 L108 176 L114 198" stroke="#355275" stroke-width="2.4" fill="none"/>
        `;
      case 'street':
      default:
        return `
          <path d="M38 198 C42 160 64 148 100 148 C136 148 158 160 162 198 Z" fill="#283345"/>
          <path d="M84 150 Q100 164 116 150" stroke="#D99B26" stroke-width="4" fill="none" stroke-linecap="round"/>
          <rect x="84" y="172" width="32" height="10" rx="5" fill="#3B4961"/>
        `;
    }
  }

  function renderAccessory(accessory) {
    switch (accessory) {
      case 'glasses':
        return `
          <g stroke="#1E293B" stroke-width="2.6" fill="rgba(255,255,255,0.22)">
            <circle cx="80" cy="100" r="13"/>
            <circle cx="120" cy="100" r="13"/>
            <path d="M93 100 Q100 97 107 100" fill="none"/>
            <path d="M58 96 L67 99 M133 99 L142 96" fill="none"/>
          </g>
        `;
      case 'sunglasses':
        return `
          <g>
            <rect x="65" y="90" width="30" height="19" rx="7" fill="#182234" stroke="#D99B26" stroke-width="2"/>
            <rect x="105" y="90" width="30" height="19" rx="7" fill="#182234" stroke="#D99B26" stroke-width="2"/>
            <path d="M95 97 L105 97" stroke="#D99B26" stroke-width="2.4"/>
            <path d="M71 95 L79 95 M111 95 L119 95" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity="0.45"/>
          </g>
        `;
      case 'headphones':
        return `
          <g>
            <path d="M48 92 C48 38 152 38 152 92" stroke="#1B3F8B" stroke-width="7" fill="none" stroke-linecap="round"/>
            <rect x="40" y="84" width="14" height="30" rx="7" fill="#1B3F8B"/>
            <rect x="146" y="84" width="14" height="30" rx="7" fill="#1B3F8B"/>
            <rect x="43" y="89" width="6" height="20" rx="3" fill="#D99B26"/>
            <rect x="151" y="89" width="6" height="20" rx="3" fill="#D99B26"/>
          </g>
        `;
      case 'cap':
        return `
          <g>
            <path d="M52 68 C54 34 146 34 148 68 Z" fill="#1B3F8B"/>
            <path d="M44 68 C70 58 134 58 164 70 C150 76 74 75 44 68 Z" fill="#132D66"/>
            <circle cx="100" cy="52" r="5" fill="#D99B26"/>
          </g>
        `;
      case 'ribbon':
        return `
          <g transform="translate(132, 54) rotate(18)">
            <ellipse cx="-10" cy="0" rx="10" ry="6" fill="#E05A6D"/>
            <ellipse cx="10" cy="0" rx="10" ry="6" fill="#E05A6D"/>
            <circle cx="0" cy="0" r="4.5" fill="#FFD166"/>
          </g>
        `;
      case 'earring':
        return `
          <g fill="none" stroke="#D99B26" stroke-width="2.6">
            <circle cx="54" cy="112" r="5"/>
            <circle cx="146" cy="112" r="5"/>
          </g>
        `;
      default:
        return '';
    }
  }

  function renderAvatarSVG(rawConfig = {}, options = {}) {
    const cfg = {
      bg: 'cream',
      skin: 'warm',
      hairStyle: 'curtain',
      hairColor: 'espresso',
      eyes: 'round',
      mouth: 'smile',
      outfit: 'ru_uniform',
      accessory: 'none',
      ...rawConfig,
    };

    const bg = findItem('bg', cfg.bg);
    const skin = findItem('skin', cfg.skin);
    const hairColor = findItem('hairColor', cfg.hairColor);
    const className = options.className ? ` class="${options.className}"` : '';

    return `
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"${className} aria-hidden="true">
        <rect width="200" height="200" rx="28" fill="${bg.fill}"/>
        <circle cx="164" cy="38" r="24" fill="${bg.accent}" opacity="0.55"/>
        <circle cx="34" cy="166" r="30" fill="${bg.accent}" opacity="0.45"/>
        ${renderHairBack(cfg.hairStyle, hairColor)}
        ${renderOutfit(cfg.outfit)}
        <!-- Neck -->
        <rect x="86" y="132" width="28" height="26" rx="10" fill="${skin.shadow}"/>
        <!-- Ears -->
        <circle cx="56" cy="102" r="10" fill="${skin.fill}"/>
        <circle cx="144" cy="102" r="10" fill="${skin.fill}"/>
        <!-- Head -->
        <rect x="57" y="52" width="86" height="92" rx="41" fill="${skin.fill}"/>
        <!-- Subtle cheek blush -->
        <ellipse cx="72" cy="112" rx="8.5" ry="4.5" fill="${skin.blush}" opacity="0.42"/>
        <ellipse cx="128" cy="112" rx="8.5" ry="4.5" fill="${skin.blush}" opacity="0.42"/>
        <!-- Eyebrows -->
        <path d="M72 88 Q81 84 89 88" stroke="${hairColor.fill}" stroke-width="2.5" stroke-linecap="round" fill="none" opacity="0.8"/>
        <path d="M111 88 Q119 84 128 88" stroke="${hairColor.fill}" stroke-width="2.5" stroke-linecap="round" fill="none" opacity="0.8"/>
        <!-- Eyes & Nose & Mouth -->
        ${renderEyes(cfg.eyes)}
        <path d="M99 106 Q101 111 98 113" stroke="${skin.shadow}" stroke-width="2.2" stroke-linecap="round" fill="none"/>
        ${renderMouth(cfg.mouth)}
        ${renderHairFront(cfg.hairStyle, hairColor)}
        ${renderAccessory(cfg.accessory)}
      </svg>
    `;
  }

  function renderAvatarSticker(rawConfig = {}, stickerId = 'wave') {
    const st = AVATAR_STICKERS.find((s) => s.id === stickerId) || AVATAR_STICKERS[0];
    const expressiveCfg = {
      ...rawConfig,
      eyes: st.eyes,
      mouth: st.mouth,
    };
    return `
      <div class="avatar-sticker-card">
        <div class="avatar-sticker-art">
          ${renderAvatarSVG(expressiveCfg)}
          <span class="avatar-sticker-emoji">${st.emoji}</span>
        </div>
        <span class="avatar-sticker-pill" style="background:${st.badgeBg}">${st.badgeText}</span>
      </div>
    `;
  }

  function randomAvatar() {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)].id;
    return {
      bg: pick(AVATAR_PALETTES.bg),
      skin: pick(AVATAR_PALETTES.skin),
      hairStyle: pick(AVATAR_PALETTES.hairStyle),
      hairColor: pick(AVATAR_PALETTES.hairColor),
      eyes: pick(AVATAR_PALETTES.eyes),
      mouth: pick(AVATAR_PALETTES.mouth),
      outfit: pick(AVATAR_PALETTES.outfit),
      accessory: pick(AVATAR_PALETTES.accessory),
    };
  }

  window.RamAvatar = {
    PALETTES: AVATAR_PALETTES,
    STICKERS: AVATAR_STICKERS,
    renderSVG: renderAvatarSVG,
    renderSticker: renderAvatarSticker,
    random: randomAvatar,
  };
})();
