"use strict";

const { ChessGame, squareName } = ChessRules;
const SYMBOLS = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
const PIECE_NAMES = { k: "킹", q: "퀸", r: "룩", b: "비숍", n: "나이트", p: "폰" };
const SIDE_NAMES = { w: "백", b: "흑" };
const DRAW_NAMES = {
  stalemate: "스테일메이트", material: "체크메이트에 필요한 기물 부족",
  threefold: "동일한 포지션 3회 반복", fivefold: "동일한 포지션 5회 반복",
  fifty: "50수 규칙", seventyFive: "75수 규칙",
};
const ARROWS = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };

class ChessView {
  #game;
  #document;
  #nodes;
  #cells = [];
  #selected = null;
  #focused = 52;
  #flipped = false;
  #drawMode = false;
  #pending = null;
  #state;
  #historyKey;

  constructor(game, document) {
    this.#game = game;
    this.#document = document;
    const ids = ["board", "top-player", "bottom-player", "move-count", "status", "detail", "history",
      "moves", "empty", "undo", "flip", "draw", "new-game", "promotion", "promotion-options", "restart"];
    this.#nodes = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));
  }

  start() {
    const { board, undo, flip, draw, promotion, restart } = this.#nodes;
    for (let row = 0; row < 8; row += 1) {
      const rank = this.#element("div", "rank");
      rank.setAttribute("role", "row");
      for (let file = 0; file < 8; file += 1) {
        const cell = this.#element("div", "board-cell");
        cell.setAttribute("role", "gridcell");
        const button = this.#element("button", "square");
        button.type = "button";
        const piece = this.#element("span", "piece");
        const rankLabel = this.#element("span", "coordinate rank-label");
        const fileLabel = this.#element("span", "coordinate file-label");
        for (const item of [piece, rankLabel, fileLabel]) item.setAttribute("aria-hidden", "true");
        button.append(piece, rankLabel, fileLabel);
        cell.append(button);
        rank.append(cell);
        const visual = row * 8 + file;
        button.addEventListener("focus", () => this.#focus(this.#actualSquare(visual)));
        button.addEventListener("click", () => this.#pick(this.#actualSquare(visual)));
        this.#cells.push({ button, piece, rankLabel, fileLabel, cell });
      }
      board.append(rank);
    }
    board.addEventListener("keydown", (event) => this.#boardKey(event));
    undo.addEventListener("click", () => {
      if (this.#game.undo()) this.#clearSelection();
      if (undo.disabled) this.#focus(this.#focused, true);
    });
    flip.addEventListener("click", () => {
      this.#flipped = !this.#flipped;
      this.#render();
    });
    draw.addEventListener("click", () => {
      if (this.#state.claimable && this.#game.claimDraw()) this.#drawMode = false;
      else this.#drawMode = !this.#drawMode;
      this.#selected = null;
      this.#render();
      this.#focus(this.#focused, true);
    });
    this.#nodes["new-game"].addEventListener("click", () => {
      if (!this.#state.history.length && !this.#state.outcome) this.#reset();
      else {
        restart.returnValue = "cancel";
        restart.showModal();
      }
    });
    restart.addEventListener("close", () => {
      if (restart.returnValue === "reset") this.#reset();
    });
    promotion.addEventListener("close", () => this.#finishPromotion());
    this.#render();
  }

  #element(tag, className, text = "") {
    const node = this.#document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }

  #actualSquare(visual) {
    return this.#flipped ? 63 - visual : visual;
  }

  #focus(square, moveFocus = false) {
    const oldButton = this.#cells[this.#actualSquare(this.#focused)].button;
    const newButton = this.#cells[this.#actualSquare(square)].button;
    oldButton.tabIndex = -1;
    this.#focused = square;
    newButton.tabIndex = 0;
    if (moveFocus) newButton.focus();
  }

  #boardKey(event) {
    if (event.key === "Escape") {
      this.#clearSelection();
      return;
    }
    const delta = ARROWS[event.key];
    if (!delta) return;
    event.preventDefault();
    const visual = this.#actualSquare(this.#focused);
    const row = Math.floor(visual / 8) + delta[0];
    const file = visual % 8 + delta[1];
    if (row >= 0 && row < 8 && file >= 0 && file < 8) {
      this.#focus(this.#actualSquare(row * 8 + file), true);
    }
  }

  #clearSelection() {
    this.#selected = null;
    this.#drawMode = false;
    this.#render();
  }

  #reset() {
    this.#game.reset();
    this.#flipped = false;
    this.#focused = 52;
    this.#clearSelection();
    this.#focus(52, true);
  }

