function resetAllTableModals() {
  teamsResult = [];
  teamSlots = [];
  tableElim = [];
  elimLastOut = null;
  wheelSlices = [];
  wheelAssigned = {};
  wheelAngle = 0;
  firstRolls = {};
  firstTieIds = [];
}

function renderTableTab() {
  var box = document.getElementById('table-p-chips'); box.innerHTML = '';
  activePlayers().forEach(function(p) {
    var sp = document.createElement('span');
    sp.className = 'chip' + (tablePlayers.has(p.id) ? ' sel' : '');
    sp.textContent = (p.avatar || '🎲') + ' ' + p.name;
    sp.onclick = function() {
      if (tablePlayers.has(p.id)) tablePlayers.delete(p.id);
      else tablePlayers.add(p.id);
      resetAllTableModals();
      renderTableTab();
    };
    box.appendChild(sp);
  });
  renderTableScores();
}

function tableSelectAll() { activePlayers().forEach(function(p) { tablePlayers.add(p.id); }); resetAllTableModals(); renderTableTab(); }
function tableClearAll() { tablePlayers.clear(); resetAllTableModals(); renderTableTab(); }
function getTableList() { return activePlayers().filter(function(p) { return tablePlayers.has(p.id); }); }

var firstRolls = {}, firstTieIds = [], firstRolling = false;

function openFirstModal() {
  var pool = getTableList();
  if (pool.length < 2) return alert('Выберите минимум 2 игроков за столом!');
  firstRolls = {};
  firstTieIds = [];
  renderFirstModal();
  document.getElementById('first-modal').classList.add('open');
}

function closeFirstModal() {
  if (firstRolling) return;
  firstRolls = {};
  firstTieIds = [];
  document.getElementById('first-modal').classList.remove('open');
}

function rollFirstDice(onlyTie) {
  if (firstRolling) return;
  var pool = getTableList();
  if (pool.length < 2) return;
  var targets = (onlyTie && firstTieIds.length > 1)
    ? pool.filter(function(p) { return firstTieIds.indexOf(p.id) !== -1; })
    : pool;
  if (!onlyTie) {
    firstRolls = {};
    firstTieIds = [];
  }

  firstRolling = true;
  renderFirstModal();

  var ticks = 0;
  var timer = setInterval(function() {
    targets.forEach(function(p) {
      firstRolls[p.id] = Math.floor(Math.random() * 20) + 1;
    });
    ticks++;
    renderFirstModal(true);
    if (ticks >= 14) {
      clearInterval(timer);
      targets.forEach(function(p) {
        firstRolls[p.id] = Math.floor(Math.random() * 20) + 1;
      });
      var maxVal = 0;
      pool.forEach(function(p) {
        var v = firstRolls[p.id] || 0;
        if (v > maxVal) maxVal = v;
      });
      var leaders = pool.filter(function(p) { return (firstRolls[p.id] || 0) === maxVal; });
      firstTieIds = leaders.length > 1 ? leaders.map(function(p) { return p.id; }) : [];
      firstRolling = false;
      var sdk = window.Telegram && window.Telegram.WebApp;
      if (sdk && sdk.HapticFeedback) sdk.HapticFeedback.impactOccurred('medium');
      renderFirstModal(false);
    }
  }, 75);
}
function renderFirstModal(isAnimating) {
  var pool = getTableList().slice();
  var hasRolls = Object.keys(firstRolls).length > 0;
  var maxVal = 0;
  if (hasRolls) {
    pool.forEach(function(p) {
      var v = firstRolls[p.id] || 0;
      if (v > maxVal) maxVal = v;
    });
    if (!isAnimating) {
      pool.sort(function(a, b) { return (firstRolls[b.id] || 0) - (firstRolls[a.id] || 0); });
    }
  }

  var rollBtn = document.getElementById('first-roll-btn');
  var tieBtn = document.getElementById('first-tie-btn');
  var hintEl = document.getElementById('first-status-hint');

  if (rollBtn) {
    rollBtn.disabled = firstRolling;
    rollBtn.textContent = firstRolling ? 'Бросаем...' : (hasRolls ? '🎲 Перебросить все' : '🎲 Бросить кубики');
  }
  if (tieBtn) {
    tieBtn.style.display = (!firstRolling && firstTieIds.length > 1) ? 'inline-block' : 'none';
  }
  if (hintEl) {
    if (firstRolling) hintEl.textContent = 'Кубики крутятся...';
    else if (!hasRolls) hintEl.textContent = 'Бросьте кубик d20, чтобы определить очерёдность хода.';
    else if (firstTieIds.length > 1) hintEl.innerHTML = 'Ничья за первое место (' + maxVal + ')! Нажмите <b>«Ничья»</b> для переброса лидеров.';
    else {
      var winner = pool[0];
      hintEl.innerHTML = '&#128081; Первым ходит: <b>' + esc(winner.name) + '</b>';
    }
  }

  var listBox = document.getElementById('first-players-list');
  listBox.innerHTML = pool.map(function(p, idx) {
    var val = firstRolls[p.id];
    var isLead = hasRolls && !isAnimating && val === maxVal && firstTieIds.length <= 1;
    var isTie = hasRolls && !isAnimating && firstTieIds.indexOf(p.id) !== -1;
    var cls = 'dice-row' + (isLead ? ' lead' : '') + (isTie ? ' tie' : '');
    var subTag = '';
    if (hasRolls && !isAnimating) {
      if (isLead) subTag = '<span style="font-size:12px;color:#eab308;font-weight:700;margin-left:6px;">&#128081; 1-й ход</span>';
      else if (isTie) subTag = '<span style="font-size:12px;color:var(--btn);font-weight:600;margin-left:6px;">&#9876;&#65039; Ничья</span>';
      else subTag = '<span class="hint" style="margin-left:6px;">#' + (idx + 1) + '</span>';
    }
    return '<div class="' + cls + '">' +
      '<div><b>' + (p.avatar || '🎲') + ' ' + esc(p.name) + '</b>' + subTag + '</div>' +
      '<span class="dice-box">' + (val != null ? val : '—') + '</span>' +
    '</div>';
  }).join('');
}

