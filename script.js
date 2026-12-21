(() => {
  const WIN_PATTERNS = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];

  // Centers of each cell on the 300x300 SVG overlay
  const CELL_CENTERS = [
    [50, 50],
    [150, 50],
    [250, 50],
    [50, 150],
    [150, 150],
    [250, 150],
    [50, 250],
    [150, 250],
    [250, 250],
  ];

  const STORAGE_KEY = "tic_tac_toe_state_v1";

  // DOM elements
  const boardEl = document.getElementById("board");
  const cells = Array.from(boardEl.querySelectorAll(".cell"));
  const winLineEl = document.getElementById("win-line");
  const statusTextEl = document.getElementById("status-text");
  const scoreXEl = document.getElementById("score-x");
  const scoreOEl = document.getElementById("score-o");
  const scoreDrawEl = document.getElementById("score-draw");
  const labelXEl = document.getElementById("label-x");
  const labelOEl = document.getElementById("label-o");
  const cardXEl = document.getElementById("card-x");
  const cardOEl = document.getElementById("card-o");
  const aiOptionsEl = document.getElementById("ai-options");
  const restartBtn = document.getElementById("restart-btn");
  const resetScoresBtn = document.getElementById("reset-scores-btn");
  const soundToggleBtn = document.getElementById("sound-toggle");
  const themeToggleBtn = document.getElementById("theme-toggle");
  const confettiCanvas = document.getElementById("confetti-canvas");

  // State
  let board = Array(9).fill(null);
  let currentPlayer = "X";
  let gameOver = false;
  let aiThinking = false;
  let aiTimer = null;

  const settings = {
    mode: "ai", // "ai" | "pvp"
    difficulty: "medium", // "easy" | "medium" | "hard"
    humanSymbol: "X", // "X" | "O"
    sound: true,
    theme: "dark",
  };

  let scores = { X: 0, O: 0, draw: 0 };

  // Audio
  let audioCtx = null;
  function playTone(freq, duration = 0.08, type = "sine", gainPeak = 0.08, delay = 0) {
    if (!settings.sound) return;
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      const now = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio errors on restricted environments
    }
  }

  function playPlaceSound(player) {
    playTone(player === "X" ? 520 : 410, 0.09, "triangle", 0.08);
  }

  function playWinSound() {
    playTone(523.25, 0.14, "triangle", 0.1, 0);
    playTone(659.25, 0.14, "triangle", 0.1, 0.09);
    playTone(783.99, 0.28, "triangle", 0.12, 0.18);
  }

  function playDrawSound() {
    playTone(320, 0.14, "sine", 0.08, 0);
    playTone(260, 0.22, "sine", 0.08, 0.11);
  }

  // Persistence
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.scores) {
        scores = {
          X: Number(saved.scores.X) || 0,
          O: Number(saved.scores.O) || 0,
          draw: Number(saved.scores.draw) || 0,
        };
      }
      if (saved.settings) {
        Object.assign(settings, saved.settings);
      }
    } catch {
      // Ignore malformed storage
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ scores, settings }));
    } catch {
      // Ignore storage quota errors
    }
  }

  // Helpers
  function getAiSymbol() {
    return settings.humanSymbol === "X" ? "O" : "X";
  }

  function getCellCoordsLabel(index) {
    const row = Math.floor(index / 3) + 1;
    const col = (index % 3) + 1;
    return `Row ${row}, Column ${col}`;
  }

  function createMarkSvg(symbol) {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add("mark-svg", symbol === "X" ? "mark-x" : "mark-o");

    if (symbol === "X") {
      const l1 = document.createElementNS(svgNS, "line");
      l1.setAttribute("x1", "20");
      l1.setAttribute("y1", "20");
      l1.setAttribute("x2", "80");
      l1.setAttribute("y2", "80");
      const l2 = document.createElementNS(svgNS, "line");
      l2.setAttribute("x1", "80");
      l2.setAttribute("y1", "20");
      l2.setAttribute("x2", "20");
      l2.setAttribute("y2", "80");
      svg.append(l1, l2);
    } else {
      const circle = document.createElementNS(svgNS, "circle");
      circle.setAttribute("cx", "50");
      circle.setAttribute("cy", "50");
      circle.setAttribute("r", "33");
      svg.append(circle);
    }
    return svg;
  }

  function checkWinner(state) {
    for (const pattern of WIN_PATTERNS) {
      const [a, b, c] = pattern;
      if (state[a] && state[a] === state[b] && state[a] === state[c]) {
        return { winner: state[a], pattern };
      }
    }
    if (state.every(Boolean)) {
      return { winner: "draw", pattern: null };
    }
    return null;
  }

  // Minimax AI
  function getAvailableMoves(state) {
    const moves = [];
    for (let i = 0; i < 9; i++) {
      if (!state[i]) moves.push(i);
    }
    return moves;
  }

  function minimax(state, depth, isMaximizing, aiSymbol, humanSymbol) {
    const result = checkWinner(state);
    if (result) {
      if (result.winner === aiSymbol) return 10 - depth;
      if (result.winner === humanSymbol) return depth - 10;
      return 0;
    }

    const moves = getAvailableMoves(state);
    if (isMaximizing) {
      let best = -Infinity;
      for (const move of moves) {
        state[move] = aiSymbol;
        const score = minimax(state, depth + 1, false, aiSymbol, humanSymbol);
        state[move] = null;
        if (score > best) best = score;
      }
      return best;
    } else {
      let best = Infinity;
      for (const move of moves) {
        state[move] = humanSymbol;
        const score = minimax(state, depth + 1, true, aiSymbol, humanSymbol);
        state[move] = null;
        if (score < best) best = score;
      }
      return best;
    }
  }

  function findBestMove(state, aiSymbol, humanSymbol) {
    const moves = getAvailableMoves(state);
    if (moves.length === 9) return 4; // Center opening

    let bestScore = -Infinity;
    let bestMoves = [];

    for (const move of moves) {
      state[move] = aiSymbol;
      const score = minimax(state, 0, false, aiSymbol, humanSymbol);
      state[move] = null;

      if (score > bestScore) {
        bestScore = score;
        bestMoves = [move];
      } else if (score === bestScore) {
        bestMoves.push(move);
      }
    }

    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }

  function chooseAiMove() {
    const aiSymbol = getAiSymbol();
    const humanSymbol = settings.humanSymbol;
    const moves = getAvailableMoves(board);

    if (settings.difficulty === "easy") {
      return moves[Math.floor(Math.random() * moves.length)];
    }

    if (settings.difficulty === "medium") {
      // Win immediately if possible
      for (const m of moves) {
        board[m] = aiSymbol;
        const res = checkWinner(board);
        board[m] = null;
        if (res && res.winner === aiSymbol) return m;
      }
      // Block immediate loss
      for (const m of moves) {
        board[m] = humanSymbol;
        const res = checkWinner(board);
        board[m] = null;
        if (res && res.winner === humanSymbol) return m;
      }
      // Mix optimal play with occasional randomness
      if (Math.random() < 0.65) {
        return findBestMove(board.slice(), aiSymbol, humanSymbol);
      }
      return moves[Math.floor(Math.random() * moves.length)];
    }

    // Hard / Unbeatable
    return findBestMove(board.slice(), aiSymbol, humanSymbol);
  }

  // Confetti effect
  const confettiCtx = confettiCanvas.getContext("2d");
  let confettiPieces = [];
  let confettiRaf = null;

  function launchConfetti(color) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const dpr = window.devicePixelRatio || 1;
    confettiCanvas.width = window.innerWidth * dpr;
    confettiCanvas.height = window.innerHeight * dpr;
    confettiCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const palette = [color, "#fbbf24", "#f8fafc", "#a78bfa"];
    confettiPieces = Array.from({ length: 70 }, () => ({
      x: window.innerWidth * (0.3 + Math.random() * 0.4),
      y: window.innerHeight * 0.38,
      vx: (Math.random() - 0.5) * 11,
      vy: -Math.random() * 10 - 4,
      size: Math.random() * 7 + 4,
      color: palette[Math.floor(Math.random() * palette.length)],
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.25,
      alpha: 1,
    }));

    if (confettiRaf) cancelAnimationFrame(confettiRaf);
    const animate = () => {
      confettiCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = false;
      for (const p of confettiPieces) {
        p.vy += 0.28;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        p.alpha -= 0.012;
        if (p.alpha > 0 && p.y < window.innerHeight + 30) {
          alive = true;
          confettiCtx.save();
          confettiCtx.globalAlpha = Math.max(0, p.alpha);
          confettiCtx.translate(p.x, p.y);
          confettiCtx.rotate(p.rotation);
          confettiCtx.fillStyle = p.color;
          confettiCtx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          confettiCtx.restore();
        }
      }
      if (alive) {
        confettiRaf = requestAnimationFrame(animate);
      } else {
        confettiCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };
    confettiRaf = requestAnimationFrame(animate);
  }

  // Rendering
  function updateLabels() {
    if (settings.mode === "ai") {
      if (settings.humanSymbol === "X") {
        labelXEl.textContent = "You (X)";
        labelOEl.textContent = "Computer (O)";
      } else {
        labelXEl.textContent = "Computer (X)";
        labelOEl.textContent = "You (O)";
      }
      aiOptionsEl.classList.remove("hidden");
    } else {
      labelXEl.textContent = "Player X";
      labelOEl.textContent = "Player O";
      aiOptionsEl.classList.add("hidden");
    }
  }

  function updateScoresUI() {
    scoreXEl.textContent = scores.X;
    scoreOEl.textContent = scores.O;
    scoreDrawEl.textContent = scores.draw;
  }

  function updateStatus(result = null) {
    statusTextEl.className = "";
    cardXEl.classList.remove("turn-active");
    cardOEl.classList.remove("turn-active");

    if (result) {
      if (result.winner === "draw") {
        statusTextEl.textContent = "It's a draw!";
        statusTextEl.classList.add("status-draw");
      } else {
        const isAiWin = settings.mode === "ai" && result.winner === getAiSymbol();
        const isHumanWin = settings.mode === "ai" && result.winner === settings.humanSymbol;
        if (isHumanWin) {
          statusTextEl.textContent = "You win!";
        } else if (isAiWin) {
          statusTextEl.textContent = "Computer wins!";
        } else {
          statusTextEl.textContent = `Player ${result.winner} wins!`;
        }
        statusTextEl.classList.add(result.winner === "X" ? "status-x" : "status-o");
      }
      return;
    }

    if (settings.mode === "ai") {
      statusTextEl.textContent =
        currentPlayer === settings.humanSymbol ? "Your turn" : "Computer thinking…";
    } else {
      statusTextEl.textContent = `Player ${currentPlayer}'s turn`;
    }

    statusTextEl.classList.add(currentPlayer === "X" ? "status-x" : "status-o");
    if (currentPlayer === "X") {
      cardXEl.classList.add("turn-active");
    } else {
      cardOEl.classList.add("turn-active");
    }
  }

  function drawWinLine(pattern) {
    const [x1, y1] = CELL_CENTERS[pattern[0]];
    const [x2, y2] = CELL_CENTERS[pattern[2]];
    const length = Math.hypot(x2 - x1, y2 - y1);

    winLineEl.setAttribute("x1", x1);
    winLineEl.setAttribute("y1", y1);
    winLineEl.setAttribute("x2", x2);
    winLineEl.setAttribute("y2", y2);
    winLineEl.style.transition = "none";
    winLineEl.style.strokeDasharray = `${length}`;
    winLineEl.style.strokeDashoffset = `${length}`;
    winLineEl.classList.add("visible");

    // Force reflow so stroke animates smoothly
    void winLineEl.getBoundingClientRect();
    winLineEl.style.transition = "stroke-dashoffset 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 150ms ease";
    winLineEl.style.strokeDashoffset = "0";
  }

  function hideWinLine() {
    winLineEl.classList.remove("visible");
  }

  function syncSettingsButtons() {
    document.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === settings.mode);
    });
    document.querySelectorAll("[data-difficulty]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.difficulty === settings.difficulty);
    });
    document.querySelectorAll("[data-player]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.player === settings.humanSymbol);
    });
    soundToggleBtn.setAttribute("aria-pressed", String(settings.sound));
    soundToggleBtn.title = settings.sound ? "Sound On" : "Sound Off";
    document.documentElement.setAttribute("data-theme", settings.theme);
  }

  // Gameplay
  function makeMove(index) {
    if (gameOver || board[index]) return;

    board[index] = currentPlayer;
    const cell = cells[index];
    cell.appendChild(createMarkSvg(currentPlayer));
    cell.disabled = true;
    cell.setAttribute("aria-label", `${getCellCoordsLabel(index)}, ${currentPlayer}`);
    playPlaceSound(currentPlayer);

    const result = checkWinner(board);
    if (result) {
      gameOver = true;
      cells.forEach((c) => (c.disabled = true));

      if (result.winner === "draw") {
        scores.draw += 1;
        playDrawSound();
      } else {
        scores[result.winner] += 1;
        result.pattern.forEach((idx) => cells[idx].classList.add("win"));
        drawWinLine(result.pattern);
        playWinSound();
        const winColor = result.winner === "X" ? "#38bdf8" : "#fb7185";
        launchConfetti(winColor);
      }

      saveState();
      updateScoresUI();
      updateStatus(result);
      return;
    }

    currentPlayer = currentPlayer === "X" ? "O" : "X";
    updateStatus();

    if (settings.mode === "ai" && currentPlayer === getAiSymbol()) {
      scheduleAiMove();
    }
  }

  function scheduleAiMove() {
    aiThinking = true;
    clearTimeout(aiTimer);
    aiTimer = setTimeout(() => {
      const move = chooseAiMove();
      aiThinking = false;
      if (move !== undefined && !gameOver) {
        makeMove(move);
      }
    }, 360);
  }

  function startNewRound() {
    clearTimeout(aiTimer);
    aiThinking = false;
    gameOver = false;
    board = Array(9).fill(null);
    currentPlayer = "X";
    hideWinLine();

    cells.forEach((cell, idx) => {
      cell.innerHTML = "";
      cell.disabled = false;
      cell.classList.remove("win");
      cell.setAttribute("aria-label", `${getCellCoordsLabel(idx)}, empty`);
    });

    updateLabels();
    updateStatus();

    if (settings.mode === "ai" && currentPlayer === getAiSymbol()) {
      scheduleAiMove();
    }
  }

  // Event listeners
  cells.forEach((cell, index) => {
    cell.addEventListener("click", () => {
      if (aiThinking || gameOver || board[index]) return;
      makeMove(index);
    });
  });

  // Arrow key navigation on the grid
  boardEl.addEventListener("keydown", (e) => {
    const active = document.activeElement;
    const idx = cells.indexOf(active);
    if (idx === -1) return;

    let nextIdx = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % 9;
    else if (e.key === "ArrowLeft") nextIdx = (idx + 8) % 9;
    else if (e.key === "ArrowDown") nextIdx = (idx + 3) % 9;
    else if (e.key === "ArrowUp") nextIdx = (idx + 6) % 9;

    if (nextIdx !== null) {
      e.preventDefault();
      cells[nextIdx].focus();
    }
  });

  restartBtn.addEventListener("click", () => {
    playTone(460, 0.06, "sine", 0.05);
    startNewRound();
  });

  resetScoresBtn.addEventListener("click", () => {
    scores = { X: 0, O: 0, draw: 0 };
    saveState();
    updateScoresUI();
    playTone(300, 0.08, "sine", 0.06);
  });

  document.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (settings.mode === btn.dataset.mode) return;
      settings.mode = btn.dataset.mode;
      syncSettingsButtons();
      saveState();
      startNewRound();
    });
  });

  document.querySelectorAll("[data-difficulty]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (settings.difficulty === btn.dataset.difficulty) return;
      settings.difficulty = btn.dataset.difficulty;
      syncSettingsButtons();
      saveState();
      startNewRound();
    });
  });

  document.querySelectorAll("[data-player]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (settings.humanSymbol === btn.dataset.player) return;
      settings.humanSymbol = btn.dataset.player;
      syncSettingsButtons();
      saveState();
      startNewRound();
    });
  });

  soundToggleBtn.addEventListener("click", () => {
    settings.sound = !settings.sound;
    syncSettingsButtons();
    saveState();
    if (settings.sound) playTone(600, 0.07, "triangle", 0.06);
  });

  themeToggleBtn.addEventListener("click", () => {
    settings.theme = settings.theme === "dark" ? "light" : "dark";
    syncSettingsButtons();
    saveState();
  });

  // Init
  loadState();
  syncSettingsButtons();
  updateScoresUI();
  startNewRound();
})();