  #pick(square) {
    if (this.#state.outcome) return;
    this.#focus(square);
    const choices = this.#game.movesFrom(this.#selected, this.#drawMode).filter(({ to }) => to === square);
    if (choices.length) {
      if (choices[0].promotion) this.#showPromotion(square, choices);
      else this.#commit(this.#selected, square);
      return;
    }
    const ownPiece = this.#state.board[square]?.[0] === this.#state.turn;
    this.#selected = ownPiece && this.#selected !== square ? square : null;
    this.#render();
  }

  #commit(from, to, promotion) {
    if (this.#drawMode) this.#game.claimDraw({ from, to, promotion });
    else this.#game.play(from, to, promotion);
    this.#clearSelection();
    this.#focus(to, true);
  }

  #showPromotion(to, choices) {
    const { promotion, "promotion-options": options } = this.#nodes;
    this.#pending = { from: this.#selected, to, choices };
    const side = this.#state.turn;
    options.replaceChildren(...choices.map(({ promotion: type }, index) => {
      const button = this.#element("button", "control promotion-option");
      button.type = "submit";
      button.value = type;
      button.autofocus = index === 0;
      const piece = this.#element("span", `piece ${side}`, SYMBOLS[type]);
      piece.setAttribute("aria-hidden", "true");
      button.append(piece, this.#element("span", "", PIECE_NAMES[type]));
      return button;
    }));
    promotion.returnValue = "cancel";
    promotion.showModal();
  }