var TEAM_THEMES = [
  { name: 'Команда 1', icon: '&#128309;', color: '#3b82f6' },
  { name: 'Команда 2', icon: '&#128308;', color: '#ef4444' },
  { name: 'Команда 3', icon: '&#128994;', color: '#22c55e' },
  { name: 'Команда 4', icon: '&#128993;', color: '#eab308' }
];
var teamsCount = 2, teamSlots = [], teamsResult = [];

function openTeamsModal() {
  var pool = getTableList();
  if (pool.length < 2) return alert('Выберите минимум 2 игроков за столом!');
  var maxT = Math.min(4, pool.length);
  if (teamsCount > maxT) teamsCount = maxT;
  if (teamsCount < 2) teamsCount = 2;
  var sum = teamSlots.reduce(function(a, b) { return a + b; }, 0);
  if (teamSlots.length !== teamsCount || sum !== pool.length) {
    distributeTeamSlots(pool.length, teamsCount);
    teamsResult = [];
  }
  renderTeamsModal();
  document.getElementById('teams-modal').classList.add('open');
}

function closeTeamsModal() {
  teamsResult = [];
  teamSlots = [];
  document.getElementById('teams-modal').classList.remove('open');
}

function distributeTeamSlots(totalPlayers, cnt) {
  var base = Math.floor(totalPlayers / cnt);
  var rem = totalPlayers % cnt;
  teamSlots = [];
  for (var i = 0; i < cnt; i++) {
    teamSlots.push(base + (i < rem ? 1 : 0));
  }
}

function setTeamsCount(cnt) {
  var pool = getTableList();
  if (pool.length < cnt) return alert('Для ' + cnt + ' команд нужно минимум ' + cnt + ' игроков!');
  teamsCount = cnt;
  distributeTeamSlots(pool.length, cnt);
  teamsResult = [];
  renderTeamsModal();
}

function changeTeamSlot(idx, delta) {
  var pool = getTableList();
  var total = pool.length;
  var nextVal = teamSlots[idx] + delta;
  if (nextVal < 1 || nextVal > total - (teamsCount - 1)) return;

  if (delta > 0) {
    var donor = -1;
    for (var step = 1; step < teamsCount; step++) {
      var cand = (idx + step) % teamsCount;
      if (teamSlots[cand] > 1) { donor = cand; break; }
    }
    if (donor === -1) return;
    teamSlots[idx]++;
    teamSlots[donor]--;
  } else {
    var rec = (idx + 1) % teamsCount;
    teamSlots[idx]--;
    teamSlots[rec]++;
  }
  teamsResult = [];
  renderTeamsModal();
}

