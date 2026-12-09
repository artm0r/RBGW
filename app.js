var SUPABASE_URL = 'https://gkhvbonqqhfwagroujhv.supabase.co';
var SUPABASE_KEY = 'sb_publishable_Q5ueMrGl1qnGp-5LoDZ5jg_nQZmDCj2';

var db = null;
var clubId = 'default_club';
var tgUser = null;
var isAdmin = true;

var games = [], players = [], matches = [], matchPlayers = [];
var matchTags = [], matchCustomTags = {}, editCustomTags = [], editPlayerCustomTags = {};
var editingMatchId = null, matchMode = 'ffa', coopWon = true, editMode = 'ffa', editCoopWon = true;
var editingPlayerId = null, selAvatar = '🎲', editSelAvatar = '🎲';
var AVATARS = ['🎲','🦊','🐺','🦁','🐯','🐻','🐼','🐨','🐸','🐙','🦄','🐲','🤖','👽','👻','🧙‍♂️','🧝‍♀️','🧛‍♂️','🥷',' pirates'];
AVATARS[19] = '🏴‍☠️';

var MATCH_TEAM_THEMES = [
  { name: 'Команда 1', icon: '🔵', color: '#3b82f6' },
  { name: 'Команда 2', icon: '🔴', color: '#ef4444' },
  { name: 'Команда 3', icon: '🟢', color: '#22c55e' },
  { name: 'Команда 4', icon: '🟡', color: '#eab308' }
];
var matchTeams = [], editTeams = [];

var tablePlayers = new Set(), tableScores = {}, tableElim = [];
var timerSec = 60, timerInt = null, calcTargetId = null, calcVal = '';

var statsSeasonFilter = 'all', statsGameFilter = 'all';
var histSeasonFilter = 'all', histGameFilter = 'all', histPlayerFilter = 'all', histSearchQuery = '';
var playerDetailSeason = 'all', playerModalTab = 'stats', curDetailPid = null;
var wizStep = 0, wizTarget = 'new', wizData = {};

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function activeGames() { return games.filter(function(g) { return !g.is_archived; }); }
function activePlayers() { return players.filter(function(p) { return !p.is_archived; }); }

function showErr(msg) {
  var el = document.getElementById('err-box');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  setTimeout(function() { el.style.display = 'none'; }, 6000);
}

function hideSplash() {
  var sp = document.getElementById('splash-screen');
  if (sp) sp.classList.add('hide');
}

async function initApp() {
  try {
    var sdk = window.Telegram && window.Telegram.WebApp;
    if (sdk) {
      sdk.ready();
      sdk.expand();
      if (sdk.initDataUnsafe && sdk.initDataUnsafe.user) {
        tgUser = sdk.initDataUnsafe.user;
      }
      if (sdk.initDataUnsafe && sdk.initDataUnsafe.start_param) {
        clubId = sdk.initDataUnsafe.start_param;
      }
    }
    var params = new URLSearchParams(window.location.search);
    if (params.get('club')) clubId = params.get('club');

    db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    await loadAllData();
    initMatchForm();
    renderAll();
  } catch (e) {
    console.error(e);
    showErr('Ошибка загрузки: ' + (e.message || e));
  } finally {
    setTimeout(hideSplash, 300);
  }
}

window.addEventListener('DOMContentLoaded', initApp);

async function loadAllData() {
  var gRes = await db.from('games').select('*').eq('club_id', clubId).order('name');
  if (gRes.error) throw gRes.error;
  games = gRes.data || [];

  var pRes = await db.from('players').select('*').eq('club_id', clubId).order('name');
  if (pRes.error) throw pRes.error;
  players = pRes.data || [];

  var mRes = await db.from('matches').select('*').eq('club_id', clubId).order('played_at', { ascending: false });
  if (mRes.error) throw mRes.error;
  matches = mRes.data || [];

  var mpRes = await db.from('match_players').select('*');
  if (mpRes.error) throw mpRes.error;
  var mIds = new Set(matches.map(function(m) { return m.id; }));
  matchPlayers = (mpRes.data || []).filter(function(mp) { return mIds.has(mp.match_id); });
}

function renderAll() {
  renderGameSelect();
  renderMatchPlayersList();
  renderStatsTab();
  renderHistoryTab();
  renderPlayersTab();
  renderGamesTab();
  renderTableTab();
}

function switchTab(id, el) {
  document.querySelectorAll('.tab').forEach(function(t) { t.classList.remove('active'); });
  document.querySelectorAll('.nav-item').forEach(function(n) { n.classList.remove('active'); });
  var target = document.getElementById('tab-' + id);
  if (target) target.classList.add('active');
  if (el) el.classList.add('active');
  if (id === 'stats') renderStatsTab();
  if (id === 'history') renderHistoryTab();
  if (id === 'players') renderPlayersTab();
  if (id === 'games') renderGamesTab();
  if (id === 'table') renderTableTab();
}

function renderGameSelect() {
  var sel = document.getElementById('game-sel');
  if (!sel) return;
  var cur = sel.value;
  var list = activeGames();
  sel.innerHTML = '<option value="">— Выберите игру —</option>' + list.map(function(g) {
    return '<option value="' + g.id + '">' + esc(g.name) + '</option>';
  }).join('');
  if (cur && list.some(function(g) { return String(g.id) === String(cur); })) {
    sel.value = cur;
  }
}

function onGameSelectChange() {
  var gid = parseInt(document.getElementById('game-sel').value, 10);
  var g = games.find(function(x) { return x.id === gid; });
  if (!g) return;
  if (g.default_mode) setMatchMode(g.default_mode);
  renderMatchPlayersList();
}

function initMatchForm() {
  var dtInp = document.getElementById('match-date');
  if (dtInp && !dtInp.value) {
    var now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    dtInp.value = now.toISOString().slice(0, 16);
  }
  matchTags = [];
  matchCustomTags = {};
  matchTeams = [[], []];
  renderMatchTags();
}

function setMatchMode(mode) {
  matchMode = mode;
  ['ffa', 'teams', 'coop'].forEach(function(m) {
    var btn = document.getElementById('mode-btn-' + m);
    if (btn) btn.classList.toggle('active', m === mode);
  });
  var coopBox = document.getElementById('coop-outcome-box');
  if (coopBox) coopBox.style.display = (mode === 'coop') ? 'block' : 'none';
  if (mode === 'teams' && (!matchTeams || matchTeams.length < 2)) {
    matchTeams = [[], []];
  }
  renderMatchPlayersList();
}

