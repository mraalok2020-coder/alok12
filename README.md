# Tic Tac Toe Web App

An interactive, responsive Tic Tac Toe website built with vanilla HTML, CSS, and modern JavaScript.

## ✨ Features

- **Game Modes**:
  - **2 Players (Local)**: Play against a friend on the same device.
  - **vs Computer (AI)**:
    - *Easy*: Casual, random moves.
    - *Medium*: Tactical heuristic moves with some randomness.
    - *Impossible*: Powered by the **Minimax Algorithm** (mathematically unbeatable).
- **Audio Synthesizer**: Custom retro sound effects built entirely with the Web Audio API (no external sound files required, works offline). Includes a sound mute toggle.
- **Theme Switcher**: Dark Mode and Light Mode support with persistent state.
- **Celebration & Effects**:
  - Smooth pop-in animations for marks.
  - Interactive winning strike-through line dynamically drawn with SVG.
  - Full-screen confetti particle burst on victory.
- **Scoreboard**: Keeps track of Player X wins, Player O / Computer wins, and Ties using `localStorage`.

## 🚀 How to Run

1. Simply double-click `index.html` to open it in any web browser.
2. Alternatively, you can serve it with a local static server:
   ```bash
   npx serve .
   # or
   python -m http.server 8000
   ```