function shuffleTeamsModal() {
  var pool = getTableList().slice();
  if (pool.length < 2) return;
  for (var i = pool.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
  }
  teamsResult = [];
  var cursor = 0;
  for (var k = 0; k < teamsCount; k++) {
    var sz = teamSlots[k];
    teamsResult.push(pool.slice(cursor, cursor + sz));
    cursor += sz;
  }
  var sdk = window.Telegram && window.Telegram.WebApp;
  if (sdk && sdk.HapticFeedback) sdk.HapticFeedback.impactOccurred('medium');
  renderTeamsModal();
}

function renderTeamsModal() {
  var pool = getTableList();
  [2, 3, 4].forEach(function(n) {
    var btn = document.getElementById('tm-cnt-' + n);
    if (!btn) return;
    btn.disabled = pool.length < n;
    btn.style.cssText = teamsCount === n ? 'background:var(--btn);color:#fff;border-color:var(--btn);font-weight:700;' : '';
  });

  var slotsBox = document.getElementById('teams-slots-box');
  slotsBox.innerHTML = teamSlots.map(function(sz, i) {
    var th = TEAM_THEMES[i];
    return '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;background:var(--sec);border-radius:10px;margin-bottom:6px;">' +
      '<span style="font-size:13px;font-weight:600;">' + th.icon + ' ' + th.name + '</span>' +
      '<div style="display:flex;align-items:center;gap:8px;">' +
        '<button type="button" class="small" style="padding:3px 9px;" onclick="changeTeamSlot(' + i + ',-1)"' + (sz <= 1 ? ' disabled' : '') + '>&#8722;</button>' +
        '<b style="min-width:44px;text-align:center;font-size:13px;">' + sz + ' чел.</b>' +
        '<button type="button" class="small" style="padding:3px 9px;" onclick="changeTeamSlot(' + i + ',1)"' + (sz >= pool.length - (teamsCount - 1) ? ' disabled' : '') + '>+</button>' +
      '</div>' +
    '</div>';
  }).join('');

  var resBox = document.getElementById('teams-result-box');
  if (!teamsResult.length) {
    resBox.innerHTML = '<p class="hint" style="text-align:center;padding:8px 0;">Настройте размеры и нажмите «Сформировать команды»</p>';
    return;
  }
  resBox.innerHTML = teamsResult.map(function(members, i) {
    var th = TEAM_THEMES[i];
    var mHtml = members.map(function(p) {
      return '<span class="badge" style="margin:0 4px 4px 0;display:inline-block;">' + (p.avatar || '🎲') + ' ' + esc(p.name) + '</span>';
    }).join('');
    return '<div class="team-card" style="border-left-color:' + th.color + ';">' +
      '<div class="team-head"><b>' + th.icon + ' ' + th.name + '</b><span class="hint">' + members.length + ' чел.</span></div>' +
      '<div>' + mHtml + '</div>' +
    '</div>';
  }).join('');
}

var elimSpinning = false, elimLastOut = null;

function openElimModal() {
  var pool = getTableList();
  if (pool.length < 2) return alert('Выберите минимум 2 игроков за столом!');
  var poolIds = new Set(pool.map(function(p) { return p.id; }));
  tableElim = tableElim.filter(function(id) { return poolIds.has(id); });
  if (elimLastOut && !poolIds.has(elimLastOut)) elimLastOut = null;
  renderElimModal();
  document.getElementById('elim-modal').classList.add('open');
}

function closeElimModal() {
  if (elimSpinning) return;
  tableElim = [];
  elimLastOut = null;
  document.getElementById('elim-modal').classList.remove('open');
}

function resetElimModal() {
  if (elimSpinning) return;
  tableElim = [];
  elimLastOut = null;
  renderElimModal();
}

function toggleElimPlayerManual(pid) {
  if (elimSpinning) return;
  var pool = getTableList();
  var idx = tableElim.indexOf(pid);
  if (idx !== -1) {
    tableElim.splice(idx, 1);
    if (elimLastOut === pid) elimLastOut = tableElim.length ? tableElim[tableElim.length - 1] : null;
  } else {
    var alive = pool.filter(function(p) { return tableElim.indexOf(p.id) === -1; });
    if (alive.length <= 1) return alert('Должен остаться хотя бы один победитель!');
    tableElim.push(pid);
    elimLastOut = pid;
  }
  renderElimModal();
}