function toggleCoopOutcome() {
  coopWon = !coopWon;
  var btn = document.getElementById('coop-outcome-btn');
  if (!btn) return;
  btn.className = 'coop-toggle-btn ' + (coopWon ? 'win' : 'lose');
  btn.textContent = coopWon ? '✅ Команда победила игру' : '❌ Команда проиграла игре';
}

function getSelectedGame() {
  var gid = parseInt(document.getElementById('game-sel').value, 10);
  return games.find(function(x) { return x.id === gid; }) || null;
}

function renderMatchTags() {
  var box = document.getElementById('match-tags-box');
  if (!box) return;
  var allTags = ['⚡ Блиц', '🔥 Эпик', '🆕 Первая партия', '🍻 Под напитки'].concat(matchTags);
  var uniq = [];
  allTags.forEach(function(t) { if (uniq.indexOf(t) === -1) uniq.push(t); });
  box.innerHTML = uniq.map(function(t) {
    var sel = matchTags.indexOf(t) !== -1;
    return '<span class="chip' + (sel ? ' sel' : '') + '" onclick="toggleMatchTag(\'' + esc(t) + '\')">' + esc(t) + '</span>';
  }).join('');
}

function toggleMatchTag(tag) {
  var idx = matchTags.indexOf(tag);
  if (idx === -1) matchTags.push(tag);
  else matchTags.splice(idx, 1);
  renderMatchTags();
}

function addCustomMatchTag() {
  var inp = document.getElementById('new-match-tag');
  var val = (inp.value || '').trim();
  if (!val) return;
  if (matchTags.indexOf(val) === -1) matchTags.push(val);
  inp.value = '';
  renderMatchTags();
}

var matchParticipantState = {};

function renderMatchPlayersList() {
  var box = document.getElementById('match-players-list');
  if (!box) return;
  var g = getSelectedGame();
  var useScore = g && g.scoring_type && g.scoring_type !== 'none';
  var list = activePlayers();

  if (matchMode === 'teams') {
    renderMatchTeamsEditor(box, list, useScore);
    return;
  }

  box.innerHTML = list.map(function(p) {
    var st = matchParticipantState[p.id] || { role: 'none', score: '' };
    var isPlay = st.role === 'play' || st.role === 'win';
    var isWin = st.role === 'win';
    var isSpec = st.role === 'spec';
    var cls = 'p-row pick' + (isPlay ? ' play' : '');
    var scoreHtml = (isPlay && useScore)
      ? '<input type="text" inputmode="decimal" class="score-inp" placeholder="Очки" value="' + esc(st.score) + '" onclick="event.stopPropagation()" onchange="setPlayerScore(' + p.id + ', this.value)">'
      : '';
    var winBtn = (isPlay && matchMode === 'ffa')
      ? '<button type="button" class="t-btn' + (isWin ? ' win' : '') + '" onclick="event.stopPropagation(); togglePlayerWin(' + p.id + ')">🏆</button>'
      : '';
    var specBtn = '<button type="button" class="t-btn' + (isSpec ? ' spec' : '') + '" onclick="event.stopPropagation(); togglePlayerSpec(' + p.id + ')">👁</button>';

    return '<div class="' + cls + '" onclick="togglePlayerPlay(' + p.id + ')">' +
      '<span class="p-name">' + (p.avatar || '🎲') + ' ' + esc(p.name) + '</span>' +
      '<div style="display:flex;align-items:center;gap:6px;">' + scoreHtml + winBtn + specBtn + '</div>' +
    '</div>';
  }).join('');
}

function togglePlayerPlay(pid) {
  var st = matchParticipantState[pid] || { role: 'none', score: '' };
  st.role = (st.role === 'play' || st.role === 'win') ? 'none' : 'play';
  matchParticipantState[pid] = st;
  renderMatchPlayersList();
}

function togglePlayerWin(pid) {
  var st = matchParticipantState[pid] || { role: 'play', score: '' };
  st.role = (st.role === 'win') ? 'play' : 'win';
  matchParticipantState[pid] = st;
  renderMatchPlayersList();
}

function togglePlayerSpec(pid) {
  var st = matchParticipantState[pid] || { role: 'none', score: '' };
  st.role = (st.role === 'spec') ? 'none' : 'spec';
  matchParticipantState[pid] = st;
  renderMatchPlayersList();
}

function setPlayerScore(pid, val) {
  var st = matchParticipantState[pid] || { role: 'play', score: '' };
  st.score = val;
  matchParticipantState[pid] = st;
}

var matchWinningTeam = 0;

function renderMatchTeamsEditor(box, list, useScore) {
  var assigned = new Set();
  matchTeams.forEach(function(tm) { tm.forEach(function(id) { assigned.add(id); }); });

  var html = '<div style="display:flex;gap:6px;margin-bottom:10px;">' +
    '<button type="button" class="small" onclick="addMatchTeamSlot()">+ Команда</button>' +
    (matchTeams.length > 2 ? '<button type="button" class="small" onclick="removeMatchTeamSlot()">− Команда</button>' : '') +
  '</div>';

  matchTeams.forEach(function(tm, tIdx) {
    var th = MATCH_TEAM_THEMES[tIdx] || { name: 'Команда ' + (tIdx + 1), icon: '🚩', color: '#3b82f6' };
    var isWin = matchWinningTeam === tIdx;
    var teamSum = 0;
    tm.forEach(function(pid) {
      var st = matchParticipantState[pid] || {};
      var v = parseFloat(String(st.score || '').replace(',', '.'));
      if (!isNaN(v)) teamSum += v;
    });

    var membersHtml = tm.map(function(pid) {
      var p = players.find(function(x) { return x.id === pid; });
      if (!p) return '';
      var st = matchParticipantState[pid] || { score: '' };
      var scInp = useScore
        ? '<input type="text" inputmode="decimal" class="score-inp" placeholder="Очки" value="' + esc(st.score) + '" onchange="setTeamPlayerScore(' + pid + ', this.value)">'
        : '';
      return '<div class="m-team-member">' +
        '<span>' + (p.avatar || '🎲') + ' ' + esc(p.name) + '</span>' +
        '<div style="display:flex;align-items:center;gap:6px;">' + scInp +
          '<button type="button" class="small" style="padding:3px 7px;" onclick="removeFromMatchTeam(' + tIdx + ',' + pid + ')">✕</button>' +
        '</div></div>';
    }).join('') || '<p class="hint">Нажмите на игрока ниже, чтобы добавить</p>';

    html += '<div class="m-team-box' + (isWin ? ' win' : '') + '" style="border-left-color:' + th.color + ';">' +
      '<div class="m-team-head">' +
        '<b>' + th.icon + ' ' + th.name + (useScore ? ' (' + teamSum + ')' : '') + '</b>' +
        '<button type="button" class="t-btn' + (isWin ? ' win' : '') + '" onclick="setWinningTeam(' + tIdx + ')">' + (isWin ? '🏆 Победители' : 'Выбрать победителем') + '</button>' +
      '</div>' + membersHtml + '</div>';
  });

  var free = list.filter(function(p) { return !assigned.has(p.id); });
  if (free.length) {
    html += '<div style="margin-top:8px;"><span class="hint" style="display:block;margin-bottom:6px;">Добавить в команду:</span>';
    free.forEach(function(p) {
      html += '<div class="p-row" style="padding:7px 10px;"><span>' + (p.avatar || '🎲') + ' ' + esc(p.name) + '</span><div>';
      matchTeams.forEach(function(_, idx) {
        var th = MATCH_TEAM_THEMES[idx] || { icon: (idx + 1) };
        html += '<button type="button" class="small" style="margin-left:4px;" onclick="addToMatchTeam(' + idx + ',' + p.id + ')">' + th.icon + '</button>';
      });
      html += '</div></div>';
    });
    html += '</div>';
  }
  box.innerHTML = html;
}

