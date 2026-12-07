const assert = require("node:assert/strict");
const { test } = require("node:test");
const { ChessGame, readPosition, legalMoves, applyMove, START } = require("./chess.js");

const square = (name) => (8 - Number(name[1])) * 8 + "abcdefgh".indexOf(name[0]);
const play = (game, ...moves) => {
  for (const move of moves) {
    assert.equal(game.play(square(move.slice(0, 2)), square(move.slice(2, 4)), move[4]), true, move);
  }
};

function countMoves(position, depth) {
  if (!depth) return 1;
  let nodes = 0;
  for (const move of legalMoves(position)) nodes += countMoves(applyMove(position, move), depth - 1);
  return nodes;
}

test("standard reference positions generate the expected legal move trees", () => {
  const positions = [
    [START, [20, 400, 8902, 197281]],
    ["r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", [48, 2039, 97862]],
    ["8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", [14, 191, 2812, 43238]],
    ["r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", [6, 264, 9467]],
    ["rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", [44, 1486, 62379]],
  ];
  for (const [fen, counts] of positions) {
    const position = readPosition(fen);
    counts.forEach((expected, index) => assert.equal(countMoves(position, index + 1), expected, fen));
  }
});

test("checkmate ends the game and undo restores play", () => {
  const game = new ChessGame();
  assert.equal(game.play(square("e2"), square("e5")), false);
  play(game, "f2f3", "e7e5", "g2g4", "d8h4");
  assert.deepEqual(game.snapshot().outcome, { reason: "mate", winner: "b" });
  assert.equal(game.snapshot().history.at(-1).san, "Qh4#");
  assert.deepEqual(game.movesFrom(square("e1")), []);
  assert.equal(game.undo(), true);
  assert.equal(game.snapshot().outcome, null);
  assert.equal(game.snapshot().turn, "b");
});

test("castling, en passant and underpromotion update the board and SAN", () => {
  const game = new ChessGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  play(game, "e1g1", "e8c8");
  assert.deepEqual(game.snapshot().history.map(({ san }) => san), ["O-O", "O-O-O"]);
  assert.equal(game.snapshot().board[square("d8")], "br");
  assert.equal(game.snapshot().board[square("f1")], "wr");
  assert.equal(game.undo(), true);
  assert.ok(game.movesFrom(square("e8")).some(({ to }) => to === square("c8")));

  game.reset();
  play(game, "e2e4", "a7a6", "e4e5", "d7d5", "e5d6");
  assert.equal(game.snapshot().board[square("d5")], null);
  assert.deepEqual(game.snapshot().history.at(-1), { san: "exd6", turn: "w", captured: "bp" });

  game.reset("4k3/P7/8/8/8/8/8/4K2r w - - 0 1");
  assert.deepEqual(game.movesFrom(square("a7")), []);
  game.reset("4k3/P7/8/8/8/8/7r/4K3 w - - 0 1");
  assert.deepEqual(game.movesFrom(square("a7")).map(({ promotion }) => promotion), ["q", "r", "b", "n"]);
  assert.equal(game.play(square("a7"), square("a8")), false);
  play(game, "a7a8n");
  assert.equal(game.snapshot().history[0].san, "a8=N");
  assert.equal(game.snapshot().board[square("a8")], "wn");
});

test("stalemate, material draws, and move-count claims and limits", () => {
  const game = new ChessGame("7k/5K2/6Q1/8/8/8/8/8 b - - 0 1");
  assert.equal(game.snapshot().outcome.reason, "stalemate");
  game.reset("7k/8/8/8/8/8/2B5/K7 w - - 0 1");
  assert.equal(game.snapshot().outcome.reason, "material");
  game.reset("7k/8/8/8/8/8/2R5/K7 w - - 99 1");
  assert.equal(game.claimDraw({ from: square("c2"), to: square("c3") }), true);
  assert.equal(game.snapshot().outcome.reason, "fifty");
  assert.equal(game.undo(), true);
  assert.equal(game.snapshot().history.length, 0);
  play(game, "c2c3");
  assert.equal(game.snapshot().claimable, "fifty");
  game.reset("7k/8/8/8/8/8/2R5/K7 w - - 149 1");
  play(game, "c2c3");
  assert.equal(game.snapshot().outcome.reason, "seventyFive");
  game.reset("7k/5K2/6Q1/8/8/8/8/8 w - - 149 1");
  play(game, "g6g7");
  assert.equal(game.snapshot().outcome.reason, "mate");
});

test("repetition claims check the intended move, and fivefold repetition ends play", () => {
  const game = new ChessGame();
  const cycle = ["g1f3", "g8f6", "f3g1", "f6g8"];
  play(game, ...cycle, ...cycle.slice(0, 3));
  assert.equal(game.claimDraw({ from: square("f6"), to: square("g4") }), false);
  assert.equal(game.claimDraw({ from: square("f6"), to: square("g8") }), true);
  assert.equal(game.snapshot().outcome.reason, "threefold");
  assert.equal(game.undo(), true);
  play(game, "f6g8");
  assert.equal(game.snapshot().claimable, "threefold");
  play(game, ...cycle, ...cycle);
  assert.equal(game.snapshot().outcome.reason, "fivefold");
  assert.equal(game.undo(), true);
  assert.equal(game.snapshot().outcome, null);
});