function spinElimModal() {
  if (elimSpinning) return;
  var pool = getTableList();
  var alive = pool.filter(function(p) { return tableElim.indexOf(p.id) === -1; });
  if (alive.length <= 1) return alert('Арена завершена! Нажмите «Сброс», чтобы начать заново.');

  elimSpinning = true;
  renderElimModal();
  var drum = document.getElementById('elim-drum-box');
  drum.classList.remove('done');
  var ticks = 0;
  var timer = setInterval(function() {
    var rnd = alive[Math.floor(Math.random() * alive.length)];
    drum.innerHTML = (rnd.avatar || '🎲') + ' ' + esc(rnd.name);
    ticks++;
    if (ticks >= 16) {
      clearInterval(timer);
      if (tableElim.indexOf(rnd.id) === -1) tableElim.push(rnd.id);
      elimLastOut = rnd.id;
      elimSpinning = false;
      var sdk = window.Telegram && window.Telegram.WebApp;
      if (sdk && sdk.HapticFeedback) sdk.HapticFeedback.impactOccurred('medium');
      renderElimModal();
    }
  }, 80);
}

function renderElimModal() {
  var pool = getTableList();
  var left = pool.filter(function(p) { return tableElim.indexOf(p.id) === -1; });
  var drum = document.getElementById('elim-drum-box');
  var spinBtn = document.getElementById('elim-spin-btn');

  if (!elimSpinning) {
    if (left.length === 1 && pool.length >= 2) {
      var win = left[0];
      var lastPl = elimLastOut ? pool.find(function(x) { return x.id === elimLastOut; }) : null;
      drum.classList.add('done');
      drum.innerHTML = (lastPl ? ('<div style="font-size:15px;color:var(--hint);margin-bottom:6px;">&#128165; Выбывает: ' + (lastPl.avatar || '🎲') + ' ' + esc(lastPl.name) + '</div>') : '') +
        '<div>&#127942; Победитель: ' + (win.avatar || '🎲') + ' ' + esc(win.name) + '</div>';
    } else if (elimLastOut) {
      var outPl = pool.find(function(x) { return x.id === elimLastOut; });
      drum.classList.add('done');
      drum.innerHTML = '&#128165; Выбывает: ' + (outPl ? ((outPl.avatar || '🎲') + ' ' + esc(outPl.name)) : '');
    } else {
      drum.classList.remove('done');
      drum.textContent = 'Нажмите «Выбить игрока»';
    }
  }

  if (spinBtn) spinBtn.disabled = elimSpinning || left.length <= 1;

  var listBox = document.getElementById('elim-players-list');
  var isFinished = left.length === 1 && pool.length >= 2;
  listBox.innerHTML = pool.map(function(p) {
    var outIdx = tableElim.indexOf(p.id);
    var isOut = outIdx !== -1;
    var isWin = !isOut && isFinished;
    var cls = 'elim-card' + (isOut ? ' out' : '') + (isWin ? ' win' : '');
    var badge = isWin
      ? '<span class="badge" style="color:#eab308;">&#127942; Победитель</span>'
      : (isOut ? '<span class="badge">#' + (outIdx + 1) + ' выбыл</span>' : '<span class="badge" style="color:var(--btn);">В игре</span>');
    return '<div class="' + cls + '" onclick="toggleElimPlayerManual(' + p.id + ')">' +
      '<span class="elim-name"><b>' + (p.avatar || '🎲') + ' ' + esc(p.name) + '</b></span>' +
      badge +
    '</div>';
  }).join('');
}

var WHEEL_PALETTE = [
  { name: 'Красный', hex: '#ef4444', txt: '#ffffff' },
  { name: 'Зелёный', hex: '#22c55e', txt: '#ffffff' },
  { name: 'Жёлтый', hex: '#fde047', txt: '#18181b' },
  { name: 'Голубой', hex: '#38bdf8', txt: '#0f172a' },
  { name: 'Фиолетовый', hex: '#a855f7', txt: '#ffffff' },
  { name: 'Оранжевый', hex: '#f97316', txt: '#ffffff' },
  { name: 'Чёрный', hex: '#3f3f46', txt: '#ffffff' },
  { name: 'Синий', hex: '#2563eb', txt: '#ffffff' }
];