function setTeamPlayerScore(pid, val) {
  setPlayerScore(pid, val);
  renderMatchPlayersList();
}

function addMatchTeamSlot() { if (matchTeams.length < 4) { matchTeams.push([]); renderMatchPlayersList(); } }
function removeMatchTeamSlot() {
  if (matchTeams.length > 2) {
    matchTeams.pop();
    if (matchWinningTeam >= matchTeams.length) matchWinningTeam = 0;
    renderMatchPlayersList();
  }
}
function addToMatchTeam(tIdx, pid) {
  if (matchTeams[tIdx].indexOf(pid) === -1) matchTeams[tIdx].push(pid);
  renderMatchPlayersList();
}
function removeFromMatchTeam(tIdx, pid) {
  matchTeams[tIdx] = matchTeams[tIdx].filter(function(id) { return id !== pid; });
  renderMatchPlayersList();
}
function setWinningTeam(tIdx) { matchWinningTeam = tIdx; renderMatchPlayersList(); }

async function saveMatch() {
  var g = getSelectedGame();
  if (!g) return showErr('Выберите игру!');
  var dtVal = document.getElementById('match-date').value;
  var playedAt = dtVal ? new Date(dtVal).toISOString() : new Date().toISOString();
  var note = (document.getElementById('match-note').value || '').trim();
  var useScore = g.scoring_type && g.scoring_type !== 'none';
  var lowWins = g.scoring_type === 'low_wins';

  var rows = [];
  if (matchMode === 'teams') {
    var activeTeams = matchTeams.filter(function(tm) { return tm.length > 0; });
    if (activeTeams.length < 2) return showErr('Заполните минимум 2 команды!');
    matchTeams.forEach(function(tm, tIdx) {
      tm.forEach(function(pid) {
        var st = matchParticipantState[pid] || {};
        var raw = parseFloat(String(st.score || '').replace(',', '.'));
        rows.push({
          player_id: pid,
          team_index: tIdx + 1,
          is_winner: tIdx === matchWinningTeam,
          is_spectator: false,
          score: (!useScore || isNaN(raw)) ? null : raw
        });
      });
    });
  } else {
    activePlayers().forEach(function(p) {
      var st = matchParticipantState[p.id];
      if (!st || st.role === 'none') return;
      var raw = parseFloat(String(st.score || '').replace(',', '.'));
      rows.push({
        player_id: p.id,
        team_index: null,
        is_winner: matchMode === 'coop' ? (st.role !== 'spec' && coopWon) : (st.role === 'win'),
        is_spectator: st.role === 'spec',
        score: (st.role === 'spec' || !useScore || isNaN(raw)) ? null : raw
      });
    });
  }

  var contenders = rows.filter(function(r) { return !r.is_spectator; });
  if (!contenders.length) return showErr('Выберите участников партии!');

  if (matchMode === 'ffa' && useScore && !contenders.some(function(r) { return r.is_winner; })) {
    var scored = contenders.filter(function(r) { return r.score !== null; });
    if (scored.length) {
      var best = scored.reduce(function(acc, r) {
        return lowWins ? Math.min(acc, r.score) : Math.max(acc, r.score);
      }, scored[0].score);
      scored.forEach(function(r) { if (r.score === best) r.is_winner = true; });
    }
  }

  var mIns = await db.from('matches').insert([{
    club_id: clubId,
    game_id: g.id,
    played_at: playedAt,
    mode: matchMode,
    tags: matchTags,
    note: note || null
  }]).select().single();
  if (mIns.error) return showErr(mIns.error.message);

  var mpPayload = rows.map(function(r) {
    return Object.assign({ match_id: mIns.data.id }, r);
  });
  var mpIns = await db.from('match_players').insert(mpPayload);
  if (mpIns.error) return showErr(mpIns.error.message);

  matchParticipantState = {};
  matchTeams = [[], []];
  document.getElementById('match-note').value = '';
  initMatchForm();
  await loadAllData();
  renderAll();
  var sdk = window.Telegram && window.Telegram.WebApp;
  if (sdk && sdk.HapticFeedback) sdk.HapticFeedback.notificationOccurred('success');
  alert('✅ Партия сохранена!');
}

function getSeasonKey(isoStr) {
  if (!isoStr) return 'unknown';
  var d = new Date(isoStr);
  if (isNaN(d.getTime())) return 'unknown';
  var y = d.getFullYear();
  var m = d.getMonth();
  var q = Math.floor(m / 3) + 1;
  return y + '-Q' + q;
}

function getSeasonLabel(key) {
  if (key === 'all') return 'За всё время';
  var parts = key.split('-Q');
  if (parts.length !== 2) return key;
  var names = { '1': 'Зима-Весна (Q1)', '2': 'Весна-Лето (Q2)', '3': 'Лето-Осень (Q3)', '4': 'Осень-Зима (Q4)' };
  return (names[parts[1]] || ('Q' + parts[1])) + ' ' + parts[0];
}

function getAvailableSeasons() {
  var set = new Set();
  matches.forEach(function(m) {
    var k = getSeasonKey(m.played_at);
    if (k !== 'unknown') set.add(k);
  });
  return Array.from(set).sort().reverse();
}

function toggleStatsFilter() {
  var dr = document.getElementById('stats-filter-drawer');
  var btn = document.getElementById('stats-filter-btn');
  if (!dr) return;
  dr.classList.toggle('open');
  if (btn) btn.classList.toggle('active', dr.classList.contains('open'));
}

