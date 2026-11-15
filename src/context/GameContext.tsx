import React, { useState, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type {
  GamePhase,
  Player,
  Category,
  WordItem,
  GameSettings,
  RoundResult,
  SessionStats
} from '../types/game';
import { CATEGORIES, AVATAR_OPTIONS, DEFAULT_PLAYER_NAMES } from '../data/categories';
import { storage } from '../services/storage';
import { sound } from '../services/sound';
import { GameContext } from './GameContextDef';
import { aggregateVotes, calculateRoundScores } from '../utils/gameLogic';

const createPlayerId = () => `p-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

const pickRandomCategory = (): Category => {
  return CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
};

const pickRandomWord = (cat: Category): WordItem => {
  return cat.words[Math.floor(Math.random() * cat.words.length)];
};

const pickRandomImposterIndices = (totalPlayers: number, numImposters: number): Set<number> => {
  const indices = Array.from({ length: totalPlayers }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return new Set(indices.slice(0, numImposters));
};

const getShuffledPlayerNames = (): string[] => {
  const list = [...DEFAULT_PLAYER_NAMES];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

const DEFAULT_SETTINGS: GameSettings = {
  playerCount: 4,
  imposterCount: 1,
  discussionTime: 60,
  soundEnabled: true,
  hapticsEnabled: true,
  privateVoting: true,
  totalRounds: 3
};

const INITIAL_PLAYERS: Player[] = [
  {
    id: 'p-1',
    name: 'Alex',
    avatar: '🦊',
    color: 'from-orange-500 to-amber-500',
    role: 'CREW',
    score: 0,
    roundScore: 0,
    clueGiven: false,
    hasVoted: false,
    votedForId: null,
    votedForIds: [],
    votesReceived: 0,
    isEliminated: false
  },
  {
    id: 'p-2',
    name: 'Jordan',
    avatar: '🤖',
    color: 'from-cyan-500 to-blue-500',
    role: 'CREW',
    score: 0,
    roundScore: 0,
    clueGiven: false,
    hasVoted: false,
    votedForId: null,
    votedForIds: [],
    votesReceived: 0,
    isEliminated: false
  },
  {
    id: 'p-3',
    name: 'Taylor',
    avatar: '🦁',
    color: 'from-yellow-500 to-orange-500',
    role: 'CREW',
    score: 0,
    roundScore: 0,
    clueGiven: false,
    hasVoted: false,
    votedForId: null,
    votedForIds: [],
    votesReceived: 0,
    isEliminated: false
  },
  {
    id: 'p-4',
    name: 'Morgan',
    avatar: '🥷',
    color: 'from-indigo-500 to-purple-500',
    role: 'CREW',
    score: 0,
    roundScore: 0,
    clueGiven: false,
    hasVoted: false,
    votedForId: null,
    votedForIds: [],
    votesReceived: 0,
    isEliminated: false
  }
];

export const GameProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [phase, setPhase] = useState<GamePhase>('HOME');
  const [settings, setSettings] = useState<GameSettings>(() => storage.loadSettings(DEFAULT_SETTINGS));
  const [sessionStats, setSessionStats] = useState<SessionStats>(() => storage.loadStats());
  const [players, setPlayers] = useState<Player[]>(INITIAL_PLAYERS);
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [clueRoundCycle, setClueRoundCycle] = useState<number>(1);
  const [category, setCategory] = useState<Category | null>(CATEGORIES[0]);
  const [secretWordItem, setSecretWordItem] = useState<WordItem | null>(null);

  const [currentHandoffIndex, setCurrentHandoffIndex] = useState<number>(0);
  const [currentClueSpeakerIndex, setCurrentClueSpeakerIndex] = useState<number>(0);
  const [currentVoterIndex, setCurrentVoterIndex] = useState<number>(0);

  const [discussionSecondsRemaining, setDiscussionSecondsRemaining] = useState<number>(60);
  const [isDiscussionRunning, setIsDiscussionRunning] = useState<boolean>(false);

  const [roundResult, setRoundResult] = useState<RoundResult | null>(null);
  const [isRestartConfirmOpen, setIsRestartConfirmOpen] = useState<boolean>(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState<boolean>(false);
  const finalizedRounds = useRef<Set<number>>(new Set());

  // Sync sound settings with sound engine
  useEffect(() => {
    sound.setSoundEnabled(settings.soundEnabled);
    sound.setHapticsEnabled(settings.hapticsEnabled);
  }, [settings.soundEnabled, settings.hapticsEnabled]);

  const updateSettings = (newSettings: Partial<GameSettings>) => {
    setSettings(prev => {
      const updated = { ...prev, ...newSettings };
      storage.saveSettings(updated);
      return updated;
    });
  };

  const toggleSound = () => {
    updateSettings({ soundEnabled: !settings.soundEnabled });
    sound.playClick();
  };

  const toggleHaptics = () => {
    updateSettings({ hapticsEnabled: !settings.hapticsEnabled });
    sound.playClick();
  };

  const addPlayer = (name: string, avatar?: string): boolean => {
    const trimmed = name.trim();
    if (!trimmed || players.length >= 20) return false;

    // Check duplicate
    if (players.some(p => p.name.toLowerCase() === trimmed.toLowerCase())) {
      sound.playWrong();
      return false;
    }

    const availableAvatar = avatar || AVATAR_OPTIONS[players.length % AVATAR_OPTIONS.length].emoji;
    const newPlayer: Player = {
      id: createPlayerId(),
      name: trimmed,
      avatar: availableAvatar,
      color: 'from-indigo-500 to-purple-500',
      role: 'CREW',
      score: 0,
      roundScore: 0,
      clueGiven: false,
      hasVoted: false,
      votedForId: null,
      votedForIds: [],
      votesReceived: 0,
      isEliminated: false
    };

    setPlayers(prev => [...prev, newPlayer]);
    sound.playClick();
    return true;
  };

  const removePlayer = (id: string) => {
    if (players.length <= 3) return; // Minimum 3 players for social deduction
    setPlayers(prev => prev.filter(p => p.id !== id));
    sound.playClick();
  };

  const updatePlayer = (id: string, name: string, avatar: string) => {
    setPlayers(prev =>
      prev.map(p => (p.id === id ? { ...p, name: name.trim() || p.name, avatar } : p))
    );
  };

  const randomizePlayerNames = () => {
    const shuffledNames = getShuffledPlayerNames();
    setPlayers(prev =>
      prev.map((p, idx) => ({
        ...p,
        name: shuffledNames[idx] || `Player ${idx + 1}`,
        avatar: AVATAR_OPTIONS[idx % AVATAR_OPTIONS.length].emoji
      }))
    );
    sound.playClick();
  };

  const selectCategory = (cat: Category | 'random') => {
    let chosen: Category;
    if (cat === 'random') {
      chosen = pickRandomCategory();
    } else {
      chosen = cat;
    }
    setCategory(chosen);
    startNewRoundWithCategory(chosen);
  };

  const startNewRoundWithCategory = (cat: Category) => {
    // Pick random word
    const randomWord = pickRandomWord(cat);
    setSecretWordItem(randomWord);

    // Assign roles randomly
    const totalPlayers = players.length;
    const numImposters = Math.max(1, Math.min(settings.imposterCount, totalPlayers - 1));

    // Pick imposter indices randomly
    const imposterIndices = pickRandomImposterIndices(totalPlayers, numImposters);

    // Reset player round states
    setPlayers(prev =>
      prev.map((player, idx) => ({
        ...player,
        role: imposterIndices.has(idx) ? 'IMPOSTER' : 'CREW',
        roundScore: 0,
        clueGiven: false,
        hasVoted: false,
        votedForId: null,
        votedForIds: [],
        votesReceived: 0,
        isEliminated: false
      }))
    );

    setCurrentHandoffIndex(0);
    setCurrentClueSpeakerIndex(0);
    setCurrentVoterIndex(0);
    setClueRoundCycle(1);
    setRoundResult(null);
    setDiscussionSecondsRemaining(settings.discussionTime || 60);
    setIsDiscussionRunning(false);

    setPhase('HANDOFF');
  };

  const startNewRound = () => {
    if (!category) {
      setPhase('CATEGORY_SELECT');
      return;
    }
    startNewRoundWithCategory(category);
  };

  const nextHandoff = () => {
    if (currentHandoffIndex + 1 < players.length) {
      setCurrentHandoffIndex(prev => prev + 1);
      setPhase('HANDOFF');
    } else {
      // All players have reviewed their cards!
      setCurrentClueSpeakerIndex(0);
      setClueRoundCycle(1);
      setPhase('CLUE_ROUND');
    }
  };

  const nextClueSpeaker = () => {
    setPlayers(prev =>
      prev.map((p, idx) => (idx === currentClueSpeakerIndex ? { ...p, clueGiven: true } : p))
    );

    if (currentClueSpeakerIndex + 1 < players.length) {
      setCurrentClueSpeakerIndex(prev => prev + 1);
      sound.playClick();
    }
  };

  const startAnotherClueRound = () => {
    sound.playClick();
    setClueRoundCycle(prev => prev + 1);
    // Reset all players clueGiven status for new clue cycle
    setPlayers(prev =>
      prev.map(p => ({
        ...p,
        clueGiven: false
      }))
    );
    setCurrentClueSpeakerIndex(0);
  };

  const startDiscussion = () => {
    sound.playClick();
    setDiscussionSecondsRemaining(settings.discussionTime || 60);
    setIsDiscussionRunning(settings.discussionTime > 0);
    setPhase('DISCUSSION');
  };

  const tickDiscussion = () => {
    setDiscussionSecondsRemaining(prev => {
      if (prev <= 1) {
        setIsDiscussionRunning(false);
        sound.playTimerTick(true);
        return 0;
      }
      if (prev <= 6) {
        sound.playTimerTick(true);
      } else if (prev % 15 === 0) {
        sound.playTimerTick(false);
      }
      return prev - 1;
    });
  };

  const pauseDiscussion = () => {
    setIsDiscussionRunning(false);
  };

  const resumeDiscussion = () => {
    if (discussionSecondsRemaining > 0) {
      setIsDiscussionRunning(true);
    }
  };

  const startVoting = () => {
    sound.playClick();
    setIsDiscussionRunning(false);
    // Reset vote state
    setPlayers(prev =>
      prev.map(p => ({
        ...p,
        hasVoted: false,
        votedForId: null,
        votedForIds: [],
        votesReceived: 0
      }))
    );
    setCurrentVoterIndex(0);
    setPhase('VOTING');
  };

  const submitVote = (voterId: string, targetIds: string | string[]) => {
    const targets = [...new Set(Array.isArray(targetIds) ? targetIds : [targetIds])];
    const requiredVotes = Math.max(1, Math.min(settings.imposterCount, players.length - 1));
    const voter = players.find(player => player.id === voterId);
    const eligibleIds = new Set(players.map(player => player.id));
    const isValidBallot = voter &&
      !voter.hasVoted &&
      targets.length === requiredVotes &&
      targets.every((targetId, index) =>
        targetId !== voterId &&
        eligibleIds.has(targetId) &&
        targets.indexOf(targetId) === index
      );

    if (!isValidBallot) return;

    sound.playVoteSubmit();
    const nextPlayers = players.map(player =>
      player.id === voterId
        ? {
            ...player,
            hasVoted: true,
            votedForId: targets[0] || null,
            votedForIds: targets
          }
        : player
    );

    setPlayers(nextPlayers);
    if (nextPlayers.every(player => player.hasVoted)) {
      resolveVoteOutcomeWithPlayers(nextPlayers);
    } else {
      setCurrentVoterIndex(index => index + 1);
    }
  };

  const resolveVoteOutcomeWithPlayers = (currentPlayersList: Player[]) => {
    if (!currentPlayersList.every(player => player.hasVoted)) return;

    const requiredVotes = Math.max(1, Math.min(settings.imposterCount, currentPlayersList.length - 1));
    const { voteCounts } = aggregateVotes(currentPlayersList, requiredVotes);

    // Update votes received
    const updatedPlayers = currentPlayersList.map(p => ({
      ...p,
      votesReceived: voteCounts[p.id] || 0
    }));

    const allImposters = updatedPlayers.filter(p => p.role === 'IMPOSTER');
    const imposterIds = allImposters.map(p => p.id);
    const numImposters = imposterIds.length;

    // Sort suspects with votes descending
    const suspectsWithVotes = [...updatedPlayers]
      .filter(p => p.votesReceived > 0)
      .sort((a, b) => b.votesReceived - a.votesReceived);

    const maxVotes = suspectsWithVotes[0]?.votesReceived || 0;

    let eliminatedPlayers: Player[] = [];
    let isTie = false;
    let reason = '';

    if (maxVotes === 0) {
      // Truly 0 votes cast
      isTie = true;
      reason = numImposters > 1
        ? `No votes were cast! The ${numImposters} Imposters slipped away in the confusion!`
        : 'No votes were cast! The Imposter escaped in the confusion!';
    } else if (numImposters === 1) {
      // --- 1 Imposter Mode ---
      const topTied = suspectsWithVotes.filter(p => p.votesReceived === maxVotes);
      if (topTied.length === 1) {
        eliminatedPlayers = [topTied[0]];
      } else {
        // Tie between multiple suspects in 1-imposter mode
        isTie = true;
        reason = 'A tie vote! Without a consensus, no one was eliminated and the Imposter escaped!';
      }
    } else {
      // --- Multi-Imposter Mode (2–4 Imposters) ---
      const voteLevels = Array.from(new Set(suspectsWithVotes.map(p => p.votesReceived)))
        .sort((a, b) => b - a);

      let slotsLeft = numImposters;

      for (let i = 0; i < voteLevels.length && slotsLeft > 0; i++) {
        const levelVotes = voteLevels[i];
        const tierCandidates = suspectsWithVotes.filter(p => p.votesReceived === levelVotes);

        if (i === 0) {
          // Top tier evaluation
          if (tierCandidates.length > slotsLeft) {
            // More players tied for the top vote than available imposter slots
            isTie = true;
            reason = `A deadlocked tie vote involving innocent crew! The ${numImposters} Imposters slipped away in the confusion!`;
            break;
          }

          const allAreImposters = tierCandidates.every(p => p.role === 'IMPOSTER');
          if (allAreImposters) {
            // All top suspects in this tier are Imposters!
            eliminatedPlayers.push(...tierCandidates);
            slotsLeft -= tierCandidates.length;
          } else if (tierCandidates.length === 1) {
            // The single top suspect is an innocent Crew member!
            eliminatedPlayers = [tierCandidates[0]];
            // Crew convicted an innocent person; stop elimination
            break;
          } else {
            // Top tier has a tie involving an innocent crew member -> Deadlock!
            isTie = true;
            reason = `A deadlocked tie vote involving innocent crew! The ${numImposters} Imposters slipped away in the confusion!`;
            break;
          }
        } else {
          // Subsequent tiers (2nd, 3rd, 4th highest votes)
          // Only eliminate if all candidates in this tier are Imposters and fit within remaining slots
          if (tierCandidates.length <= slotsLeft && tierCandidates.every(p => p.role === 'IMPOSTER')) {
            eliminatedPlayers.push(...tierCandidates);
            slotsLeft -= tierCandidates.length;
          } else {
            // This tier includes crew or exceeds remaining slots; stop eliminating further
            break;
          }
        }
      }
    }

    // Determine caught and remaining imposters
    const eliminatedPlayerIds = eliminatedPlayers.map(p => p.id);
    const caughtImposters = eliminatedPlayers.filter(p => p.role === 'IMPOSTER').map(p => p.id);
    const remainingImposters = imposterIds.filter(id => !caughtImposters.includes(id));

    // Win condition:
    // If all imposters in the game are caught -> CREW WINS!
    // In multi-imposter mode, if all imposters are caught, Crew wins!
    // In 1-imposter mode, catching that imposter wins.
    const isCrewWin = !isTie && caughtImposters.length > 0 && remainingImposters.length === 0;

    // Generate descriptive reason if not already assigned
    if (!reason) {
      if (isCrewWin) {
        if (numImposters > 1) {
          const names = eliminatedPlayers.filter(p => p.role === 'IMPOSTER').map(p => p.name).join(' & ');
          reason = `Flawless deduction! The table caught all ${numImposters} Imposters (${names})! Total Crew victory!`;
        } else {
          reason = `The crew correctly identified ${eliminatedPlayers[0]?.name} as the Imposter!`;
        }
      } else if (caughtImposters.length > 0) {
        const caughtNames = eliminatedPlayers.filter(p => p.role === 'IMPOSTER').map(p => p.name).join(' & ');
        const remCount = remainingImposters.length;
        reason = `The table exposed ${caughtNames} as Imposter(s)! But ${remCount} Imposter${remCount > 1 ? 's' : ''} escaped undetected!`;
      } else if (eliminatedPlayers.length > 0) {
        const innocentNames = eliminatedPlayers.map(p => p.name).join(' & ');
        reason = `${innocentNames} was wrongfully accused! The Imposter team survives!`;
      } else {
        reason = `A deadlocked vote! Without consensus, the Imposter team survives!`;
      }
    }

    const updatedPlayersWithElimination = updatedPlayers.map(p => ({
      ...p,
      isEliminated: eliminatedPlayerIds.includes(p.id)
    }));
    setPlayers(updatedPlayersWithElimination);

    const initialResult: RoundResult = {
      roundNumber: currentRound,
      winner: isCrewWin ? 'CREW' : 'IMPOSTER',
      secretWord: secretWordItem?.word || '',
      categoryName: category?.name || '',
      imposterIds,
      eliminatedPlayerId: eliminatedPlayers[0]?.id || null,
      eliminatedPlayerIds,
      totalImposters: imposterIds.length,
      caughtImposters,
      remainingImposters,
      votesSummary: voteCounts,
      reason
    };

    setRoundResult(initialResult);

    setPhase('VOTE_REVEAL');
  };

  const resolveVoteOutcome = () => {
    resolveVoteOutcomeWithPlayers(players);
  };

  const finalizeRound = () => {
    if (!roundResult || finalizedRounds.current.has(roundResult.roundNumber)) return;
    finalizedRounds.current.add(roundResult.roundNumber);

    const updated = calculateRoundScores(players, roundResult);
    const isCrewWin = roundResult.winner === 'CREW';

    setPlayers(updated);

    // Update session stats
    setSessionStats(prev => {
      const stats: SessionStats = {
        totalRoundsPlayed: prev.totalRoundsPlayed + 1,
        crewWins: prev.crewWins + (isCrewWin ? 1 : 0),
        imposterWins: prev.imposterWins + (isCrewWin ? 0 : 1)
      };
      storage.saveStats(stats);
      return stats;
    });
  };

  const proceedToScorecard = () => {
    setPhase('SCORECARD');
  };

  // User requirement 2: Play next round (accumulating scores, pick category, continue match)
  const proceedToNextRound = () => {
    sound.playClick();
    setCurrentRound(prev => prev + 1);
    setPhase('CATEGORY_SELECT');
  };

  // User requirement 2: Finish match and view tournament champion summary
  const finishGameSummary = () => {
    sound.playClick();
    setPhase('FINAL_SUMMARY');
  };

  const resetEntireGame = () => {
    finalizedRounds.current.clear();
    setCurrentRound(1);
    setClueRoundCycle(1);
    setPlayers(prev =>
      prev.map(p => ({
        ...p,
        score: 0,
        roundScore: 0,
        role: 'CREW',
        clueGiven: false,
        hasVoted: false,
        votedForId: null,
        votedForIds: [],
        votesReceived: 0,
        isEliminated: false
      }))
    );
    setRoundResult(null);
    setPhase('SETUP');
  };

  return (
    <GameContext.Provider
      value={{
        phase,
        players,
        currentRound,
        clueRoundCycle,
        category,
        secretWordItem,
        currentHandoffIndex,
        currentClueSpeakerIndex,
        currentVoterIndex,
        discussionSecondsRemaining,
        isDiscussionRunning,
        settings,
        roundResult,
        sessionStats,
        isRestartConfirmOpen,
        isHowToPlayOpen,

        setPhase,
        updateSettings,
        addPlayer,
        removePlayer,
        updatePlayer,
        randomizePlayerNames,
        selectCategory,
        startNewRound,
        nextHandoff,
        nextClueSpeaker,
        startAnotherClueRound,
        startDiscussion,
        tickDiscussion,
        pauseDiscussion,
        resumeDiscussion,
        startVoting,
        submitVote,
        resolveVoteOutcome,
        finalizeRound,
        proceedToScorecard,
        proceedToNextRound,
        finishGameSummary,
        resetEntireGame,
        toggleSound,
        toggleHaptics,
        setIsRestartConfirmOpen,
        setIsHowToPlayOpen
      }}
    >
      {children}
    </GameContext.Provider>
  );
};