var wheelSlices = [], wheelAssigned = {}, wheelAngle = 0, wheelSpinning = false;

function openWheelModal() {
  var pool = getTableList();
  if (pool.length < 2) return alert('Выберите минимум 2 игроков за столом!');
  resetWheelState();
  document.getElementById('wheel-modal').classList.add('open');
}

function closeWheelModal() {
  if (wheelSpinning) return;
  wheelSlices = [];
  wheelAssigned = {};
  wheelAngle = 0;
  document.getElementById('wheel-modal').classList.remove('open');
}

function resetWheelState() {
  if (wheelSpinning) return;
  var pool = getTableList();
  var cnt = Math.min(8, Math.max(2, pool.length));
  wheelSlices = [];
  for (var i = 0; i < cnt; i++) wheelSlices.push(i);
  wheelAssigned = {};
  wheelAngle = 0;
  var svg = document.getElementById('wheel-svg');
  if (svg) {
    svg.style.transition = 'none';
    svg.style.transform = 'rotate(0deg)';
  }
  renderWheelView();
}

function changeWheelCount(delta) {
  if (wheelSpinning) return;
  if (Object.keys(wheelAssigned).length > 0) {
    if (!confirm('Жеребьёвка уже началась. Сбросить и изменить количество цветов?')) return;
  }
  var pool = getTableList();
  var curTotal = wheelSlices.length + Object.keys(wheelAssigned).length;
  if (curTotal < 2) curTotal = Math.min(8, Math.max(2, pool.length));
  var next = Math.min(8, Math.max(2, curTotal + delta));
  wheelSlices = [];
  for (var i = 0; i < next; i++) wheelSlices.push(i);
  wheelAssigned = {};
  wheelAngle = 0;
  var svg = document.getElementById('wheel-svg');
  if (svg) {
    svg.style.transition = 'none';
    svg.style.transform = 'rotate(0deg)';
  }
  renderWheelView();
}

function cycleSliceColor(sliceIdx) {
  if (wheelSpinning) return;
  var used = new Set(wheelSlices);
  Object.keys(wheelAssigned).forEach(function(pid) { used.add(wheelAssigned[pid]); });
  var curColor = wheelSlices[sliceIdx];
  for (var step = 1; step <= WHEEL_PALETTE.length; step++) {
    var cand = (curColor + step) % WHEEL_PALETTE.length;
    if (!used.has(cand)) {
      wheelSlices[sliceIdx] = cand;
      break;
    }
  }
  renderWheelView();
}

