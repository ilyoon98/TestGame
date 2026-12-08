const assert = require("node:assert/strict");
const { test } = require("node:test");
const { MovingChess, makeArena } = require("./moving-chess.js");

const square = (name) => `main:${(8 - Number(name[1])) * 8 + "abcdefgh".indexOf(name[0])}`;
const layout = (entries) => new Map(Object.entries(entries).map(([name, unit]) => [square(name), {
  side: unit[0], type: unit[1], original: true, moved: false,
}]));

function move(game, uci) {
  assert.equal(game.play(square(uci.slice(0, 2)), square(uci.slice(2, 4)), uci[4]), true, uci);
}

function play(game, ...moves) {
  for (const uci of moves) {
    move(game, uci);
    if (game.snapshot().step === "reserve") assert.equal(game.endTurn(), true);
  }
}

const stage = (state, id, side) => state.stages.find((entry) => entry.id === id).players[side];

test("test mode allows immediate openings for the current player without recording losses", () => {
  const game = new MovingChess();
  assert.equal(game.open("end"), false);
  game.setPracticeMode(true);
  const start = game.snapshot();
  assert.equal(start.practiceMode, true);
  assert.ok(start.stages.every(({ players }) => players.w.canOpen && !players.b.canOpen));
  for (const id of ["end", "middle", "opening"]) assert.equal(game.open(id), true);
  const opened = game.snapshot();
  assert.equal(opened.turn, "w");
  assert.equal(opened.round, start.round);
  assert.equal(opened.boards.length, 4);
  assert.ok(opened.stages.every(({ players }) => players.w.opened && players.w.count === 0));
  assert.equal(game.open("opening"), false);
  play(game, "e2e4");
  assert.ok(game.snapshot().stages.every(({ players }) => players.b.canOpen));
  game.setPracticeMode(false);
  assert.equal(game.open("opening"), false);
  game.setPracticeMode(true);
  assert.equal(game.open("opening"), true);
  assert.equal(game.undo(), true);
  game.reset();
  assert.equal(game.snapshot().practiceMode, true);
  assert.equal(game.open("end"), true);
});

test("two personally lost pawns unlock a free neutral field and a personal reinforcement", () => {
  const game = new MovingChess();
  assert.equal(game.open("opening"), false);
  play(game, "e2e4", "d7d5", "e4d5");
  assert.equal(stage(game.snapshot(), "opening", "b").canOpen, false);
  play(game, "c7c6", "d5c6");
  const before = game.snapshot();
  assert.equal(stage(before, "opening", "w").count, 0);
  assert.equal(stage(before, "opening", "b").count, 2);
  assert.equal(stage(before, "opening", "b").canOpen, true);
  assert.equal(game.open("opening"), true);
  const opened = game.snapshot();
  assert.equal(opened.turn, "b");
  assert.equal(opened.round, before.round);
  const { reinforcement } = opened.history.at(-1);
  assert.notEqual(reinforcement, "b-opening:4");
  assert.deepEqual(opened.pieces[reinforcement], { side: "b", type: "n" });
  const [main, firstField] = opened.boards;
  assert.equal(firstField.x, main.x + main.width);
  assert.equal(firstField.y, main.y);
  assert.ok(game.movesFrom(reinforcement).some(({ to }) => to.startsWith("b-opening:")));
  assert.equal(game.open("opening"), false);
  assert.ok(opened.joins.some((id) => id.startsWith("b-opening")));
  assert.equal(opened.nextJoins.length, 0);

  move(game, "h7h6");
  assert.equal(game.snapshot().step, "reserve");
  assert.equal(game.endTurn("b-opening", 3), true);
  const waiting = game.snapshot();
  assert.equal(waiting.turn, "w");
  assert.deepEqual(waiting.pending, { id: "b-opening", location: "오른쪽 위 모서리" });
  assert.deepEqual(waiting.boards.map(({ x, y }) => [x, y]), opened.boards.map(({ x, y }) => [x, y]));
  assert.deepEqual(waiting.pieces[reinforcement], opened.pieces[reinforcement]);
  play(game, "g1f3");
  const corner = game.snapshot();
  assert.equal(corner.pending, null);
  assert.equal(corner.joins.length, 0);
  assert.deepEqual(corner.boards.map(({ x, y }) => [x, y]), waiting.boards.map(({ nextX, nextY }) => [nextX, nextY]));
  assert.equal(corner.turn, "b");
  const hop = game.movesFrom(reinforcement).find(({ to }) => to.startsWith("b-opening:"));
  assert.ok(hop);
  assert.equal(game.play(reinforcement, hop.to), true);
  assert.deepEqual(game.snapshot().pieces[hop.to], { side: "b", type: "n" });
  assert.equal(game.undo(), true);
  assert.equal(game.undo(), true);
  assert.equal(game.undo(), true);
  assert.equal(game.undo(), true);
  assert.equal(game.undo(), true);
  assert.deepEqual(game.snapshot(), before);
});

