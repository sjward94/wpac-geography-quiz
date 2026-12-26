import { describe, it, expect } from 'vitest';
import { standingText } from '../../app/js/ui/MenuView.js';

describe('standingText', () => {
  it('shows your rank when you are on the board', () => {
    expect(standingText({ rank: 3, players: 9 })).toBe("You're #3 of 9 this week");
  });

  it('invites you in when you are not on it yet', () => {
    expect(standingText({ rank: null, players: 1 })).toBe("1 player this week · see who's on top");
    expect(standingText({ rank: null, players: 4 })).toBe("4 players this week · see who's on top");
  });

  it("tells you yesterday's score is waiting", () => {
    expect(standingText({ unposted: true })).toBe("Yesterday's score isn't posted yet");
  });

  it('says so when the board is empty', () => {
    expect(standingText({ rank: null, players: 0 })).toBe('No scores yet. Be first');
  });
});