function renderWheelView() {
  var pool = getTableList();
  var totalColors = wheelSlices.length + Object.keys(wheelAssigned).length;
  document.getElementById('wheel-cnt-lbl').textContent = totalColors;
  document.getElementById('wheel-dec-btn').disabled = totalColors <= 2;
  document.getElementById('wheel-inc-btn').disabled = totalColors >= 8;

  var svg = document.getElementById('wheel-svg');
  var n = wheelSlices.length;
  if (n === 0) {
    svg.innerHTML = '<circle cx="100" cy="100" r="98" fill="var(--sec)"/><text x="100" y="104" text-anchor="middle" fill="var(--hint)" font-size="13" font-weight="700">Все цвета разыграны!</text>';
  } else if (n === 1) {
    var c1 = WHEEL_PALETTE[wheelSlices[0]];
    svg.innerHTML = '<circle cx="100" cy="100" r="98" fill="' + c1.hex + '" style="cursor:pointer;" onclick="cycleSliceColor(0)"/>' +
      '<circle cx="100" cy="100" r="14" fill="var(--bg)" stroke="var(--brd)" stroke-width="2" pointer-events="none"/>';
  } else {
    var cx = 100, cy = 100, r = 98, step = 360 / n, paths = '';
    for (var i = 0; i < n; i++) {
      var cObj = WHEEL_PALETTE[wheelSlices[i]];
      var a1 = (i * step - 90) * Math.PI / 180;
      var a2 = ((i + 1) * step - 90) * Math.PI / 180;
      var x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      var x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
      var large = step > 180 ? 1 : 0;
      var d = 'M ' + cx + ' ' + cy + ' L ' + x1.toFixed(2) + ' ' + y1.toFixed(2) + ' A ' + r + ' ' + r + ' 0 ' + large + ' 1 ' + x2.toFixed(2) + ' ' + y2.toFixed(2) + ' Z';
      paths += '<path d="' + d + '" fill="' + cObj.hex + '" stroke="rgba(0,0,0,0.22)" stroke-width="1.2" style="cursor:pointer;" onclick="cycleSliceColor(' + i + ')"/>';
    }
    paths += '<circle cx="100" cy="100" r="14" fill="var(--bg)" stroke="var(--brd)" stroke-width="2" pointer-events="none"/>';
    svg.innerHTML = paths;
  }

  var pBox = document.getElementById('wheel-players-list');
  pBox.innerHTML = pool.map(function(p) {
    var hasColor = wheelAssigned.hasOwnProperty(p.id);
    if (hasColor) {
      var col = WHEEL_PALETTE[wheelAssigned[p.id]];
      return '<div class="wheel-p-row done" style="border-color:' + col.hex + ';">' +
        '<span><b>' + (p.avatar || '🎲') + ' ' + esc(p.name) + '</b></span>' +
        '<span class="color-pill" style="background:' + col.hex + ';color:' + col.txt + ';">' + col.name + '</span>' +
      '</div>';
    }
    var canSpin = !wheelSpinning && wheelSlices.length > 0;
    var hintTxt = wheelSlices.length > 0 ? '<span class="hint" style="color:var(--btn);font-weight:600;">Крутить &#127905;</span>' : '<span class="hint">Нет цветов</span>';
    return '<div class="wheel-p-row" onclick="' + (canSpin ? ('spinWheelForPlayer(' + p.id + ')') : '') + '">' +
      '<span>' + (p.avatar || '🎲') + ' ' + esc(p.name) + '</span>' + hintTxt +
    '</div>';
  }).join('');

  var unassigned = pool.filter(function(p) { return !wheelAssigned.hasOwnProperty(p.id); });
  var allBtn = document.getElementById('wheel-all-btn');
  if (allBtn) {
    if (unassigned.length > 0 && wheelSlices.length > 0) {
      allBtn.style.display = 'block';
      allBtn.disabled = wheelSpinning;
      allBtn.textContent = wheelSpinning ? 'Крутим колесо...' : '🎲 Раздать всем сразу';
    } else {
      allBtn.style.display = 'none';
    }
  }
}
function spinWheelForPlayer(pid) {
  if (wheelSpinning || wheelSlices.length === 0 || wheelAssigned.hasOwnProperty(pid)) return;
  wheelSpinning = true;
  renderWheelView();

  var n = wheelSlices.length;
  var winIdx = Math.floor(Math.random() * n);
  var step = 360 / n;
  var sliceCenter = (winIdx + 0.5) * step;
  var targetMod = (360 - (sliceCenter % 360)) % 360;
  var curMod = ((wheelAngle % 360) + 360) % 360;
  var diff = (targetMod - curMod + 360) % 360;
  var extraSpins = (4 + Math.floor(Math.random() * 2)) * 360;
  wheelAngle += extraSpins + diff;

  var svg = document.getElementById('wheel-svg');
  svg.style.transition = 'transform 2.4s cubic-bezier(0.15, 0.85, 0.2, 1)';
  svg.style.transform = 'rotate(' + wheelAngle + 'deg)';

  setTimeout(function() {
    var wonColorIdx = wheelSlices[winIdx];
    wheelAssigned[pid] = wonColorIdx;
    wheelSlices.splice(winIdx, 1);

    svg.style.transition = 'none';
    wheelAngle = 0;
    svg.style.transform = 'rotate(0deg)';
    wheelSpinning = false;

    var sdk = window.Telegram && window.Telegram.WebApp;
    if (sdk && sdk.HapticFeedback) sdk.HapticFeedback.impactOccurred('medium');
    renderWheelView();
  }, 2450);
}

