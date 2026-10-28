import { describe, it, expect } from 'vitest';
import { terminalName, terminalMatchesSession, pickSessionTerminal } from '../src/core/terminalName';

const ID = '713deb40-c33a-4e58-a0ff-5a75e1a50e51';

describe('terminalName — stable identity for a session terminal', () => {
  it('embeds the short session id so the terminal survives label changes', () => {
    expect(terminalName('Arreglar heatmap', ID)).toBe('Laia · Arreglar heatmap · 713deb40');
  });

  it('matches by id regardless of the label (AI title arrived, /rename, own label)', () => {
    expect(terminalMatchesSession('Laia · Arreglar heatmap · 713deb40', ID)).toBe(true);
    expect(terminalMatchesSession('Laia · otro nombre · 713deb40', ID)).toBe(true);
    expect(terminalMatchesSession('Laia · Arreglar heatmap · 713deb40', 'aaaaaaaa-0000')).toBe(false);
  });

  it('still adopts legacy terminals named with the exact label and no id', () => {
    expect(terminalMatchesSession('Laia · Arreglar heatmap', ID, 'Arreglar heatmap')).toBe(true);
    expect(terminalMatchesSession('Laia · Arreglar heatmap', ID, 'Otro')).toBe(false);
  });

  it('does not match foreign terminals', () => {
    expect(terminalMatchesSession('zsh', ID)).toBe(false);
    expect(terminalMatchesSession('Laia · proj (new)', ID)).toBe(false);
  });

  it('pickSessionTerminal returns the single matching terminal and never creates duplicates', () => {
    const names = ['zsh', 'Laia · viejo · 713deb40', 'Laia · otro · 99999999'];
    expect(pickSessionTerminal(names, ID)).toBe(1);
    expect(pickSessionTerminal(['zsh'], ID)).toBe(-1);
  });
});
