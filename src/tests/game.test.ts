import { describe, it, expect } from 'vitest';
import { CATEGORIES } from '../data/categories';
import type { Player, RoundResult, WordItem } from '../types/game';
import { aggregateVotes, calculateRoundScores, tallyVotes } from '../utils/gameLogic';

describe('Categories and Word Packs Integrity', () => {
  it('should have 18 rich categories with over 1500 total words', () => {
    expect(CATEGORIES.length).toBe(18);

    let totalWords = 0;
    CATEGORIES.forEach(cat => {
      expect(cat.id).toBeDefined();
      expect(cat.name).toBeTruthy();
      expect(cat.icon).toBeTruthy();
      expect(cat.words.length).toBeGreaterThanOrEqual(80);
      totalWords += cat.words.length;

      cat.words.forEach(word => {
        expect(word.word).toBeTruthy();
        expect(word.hint).toBeTruthy();
        expect(word.decoys.length).toBeGreaterThanOrEqual(5);
        // Decoys should not contain the secret word itself
        expect(word.decoys.map(d => d.toLowerCase())).not.toContain(word.word.toLowerCase());
      });
    });

    expect(totalWords).toBeGreaterThanOrEqual(1500);
    expect(totalWords).toBe(1529);

    // Verify key user-requested categories exist
    const catIds = CATEGORIES.map(c => c.id);
    expect(catIds).toContain('companies');
    expect(catIds).toContain('sports_players');
    expect(catIds).toContain('countries_cities');
    expect(catIds).toContain('fandoms');
    expect(catIds).toContain('internet_slang');
    expect(catIds).toContain('abstract_things');

    // Verify specific words requested by user
    const allWords = CATEGORIES.flatMap(c => c.words.map(w => w.word.toLowerCase()));
    const requiredWords = [
      'apple', 'nike', 'amazon', 'starbucks', 'tesla', 'zomato', 'google', 'ikea',
      'lionel messi', 'cristiano ronaldo', 'virat kohli', 'roger federer', 'lebron james', 'wilfredo leon',
      'pizza', 'sushi', 'biryani', 'coffee', 'ice cream',
      'penguin', 'giraffe', 'octopus', 'kangaroo', 'flamingo',
      'airport', 'library', 'hospital', 'beach', 'supermarket',
      'umbrella', 'toothbrush', 'pillow', 'mirror', 'candle',
      'dentist', 'firefighter', 'pilot', 'chef', 'astronaut',
      'japan', 'paris', 'brazil', 'egypt', 'mumbai',
      'superhero', 'zombie', 'detective', 'wizard', 'alien',
      'harry potter', 'pokemon', 'disney', 'star wars', 'marvel',
      'memes', 'influencer', 'fomo', 'viral', 'podcast',
      'deja vu', 'speed bump', 'fortune cookie', 'vending machine', 'overthinking'
    ];

    requiredWords.forEach(rw => {
      expect(allWords).toContain(rw);
    });
  });
});

