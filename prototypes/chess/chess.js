const ChessRules = (() => {
  "use strict";

  const FILES = "abcdefgh";
  const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const PROMOTIONS = ["q", "r", "b", "n"];
  const ORTHOGONAL = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAGONAL = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ADJACENT = [...ORTHOGONAL, ...DIAGONAL];
  const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const PIECE_MOVEMENT = {
    n: [KNIGHT, 1], b: [DIAGONAL, 7], r: [ORTHOGONAL, 7],
    q: [ADJACENT, 7], k: [ADJACENT, 1],
  };
  const CASTLES = {
    w: [{ right: "K", rook: 63, step: 1 }, { right: "Q", rook: 56, step: -1 }],
    b: [{ right: "k", rook: 7, step: 1 }, { right: "q", rook: 0, step: -1 }],
  };

  const rowOf = (square) => Math.floor(square / 8);
  const fileOf = (square) => square % 8;
  const squareName = (square) => FILES[fileOf(square)] + (8 - rowOf(square));
  const opposite = (side) => side === "w" ? "b" : "w";
  const forward = (side) => side === "w" ? -1 : 1;

  function offset(square, rows, files) {
    const row = rowOf(square) + rows;
    const file = fileOf(square) + files;
    return row >= 0 && row < 8 && file >= 0 && file < 8 ? row * 8 + file : -1;
  }

  function readPosition(fen) {
    const [layout, turn, rights, target, halfmoves] = fen.split(" ");
    const board = [];
    for (const rank of layout.split("/")) {
      for (const char of rank) {
        if (/\d/.test(char)) {
          board.push(...Array(Number(char)).fill(null));
        } else {
          const type = char.toLowerCase();
          board.push((char === type ? "b" : "w") + type);
        }
      }
    }
    const enPassant = target === "-" ? -1 : (8 - Number(target[1])) * 8 + FILES.indexOf(target[0]);
    return { board, turn, rights: rights === "-" ? "" : rights, enPassant, halfmoves: Number(halfmoves) };
  }

  function isAttacked(board, target, side) {
    for (const file of [-1, 1]) {
      if (board[offset(target, -forward(side), file)] === side + "p") return true;
    }
    for (const [row, file] of KNIGHT) {
      if (board[offset(target, row, file)] === side + "n") return true;
    }
    for (const [row, file] of ADJACENT) {
      const slider = row && file ? "b" : "r";
      for (let distance = 1; distance < 8; distance += 1) {
        const square = offset(target, row * distance, file * distance);
        if (square < 0) break;
        const piece = board[square];
        if (!piece) continue;
        if (piece[0] === side && (piece[1] === slider || piece[1] === "q" ||
            (piece[1] === "k" && distance === 1))) return true;
        break;
      }
    }
    return false;
  }

  function isInCheck(board, side) {
    return isAttacked(board, board.indexOf(side + "k"), opposite(side));
  }

  function* pawnMoves(position, from) {
    const { board, turn, enPassant } = position;
    const step = forward(turn);
    const targets = [];
    const ahead = offset(from, step, 0);
    if (ahead >= 0 && !board[ahead]) {
      targets.push({ from, to: ahead });
      const startRow = turn === "w" ? 6 : 1;
      const far = offset(from, step * 2, 0);
      if (rowOf(from) === startRow && !board[far]) targets.push({ from, to: far });
    }
    for (const column of [-1, 1]) {
      const to = offset(from, step, column);
      if (to < 0) continue;
      const target = board[to];
      if (target && target[0] !== turn && target[1] !== "k") targets.push({ from, to });
      const captured = offset(from, 0, column);
      if (to === enPassant && !target && board[captured] === opposite(turn) + "p") {
        targets.push({ from, to, enPassant: captured });
      }
    }
    for (const move of targets) {
      if (rowOf(move.to) === 0 || rowOf(move.to) === 7) {
        for (const promotion of PROMOTIONS) yield { ...move, promotion };
      } else {
        yield move;
      }
    }
  }

  function* castleMoves(position, from) {
    const { board, turn, rights } = position;
    const enemy = opposite(turn);
    const home = turn === "w" ? 60 : 4;
    if (from !== home || !rights || isAttacked(board, from, enemy)) return;
    for (const { right, rook, step } of CASTLES[turn]) {
      if (!rights.includes(right) || board[rook] !== turn + "r") continue;
      const between = board.slice(Math.min(rook, from) + 1, Math.max(rook, from));
      if (between.some(Boolean)) continue;
      const transit = board.slice();
      transit[from] = null;
      transit[from + step] = turn + "k";
      if (!isAttacked(transit, from + step, enemy)) {
        yield { from, to: from + step * 2, rookFrom: rook, rookTo: from + step };
      }
    }
  }

  function* candidateMoves(position, from) {
    const { board, turn } = position;
    const piece = board[from];
    if (!piece || piece[0] !== turn) return;
    const type = piece[1];
    if (type === "p") {
      yield* pawnMoves(position, from);
      return;
    }
    const [directions, range] = PIECE_MOVEMENT[type];
    for (const [row, file] of directions) {
      for (let distance = 1; distance <= range; distance += 1) {
        const to = offset(from, row * distance, file * distance);
        if (to < 0) break;
        const target = board[to];
        if (!target || (target[0] !== turn && target[1] !== "k")) yield { from, to };
        if (target) break;
      }
    }
    if (type === "k") yield* castleMoves(position, from);
  }

  function applyMove(position, move) {
    const { from, to, promotion, enPassant, rookFrom, rookTo } = move;
    const board = position.board.slice();
    const piece = board[from];
    const captured = board[enPassant ?? to];
    const pawn = piece[1] === "p";
    board[to] = promotion ? piece[0] + promotion : piece;
    board[from] = null;
    if (enPassant !== undefined) board[enPassant] = null;
    if (rookFrom !== undefined) {
      board[rookTo] = board[rookFrom];
      board[rookFrom] = null;
    }
    let rights = position.rights;
    for (const side of ["w", "b"]) {
      for (const { right, rook } of CASTLES[side]) {
        if (piece === side + "k" || (piece === side + "r" && from === rook) ||
            (captured === side + "r" && to === rook)) rights = rights.replace(right, "");
      }
    }
    return {
      board,
      turn: opposite(position.turn),
      rights,
      enPassant: pawn && Math.abs(to - from) === 16 ? (to + from) / 2 : -1,
      halfmoves: pawn || captured ? 0 : position.halfmoves + 1,
    };
  }

  function* legalMoves(position, from) {
    if (from !== undefined) {
      for (const move of candidateMoves(position, from)) {
        if (!isInCheck(applyMove(position, move).board, position.turn)) yield move;
      }
      return;
    }
    for (let square = 0; square < 64; square += 1) yield* legalMoves(position, square);
  }

  function positionKey(position) {
    const { board, turn, rights, enPassant } = position;
    const canCapture = enPassant >= 0 && [-1, 1].some((file) => {
      const from = offset(enPassant, -forward(turn), file);
      return [...legalMoves(position, from)].some((move) => move.enPassant !== undefined);
    });
    return `${board.map((piece) => piece ?? "-").join("")} ${turn} ${rights} ${canCapture ? enPassant : "-"}`;
  }

  function insufficientMaterial(board) {
    const pieces = board.flatMap((piece, square) => {
      if (!piece || piece[1] === "k") return [];
      return [{ type: piece[1], color: (rowOf(square) + fileOf(square)) % 2 }];
    });
    if (pieces.length === 1 && pieces[0].type === "n") return true;
    return pieces.every(({ type, color }) => type === "b" && color === pieces[0].color);
  }

  function notation(position, move, alternatives, inCheck, mate) {
    const { from, to, promotion, enPassant, rookFrom } = move;
    const suffix = mate ? "#" : inCheck ? "+" : "";
    if (rookFrom !== undefined) return (to > from ? "O-O" : "O-O-O") + suffix;
    const type = position.board[from][1];
    const capture = Boolean(position.board[to]) || enPassant !== undefined;
    let prefix = type === "p" ? (capture ? FILES[fileOf(from)] : "") : type.toUpperCase();
    if (type !== "p") {
      const competing = alternatives.filter((other) => other.from !== from && other.to === to &&
        position.board[other.from][1] === type);
      if (competing.length) {
        if (competing.every((other) => fileOf(other.from) !== fileOf(from))) prefix += FILES[fileOf(from)];
        else if (competing.every((other) => rowOf(other.from) !== rowOf(from))) prefix += 8 - rowOf(from);
        else prefix += squareName(from);
      }
    }
    const promoted = promotion ? `=${promotion.toUpperCase()}` : "";
    return `${prefix}${capture ? "x" : ""}${squareName(to)}${promoted}${suffix}`;
  }

  class ChessGame {
    #position;
    #moves;
    #inCheck;
    #outcome;
    #history;
    #repetitions;

    constructor(fen = START) {
      this.reset(fen);
    }

    reset(fen = START) {
      this.#position = readPosition(fen);
      this.#history = [];
      this.#repetitions = new Map();
      this.#addPosition();
      this.#evaluate();
    }

    #addPosition() {
      const key = positionKey(this.#position);
      this.#repetitions.set(key, (this.#repetitions.get(key) ?? 0) + 1);
    }

    #evaluate() {
      const { board, turn, halfmoves } = this.#position;
      this.#moves = [...legalMoves(this.#position)];
      this.#inCheck = isInCheck(board, turn);
      this.#outcome = null;
      if (!this.#moves.length) {
        this.#outcome = this.#inCheck ? { reason: "mate", winner: opposite(turn) } : { reason: "stalemate" };
      } else if (insufficientMaterial(board)) {
        this.#outcome = { reason: "material" };
      } else if (this.#repetitions.get(positionKey(this.#position)) >= 5) {
        this.#outcome = { reason: "fivefold" };
      } else if (halfmoves >= 150) {
        this.#outcome = { reason: "seventyFive" };
      }
    }

    #matchingMove(from, to, promotion) {
      return this.#moves.find((move) => move.from === from && move.to === to && move.promotion === promotion);
    }

    #drawReason(position, upcoming = false) {
      if (position.halfmoves >= 100) return "fifty";
      if ((this.#repetitions.get(positionKey(position)) ?? 0) + Number(upcoming) >= 3) return "threefold";
      return null;
    }

    snapshot() {
      const { board, turn } = this.#position;
      const last = this.#history.at(-1)?.move;
      return {
        board: board.slice(), turn,
        checkedSquare: this.#inCheck ? board.indexOf(turn + "k") : null,
        outcome: this.#outcome && { ...this.#outcome },
        claimable: this.#outcome ? null : this.#drawReason(this.#position),
        canProposeDraw: !this.#outcome && this.#canProposeDraw(),
        lastMove: last && { from: last.from, to: last.to },
        history: this.#history.map(({ san, turn, captured }) => ({ san, turn, captured })),
      };
    }

    #canProposeDraw() {
      if (this.#position.halfmoves < 99 && ![...this.#repetitions.values()].some((count) => count >= 2)) {
        return false;
      }
      return this.#moves.some((move) => this.#drawReason(applyMove(this.#position, move), true));
    }

    movesFrom(from, drawOnly = false) {
      if (this.#outcome) return [];
      const moves = this.#moves.filter((move) => move.from === from &&
        (!drawOnly || this.#drawReason(applyMove(this.#position, move), true)));
      return moves.map(({ to, promotion, enPassant }) => ({
        to, promotion, capture: enPassant !== undefined || Boolean(this.#position.board[to]),
      }));
    }

    play(from, to, promotion) {
      if (this.#outcome) return false;
      const move = this.#matchingMove(from, to, promotion);
      if (!move) return false;
      const prior = this.#position;
      const alternatives = this.#moves;
      this.#position = applyMove(prior, move);
      this.#addPosition();
      this.#evaluate();
      this.#history.push({
        prior, move, turn: prior.turn,
        captured: prior.board[move.enPassant ?? to],
        san: notation(prior, move, alternatives, this.#inCheck, this.#outcome?.reason === "mate"),
      });
      return true;
    }

    claimDraw(proposed) {
      if (this.#outcome) return false;
      let reason = this.#drawReason(this.#position);
      if (proposed && !reason) {
        const move = this.#matchingMove(proposed.from, proposed.to, proposed.promotion);
        if (move) reason = this.#drawReason(applyMove(this.#position, move), true);
      }
      if (!reason) return false;
      this.#outcome = { reason };
      return true;
    }

    undo() {
      if (this.#outcome?.reason === "threefold" || this.#outcome?.reason === "fifty") {
        this.#evaluate();
        return true;
      }
      const entry = this.#history.pop();
      if (!entry) return false;
      const key = positionKey(this.#position);
      const remaining = this.#repetitions.get(key) - 1;
      if (remaining) this.#repetitions.set(key, remaining);
      else this.#repetitions.delete(key);
      this.#position = entry.prior;
      this.#evaluate();
      return true;
    }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { ChessGame, squareName, readPosition, legalMoves, applyMove, START };
  }
  return { ChessGame, squareName };
})();