function renderStatsTab() {
  var sBox = document.getElementById('stats-season-chips');
  var gBox = document.getElementById('stats-game-chips');
  if (sBox) {
    var seasons = ['all'].concat(getAvailableSeasons());
    sBox.innerHTML = seasons.map(function(s) {
      return '<span class="chip' + (statsSeasonFilter === s ? ' sel' : '') + '" onclick="statsSeasonFilter=\'' + s + '\';renderStatsTab()">' + esc(getSeasonLabel(s)) + '</span>';
    }).join('');
  }
  if (gBox) {
    var gList = [{ id: 'all', name: 'Все игры' }].concat(games);
    gBox.innerHTML = gList.map(function(g) {
      var val = String(g.id);
      return '<span class="chip' + (String(statsGameFilter) === val ? ' sel' : '') + '" onclick="statsGameFilter=\'' + val + '\';renderStatsTab()">' + esc(g.name) + '</span>';
    }).join('');
  }

  var filtMatches = matches.filter(function(m) {
    if (statsSeasonFilter !== 'all' && getSeasonKey(m.played_at) !== statsSeasonFilter) return false;
    if (statsGameFilter !== 'all' && String(m.game_id) !== String(statsGameFilter)) return false;
    return true;
  });
  var mIds = new Set(filtMatches.map(function(m) { return m.id; }));

  var map = {};
  players.forEach(function(p) {
    map[p.id] = { player: p, played: 0, wins: 0, spec: 0, totalScore: 0 };
  });

  matchPlayers.forEach(function(mp) {
    if (!mIds.has(mp.match_id)) return;
    var rec = map[mp.player_id];
    if (!rec) return;
    if (mp.is_spectator) { rec.spec++; return; }
    rec.played++;
    if (mp.is_winner) rec.wins++;
    if (mp.score != null && !isNaN(Number(mp.score))) rec.totalScore += Number(mp.score);
  });

  var rows = Object.values(map).filter(function(r) {
    return r.played > 0 || !r.player.is_archived;
  });

  rows.sort(function(a, b) {
    if (b.wins !== a.wins) return b.wins - a.wins;
    var wrA = a.played ? a.wins / a.played : 0;
    var wrB = b.played ? b.wins / b.played : 0;
    if (Math.abs(wrB - wrA) > 0.0001) return wrB - wrA;
    return b.played - a.played;
  });

  var sumBox = document.getElementById('stats-summary');
  if (sumBox) {
    sumBox.innerHTML = '<div style="display:flex;justify-content:space-between;font-size:13px;">' +
      '<span>Партий: <b>' + filtMatches.length + '</b></span>' +
      '<span>Активных игроков: <b>' + rows.filter(function(r) { return r.played > 0; }).length + '</b></span>' +
    '</div>';
  }

  var listBox = document.getElementById('stats-list');
  if (!listBox) return;
  if (!rows.length) {
    listBox.innerHTML = '<p class="hint">Нет данных за выбранный период.</p>';
    return;
  }

  listBox.innerHTML = rows.map(function(r, idx) {
    var wr = r.played ? Math.round((r.wins / r.played) * 100) : 0;
    var medal = idx === 0 && r.wins > 0 ? '🥇' : (idx === 1 && r.wins > 0 ? '🥈' : (idx === 2 && r.wins > 0 ? '🥉' : '#' + (idx + 1)));
    return '<div class="row" style="cursor:pointer;" onclick="openPlayerDetail(' + r.player.id + ')">' +
      '<div style="display:flex;align-items:center;gap:10px;">' +
        '<span class="place-tag">' + medal + '</span>' +
        '<div><b>' + (r.player.avatar || '🎲') + ' ' + esc(r.player.name) + '</b>' +
        '<div class="hint">Партий: ' + r.played + ' · Винрейт: ' + wr + '%</div></div>' +
      '</div>' +
      '<span class="badge">🏆 ' + r.wins + '</span>' +
    '</div>';
  }).join('');
}

function toggleHistFilter() {
  var dr = document.getElementById('hist-filter-drawer');
  var btn = document.getElementById('hist-filter-btn');
  if (!dr) return;
  dr.classList.toggle('open');
  if (btn) btn.classList.toggle('active', dr.classList.contains('open'));
}

function renderHistoryTab() {
  var sBox = document.getElementById('hist-season-chips');
  var gBox = document.getElementById('hist-game-chips');
  var pBox = document.getElementById('hist-player-chips');

  if (sBox) {
    var seasons = ['all'].concat(getAvailableSeasons());
    sBox.innerHTML = seasons.map(function(s) {
      return '<span class="chip' + (histSeasonFilter === s ? ' sel' : '') + '" onclick="histSeasonFilter=\'' + s + '\';renderHistoryTab()">' + esc(getSeasonLabel(s)) + '</span>';
    }).join('');
  }
  if (gBox) {
    var gList = [{ id: 'all', name: 'Все игры' }].concat(games);
    gBox.innerHTML = gList.map(function(g) {
      var val = String(g.id);
      return '<span class="chip' + (String(histGameFilter) === val ? ' sel' : '') + '" onclick="histGameFilter=\'' + val + '\';renderHistoryTab()">' + esc(g.name) + '</span>';
    }).join('');
  }
  if (pBox) {
    var pList = [{ id: 'all', name: 'Все игроки', avatar: '' }].concat(players);
    pBox.innerHTML = pList.map(function(p) {
      var val = String(p.id);
      var lbl = (p.avatar ? p.avatar + ' ' : '') + p.name;
      return '<span class="chip' + (String(histPlayerFilter) === val ? ' sel' : '') + '" onclick="histPlayerFilter=\'' + val + '\';renderHistoryTab()">' + esc(lbl) + '</span>';
    }).join('');
  }

  var q = (histSearchQuery || '').toLowerCase().trim();
  var filtered = matches.filter(function(m) {
    if (histSeasonFilter !== 'all' && getSeasonKey(m.played_at) !== histSeasonFilter) return false;
    if (histGameFilter !== 'all' && String(m.game_id) !== String(histGameFilter)) return false;
    var mps = matchPlayers.filter(function(mp) { return mp.match_id === m.id; });
    if (histPlayerFilter !== 'all' && !mps.some(function(mp) { return String(mp.player_id) === String(histPlayerFilter); })) return false;
    if (q) {
      var g = games.find(function(x) { return x.id === m.game_id; });
      var gName = g ? g.name.toLowerCase() : '';
      var noteTxt = (m.note || '').toLowerCase();
      var tagsTxt = (m.tags || []).join(' ').toLowerCase();
      if (gName.indexOf(q) === -1 && noteTxt.indexOf(q) === -1 && tagsTxt.indexOf(q) === -1) return false;
    }
    return true;
  });

  var box = document.getElementById('history-list');
  if (!box) return;
  if (!filtered.length) {
    box.innerHTML = '<p class="hint">Партий не найдено.</p>';
    return;
  }

  box.innerHTML = filtered.map(function(m) {
    var g = games.find(function(x) { return x.id === m.game_id; });
    var gName = g ? g.name : 'Неизвестная игра';
    var dStr = m.played_at ? new Date(m.played_at).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
    var mps = matchPlayers.filter(function(mp) { return mp.match_id === m.id; });
    var modeTag = m.mode === 'teams' ? ' · 👥 Команды' : (m.mode === 'coop' ? ' · 🤝 Кооп' : '');

    var pHtml = mps.map(function(mp) {
      var p = players.find(function(x) { return x.id === mp.player_id; });
      var pName = p ? p.name : '?';
      var av = p ? (p.avatar || '🎲') : '🎲';
      var mark = mp.is_spectator ? '👁 ' : (mp.is_winner ? '🏆 ' : '');
      var sc = (mp.score != null) ? ' (' + mp.score + ')' : '';
      var style = mp.is_winner ? 'border:1px solid #eab308;color:#eab308;' : '';
      return '<span class="badge" style="margin:2px 4px 2px 0;display:inline-block;' + style + '">' + mark + av + ' ' + esc(pName) + sc + '</span>';
    }).join('');

    var tagsHtml = (m.tags && m.tags.length)
      ? '<div style="margin-top:6px;">' + m.tags.map(function(t) { return '<span class="hint" style="margin-right:6px;">#' + esc(t) + '</span>'; }).join('') + '</div>'
      : '';
    var noteHtml = m.note ? '<div class="hint" style="margin-top:4px;font-style:italic;">💬 ' + esc(m.note) + '</div>' : '';

    return '<div class="card">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px;">' +
        '<div><b>' + esc(gName) + '</b><div class="hint">' + dStr + modeTag + '</div></div>' +
        '<div style="display:flex;gap:6px;">' +
          '<button type="button" class="small" onclick="openEditMatchModal(' + m.id + ')">✏️</button>' +
          '<button type="button" class="small" onclick="deleteMatch(' + m.id + ')">🗑</button>' +
        '</div>' +
      '</div>' +
      '<div>' + pHtml + '</div>' + tagsHtml + noteHtml +
    '</div>';
  }).join('');
}

