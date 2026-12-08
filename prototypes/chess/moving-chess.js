const MovingChessRules = (() => {
  "use strict";

  const MAIN = "main";
  const MAIN_POSITION = [5, 5];
  const STAGES = [
    { id: "opening", name: "오프닝", field: "부유 군도", counter: "pawns", target: 2, reward: "n", holes: [2, 6] },
    { id: "middle", name: "미들", field: "협곡 요새", counter: "pieces", target: 5, reward: "r", holes: [0, 2, 6, 8] },
    { id: "end", name: "엔드", field: "수정 성채", counter: "promotions", target: 1, reward: "q", holes: [] },
  ];
  const BACK_RANK = "rnbqkbnr";
  const PROMOTIONS = ["q", "r", "b", "n"];
  const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const AROUND = [...STRAIGHT, ...DIAGONAL];
  const KNIGHT = [[2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]];
  const PATTERNS = { r: [STRAIGHT, 15], b: [DIAGONAL, 15], q: [AROUND, 15], k: [AROUND, 1], n: [KNIGHT, 1] };
  const OTHER = { w: "b", b: "w" };
  const FIELD_ROUTE = [[-3, -3], [0, -3], [5, -3], [8, -3], [8, 0], [8, 5],
    [8, 8], [5, 8], [0, 8], [-3, 8], [-3, 5], [-3, 0]];
  const SLOT_NAMES = ["왼쪽 위 모서리", "위쪽 왼편", "위쪽 오른편", "오른쪽 위 모서리", "오른쪽 위편", "오른쪽 아래편",
    "오른쪽 아래 모서리", "아래쪽 오른편", "아래쪽 왼편", "왼쪽 아래 모서리", "왼쪽 아래편", "왼쪽 위편"];
  const ENTRY_SLOTS = { w: [10, 5, 8, 7, 9, 6], b: [4, 11, 2, 1, 3, 0] };

  const key = (board, index) => `${board}:${index}`;
  const findTile = (arena, x, y) => arena.byPoint.get(`${x},${y}`);
  const ringSlot = (slot) => (slot + FIELD_ROUTE.length) % FIELD_ROUTE.length;
  const letter = (column) => "abcdefgh"[column];
  const homeRow = (side) => side === "w" ? 7 : 0;

  function piece(side, type, original = true) {
    return { side, type, original, moved: false };
  }

  function startingPieces() {
    const cells = new Map();
    for (const side of ["w", "b"]) {
      const back = homeRow(side) * 8;
      const front = side === "w" ? 48 : 8;
      for (let column = 0; column < 8; column += 1) {
        cells.set(key(MAIN, back + column), piece(side, BACK_RANK[column]));
        cells.set(key(MAIN, front + column), piece(side, "p"));
      }
    }
    return cells;
  }

  function makeArena(fields) {
    const byId = new Map();
    const byPoint = new Map();
    function addBoard(id, width, x, y, holes) {
      for (let index = 0; index < width * width; index += 1) {
        if (holes.includes(index)) continue;
        const tile = { id: key(id, index), board: id, index, x: x + index % width, y: y + Math.floor(index / width) };
        byId.set(tile.id, tile);
        byPoint.set(`${tile.x},${tile.y}`, tile);
      }
    }
    const [mainX, mainY] = MAIN_POSITION;
    const boards = [{ id: MAIN, name: "본판", width: 8, x: mainX, y: mainY, holes: [] }];
    for (const field of fields) {
      const stage = STAGES[field.stage];
      const [dx, dy] = FIELD_ROUTE[field.slot];
      const holes = field.side === "w" ? stage.holes : stage.holes.map((index) => 8 - index);
      boards.push({ id: field.id, name: stage.field, width: 3, x: mainX + dx, y: mainY + dy, holes });
    }
    for (const board of boards) addBoard(board.id, board.width, board.x, board.y, board.holes);
    return { byId, byPoint, boards };
  }

  function* pawnTargets(state, arena, from, unit, attacksOnly) {
    const origin = arena.byId.get(from);
    const step = unit.side === "w" ? -1 : 1;
    for (const dx of [-1, 1]) {
      const diagonal = findTile(arena, origin.x + dx, origin.y + step);
      if (!diagonal) continue;
      const victim = state.pieces.get(diagonal.id);
      if (attacksOnly || victim?.side === OTHER[unit.side]) yield { to: diagonal.id };
      else if (!victim && diagonal.id === state.enPassant?.to) {
        yield { to: diagonal.id, capture: state.enPassant.pawn };
      }
    }
    if (attacksOnly) return;
    const ahead = findTile(arena, origin.x, origin.y + step);
    if (!ahead || state.pieces.has(ahead.id)) return;
    yield { to: ahead.id };
    const mainStart = unit.side === "w" ? 6 : 1;
    if (origin.board === MAIN && !unit.moved && Math.floor(origin.index / 8) === mainStart) {
      const far = findTile(arena, origin.x, origin.y + 2 * step);
      if (far && !state.pieces.has(far.id)) yield { to: far.id, passed: ahead.id };
    }
  }

  function* targets(state, arena, from, unit, attacksOnly = false) {
    if (unit.type === "p") {
      yield* pawnTargets(state, arena, from, unit, attacksOnly);
      return;
    }
    const origin = arena.byId.get(from);
    const [directions, limit] = PATTERNS[unit.type];
    for (const [dx, dy] of directions) {
      for (let step = 1; step <= limit; step += 1) {
        const tile = findTile(arena, origin.x + step * dx, origin.y + step * dy);
        if (!tile) break;
        const occupant = state.pieces.get(tile.id);
        if (attacksOnly || occupant?.side !== unit.side) yield { to: tile.id };
        if (occupant) break;
      }
    }
  }

  function kingInCheck(state, arena, side) {
    let king;
    for (const [id, unit] of state.pieces) {
      if (unit.type === "k" && unit.side === side) king = id;
    }
    for (const [from, unit] of state.pieces) {
      if (unit.side === side) continue;
      for (const { to } of targets(state, arena, from, unit, true)) {
        if (to === king) return king;
      }
    }
    return null;
  }

  function movePieces(state, move) {
    const pieces = new Map(state.pieces);
    const unit = pieces.get(move.from);
    const capturedAt = move.capture ?? move.to;
    const captured = pieces.get(capturedAt);
    pieces.delete(move.from);
    pieces.delete(capturedAt);
    pieces.set(move.to, { ...unit, type: move.promotion ?? unit.type, moved: true });
    if (move.rook) {
      pieces.set(move.rook.to, { ...pieces.get(move.rook.from), moved: true });
      pieces.delete(move.rook.from);
    }
    return { ...state, pieces, captured };
  }

  function* castles(state, arena, from, unit) {
    const offset = homeRow(unit.side) * 8;
    if (unit.moved || from !== key(MAIN, offset + 4) || kingInCheck(state, arena, unit.side)) return;
    for (const [corner, step] of [[0, -1], [7, 1]]) {
      const rookFrom = key(MAIN, offset + corner);
      const rook = state.pieces.get(rookFrom);
      if (rook?.type !== "r" || rook.side !== unit.side || rook.moved || !rook.original) continue;
      const between = step < 0 ? [1, 2, 3] : [5, 6];
      if (between.some((column) => state.pieces.has(key(MAIN, offset + column)))) continue;
      const transit = key(MAIN, offset + 4 + step);
      if (!kingInCheck(movePieces(state, { from, to: transit }), arena, unit.side)) {
        yield { to: key(MAIN, offset + 4 + step * 2), rook: { from: rookFrom, to: transit } };
      }
    }
  }

  function* legalMoves(state, current, afterShift, from) {
    const unit = state.pieces.get(from);
    if (!unit || unit.side !== state.turn) return;
    const candidates = [...targets(state, current, from, unit)];
    if (unit.type === "k") candidates.push(...castles(state, current, from, unit));
    for (const candidate of candidates) {
      if (state.pieces.get(candidate.to)?.type === "k") continue;
      const move = { ...candidate, from };
      const moved = movePieces(state, move);
      if (kingInCheck(moved, current, unit.side) ||
          (current !== afterShift && kingInCheck(moved, afterShift, unit.side))) continue;
      const destination = current.byId.get(move.to);
      if (unit.type === "p" && destination.board === MAIN &&
          Math.floor(destination.index / 8) === homeRow(OTHER[unit.side])) {
        for (const promotion of PROMOTIONS) yield { ...move, promotion };
      } else {
        yield move;
      }
    }
  }

  function arenaPair(state) {
    const current = makeArena(state.fields);
    const incoming = state.orders[OTHER[state.turn]];
    const upcoming = incoming ? makeArena(moveField(state.fields, incoming)) : current;
    return { current, upcoming };
  }

  function moveField(fields, order) {
    if (!order) return fields;
    return fields.map((field) => field.id === order.id ? { ...field, slot: order.slot } : field);
  }

  function occupiedSlots(state) {
    const occupied = new Set(state.fields.map(({ slot }) => slot));
    for (const order of Object.values(state.orders)) {
      if (order) occupied.add(order.slot);
    }
    return occupied;
  }

  function reservationOptions(state) {
    const occupied = occupiedSlots(state);
    return state.fields.flatMap((field) => {
      if (field.side !== state.turn) return [];
      const slots = [ringSlot(field.slot - 1), ringSlot(field.slot + 1)].filter((slot) => !occupied.has(slot));
      return slots.length ? [{ id: field.id, name: STAGES[field.stage].field, slots }] : [];
    });
  }

  function finishTurn(state, order) {
    const turn = OTHER[state.turn];
    const incoming = state.orders[turn];
    const history = [...state.history];
    if (order) {
      const field = state.fields.find(({ id }) => id === order.id);
      history.push({ side: state.turn, reserved: STAGES[field.stage].field, position: SLOT_NAMES[order.slot] });
    }
    if (incoming) {
      const field = state.fields.find(({ id }) => id === incoming.id);
      history.push({ side: turn, arrived: STAGES[field.stage].field, position: SLOT_NAMES[incoming.slot] });
    }
    return { ...state, turn, step: "move", ply: state.ply + 1, history, fields: moveField(state.fields, incoming),
      orders: { [state.turn]: order, [turn]: null } };
  }

  function canMove(state, { current, upcoming }) {
    for (const from of state.pieces.keys()) {
      if (!legalMoves(state, current, upcoming, from).next().done) return true;
    }
    return false;
  }

  function reinforcementTile(arena, id, type) {
    if (type !== "n") return key(id, 4);
    const { x, y, width } = arena.boards[0];
    const edgeDistance = (tile) => Math.max(x - tile.x, 0, tile.x - x - width + 1) +
      Math.max(y - tile.y, 0, tile.y - y - width + 1);
    const centerOffset = (tile) => Math.abs(Math.floor(tile.index / 3) - 1) + Math.abs(tile.index % 3 - 1);
    const candidates = [...arena.byId.values()].filter((tile) => tile.board === id &&
      KNIGHT.some(([dx, dy]) => findTile(arena, tile.x + dx, tile.y + dy)?.board === id));
    candidates.sort((first, second) => edgeDistance(first) - edgeDistance(second) || centerOffset(first) - centerOffset(second));
    return candidates[0].id;
  }

  function openedState(state, stageIndex, practiceMode) {
    const side = state.turn;
    const stage = STAGES[stageIndex];
    const id = `${side}-${stage.id}`;
    if (!practiceMode && state.counters[side][stage.counter] < stage.target) return null;
    if (state.fields.some((field) => field.id === id)) return null;
    const occupied = occupiedSlots(state);
    const entry = ENTRY_SLOTS[side].find((slot) => !occupied.has(slot));
    if (entry === undefined) return null;
    const field = { id, side, stage: stageIndex, slot: entry };
    const fields = [...state.fields, field];
    const reinforcement = reinforcementTile(makeArena(fields), id, stage.reward);
    const pieces = new Map(state.pieces);
    pieces.set(reinforcement, piece(side, stage.reward, false));
    const history = [...state.history, { side, field: stage.field, reward: stage.reward, reinforcement }];
    return { ...state, pieces, fields, history };
  }

  function joins(arena) {
    const connected = new Set();
    for (const tile of arena.byId.values()) {
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const neighbor = findTile(arena, tile.x + dx, tile.y + dy);
        if (!neighbor || tile.board === neighbor.board) continue;
        connected.add(tile.id);
        connected.add(neighbor.id);
      }
    }
    return [...connected];
  }

  function reservationPreviews(state) {
    if (state.step !== "reserve") return [];
    const nextFields = moveField(state.fields, state.orders[OTHER[state.turn]]);
    return reservationOptions(state).map(({ id, name, slots }) => ({
      id, name,
      destinations: slots.map((slot) => {
        const projection = makeArena(moveField(nextFields, { id, slot }));
        const { x, y } = projection.boards.find((board) => board.id === id);
        return { slot, label: SLOT_NAMES[slot], x, y, joins: joins(projection) };
      }),
    }));
  }

  function cellName(arena, id) {
    const { board, index } = arena.byId.get(id);
    return board === MAIN ? `${letter(index % 8)}${8 - Math.floor(index / 8)}` :
      `${board.startsWith("w") ? "백" : "흑"} ${arena.boards.find((entry) => entry.id === board).name} ${letter(index % 3)}${3 - Math.floor(index / 3)}`;
  }

  class MovingChess {
    #state;
    #arenas;
    #moves;
    #undo;
    #checked;
    #scheduledCheck;
    #outcome;
    #initialPieces;
    #practiceMode = false;

    constructor(initialPieces = startingPieces()) {
      this.#initialPieces = new Map([...initialPieces].map(([id, unit]) => [id, { ...unit }]));
      this.reset();
    }

    reset() {
      this.#undo = [];
      this.#state = {
        pieces: new Map(this.#initialPieces), fields: [], ply: 0, turn: "w", step: "move", orders: { w: null, b: null },
        enPassant: null, history: [], lastMove: null,
        counters: { w: { pawns: 0, pieces: 0, promotions: 0 }, b: { pawns: 0, pieces: 0, promotions: 0 } },
      };
      this.#evaluate();
    }

    setPracticeMode(enabled) {
      this.#practiceMode = enabled;
      this.#evaluate();
    }

    #evaluate() {
      const state = this.#state;
      this.#arenas = arenaPair(state);
      const { current, upcoming } = this.#arenas;
      this.#moves = new Map();
      this.#checked = null;
      this.#scheduledCheck = false;
      this.#outcome = null;
      if (state.step === "reserve") return;
      for (const [from, unit] of state.pieces) {
        if (unit.side !== state.turn) continue;
        const moves = [...legalMoves(state, current, upcoming, from)];
        if (moves.length) this.#moves.set(from, moves);
      }
      this.#checked = kingInCheck(state, current, state.turn);
      this.#scheduledCheck = current !== upcoming && Boolean(kingInCheck(state, upcoming, state.turn));
      if (this.#moves.size || STAGES.some((_, index) => this.#playableOpening(index))) return;
      this.#outcome = { winner: this.#checked || this.#scheduledCheck ? OTHER[state.turn] : null };
    }

    #playableOpening(index) {
      if (this.#state.step !== "move") return null;
      const next = openedState(this.#state, index, this.#practiceMode);
      return next && canMove(next, arenaPair(next)) ? next : null;
    }

    #commit(next) {
      this.#undo.push(this.#state);
      this.#state = next;
      this.#evaluate();
    }

    open(stageId) {
      const index = STAGES.findIndex((stage) => stage.id === stageId);
      if (this.#outcome || index < 0) return false;
      const next = this.#playableOpening(index);
      if (!next) return false;
      this.#commit(next);
      return true;
    }

    movesFrom(from) {
      if (this.#outcome) return [];
      return (this.#moves.get(from) ?? []).map(({ to, promotion, capture, rook }) => {
        const captureAt = capture ?? (this.#state.pieces.has(to) ? to : null);
        return { to, promotion, capture: Boolean(captureAt), captureAt, rook: rook && { ...rook } };
      });
    }

    play(from, to, promotion) {
      const state = this.#state;
      const side = state.turn;
      if (this.#outcome) return false;
      const move = this.#moves.get(from)?.find((candidate) => candidate.to === to && candidate.promotion === promotion);
      if (!move) return false;
      const { pieces, captured } = movePieces(state, move);
      const counters = { w: { ...state.counters.w }, b: { ...state.counters.b } };
      if (captured?.original) {
        counters[captured.side].pieces += 1;
        if (captured.type === "p") counters[captured.side].pawns += 1;
      }
      if (promotion) counters[side].promotions += 1;
      const arena = this.#arenas.current;
      const record = { side, from: cellName(arena, from), to: cellName(arena, to), capture: Boolean(captured), promotion };
      const next = {
        ...state, pieces, counters, step: "reserve",
        enPassant: move.passed ? { to: move.passed, pawn: to } : null,
        history: [...state.history, record], lastMove: { from, to },
      };
      this.#commit(reservationOptions(next).length ? next : finishTurn(next, null));
      return true;
    }

    endTurn(fieldId = null, slot = null) {
      const state = this.#state;
      if (state.step !== "reserve") return false;
      let order = null;
      if (fieldId !== null) {
        const field = reservationOptions(state).find(({ id }) => id === fieldId);
        if (!field?.slots.includes(slot)) return false;
        order = { id: fieldId, slot };
      }
      this.#commit(finishTurn(state, order));
      return true;
    }

    undo() {
      if (!this.#undo.length) return false;
      this.#state = this.#undo.pop();
      this.#evaluate();
      return true;
    }

    snapshot() {
      const { current, upcoming } = this.#arenas;
      const { pieces, fields, ply, turn, step, orders, counters, history, lastMove } = this.#state;
      const pending = orders[OTHER[turn]];
      return {
        turn, step, round: Math.floor(ply / 2) + 1, checkedSquare: this.#checked, scheduledCheck: this.#scheduledCheck,
        pending: pending && { id: pending.id, location: SLOT_NAMES[pending.slot] },
        reservationOptions: reservationPreviews(this.#state),
        outcome: this.#outcome && { ...this.#outcome }, canUndo: this.#undo.length > 0, practiceMode: this.#practiceMode,
        boards: current.boards.map((board, index) => ({ ...board, holes: board.holes.slice(),
          nextX: upcoming.boards[index].x, nextY: upcoming.boards[index].y })),
        pieces: Object.fromEntries([...pieces].map(([id, { side, type }]) => [id, { side, type }])),
        movable: [...this.#moves.keys()],
        joins: joins(current), nextJoins: pending ? joins(upcoming) : [], lastMove: lastMove && { ...lastMove },
        history: history.map((entry) => ({ ...entry })),
        stages: STAGES.map(({ id, name, field, reward, counter, target }, index) => ({
          id, name, field, reward, target,
          players: Object.fromEntries(["w", "b"].map((side) => {
            const currentCount = counters[side][counter];
            const opened = fields.some((board) => board.id === `${side}-${id}`);
            return [side, { count: currentCount, opened, canOpen: !this.#outcome && turn === side &&
              Boolean(this.#playableOpening(index)) }];
          })),
        })),
      };
    }
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { MovingChess, makeArena };
  return { MovingChess };
})();