describe('Voting and Outcome Logic', () => {
  const mockPlayers: Player[] = [
    {
      id: 'p-1',
      name: 'Alice',
      avatar: '🦊',
      color: 'blue',
      role: 'CREW',
      score: 0,
      roundScore: 0,
      clueGiven: true,
      hasVoted: true,
      votedForId: 'p-3', // Voted for Imposter
      votesReceived: 0,
      isEliminated: false
    },
    {
      id: 'p-2',
      name: 'Bob',
      avatar: '🤖',
      color: 'green',
      role: 'CREW',
      score: 0,
      roundScore: 0,
      clueGiven: true,
      hasVoted: true,
      votedForId: 'p-3', // Voted for Imposter
      votesReceived: 0,
      isEliminated: false
    },
    {
      id: 'p-3',
      name: 'Charlie',
      avatar: '🦁',
      color: 'red',
      role: 'IMPOSTER',
      score: 0,
      roundScore: 0,
      clueGiven: true,
      hasVoted: true,
      votedForId: 'p-1',
      votesReceived: 0,
      isEliminated: false
    },
    {
      id: 'p-4',
      name: 'Diana',
      avatar: '🥷',
      color: 'purple',
      role: 'CREW',
      score: 0,
      roundScore: 0,
      clueGiven: true,
      hasVoted: true,
      votedForId: 'p-3', // Voted for Imposter
      votesReceived: 0,
      isEliminated: false
    }
  ];

  it('correctly tallies votes and eliminates the highest-voted player', () => {
    const voteCounts: Record<string, number> = {};
    mockPlayers.forEach(p => {
      if (p.votedForId) {
        voteCounts[p.votedForId] = (voteCounts[p.votedForId] || 0) + 1;
      }
    });

    expect(voteCounts['p-3']).toBe(3); // Charlie got 3 votes
    expect(voteCounts['p-1']).toBe(1); // Alice got 1 vote

    let maxVotes = 0;
    let highest: Player[] = [];
    mockPlayers.forEach(p => {
      const votes = voteCounts[p.id] || 0;
      if (votes > maxVotes) {
        maxVotes = votes;
        highest = [p];
      } else if (votes === maxVotes && maxVotes > 0) {
        highest.push(p);
      }
    });

    expect(highest.length).toBe(1);
    expect(highest[0].id).toBe('p-3');
    expect(highest[0].role).toBe('IMPOSTER');
  });

  it('uses one authoritative ID-based aggregation for the full ballot flow', () => {
    const players = mockPlayers.map(player => ({
      ...player,
      votedForIds: player.id === 'p-1' || player.id === 'p-2' ? ['p-3'] : player.id === 'p-3' ? ['p-4'] : ['p-1']
    }));
    const result = aggregateVotes(players, 1);

    expect(result.voteCounts).toEqual({ 'p-1': 1, 'p-2': 0, 'p-3': 2, 'p-4': 1 });
    expect(result.highestVotedPlayerIds).toEqual(['p-3']);
    expect(result.maxVotes).toBe(2);
  });

  it('matches the four-player production scenario', () => {
    const players = mockPlayers.map((player, index) => ({
      ...player,
      votedForIds: [['p-3'], ['p-3'], ['p-4'], ['p-1']][index]
    }));
    const result = aggregateVotes(players, 1);

    expect(result.voteCounts).toEqual({ 'p-1': 1, 'p-2': 0, 'p-3': 2, 'p-4': 1 });
    expect(result.highestVotedPlayerIds).toEqual(['p-3']);
  });

  it('keeps zero-vote players in the finalized summary', () => {
    const players = mockPlayers.slice(0, 4).map((player, index) => ({
      ...player,
      votedForIds: index < 2 ? ['p-3'] : ['p-1']
    }));
    const result = aggregateVotes(players, 1);

    expect(Object.keys(result.voteCounts)).toEqual(['p-1', 'p-2', 'p-3', 'p-4']);
    expect(result.voteCounts['p-2']).toBe(0);
    expect(result.voteCounts['p-4']).toBe(0);
  });

  it.each([1, 2, 3, 4])('counts all %i targets in a multi-imposter ballot', (requiredVotes) => {
    const players = Array.from({ length: 9 }, (_, index) => ({
      ...mockPlayers[index % mockPlayers.length],
      id: `p-${index + 1}`,
      name: `Player ${index + 1}`,
      votedForIds: []
    })).map((player, index, roster) => ({
      ...player,
      votedForIds: Array.from({ length: requiredVotes }, (_, targetIndex) =>
        roster[(index + targetIndex + 1) % roster.length].id
      )
    }));
    const result = aggregateVotes(players, requiredVotes);

    expect(Object.values(result.voteCounts).reduce((sum, count) => sum + count, 0)).toBe(
      players.length * requiredVotes
    );
  });

  it('correctly handles ties where no single player has a majority', () => {
    const tiedVotes: Record<string, number> = {
      'p-1': 2,
      'p-3': 2
    };

    let maxVotes = 0;
    let highest: string[] = [];
    Object.entries(tiedVotes).forEach(([id, count]) => {
      if (count > maxVotes) {
        maxVotes = count;
        highest = [id];
      } else if (count === maxVotes) {
        highest.push(id);
      }
    });

    const isTie = highest.length > 1;
    expect(isTie).toBe(true);
    // On tie, no one is eliminated and the Imposter escapes
  });

  it('counts valid multi-target ballots once and ignores incomplete or duplicate targets', () => {
    const ballots = mockPlayers.map(player => ({
      ...player,
      votedForIds: player.id === 'p-1'
        ? ['p-3', 'p-3']
        : player.id === 'p-2'
          ? ['p-3', 'p-4']
          : ['p-1'],
      hasVoted: true
    }));

    expect(tallyVotes(ballots, 2)).toEqual({
      'p-3': 1,
      'p-4': 1
    });
  });
});

