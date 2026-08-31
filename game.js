'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeToggleBtn = document.getElementById('theme-toggle');

/* ==== Records: referencias al DOM ==== */
const startScreen = document.getElementById('start-screen');
const startRecordsTable = document.getElementById('start-records-table');
const startBestCombo = document.getElementById('start-best-combo');
const startMaxLines = document.getElementById('start-max-lines');
const playBtn = document.getElementById('play-btn');
const resetRecordsBtn = document.getElementById('reset-records-btn');
const wrapperEl = document.getElementById('wrapper');
const overlayRecords = document.getElementById('overlay-records');
const overlaySaveRow = document.getElementById('overlay-save-row');
const overlayNameInput = document.getElementById('overlay-name-input');
const overlaySaveBtn = document.getElementById('overlay-save-btn');
const comboSection = document.getElementById('combo-section');
const comboValueEl = document.getElementById('combo-value');

const THEME_KEY = 'tetris-theme';
const RECORDS_KEY = 'tetris-records';

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
/* ==== Records: variables de combo ==== */
let combo, comboBest;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    /* ==== Records: combo ==== */
    combo++;
    if (combo > comboBest) comboBest = combo;
    updateComboHUD();
    updateHUD();
  } else {
    /* ==== Records: combo ==== */
    if (combo !== 0) {
      combo = 0;
      updateComboHUD();
    }
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

/* ==== Records: HUD de combo ==== */
function updateComboHUD() {
  if (combo >= 1) {
    comboValueEl.textContent = `x${combo}`;
    comboSection.classList.remove('hidden');
  } else {
    comboSection.classList.add('hidden');
  }
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--grid-color').trim();
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  themeToggleBtn.textContent = theme === 'light' ? '☀️ Claro' : '🌙 Oscuro';
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  applyTheme(saved === 'light' ? 'light' : 'dark');
}

function toggleTheme() {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const next = isLight ? 'dark' : 'light';
  applyTheme(next);
  localStorage.setItem(THEME_KEY, next);
}

/* ==== Records: persistencia en localStorage ==== */
function defaultRecords() {
  return { scores: [], bestCombo: 0, maxLines: 0 };
}

function loadRecords() {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return defaultRecords();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.scores)) return defaultRecords();
    return {
      scores: parsed.scores,
      bestCombo: Number(parsed.bestCombo) || 0,
      maxLines: Number(parsed.maxLines) || 0,
    };
  } catch (e) {
    return defaultRecords();
  }
}

function saveRecords(data) {
  localStorage.setItem(RECORDS_KEY, JSON.stringify(data));
}

function getTopScores(data) {
  return [...data.scores].sort((a, b) => b.score - a.score).slice(0, 5);
}

function isTopScore(data, scoreValue) {
  const top = getTopScores(data);
  return top.length < 5 || scoreValue > top[top.length - 1].score;
}

/* ==== Records: render de la tabla top-5 ==== */
function renderRecordsTable(container, data, highlightEntry) {
  const top = getTopScores(data);
  container.innerHTML = '';
  if (top.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'records-empty';
    empty.textContent = 'Aún no hay puntuaciones guardadas.';
    container.appendChild(empty);
    return;
  }
  const table = document.createElement('table');
  table.className = 'records-table';
  top.forEach((entry, i) => {
    const row = document.createElement('tr');
    if (entry === highlightEntry) row.classList.add('records-highlight');
    const posCell = document.createElement('td');
    posCell.textContent = `${i + 1}.`;
    const nameCell = document.createElement('td');
    nameCell.textContent = entry.name; // textContent evita inyección de HTML
    const scoreCell = document.createElement('td');
    scoreCell.textContent = entry.score.toLocaleString();
    row.append(posCell, nameCell, scoreCell);
    table.appendChild(row);
  });
  container.appendChild(table);
}

/* ==== Records: pantalla de inicio ==== */
function renderStartScreen() {
  const data = loadRecords();
  renderRecordsTable(startRecordsTable, data, null);
  startBestCombo.textContent = data.bestCombo;
  startMaxLines.textContent = data.maxLines;
}

function showStartScreen() {
  renderStartScreen();
  startScreen.classList.remove('hidden');
  wrapperEl.classList.add('hidden');
}

function startGame() {
  startScreen.classList.add('hidden');
  wrapperEl.classList.remove('hidden');
  init();
}

/* ==== Records: reseteo con confirmación de doble clic ==== */
let resetConfirmTimeout = null;

function resetConfirmState() {
  resetRecordsBtn.dataset.confirm = 'false';
  resetRecordsBtn.textContent = 'Resetear records';
  clearTimeout(resetConfirmTimeout);
}

function handleResetRecordsClick() {
  if (resetRecordsBtn.dataset.confirm === 'true') {
    saveRecords(defaultRecords());
    resetConfirmState();
    renderStartScreen();
  } else {
    resetRecordsBtn.dataset.confirm = 'true';
    resetRecordsBtn.textContent = '¿Seguro?';
    resetConfirmTimeout = setTimeout(resetConfirmState, 3000);
  }
}

/* ==== Records: guardado de puntuación al final de la partida ==== */
function showGameOverRecords() {
  const data = loadRecords();
  let changed = false;
  if (lines > data.maxLines) { data.maxLines = lines; changed = true; }
  if (comboBest > data.bestCombo) { data.bestCombo = comboBest; changed = true; }
  if (changed) saveRecords(data);

  renderRecordsTable(overlayRecords, data, null);
  if (isTopScore(data, score)) {
    overlaySaveRow.classList.remove('hidden');
    overlayNameInput.value = '';
    overlayNameInput.focus();
  } else {
    overlaySaveRow.classList.add('hidden');
  }
}

function handleSaveScore() {
  const data = loadRecords();
  const rawName = overlayNameInput.value.trim().slice(0, 12);
  const name = rawName || 'Jugador';
  const entry = { name, score, lines, level, date: new Date().toISOString() };
  data.scores.push(entry);
  data.scores.sort((a, b) => b.score - a.score);
  data.scores = data.scores.slice(0, 5);
  if (lines > data.maxLines) data.maxLines = lines;
  if (comboBest > data.bestCombo) data.bestCombo = comboBest;
  saveRecords(data);
  overlaySaveRow.classList.add('hidden');
  renderRecordsTable(overlayRecords, data, entry);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  /* ==== Records: mostrar tabla y permitir guardar si corresponde ==== */
  showGameOverRecords();
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    /* ==== Records: ocultar restos de la tabla de game over ==== */
    overlayRecords.innerHTML = '';
    overlaySaveRow.classList.add('hidden');
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
      if (gameOver) {
        draw();
        return;
      }
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  /* ==== Records: reinicio de combo ==== */
  combo = 0;
  comboBest = 0;
  updateComboHUD();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  /* ==== Records: limpiar restos de la partida anterior ==== */
  overlayRecords.innerHTML = '';
  overlaySaveRow.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);
themeToggleBtn.addEventListener('click', toggleTheme);

/* ==== Records: eventos de pantalla de inicio y game over ==== */
playBtn.addEventListener('click', startGame);
resetRecordsBtn.addEventListener('click', handleResetRecordsClick);
overlaySaveBtn.addEventListener('click', handleSaveScore);
overlayNameInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') handleSaveScore();
});
document.addEventListener('click', e => {
  if (resetRecordsBtn.dataset.confirm === 'true' && e.target !== resetRecordsBtn) {
    resetConfirmState();
  }
});

initTheme();
showStartScreen();