test("white opens beside the white ranks and keeps the move", () => {
  const game = new MovingChess();
  play(game, "e2e4", "d7d5", "f2f3", "d5e4", "a2a3", "e4f3");
  assert.equal(game.open("opening"), true);
  const state = game.snapshot();
  const [main, field] = state.boards;
  assert.equal(field.x + field.width, main.x);
  assert.equal(field.y + field.width, main.y + main.width);
  assert.equal(state.turn, "w");
  const { reinforcement } = state.history.at(-1);
  assert.ok(game.movesFrom(reinforcement).some(({ to }) => to.startsWith("w-opening:")));
});

test("five personal losses unlock the middle field and counters stay separate", () => {
  const game = new MovingChess(layout({ h1: "wk", h8: "bk", a8: "br", h2: "wn", a7: "wp", a6: "wp",
    a5: "wb", a4: "wn", a3: "wr" }));
  play(game, "h2f3", "a8a7", "f3h2", "a7a6", "h2f3", "a6a5", "f3h2", "a5a4");
  assert.equal(stage(game.snapshot(), "middle", "w").count, 4);
  assert.equal(game.open("middle"), false);
  play(game, "h2f3", "a4a3");
  assert.equal(stage(game.snapshot(), "middle", "w").count, 5);
  assert.equal(stage(game.snapshot(), "middle", "b").count, 0);
  assert.equal(game.open("middle"), true);
  assert.deepEqual(game.snapshot().pieces["w-middle:4"], { side: "w", type: "r" });
  assert.deepEqual(game.snapshot().boards.find(({ id }) => id === "w-middle").holes, [0, 2, 6, 8]);
  const rookTargets = game.movesFrom("w-middle:4").map(({ to }) => to);
  for (const direction of [1, 3, 5, 7]) assert.ok(rookTargets.includes(`w-middle:${direction}`));
  assert.equal(game.open("opening"), true);
  const { turn, boards } = game.snapshot();
  assert.equal(turn, "w");
  assert.deepEqual(boards.slice(1).map(({ x, y }) => [x, y]), [[2, 10], [13, 10]]);
});

test("the opponent can enter an opened field and travel with it", () => {
  const game = new MovingChess(layout({ a1: "wk", a8: "bk", h7: "wn", d4: "wr", d5: "bp", d6: "bp" }));
  play(game, "d4d5", "a8b8", "d5d6");
  assert.equal(game.open("opening"), true);
  play(game, "b8a8");
  assert.ok(game.movesFrom(square("h7")).some(({ to }) => to === "b-opening:7"));
  assert.equal(game.play(square("h7"), "b-opening:7"), true);
  move(game, "a8b8");
  assert.equal(game.endTurn("b-opening", 3), true);
  play(game, "d6c6");
  assert.deepEqual(game.snapshot().pieces["b-opening:7"], { side: "w", type: "n" });
  assert.equal(game.snapshot().joins.length, 0);
});

test("all six fields can occupy distinct slots around the fixed main board", () => {
  const game = new MovingChess();
  const { stages } = game.snapshot();
  const fields = ["w", "b"].flatMap((side, index) => stages.map(({ id }, stage) => ({
    id: `${side}-${id}`, side, stage, slot: index * 3 + stage,
  })));
  const faces = new Set();
  for (let offset = 0; offset < 12; offset += 1) {
    const arena = makeArena(fields.map((field) => ({ ...field, slot: (field.slot + offset) % 12 })));
    assert.equal(arena.byId.size, arena.byPoint.size);
    for (const board of arena.boards) {
      assert.ok(board.x >= 0 && board.y >= 0 && board.x + board.width <= 18 && board.y + board.width <= 18);
    }
    const [main, field] = arena.boards;
    const { x, y } = field;
    if (y === main.y - 3 && x >= main.x && x < main.x + 8) faces.add("north");
    if (y === main.y + 8 && x >= main.x && x < main.x + 8) faces.add("south");
    if (x === main.x - 3 && y >= main.y && y < main.y + 8) faces.add("west");
    if (x === main.x + 8 && y >= main.y && y < main.y + 8) faces.add("east");
  }
  assert.equal(faces.size, 4);
  play(game, "e2e4");
  assert.deepEqual(game.snapshot().boards[0], {
    ...makeArena([]).boards[0], nextX: makeArena([]).boards[0].x, nextY: makeArena([]).boards[0].y,
  });
});

