import { describe, it } from 'node:test';
import assert from 'node:assert';
import { registerDiceHandlers } from '../handlers/diceHandler.js';
import { EVENTS } from '../../shared/protocol.js';

function createMockContext(roomId = 'test-dice-room') {
  const listeners = {};
  const emitted = [];
  const socket = {
    id: 'sock-1',
    roomId,
    on(event, handler) {
      listeners[event] = handler;
    },
  };
  const io = {
    to(targetRoom) {
      return {
        emit(event, payload) {
          emitted.push({ targetRoom, event, payload });
        },
      };
    },
  };
  const registry = {
    users: new Map([['sock-1', { id: 'sock-1', name: 'Tester', color: '#4f46e5' }]]),
  };
  const roomManager = {
    getRoom(id) {
      return id === roomId ? registry : null;
    },
  };

  registerDiceHandlers(io, socket, roomManager);
  return { listeners, emitted };
}

describe('diceHandler modifier and totalSum behavior', () => {
  it('clamps out-of-range modifiers and includes modifier in d20 totalSum', () => {
    const { listeners, emitted } = createMockContext();

    listeners[EVENTS.DICE_ROLL]({
      d20: { count: 1, mode: 'normal' },
      dice: [],
      modifier: 150,
    });

    assert.strictEqual(emitted.length, 1);
    const payload = emitted[0].payload;
    assert.strictEqual(emitted[0].event, EVENTS.DICE_ROLLED);
    assert.strictEqual(payload.modifier, 99);
    const d20Kept = payload.d20.rolls[0].kept;
    assert.ok(d20Kept >= 1 && d20Kept <= 20);
    assert.strictEqual(payload.totalSum, d20Kept + 99);
  });

  it('supports negative modifiers across d20 + dice pools and clamps -99 floor', () => {
    const { listeners, emitted } = createMockContext();

    listeners[EVENTS.DICE_ROLL]({
      d20: { count: 2, mode: 'advantage' },
      dice: [{ type: 6, count: 2 }],
      modifier: -150,
    });

    assert.strictEqual(emitted.length, 1);
    const payload = emitted[0].payload;
    assert.strictEqual(payload.modifier, -99);
    const d20Sum = payload.d20.rolls.reduce((s, r) => s + r.kept, 0);
    const poolSum = payload.dice[0].sum;
    assert.strictEqual(payload.totalSum, d20Sum + poolSum - 99);
  });

  it('defaults invalid modifier to 0 and ignores empty roll requests', () => {
    const { listeners, emitted } = createMockContext();

    listeners[EVENTS.DICE_ROLL]({ d20: { count: 0 }, dice: [], modifier: 5 });
    assert.strictEqual(emitted.length, 0);

    listeners[EVENTS.DICE_ROLL]({ d20: { count: 0 }, dice: [{ type: 8, count: 1 }], modifier: 'bad' });
    assert.strictEqual(emitted.length, 1);
    assert.strictEqual(emitted[0].payload.modifier, 0);
    assert.strictEqual(emitted[0].payload.totalSum, emitted[0].payload.dice[0].sum);
  });
});