async function deleteMatch(mid) {
  if (!confirm('Удалить эту партию из истории?')) return;
  var delMp = await db.from('match_players').delete().eq('match_id', mid);
  if (delMp.error) return showErr(delMp.error.message);
  var delM = await db.from('matches').delete().eq('id', mid);
  if (delM.error) return showErr(delM.error.message);
  await loadAllData();
  renderAll();
}

var editParticipantState = {}, editWinningTeam = 0;

function openEditMatchModal(mid) {
  var m = matches.find(function(x) { return x.id === mid; });
  if (!m) return;
  editingMatchId = mid;
  editMode = m.mode || 'ffa';
  editCustomTags = Array.isArray(m.tags) ? m.tags.slice() : [];
  editParticipantState = {};
  editTeams = [[], []];
  editWinningTeam = 0;

  var gSel = document.getElementById('edit-match-game');
  gSel.innerHTML = games.map(function(g) {
    return '<option value="' + g.id + '"' + (g.id === m.game_id ? ' selected' : '') + '>' + esc(g.name) + '</option>';
  }).join('');

  if (m.played_at) {
    var d = new Date(m.played_at);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    document.getElementById('edit-match-date').value = d.toISOString().slice(0, 16);
  }
  document.getElementById('edit-match-note').value = m.note || '';

  var mps = matchPlayers.filter(function(mp) { return mp.match_id === mid; });
  if (editMode === 'teams') {
    var maxT = 2;
    mps.forEach(function(mp) { if (mp.team_index && mp.team_index > maxT) maxT = mp.team_index; });
    editTeams = [];
    for (var i = 0; i < maxT; i++) editTeams.push([]);
    mps.forEach(function(mp) {
      var tIdx = (mp.team_index || 1) - 1;
      if (!editTeams[tIdx]) editTeams[tIdx] = [];
      editTeams[tIdx].push(mp.player_id);
      if (mp.is_winner) editWinningTeam = tIdx;
      editParticipantState[mp.player_id] = { role: 'play', score: mp.score != null ? String(mp.score) : '' };
    });
  } else {
    editCoopWon = mps.some(function(mp) { return mp.is_winner; });
    mps.forEach(function(mp) {
      var r = mp.is_spectator ? 'spec' : (mp.is_winner ? 'win' : 'play');
      editParticipantState[mp.player_id] = { role: r, score: mp.score != null ? String(mp.score) : '' };
    });
  }

  setEditMode(editMode);
  renderEditTags();
  document.getElementById('edit-match-modal').classList.add('open');
}

function closeEditMatchModal() {
  editingMatchId = null;
  document.getElementById('edit-match-modal').classList.remove('open');
}

function setEditMode(mode) {
  editMode = mode;
  ['ffa', 'teams', 'coop'].forEach(function(m) {
    var btn = document.getElementById('edit-mode-btn-' + m);
    if (btn) btn.classList.toggle('active', m === mode);
  });
  var coopBox = document.getElementById('edit-coop-box');
  if (coopBox) coopBox.style.display = (mode === 'coop') ? 'block' : 'none';
  var cBtn = document.getElementById('edit-coop-btn');
  if (cBtn) {
    cBtn.className = 'coop-toggle-btn ' + (editCoopWon ? 'win' : 'lose');
    cBtn.textContent = editCoopWon ? '✅ Команда победила игру' : '❌ Команда проиграла игре';
  }
  renderEditPlayersList();
}

function toggleEditCoop() {
  editCoopWon = !editCoopWon;
  setEditMode('coop');
}

function renderEditTags() {
  var box = document.getElementById('edit-tags-box');
  if (!box) return;
  var all = ['⚡ Блиц', '🔥 Эпик', '🆕 Первая партия', '🍻 Под напитки'].concat(editCustomTags);
  var uniq = [];
  all.forEach(function(t) { if (uniq.indexOf(t) === -1) uniq.push(t); });
  box.innerHTML = uniq.map(function(t) {
    var sel = editCustomTags.indexOf(t) !== -1;
    return '<span class="chip' + (sel ? ' sel' : '') + '" onclick="toggleEditTag(\'' + esc(t) + '\')">' + esc(t) + '</span>';
  }).join('');
}