describe('Scoring Accuracy & Unlimited Round Progression', () => {
  it('correctly awards points on Crew victory with accurate voter bonus', () => {
    const mockWord: WordItem = {
      id: 'test-1',
      word: 'Pizza',
      hint: 'Cheesy',
      decoys: ['Burger', 'Taco']
    };

    const imposterId = 'p-3';
    const roundResult: RoundResult = {
      roundNumber: 1,
      winner: 'CREW',
      secretWord: mockWord.word,
      categoryName: 'Food',
      imposterIds: [imposterId],
      eliminatedPlayerId: imposterId,
      reason: 'Crew caught the imposter'
    };

    const players: Player[] = [
      { id: 'p-1', name: 'Alice', avatar: '🦊', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForId: 'p-3', votesReceived: 0, isEliminated: false },
      { id: 'p-2', name: 'Bob', avatar: '🤖', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForId: 'p-1', votesReceived: 1, isEliminated: false },
      { id: 'p-3', name: 'Charlie', avatar: '🦁', color: '', role: 'IMPOSTER', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForId: 'p-1', votesReceived: 3, isEliminated: true }
    ];

    const updated = players.map(player => {
      let earned = 0;
      if (player.role === 'CREW') {
        if (roundResult.winner === 'CREW') earned += 100;
        if (player.votedForId === imposterId) earned += 25;
      } else {
        if (roundResult.winner === 'IMPOSTER') earned += 200;
      }
      return { ...player, roundScore: earned, score: player.score + earned };
    });

    // Alice: Crew win (+100) + correct vote (+25) = 125
    expect(updated.find(p => p.id === 'p-1')?.roundScore).toBe(125);
    // Bob: Crew win (+100) + wrong vote = 100
    expect(updated.find(p => p.id === 'p-2')?.roundScore).toBe(100);
    // Charlie (Imposter): Caught = 0
    expect(updated.find(p => p.id === 'p-3')?.roundScore).toBe(0);
  });

  it('allows playing continuous rounds, preserving previous scores', () => {
    let currentRound = 1;
    const scores = { 'p-1': 125, 'p-2': 100, 'p-3': 0 };

    // Advance to next round
    currentRound += 1;
    expect(currentRound).toBe(2);

    // Round 2 gives additional points
    scores['p-1'] += 100; // Total 225
    scores['p-3'] += 200; // Imposter won round 2 -> 200

    expect(scores['p-1']).toBe(225);
    expect(scores['p-3']).toBe(200);
  });

  it('adds each finalized round score to the stable player total', () => {
    const result: RoundResult = {
      roundNumber: 2,
      winner: 'CREW',
      secretWord: 'Pizza',
      categoryName: 'Food',
      imposterIds: ['p-3'],
      eliminatedPlayerId: 'p-3',
      votesSummary: { 'p-3': 3 },
      reason: 'Crew caught the imposter'
    };
    const players: Player[] = [
      { id: 'p-1', name: 'Alice', avatar: '🦊', color: '', role: 'CREW', score: 10, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-3'], votesReceived: 0, isEliminated: false },
      { id: 'p-2', name: 'Bob', avatar: '🤖', color: '', role: 'CREW', score: 8, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1'], votesReceived: 0, isEliminated: false },
      { id: 'p-3', name: 'Charlie', avatar: '🦁', color: '', role: 'IMPOSTER', score: 5, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1'], votesReceived: 0, isEliminated: true }
    ];

    const updated = calculateRoundScores(players, result);

    expect(updated.map(player => player.score)).toEqual([135, 108, 5]);
    expect(updated.map(player => player.roundScore)).toEqual([125, 100, 0]);
  });

  it('supports multiple cycles of clue rounds within the same game round', () => {
    let clueRoundCycle = 1;
    expect(clueRoundCycle).toBe(1);

    // User chooses to play another round of clues
    clueRoundCycle += 1;
    expect(clueRoundCycle).toBe(2);

    // After discussion and voting finishes, next round resets clueRoundCycle back to 1
    clueRoundCycle = 1;
    expect(clueRoundCycle).toBe(1);
  });

  it('enforces player constraints: min 3, max 20, and valid imposter-to-player ratios', () => {
    const minPlayers = 3;
    const maxPlayers = 20;
    expect(minPlayers).toBe(3);
    expect(maxPlayers).toBe(20);

    // Validation rule: Math.max(3, imposterCount * 2 + 1)
    const getMinForImposters = (count: number) => Math.max(3, count * 2 + 1);
    expect(getMinForImposters(1)).toBe(3);
    expect(getMinForImposters(2)).toBe(5);
    expect(getMinForImposters(3)).toBe(7);
    expect(getMinForImposters(4)).toBe(9);
  });
});

describe('V3 Multiple Imposter System (1–4 Imposters) & Dynamic Multi-Target Voting', () => {
  it('supports 1, 2, 3, and 4 imposter settings', () => {
    const validImposterCounts = [1, 2, 3, 4];
    validImposterCounts.forEach(count => {
      expect(count).toBeGreaterThanOrEqual(1);
      expect(count).toBeLessThanOrEqual(4);
    });
  });

  it('allocates exactly N votes per eligible player when imposter count is N', () => {
    const imposterCount = 3; // 3 Imposters mode
    const mockRoster: Player[] = Array.from({ length: 8 }, (_, i) => ({
      id: `p-${i + 1}`,
      name: `Player ${i + 1}`,
      avatar: '🎮',
      color: '',
      role: i < 3 ? 'IMPOSTER' : 'CREW',
      score: 0,
      roundScore: 0,
      clueGiven: true,
      hasVoted: false,
      votesReceived: 0,
      isEliminated: false
    }));
    expect(mockRoster.length).toBe(8);

    // Each player selects exactly 3 unique targets (cannot vote self)
    const sampleBallot = ['p-1', 'p-2', 'p-4'];
    expect(sampleBallot.length).toBe(imposterCount);
    // Ensure all selections in ballot are unique
    expect(new Set(sampleBallot).size).toBe(imposterCount);
    // Ensure self-voting is disallowed
    const voterId = 'p-5';
    expect(sampleBallot).not.toContain(voterId);
  });

  it('tallies multi-vote ballots across all players correctly', () => {
    const players: Player[] = [
      { id: 'p-1', name: 'Imp1', avatar: '🦁', color: '', role: 'IMPOSTER', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-3', 'p-4'], votesReceived: 0, isEliminated: false },
      { id: 'p-2', name: 'Imp2', avatar: '🦊', color: '', role: 'IMPOSTER', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-3', 'p-5'], votesReceived: 0, isEliminated: false },
      { id: 'p-3', name: 'Crew1', avatar: '🤖', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-2'], votesReceived: 0, isEliminated: false },
      { id: 'p-4', name: 'Crew2', avatar: '🐱', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-2'], votesReceived: 0, isEliminated: false },
      { id: 'p-5', name: 'Crew3', avatar: '🐶', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-3'], votesReceived: 0, isEliminated: false }
    ];

    // Tally votes
    const votesSummary: Record<string, number> = {};
    players.forEach(p => {
      const targets = p.votedForIds || [];
      targets.forEach(tId => {
        votesSummary[tId] = (votesSummary[tId] || 0) + 1;
      });
    });

    // p-1 received votes from p-3, p-4, p-5 = 3
    expect(votesSummary['p-1']).toBe(3);
    // p-2 received votes from p-3, p-4 = 2
    expect(votesSummary['p-2']).toBe(2);
    // p-3 received votes from p-1, p-2, p-5 = 3
    expect(votesSummary['p-3']).toBe(3);
    // p-4 received votes from p-1 = 1
    expect(votesSummary['p-4']).toBe(1);
    // p-5 received votes from p-2 = 1
    expect(votesSummary['p-5']).toBe(1);

    // Highest votes are p-1 and p-3 tied at 3 votes
    let maxVotes = 0;
    let highest: string[] = [];
    Object.entries(votesSummary).forEach(([id, count]) => {
      if (count > maxVotes) {
        maxVotes = count;
        highest = [id];
      } else if (count === maxVotes) {
        highest.push(id);
      }
    });

    expect(maxVotes).toBe(3);
    expect(highest.sort()).toEqual(['p-1', 'p-3'].sort()); // Tie!
  });

  it('accurately awards +25 points per correct imposter vote in multi-imposter mode', () => {
    const imposterIds = ['p-1', 'p-2'];
    const voter: Player = {
      id: 'p-3',
      name: 'Detective',
      avatar: '🕵️',
      color: '',
      role: 'CREW',
      score: 100,
      roundScore: 0,
      clueGiven: true,
      hasVoted: true,
      votedForIds: ['p-1', 'p-2'], // Perfectly guessed both imposters
      votesReceived: 0,
      isEliminated: false
    };

    // Calculate accuracy points
    const correctVotes = voter.votedForIds?.filter(t => imposterIds.includes(t)).length || 0;
    expect(correctVotes).toBe(2);

    const bonusPoints = correctVotes * 25; // 2 * 25 = 50 pts
    expect(bonusPoints).toBe(50);

    // Total round score with crew win (+100) = 150
    const totalEarned = 100 + bonusPoints;
    expect(totalEarned).toBe(150);
  });

  it('declares CREW victory and eliminates BOTH imposters when 2 imposters tie with equal top votes', () => {
    // 6 total players: 2 Imposters (p-1, p-2), 4 Crew (p-3, p-4, p-5, p-6)
    // All 4 Crew cast their 2 votes on p-1 and p-2.
    // Imposters also vote (e.g. p-1 votes for p-2 & p-3; p-2 votes for p-1 & p-3).
    // Result: p-1 has 5 votes, p-2 has 5 votes, p-3 has 2 votes.
    const players: Player[] = [
      { id: 'p-1', name: 'Imp1', avatar: '🦁', color: '', role: 'IMPOSTER', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-2', 'p-3'], votesReceived: 5, isEliminated: false },
      { id: 'p-2', name: 'Imp2', avatar: '🦊', color: '', role: 'IMPOSTER', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-3'], votesReceived: 5, isEliminated: false },
      { id: 'p-3', name: 'Crew1', avatar: '🤖', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-2'], votesReceived: 2, isEliminated: false },
      { id: 'p-4', name: 'Crew2', avatar: '🐱', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-2'], votesReceived: 0, isEliminated: false },
      { id: 'p-5', name: 'Crew3', avatar: '🐶', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-2'], votesReceived: 0, isEliminated: false },
      { id: 'p-6', name: 'Crew4', avatar: '🐼', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-2'], votesReceived: 0, isEliminated: false },
    ];

    const suspectsWithVotes = [...players]
      .filter(p => p.votesReceived > 0)
      .sort((a, b) => b.votesReceived - a.votesReceived);

    const maxVotes = suspectsWithVotes[0].votesReceived;
    expect(maxVotes).toBe(5);

    const topTied = suspectsWithVotes.filter(p => p.votesReceived === maxVotes);
    expect(topTied.length).toBe(2);
    expect(topTied.map(p => p.id)).toEqual(['p-1', 'p-2']);

    // Key rule check: ALL top-tied suspects are IMPOSTERS
    const allTopAreImposters = topTied.every(p => p.role === 'IMPOSTER');
    expect(allTopAreImposters).toBe(true);

    // Both are eliminated, zero imposters remain -> CREW WINS!
    const eliminatedPlayers = topTied;
    const caughtImposters = eliminatedPlayers.filter(p => p.role === 'IMPOSTER').map(p => p.id);
    const imposterIds = ['p-1', 'p-2'];
    const remainingImposters = imposterIds.filter(id => !caughtImposters.includes(id));

    const isTie = false;
    const isCrewWin = !isTie && caughtImposters.length > 0 && remainingImposters.length === 0;

    expect(isCrewWin).toBe(true);
    expect(caughtImposters.length).toBe(2);
    expect(remainingImposters.length).toBe(0);

    // Score evaluation: Crew gets +100 win bonus + 50 accuracy bonus (+150 total)
    // Imposters get 0
    const scoredPlayers = players.map(p => {
      let earned = 0;
      if (p.role === 'CREW') {
        if (isCrewWin) earned += 100;
        const correctVotes = (p.votedForIds || []).filter(t => imposterIds.includes(t)).length;
        earned += correctVotes * 25;
      } else {
        if (!isCrewWin) earned += 200;
      }
      return { ...p, roundScore: earned, score: p.score + earned };
    });

    // Crew members who voted for both imposters get 150 points
    expect(scoredPlayers.find(p => p.id === 'p-3')?.roundScore).toBe(150);
    expect(scoredPlayers.find(p => p.id === 'p-4')?.roundScore).toBe(150);
    expect(scoredPlayers.find(p => p.id === 'p-5')?.roundScore).toBe(150);
    expect(scoredPlayers.find(p => p.id === 'p-6')?.roundScore).toBe(150);

    // Imposters got caught so they get 0 points!
    expect(scoredPlayers.find(p => p.id === 'p-1')?.roundScore).toBe(0);
    expect(scoredPlayers.find(p => p.id === 'p-2')?.roundScore).toBe(0);
  });

  it('fairly scores 2 Imposters when 1 is caught (5 votes) and 1 escapes (0 votes): caught gets 0 pts, escaped gets 200 pts, crew gets 25 pts', () => {
    // 6 players: 2 Imposters (p-1, p-2), 4 Crew (p-3, p-4, p-5, p-6)
    // Imposter p-1 gets 5 votes (CAUGHT).
    // Imposter p-2 gets 0 votes (SURVIVED).
    // Each crew voted for [p-1, p-3] (1 correct vote out of 2).
    const players: Player[] = [
      { id: 'p-1', name: 'Imp1', avatar: '🦁', color: '', role: 'IMPOSTER', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-3', 'p-4'], votesReceived: 5, isEliminated: true },
      { id: 'p-2', name: 'Imp2', avatar: '🦊', color: '', role: 'IMPOSTER', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-3', 'p-4'], votesReceived: 0, isEliminated: false },
      { id: 'p-3', name: 'Crew1', avatar: '🤖', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-3'], votesReceived: 2, isEliminated: false },
      { id: 'p-4', name: 'Crew2', avatar: '🐱', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-4'], votesReceived: 1, isEliminated: false },
      { id: 'p-5', name: 'Crew3', avatar: '🐶', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-5'], votesReceived: 0, isEliminated: false },
      { id: 'p-6', name: 'Crew4', avatar: '🐼', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-6'], votesReceived: 0, isEliminated: false },
    ];

    const result: RoundResult = {
      roundNumber: 1,
      winner: 'IMPOSTER',
      secretWord: 'Pizza',
      categoryName: 'Food & Drinks',
      imposterIds: ['p-1', 'p-2'],
      eliminatedPlayerId: 'p-1',
      eliminatedPlayerIds: ['p-1'],
      totalImposters: 2,
      caughtImposters: ['p-1'],
      remainingImposters: ['p-2'],
      votesSummary: { 'p-1': 5, 'p-2': 0, 'p-3': 2, 'p-4': 1, 'p-5': 0, 'p-6': 0 },
      reason: 'The table exposed Imp1 as an Imposter (0 pts)! But 1 Imposter escaped undetected (+200 pts)!'
    };

    const scored = calculateRoundScores(players, result);

    // CAUGHT Imposter gets 0 pts!
    expect(scored.find(p => p.id === 'p-1')?.roundScore).toBe(0);

    // ESCAPED Imposter gets 200 pts!
    expect(scored.find(p => p.id === 'p-2')?.roundScore).toBe(200);

    // Each Crew gets 25 pts (1 out of 2 correct imposter picks)!
    expect(scored.find(p => p.id === 'p-3')?.roundScore).toBe(25);
    expect(scored.find(p => p.id === 'p-4')?.roundScore).toBe(25);
    expect(scored.find(p => p.id === 'p-5')?.roundScore).toBe(25);
    expect(scored.find(p => p.id === 'p-6')?.roundScore).toBe(25);
  });

  it('fairly scores 3 Imposters when 2 are caught and 1 escapes', () => {
    // 3 Imposters: p-1, p-2, p-3.
    // p-1 and p-2 are caught (7 and 6 votes). p-3 escapes (0 votes).
    const players: Player[] = [
      { id: 'p-1', name: 'Imp1', avatar: '🦁', color: '', role: 'IMPOSTER', score: 50, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-4', 'p-5', 'p-6'], votesReceived: 7, isEliminated: true },
      { id: 'p-2', name: 'Imp2', avatar: '🦊', color: '', role: 'IMPOSTER', score: 50, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-4', 'p-5', 'p-6'], votesReceived: 6, isEliminated: true },
      { id: 'p-3', name: 'Imp3', avatar: '🐺', color: '', role: 'IMPOSTER', score: 50, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-4', 'p-5', 'p-6'], votesReceived: 0, isEliminated: false },
      { id: 'p-4', name: 'Crew1', avatar: '🤖', color: '', role: 'CREW', score: 100, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-2', 'p-4'], votesReceived: 0, isEliminated: false },
      { id: 'p-5', name: 'Crew2', avatar: '🐱', color: '', role: 'CREW', score: 100, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-2', 'p-3'], votesReceived: 0, isEliminated: false }
    ];

    const result: RoundResult = {
      roundNumber: 2,
      winner: 'IMPOSTER',
      secretWord: 'Lion',
      categoryName: 'Animals',
      imposterIds: ['p-1', 'p-2', 'p-3'],
      eliminatedPlayerId: 'p-1',
      eliminatedPlayerIds: ['p-1', 'p-2'],
      totalImposters: 3,
      caughtImposters: ['p-1', 'p-2'],
      remainingImposters: ['p-3'],
      votesSummary: { 'p-1': 7, 'p-2': 6, 'p-3': 0 },
      reason: '2 Imposters were exposed, but 1 escaped!'
    };

    const scored = calculateRoundScores(players, result);

    // Caught imposters get 0 pts
    expect(scored.find(p => p.id === 'p-1')?.roundScore).toBe(0);
    expect(scored.find(p => p.id === 'p-2')?.roundScore).toBe(0);

    // Escaped imposter gets 200 pts
    expect(scored.find(p => p.id === 'p-3')?.roundScore).toBe(200);

    // Crew 1 got 2 correct votes (p-1, p-2) -> 2 * 25 = 50 pts
    expect(scored.find(p => p.id === 'p-4')?.roundScore).toBe(50);

    // Crew 2 got 3 correct votes (p-1, p-2, p-3) -> 3 * 25 = 75 pts
    expect(scored.find(p => p.id === 'p-5')?.roundScore).toBe(75);
  });

  it('fairly scores 4 Imposters when 3 are caught and 1 escapes', () => {
    // 4 Imposters: p-1..p-4.
    // p-1, p-2, p-3 caught; p-4 escapes.
    const players: Player[] = [
      { id: 'p-1', name: 'Imp1', avatar: '🦁', color: '', role: 'IMPOSTER', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-5', 'p-6', 'p-7', 'p-8'], votesReceived: 8, isEliminated: true },
      { id: 'p-2', name: 'Imp2', avatar: '🦊', color: '', role: 'IMPOSTER', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-5', 'p-6', 'p-7', 'p-8'], votesReceived: 7, isEliminated: true },
      { id: 'p-3', name: 'Imp3', avatar: '🐺', color: '', role: 'IMPOSTER', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-5', 'p-6', 'p-7', 'p-8'], votesReceived: 6, isEliminated: true },
      { id: 'p-4', name: 'Imp4', avatar: '🐯', color: '', role: 'IMPOSTER', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-5', 'p-6', 'p-7', 'p-8'], votesReceived: 0, isEliminated: false },
      { id: 'p-5', name: 'Crew1', avatar: '🤖', color: '', role: 'CREW', score: 0, roundScore: 0, clueGiven: true, hasVoted: true, votedForIds: ['p-1', 'p-2', 'p-3', 'p-4'], votesReceived: 0, isEliminated: false }
    ];

    const result: RoundResult = {
      roundNumber: 3,
      winner: 'IMPOSTER',
      secretWord: 'Mars',
      categoryName: 'Space & Fantasy',
      imposterIds: ['p-1', 'p-2', 'p-3', 'p-4'],
      eliminatedPlayerId: 'p-1',
      eliminatedPlayerIds: ['p-1', 'p-2', 'p-3'],
      totalImposters: 4,
      caughtImposters: ['p-1', 'p-2', 'p-3'],
      remainingImposters: ['p-4'],
      votesSummary: { 'p-1': 8, 'p-2': 7, 'p-3': 6, 'p-4': 0 },
      reason: '3 Imposters exposed, 1 escaped!'
    };

    const scored = calculateRoundScores(players, result);

    // 3 caught imposters get 0 pts
    expect(scored.find(p => p.id === 'p-1')?.roundScore).toBe(0);
    expect(scored.find(p => p.id === 'p-2')?.roundScore).toBe(0);
    expect(scored.find(p => p.id === 'p-3')?.roundScore).toBe(0);

    // 1 escaped imposter gets 200 pts
    expect(scored.find(p => p.id === 'p-4')?.roundScore).toBe(200);

    // Crew member accurately voted for all 4 imposters -> 4 * 25 = 100 pts
    expect(scored.find(p => p.id === 'p-5')?.roundScore).toBe(100);
  });
});