function spinWheelForAll() {
  if (wheelSpinning || wheelSlices.length === 0) return;
  var pool = getTableList();
  var unassigned = pool.filter(function(p) { return !wheelAssigned.hasOwnProperty(p.id); });
  if (!unassigned.length) return;

  wheelSpinning = true;
  renderWheelView();

  wheelAngle += 1440 + Math.floor(Math.random() * 360);
  var svg = document.getElementById('wheel-svg');
  svg.style.transition = 'transform 1.8s cubic-bezier(0.15, 0.85, 0.2, 1)';
  svg.style.transform = 'rotate(' + wheelAngle + 'deg)';

  setTimeout(function() {
    unassigned.forEach(function(p) {
      if (wheelSlices.length === 0) return;
      var rndIdx = Math.floor(Math.random() * wheelSlices.length);
      wheelAssigned[p.id] = wheelSlices[rndIdx];
      wheelSlices.splice(rndIdx, 1);
    });
    svg.style.transition = 'none';
    wheelAngle = 0;
    svg.style.transform = 'rotate(0deg)';
    wheelSpinning = false;
    var sdk = window.Telegram && window.Telegram.WebApp;
    if (sdk && sdk.HapticFeedback) sdk.HapticFeedback.impactOccurred('medium');
    renderWheelView();
  }, 1850);
}

function renderTableScores() {
  var list = getTableList();
  var box = document.getElementById('table-scores');
  if (!list.length) { box.innerHTML = '<p class="hint">Выберите игроков за столом выше.</p>'; return; }
  box.innerHTML = list.map(function(p) {
    var sc = tableScores[p.id] || 0;
    return '<div class="p-row">' +
      '<span><b>' + (p.avatar || '🎲') + ' ' + esc(p.name) + '</b></span>' +
      '<div style="display:flex;align-items:center;gap:6px;">' +
        '<button type="button" class="small" onclick="addTableScore(' + p.id + ',-1)">-1</button>' +
        '<button type="button" class="small" onclick="openCalc(' + p.id + ')" style="min-width:54px;font-weight:700;font-size:15px;">' + sc + '</button>' +
        '<button type="button" class="small" onclick="addTableScore(' + p.id + ',1)">+1</button>' +
      '</div></div>';
  }).join('');
}

function addTableScore(id, d) { tableScores[id] = (tableScores[id] || 0) + d; renderTableScores(); }
function resetTableScores() { tableScores = {}; renderTableScores(); }

function openCalc(id) {
  var p = players.find(function(x) { return x.id === id; }); if (!p) return;
  calcTargetId = id; calcVal = '';
  document.getElementById('calc-title').textContent = (p.avatar || '🎲') + ' ' + p.name + ' (сейчас: ' + (tableScores[id] || 0) + ')';
  document.getElementById('calc-disp').value = '0';
  document.getElementById('calc-modal').classList.add('open');
}
function closeCalc() { document.getElementById('calc-modal').classList.remove('open'); }
function calcKey(k) {
  if (k === 'C') calcVal = '';
  else if (k === 'BS') calcVal = calcVal.slice(0, -1);
  else if (calcVal.length < 6) calcVal += k;
  document.getElementById('calc-disp').value = calcVal || '0';
}
function calcApply(sign) {
  var num = parseInt(calcVal || '0', 10);
  if (num > 0 && calcTargetId) {
    tableScores[calcTargetId] = (tableScores[calcTargetId] || 0) + sign * num;
    renderTableScores();
  }
  closeCalc();
}

function renderTimer() {
  var m = Math.floor(timerSec / 60), s = timerSec % 60;
  var el = document.getElementById('timer-disp');
  el.textContent = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  el.classList.toggle('alarm', timerSec === 0);
}
function setTimerPreset(sec) { stopTimer(); timerSec = sec; renderTimer(); }
function startTimer() {
  if (timerInt || timerSec <= 0) return;
  document.getElementById('timer-btn').textContent = '⏸ Пауза';
  timerInt = setInterval(function() {
    if (timerSec > 0) { timerSec--; renderTimer(); }
    if (timerSec === 0) {
      stopTimer();
      var sdk = window.Telegram && window.Telegram.WebApp;
      if (sdk && sdk.HapticFeedback) sdk.HapticFeedback.notificationOccurred('warning');
    }
  }, 1000);
}
function stopTimer() {
  clearInterval(timerInt); timerInt = null;
  document.getElementById('timer-btn').textContent = '▶ Старт';
}
function toggleTimer() { if (timerInt) stopTimer(); else startTimer(); }