function toggleEditTag(t) {
  var i = editCustomTags.indexOf(t);
  if (i === -1) editCustomTags.push(t);
  else editCustomTags.splice(i, 1);
  renderEditTags();
}

function renderEditPlayersList() {
  var box = document.getElementById('edit-players-list');
  if (!box) return;
  var gid = parseInt(document.getElementById('edit-match-game').value, 10);
  var g = games.find(function(x) { return x.id === gid; });
  var useScore = g && g.scoring_type && g.scoring_type !== 'none';

  box.innerHTML = players.map(function(p) {
    var st = editParticipantState[p.id] || { role: 'none', score: '' };
    var isPlay = st.role === 'play' || st.role === 'win';
    var isWin = st.role === 'win';
    var isSpec = st.role === 'spec';
    var cls = 'p-row pick' + (isPlay ? ' play' : '');
    var scHtml = (isPlay && useScore)
      ? '<input type="text" inputmode="decimal" class="score-inp" placeholder="Очки" value="' + esc(st.score) + '" onclick="event.stopPropagation()" onchange="editParticipantState[' + p.id + '].score=this.value">'
      : '';
    var winBtn = (isPlay && editMode === 'ffa')
      ? '<button type="button" class="t-btn' + (isWin ? ' win' : '') + '" onclick="event.stopPropagation(); toggleEditWin(' + p.id + ')">🏆</button>'
      : '';
    var specBtn = '<button type="button" class="t-btn' + (isSpec ? ' spec' : '') + '" onclick="event.stopPropagation(); toggleEditSpec(' + p.id + ')">👁</button>';

    return '<div class="' + cls + '" onclick="toggleEditPlay(' + p.id + ')">' +
      '<span class="p-name">' + (p.avatar || '🎲') + ' ' + esc(p.name) + '</span>' +
      '<div style="display:flex;align-items:center;gap:6px;">' + scHtml + winBtn + specBtn + '</div>' +
    '</div>';
  }).join('');
}

function toggleEditPlay(pid) {
  var st = editParticipantState[pid] || { role: 'none', score: '' };
  st.role = (st.role === 'play' || st.role === 'win') ? 'none' : 'play';
  editParticipantState[pid] = st;
  renderEditPlayersList();
}
function toggleEditWin(pid) {
  var st = editParticipantState[pid] || { role: 'play', score: '' };
  st.role = (st.role === 'win') ? 'play' : 'win';
  editParticipantState[pid] = st;
  renderEditPlayersList();
}
function toggleEditSpec(pid) {
  var st = editParticipantState[pid] || { role: 'none', score: '' };
  st.role = (st.role === 'spec') ? 'none' : 'spec';
  editParticipantState[pid] = st;
  renderEditPlayersList();
}

async function saveEditedMatch() {
  if (!editingMatchId) return;
  var gid = parseInt(document.getElementById('edit-match-game').value, 10);
  var g = games.find(function(x) { return x.id === gid; });
  var dtVal = document.getElementById('edit-match-date').value;
  var playedAt = dtVal ? new Date(dtVal).toISOString() : new Date().toISOString();
  var note = (document.getElementById('edit-match-note').value || '').trim();
  var useScore = g && g.scoring_type && g.scoring_type !== 'none';

  var rows = [];
  players.forEach(function(p) {
    var st = editParticipantState[p.id];
    if (!st || st.role === 'none') return;
    var raw = parseFloat(String(st.score || '').replace(',', '.'));
    rows.push({
      match_id: editingMatchId,
      player_id: p.id,
      team_index: null,
      is_winner: editMode === 'coop' ? (st.role !== 'spec' && editCoopWon) : (st.role === 'win'),
      is_spectator: st.role === 'spec',
      score: (st.role === 'spec' || !useScore || isNaN(raw)) ? null : raw
    });
  });
  if (!rows.some(function(r) { return !r.is_spectator; })) return alert('Выберите хотя бы одного участника!');

  var uRes = await db.from('matches').update({
    game_id: gid, played_at: playedAt, mode: editMode, tags: editCustomTags, note: note || null
  }).eq('id', editingMatchId);
  if (uRes.error) return showErr(uRes.error.message);

  await db.from('match_players').delete().eq('match_id', editingMatchId);
  var iRes = await db.from('match_players').insert(rows);
  if (iRes.error) return showErr(iRes.error.message);

  closeEditMatchModal();
  await loadAllData();
  renderAll();
}


function renderPlayersTab() {
  var box = document.getElementById('players-list');
  if (!box) return;
  if (!players.length) {
    box.innerHTML = '<p class="hint">Добавьте первого игрока выше.</p>';
    return;
  }
  box.innerHTML = players.map(function(p) {
    var mps = matchPlayers.filter(function(mp) { return mp.player_id === p.id && !mp.is_spectator; });
    var wins = mps.filter(function(mp) { return mp.is_winner; }).length;
    var arch = p.is_archived ? ' <span class="hint">(в архиве)</span>' : '';
    return '<div class="row" style="cursor:pointer;' + (p.is_archived ? 'opacity:0.55;' : '') + '" onclick="openPlayerDetail(' + p.id + ')">' +
      '<span><b>' + (p.avatar || '🎲') + ' ' + esc(p.name) + '</b>' + arch + '</span>' +
      '<span class="badge">🏆 ' + wins + ' / ' + mps.length + '</span>' +
    '</div>';
  }).join('');
}

async function addPlayer() {
  var inp = document.getElementById('new-player-name');
  var name = (inp.value || '').trim();
  if (!name) return;
  var res = await db.from('players').insert([{
    club_id: clubId, name: name, avatar: selAvatar, is_archived: false
  }]);
  if (res.error) return showErr(res.error.message);
  inp.value = '';
  await loadAllData();
  renderAll();
}

function openPlayerDetail(pid) {
  var p = players.find(function(x) { return x.id === pid; });
  if (!p) return;
  curDetailPid = pid;
  playerModalTab = 'stats';
  document.getElementById('pd-title').textContent = (p.avatar || '🎲') + ' ' + p.name;
  renderPlayerDetailModal();
  document.getElementById('player-detail-modal').classList.add('open');
}

function closePlayerDetail() {
  curDetailPid = null;
  document.getElementById('player-detail-modal').classList.remove('open');
}

function setPlayerModalTab(t) {
  playerModalTab = t;
  renderPlayerDetailModal();
}

