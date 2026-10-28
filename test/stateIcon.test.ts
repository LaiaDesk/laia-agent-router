import { describe, it, expect } from 'vitest';
import { stateIconSpec } from '../src/core/stateIcon';

describe('stateIconSpec', () => {
  it('working ALWAYS spins green, even when the session is focused (frozen)', () => {
    for (const frozen of [false, true]) {
      const spec = stateIconSpec('working', { blinkOn: false, frozen, archived: false });
      expect(spec.codicon).toBe('sync~spin');
      expect(spec.color).toBe('green');
    }
  });

  it('awaiting blinks yellow: filled while blinkOn, outline otherwise', () => {
    expect(stateIconSpec('awaiting', { blinkOn: true, frozen: false, archived: false })).toEqual({
      codicon: 'circle-filled',
      color: 'yellow',
    });
    expect(stateIconSpec('awaiting', { blinkOn: false, frozen: false, archived: false })).toEqual({
      codicon: 'circle-outline',
      color: 'yellow',
    });
  });

  it('a frozen attention state stays solid (no blink) so the focused topic does not flash', () => {
    expect(stateIconSpec('awaiting', { blinkOn: false, frozen: true, archived: false }).codicon).toBe('circle-filled');
    expect(stateIconSpec('blocked', { blinkOn: false, frozen: true, archived: false }).codicon).toBe('circle-filled');
  });

  it('blocked blinks red', () => {
    expect(stateIconSpec('blocked', { blinkOn: true, frozen: false, archived: false })).toEqual({
      codicon: 'circle-filled',
      color: 'red',
    });
  });

  it('idle is a colourless outline circle', () => {
    expect(stateIconSpec('idle', { blinkOn: true, frozen: false, archived: false })).toEqual({
      codicon: 'circle-outline',
      color: null,
    });
  });

  it('archived overrides everything with the archive icon', () => {
    expect(stateIconSpec('working', { blinkOn: false, frozen: false, archived: true })).toEqual({
      codicon: 'archive',
      color: null,
    });
  });
});