test("reservations preserve the destination, move once at the owner's turn and can be undone", () => {
  const game = new MovingChess();
  game.setPracticeMode(true);
  assert.equal(game.open("opening"), true);
  assert.equal(game.endTurn("w-opening", 11), false);
  move(game, "e2e4");
  const reserve = game.snapshot();
  assert.equal(reserve.step, "reserve");
  assert.equal(reserve.turn, "w");
  assert.deepEqual(reserve.movable, []);
  assert.equal(game.open("end"), false);
  assert.equal(game.endTurn("w-opening", 7), false);
  assert.equal(game.endTurn("w-opening", 11), true);
  assert.deepEqual(game.snapshot().pending, { id: "w-opening", location: "왼쪽 위편" });
  assert.equal(game.undo(), true);
  assert.deepEqual(game.snapshot(), reserve);
  assert.equal(game.endTurn("w-opening", 11), true);
  assert.equal(game.open("opening"), true);
  assert.equal(game.open("middle"), true);
  const middle = game.snapshot().boards.find(({ id }) => id === "b-middle");
  assert.deepEqual([middle.x, middle.y], [10, 2]);
  move(game, "d7d5");
  assert.equal(game.endTurn("w-opening", 9), false);
  assert.equal(game.endTurn("b-opening", 5), true);
  const white = game.snapshot();
  assert.equal(white.turn, "w");
  assert.deepEqual(white.pending, { id: "b-opening", location: "오른쪽 아래편" });
  assert.equal(white.boards.find(({ id }) => id === "w-opening").y, 5);
  assert.equal(white.boards.find(({ id }) => id === "b-opening").y, 5);
  play(game, "e4e5");
  const black = game.snapshot();
  assert.equal(black.turn, "b");
  assert.equal(black.pending, null);
  assert.equal(black.boards.find(({ id }) => id === "w-opening").y, 5);
  assert.equal(black.boards.find(({ id }) => id === "b-opening").y, 10);
});

test("the opponent must respond to a check forecast from a reserved field", () => {
  const game = new MovingChess(layout({ h1: "wk", a7: "bk", h2: "wp", h7: "bp" }));
  game.setPracticeMode(true);
  assert.equal(game.open("middle"), true);
  move(game, "h2h3");
  assert.equal(game.endTurn("w-middle", 11), true);
  const threatened = game.snapshot();
  assert.equal(threatened.checkedSquare, null);
  assert.equal(threatened.scheduledCheck, true);
  assert.equal(game.play(square("h7"), square("h6")), false);
  play(game, "a7a8");
  assert.equal(game.snapshot().turn, "w");
  assert.equal(game.snapshot().pending, null);
});

test("the turn highlight lists only pieces with legal moves", () => {
  const game = new MovingChess();
  const initial = game.snapshot();
  assert.equal(initial.movable.length, 10);
  assert.ok(initial.movable.includes(square("g1")));
  assert.ok(!initial.movable.includes(square("a1")));
  assert.ok(initial.movable.every((id) => initial.pieces[id].side === "w" && game.movesFrom(id).length));
  play(game, "e2e4");
  const next = game.snapshot();
  assert.equal(next.movable.length, 10);
  assert.ok(next.movable.every((id) => next.pieces[id].side === "b" && game.movesFrom(id).length));
  assert.equal(game.undo(), true);
  assert.deepEqual(game.snapshot().movable, initial.movable);
});

test("a player's own promotion unlocks the end field on their next turn", () => {
  const game = new MovingChess(layout({ a1: "wk", e8: "bk", h7: "wp" }));
  assert.equal(game.play(square("h7"), square("h8")), false);
  assert.deepEqual(game.movesFrom(square("h7")).filter(({ to }) => to === square("h8")).map(({ promotion }) => promotion),
    ["q", "r", "b", "n"]);
  play(game, "h7h8n");
  assert.equal(stage(game.snapshot(), "end", "w").count, 1);
  assert.equal(stage(game.snapshot(), "end", "b").count, 0);
  assert.equal(game.open("end"), false);
  play(game, "e8e7");
  assert.equal(game.open("end"), true);
  assert.deepEqual(game.snapshot().pieces["w-end:4"], { side: "w", type: "q" });
});

test("castling, en passant and checkmate still work on the main board", () => {
  const game = new MovingChess();
  play(game, "e2e4", "a7a6", "e4e5", "d7d5", "e5d6");
  assert.equal(game.snapshot().pieces[square("d5")], undefined);
  assert.equal(stage(game.snapshot(), "opening", "b").count, 1);
  game.reset();
  play(game, "e2e4", "a7a6", "g1f3", "a6a5", "f1c4", "b7b6");
  const castle = game.movesFrom(square("e1")).find(({ to }) => to === square("g1"));
  assert.deepEqual(castle.rook, { from: square("h1"), to: square("f1") });
  play(game, "e1g1");
  assert.equal(game.snapshot().pieces[square("f1")].type, "r");
  game.reset();
  play(game, "f2f3", "e7e5", "g2g4", "d8h4");
  assert.deepEqual(game.snapshot().outcome, { winner: "b" });
});