function renderPlayerDetailModal() {
  var p = players.find(function(x) { return x.id === curDetailPid; });
  if (!p) return;

  document.getElementById('pm-tab-stats').classList.toggle('active', playerModalTab === 'stats');
  document.getElementById('pm-tab-ach').classList.toggle('active', playerModalTab === 'ach');
  document.getElementById('pm-tab-edit').classList.toggle('active', playerModalTab === 'edit');

  var body = document.getElementById('pd-body');
  var mps = matchPlayers.filter(function(mp) { return mp.player_id === p.id; });
  var played = mps.filter(function(mp) { return !mp.is_spectator; });
  var wins = played.filter(function(mp) { return mp.is_winner; });
  var wr = played.length ? Math.round((wins.length / played.length) * 100) : 0;

  if (playerModalTab === 'stats') {
    var byGame = {};
    played.forEach(function(mp) {
      var m = matches.find(function(x) { return x.id === mp.match_id; });
      if (!m) return;
      if (!byGame[m.game_id]) byGame[m.game_id] = { played: 0, wins: 0 };
      byGame[m.game_id].played++;
      if (mp.is_winner) byGame[m.game_id].wins++;
    });

    var gRows = Object.keys(byGame).map(function(gid) {
      var g = games.find(function(x) { return String(x.id) === String(gid); });
      var st = byGame[gid];
      var gWr = Math.round((st.wins / st.played) * 100);
      return '<div class="p-row"><span>' + esc(g ? g.name : 'Игра') + '</span><span class="badge">🏆 ' + st.wins + '/' + st.played + ' (' + gWr + '%)</span></div>';
    }).join('') || '<p class="hint">Пока нет сыгранных партий.</p>';

    body.innerHTML =
      '<div class="card" style="display:flex;justify-content:space-around;text-align:center;">' +
        '<div><div style="font-size:20px;font-weight:800;">' + played.length + '</div><div class="hint">Партий</div></div>' +
        '<div><div style="font-size:20px;font-weight:800;color:#eab308;">' + wins.length + '</div><div class="hint">Побед</div></div>' +
        '<div><div style="font-size:20px;font-weight:800;color:var(--btn);">' + wr + '%</div><div class="hint">Винрейт</div></div>' +
      '</div>' +
      '<h4 style="margin:10px 0 6px;font-size:14px;">По играм</h4>' + gRows;
  } else if (playerModalTab === 'ach') {
    var uniqGames = new Set(played.map(function(mp) {
      var m = matches.find(function(x) { return x.id === mp.match_id; });
      return m ? m.game_id : null;
    }).filter(Boolean));

    var achs = [
      { icon: '🎲', title: 'Первый бросок', desc: 'Сыграть 1 партию', cur: played.length, max: 1 },
      { icon: '🏆', title: 'Первая кровь', desc: 'Одержать 1 победу', cur: wins.length, max: 1 },
      { icon: '🔥', title: 'Ветеран стола', desc: 'Сыграть 10 партий', cur: played.length, max: 10 },
      { icon: '👑', title: 'Чемпион клуба', desc: 'Одержать 10 побед', cur: wins.length, max: 10 },
      { icon: '🧭', title: 'Исследователь', desc: 'Сыграть в 5 разных игр', cur: uniqGames.size, max: 5 }
    ];

    body.innerHTML = achs.map(function(a) {
      var ok = a.cur >= a.max;
      return '<div class="ach' + (ok ? ' ok' : '') + '">' +
        '<div style="font-size:26px;">' + a.icon + '</div>' +
        '<div style="flex:1;">' +
          '<div style="font-weight:700;font-size:14px;">' + a.title + '</div>' +
          '<div class="hint">' + a.desc + '</div>' +
          '<div class="' + (ok ? 'ach-max' : 'ach-prog') + '">' + (ok ? '✅ Получено!' : ('Прогресс: ' + a.cur + ' / ' + a.max)) + '</div>' +
        '</div></div>';
    }).join('');
  } else {
    editSelAvatar = p.avatar || '🎲';
    var avHtml = AVATARS.map(function(av) {
      return '<span class="av-opt' + (av === editSelAvatar ? ' sel' : '') + '" onclick="pickEditAvatar(\'' + av + '\', this)">' + av + '</span>';
    }).join('');
    body.innerHTML =
      '<label class="hint" style="display:block;margin-bottom:4px;">Имя игрока</label>' +
      '<input type="text" id="edit-p-name" value="' + esc(p.name) + '">' +
      '<label class="hint" style="display:block;margin-bottom:6px;">Аватар</label>' +
      '<div style="margin-bottom:12px;">' + avHtml + '</div>' +
      '<button type="button" class="primary" onclick="savePlayerEdit()" style="margin-bottom:8px;">Сохранить изменения</button>' +
      '<button type="button" class="small" style="width:100%;padding:10px;" onclick="toggleArchivePlayer()">' + (p.is_archived ? '♻️ Вернуть из архива' : '📦 Убрать в архив') + '</button>';
  }
}

function pickEditAvatar(av, el) {
  editSelAvatar = av;
  document.querySelectorAll('#pd-body .av-opt').forEach(function(x) { x.classList.remove('sel'); });
  if (el) el.classList.add('sel');
}

async function savePlayerEdit() {
  var name = (document.getElementById('edit-p-name').value || '').trim();
  if (!name || !curDetailPid) return;
  var res = await db.from('players').update({ name: name, avatar: editSelAvatar }).eq('id', curDetailPid);
  if (res.error) return showErr(res.error.message);
  await loadAllData();
  renderAll();
  openPlayerDetail(curDetailPid);
}

async function toggleArchivePlayer() {
  var p = players.find(function(x) { return x.id === curDetailPid; });
  if (!p) return;
  var res = await db.from('players').update({ is_archived: !p.is_archived }).eq('id', p.id);
  if (res.error) return showErr(res.error.message);
  await loadAllData();
  renderAll();
  openPlayerDetail(p.id);
}

function renderAvatarPicker() {
  var box = document.getElementById('new-p-avatars');
  if (!box) return;
  box.innerHTML = AVATARS.map(function(av) {
    return '<span class="av-opt' + (av === selAvatar ? ' sel' : '') + '" onclick="selAvatar=\'' + av + '\';renderAvatarPicker()">' + av + '</span>';
  }).join('');
}

var _origRenderPlayersTab = renderPlayersTab;
renderPlayersTab = function() {
  renderAvatarPicker();
  _origRenderPlayersTab();
};