  #finishPromotion() {
    const pending = this.#pending;
    if (!pending) return;
    this.#pending = null;
    const type = this.#nodes.promotion.returnValue;
    if (pending.choices.some(({ promotion }) => promotion === type)) this.#commit(pending.from, pending.to, type);
    else this.#focus(pending.from, true);
  }

  #render() {
    this.#state = this.#game.snapshot();
    this.#renderBoard();
    this.#renderPlayer(this.#nodes["top-player"], this.#flipped ? "w" : "b");
    this.#renderPlayer(this.#nodes["bottom-player"], this.#flipped ? "b" : "w");
    this.#renderStatus();
    this.#renderHistory();
    const { outcome, history, claimable, canProposeDraw } = this.#state;
    this.#nodes.undo.disabled = !history.length && !["threefold", "fifty"].includes(outcome?.reason);
    this.#nodes.flip.setAttribute("aria-pressed", String(this.#flipped));
    this.#nodes.draw.hidden = !claimable && !canProposeDraw;
    this.#nodes.draw.textContent = this.#drawMode ? "무승부 선택 취소" : "무승부 선언";
  }

  #renderBoard() {
    const { board, checkedSquare, lastMove } = this.#state;
    const targets = new Map(this.#game.movesFrom(this.#selected, this.#drawMode).map((move) => [move.to, move]));
    for (const [visual, { button, piece, rankLabel, fileLabel, cell }] of this.#cells.entries()) {
      const square = this.#actualSquare(visual);
      const name = squareName(square);
      const occupant = board[square];
      const target = targets.get(square);
      const selected = square === this.#selected;
      const checked = square === checkedSquare;
      const dark = (Math.floor(square / 8) + square % 8) % 2;
      button.className = ["square", dark && "dark", selected && "selected", checked && "checked",
        (square === lastMove?.from || square === lastMove?.to) && "last", target && (target.capture ? "capture" : "target")]
        .filter(Boolean).join(" ");
      piece.className = `piece ${occupant?.[0] ?? ""}`;
      piece.textContent = occupant ? SYMBOLS[occupant[1]] : "";
      rankLabel.textContent = visual % 8 === 0 ? name[1] : "";
      fileLabel.textContent = visual >= 56 ? name[0] : "";
      button.tabIndex = square === this.#focused ? 0 : -1;
      cell.setAttribute("aria-selected", String(selected));
      const label = occupant ? `${SIDE_NAMES[occupant[0]]} ${PIECE_NAMES[occupant[1]]}` : "빈 칸";
      button.setAttribute("aria-label", [name, label, checked && "체크", target && "이동 가능"].filter(Boolean).join(", "));
    }
  }

  #renderPlayer(player, side) {
    const { history, turn, outcome } = this.#state;
    const name = this.#element("span", "player-name", SIDE_NAMES[side]);
    const mark = this.#element("span", `side-mark ${side}`);
    mark.setAttribute("aria-hidden", "true");
    const captured = history.filter((move) => move.turn === side && move.captured).map((move) => move.captured);
    captured.sort((first, second) => "qrbnp".indexOf(first[1]) - "qrbnp".indexOf(second[1]));
    const tray = this.#element("span", "captured");
    if (captured.length) {
      tray.setAttribute("role", "img");
      tray.setAttribute("aria-label", `잡은 기물 ${captured.map((piece) => PIECE_NAMES[piece[1]]).join(", ")}`);
      for (const piece of captured) {
        const symbol = this.#element("span", `piece ${piece[0]}`, SYMBOLS[piece[1]]);
        symbol.setAttribute("aria-hidden", "true");
        tray.append(symbol);
      }
    }
    player.classList.toggle("active", !outcome && side === turn);
    player.replaceChildren(mark, name, tray);
  }

  #renderStatus() {
    const { outcome, turn, checkedSquare, history, claimable } = this.#state;
    const side = SIDE_NAMES[turn];
    let headline = `${side} 차례`;
    let detail = history.length ? "기물을 선택하면 합법 수가 표시됩니다." : "백이 먼저 움직입니다.";
    if (checkedSquare !== null) detail = "킹이 체크 상태입니다.";
    if (claimable) detail = `${DRAW_NAMES[claimable]}로 무승부를 선언할 수 있습니다.`;
    if (this.#drawMode) detail = "기물을 선택하고 표시된 칸을 고르면 무승부가 됩니다.";
    if (outcome?.winner) {
      headline = `${SIDE_NAMES[outcome.winner]} 승리`;
      detail = "체크메이트";
    } else if (outcome) {
      headline = "무승부";
      detail = DRAW_NAMES[outcome.reason];
    }
    const values = { "move-count": outcome ? "대국 종료" : `${Math.floor(history.length / 2) + 1}번째 수`, status: headline, detail };
    for (const [id, value] of Object.entries(values)) {
      if (this.#nodes[id].textContent !== value) this.#nodes[id].textContent = value;
    }
  }

  #renderHistory() {
    const { history } = this.#state;
    const key = history.map(({ san }) => san).join(" ");
    if (this.#historyKey === key) return;
    this.#historyKey = key;
    const rows = [];
    for (let index = 0; index < history.length; index += 2) {
      const row = this.#element("tr", "");
      const number = this.#element("th", "", String(index / 2 + 1));
      number.scope = "row";
      row.append(number);
      for (let ply = index; ply <= index + 1; ply += 1) {
        const latest = ply === history.length - 1;
        row.append(this.#element("td", latest ? "latest" : "", history[ply]?.san ?? ""));
      }
      rows.push(row);
    }
    this.#nodes.moves.replaceChildren(...rows);
    this.#nodes.empty.hidden = history.length > 0;
    this.#nodes.history.scrollTop = this.#nodes.history.scrollHeight;
  }
}

new ChessView(new ChessGame(), document).start();