function renderGamesTab() {
  var box = document.getElementById('games-list');
  if (!box) return;
  if (!games.length) {
    box.innerHTML = '<p class="hint">Добавьте первую настольную игру выше.</p>';
    return;
  }
  var scMap = { none: 'Без очков', high_wins: 'Больше очков = победа', low_wins: 'Меньше очков = победа' };
  var mdMap = { ffa: 'Каждый за себя', teams: 'Команды', coop: 'Кооператив' };

  box.innerHTML = games.map(function(g) {
    var mCnt = matches.filter(function(m) { return m.game_id === g.id; }).length;
    var sub = (mdMap[g.default_mode] || 'Каждый за себя') + ' · ' + (scMap[g.scoring_type] || 'Без очков') + ' · Партий: ' + mCnt;
    return '<div class="row" style="' + (g.is_archived ? 'opacity:0.55;' : '') + '">' +
      '<div><b>' + esc(g.name) + '</b>' + (g.is_archived ? ' <span class="hint">(архив)</span>' : '') +
      '<div class="hint">' + sub + '</div></div>' +
      '<div style="display:flex;gap:6px;">' +
        '<button type="button" class="small" onclick="openGameWizard(' + g.id + ')">⚙️</button>' +
        '<button type="button" class="small" onclick="toggleArchiveGame(' + g.id + ')">' + (g.is_archived ? '♻️' : '📦') + '</button>' +
      '</div>' +
    '</div>';
  }).join('');
}

async function toggleArchiveGame(gid) {
  var g = games.find(function(x) { return x.id === gid; });
  if (!g) return;
  var res = await db.from('games').update({ is_archived: !g.is_archived }).eq('id', gid);
  if (res.error) return showErr(res.error.message);
  await loadAllData();
  renderAll();
}

function openGameWizard(gid) {
  if (gid) {
    var g = games.find(function(x) { return x.id === gid; });
    if (!g) return;
    wizTarget = gid;
    wizData = { name: g.name, default_mode: g.default_mode || 'ffa', scoring_type: g.scoring_type || 'none' };
  } else {
    var inp = document.getElementById('new-game-name');
    var preName = inp ? (inp.value || '').trim() : '';
    wizTarget = 'new';
    wizData = { name: preName, default_mode: 'ffa', scoring_type: 'none' };
  }
  wizStep = 0;
  renderGameWizard();
  document.getElementById('game-wiz-modal').classList.add('open');
}

function closeGameWizard() {
  document.getElementById('game-wiz-modal').classList.remove('open');
}

function renderGameWizard() {
  document.getElementById('wiz-title').textContent = wizTarget === 'new' ? 'Новая игра' : 'Настройки игры';
  var dots = [0, 1, 2].map(function(i) {
    return '<div class="wiz-dot' + (i <= wizStep ? ' done' : '') + '"></div>';
  }).join('');
  document.getElementById('wiz-dots').innerHTML = dots;

  var body = document.getElementById('wiz-body');
  var nextBtn = document.getElementById('wiz-next-btn');
  var backBtn = document.getElementById('wiz-back-btn');
  backBtn.style.visibility = wizStep > 0 ? 'visible' : 'hidden';

  if (wizStep === 0) {
    nextBtn.textContent = 'Далее →';
    body.innerHTML =
      '<label class="hint" style="display:block;margin-bottom:6px;">Название настольной игры</label>' +
      '<input type="text" id="wiz-name-inp" placeholder="Например: Каркассон" value="' + esc(wizData.name) + '">' +
      '<div class="wiz-tip">Укажите название коробки — его можно будет изменить в любой момент.</div>';
  } else if (wizStep === 1) {
    nextBtn.textContent = 'Далее →';
    var modes = [
      { id: 'ffa', icon: '⚔️', title: 'Каждый за себя', desc: 'Классическая игра с одним или несколькими победителями.' },
      { id: 'teams', icon: '👥', title: 'Командная игра', desc: 'Игроки делятся на 2–4 команды и побеждают вместе.' },
      { id: 'coop', icon: '🤝', title: 'Кооператив', desc: 'Все игроки против самой игры (общая победа или поражение).' }
    ];
    body.innerHTML = '<div class="hint" style="margin-bottom:8px;">Основной режим партии:</div>' +
      modes.map(function(m) {
        return '<div class="wiz-opt' + (wizData.default_mode === m.id ? ' sel' : '') + '" onclick="wizData.default_mode=\'' + m.id + '\';renderGameWizard()">' +
          '<div style="font-size:22px;">' + m.icon + '</div>' +
          '<div><div class="wiz-opt-title">' + m.title + '</div><div class="wiz-opt-desc">' + m.desc + '</div></div>' +
        '</div>';
      }).join('');
  } else {
    nextBtn.textContent = '✅ Сохранить';
    var scores = [
      { id: 'none', icon: '🏆', title: 'Без подсчёта очков', desc: 'Отмечаем только победителя (Мафия, Codenames, Бункер).' },
      { id: 'high_wins', icon: '📈', title: 'Больше очков = победа', desc: 'Побеждает набравший максимум (Каркассон, Билет на поезд).' },
      { id: 'low_wins', icon: '📉', title: 'Меньше очков = победа', desc: 'Побеждает набравший минимум (Уно, Корова 006).' }
    ];
    body.innerHTML = '<div class="hint" style="margin-bottom:8px;">Как определяется победитель:</div>' +
      scores.map(function(s) {
        return '<div class="wiz-opt' + (wizData.scoring_type === s.id ? ' sel' : '') + '" onclick="wizData.scoring_type=\'' + s.id + '\';renderGameWizard()">' +
          '<div style="font-size:22px;">' + s.icon + '</div>' +
          '<div><div class="wiz-opt-title">' + s.title + '</div><div class="wiz-opt-desc">' + s.desc + '</div></div>' +
        '</div>';
      }).join('');
  }
}

function wizBack() {
  if (wizStep > 0) { wizStep--; renderGameWizard(); }
}

async function wizNext() {
  if (wizStep === 0) {
    var val = (document.getElementById('wiz-name-inp').value || '').trim();
    if (!val) return alert('Введите название игры!');
    wizData.name = val;
    wizStep = 1;
    renderGameWizard();
    return;
  }
  if (wizStep === 1) {
    wizStep = 2;
    renderGameWizard();
    return;
  }

  if (wizTarget === 'new') {
    var ins = await db.from('games').insert([{
      club_id: clubId,
      name: wizData.name,
      default_mode: wizData.default_mode,
      scoring_type: wizData.scoring_type,
      is_archived: false
    }]);
    if (ins.error) return showErr(ins.error.message);
    var inp = document.getElementById('new-game-name');
    if (inp) inp.value = '';
  } else {
    var upd = await db.from('games').update({
      name: wizData.name,
      default_mode: wizData.default_mode,
      scoring_type: wizData.scoring_type
    }).eq('id', wizTarget);
    if (upd.error) return showErr(upd.error.message);
  }

  closeGameWizard();
  await loadAllData();
  renderAll();
}
