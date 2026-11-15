// scripts/buildAll.js
import fs from 'fs';
import path from 'path';

import companies from './categories/companies.js';
import sports_players from './categories/sports_players.js';
import countries_cities from './categories/countries_cities.js';
import fandoms from './categories/fandoms.js';
import internet_slang from './categories/internet_slang.js';
import abstract_things from './categories/abstract_things.js';
import food from './categories/food.js';
import animals from './categories/animals.js';
import places from './categories/places.js';
import objects from './categories/objects.js';
import jobs from './categories/jobs.js';
import popculture from './categories/popculture.js';
import sports from './categories/sports.js';
import space_fantasy from './categories/space_fantasy.js';
import videogames from './categories/videogames.js';
import music from './categories/music.js';
import nature from './categories/nature.js';
import vehicles from './categories/vehicles.js';

const allCategories = [
  companies,
  sports_players,
  countries_cities,
  fandoms,
  internet_slang,
  abstract_things,
  food,
  animals,
  places,
  objects,
  jobs,
  popculture,
  sports,
  space_fantasy,
  videogames,
  music,
  nature,
  vehicles
];

function getDecoys(wordList, currentWord) {
  const others = wordList.filter(w => w.toLowerCase() !== currentWord.toLowerCase());
  const decoys = [];
  const hash = currentWord.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  for (let i = 0; i < 5; i++) {
    const idx = (hash + i * 19 + 7) % others.length;
    if (!decoys.includes(others[idx]) && others[idx].toLowerCase() !== currentWord.toLowerCase()) {
      decoys.push(others[idx]);
    }
  }
  let fallbackIdx = 0;
  while (decoys.length < 5 && fallbackIdx < others.length) {
    const candidate = others[fallbackIdx];
    if (!decoys.includes(candidate) && candidate.toLowerCase() !== currentWord.toLowerCase()) {
      decoys.push(candidate);
    }
    fallbackIdx++;
  }
  return decoys;
}

let totalWords = 0;

const processedCategories = allCategories.map(cat => {
  const allWordNames = cat.words.map(w => w.word);

  const processedWords = cat.words.map((item, idx) => {
    totalWords++;
    const decoys = getDecoys(allWordNames, item.word);
    
    // Integrity check
    if (decoys.map(d => d.toLowerCase()).includes(item.word.toLowerCase())) {
      throw new Error(`Decoys for ${item.word} contain the word itself!`);
    }

    return {
      id: `${cat.id}-${idx + 1}`,
      word: item.word,
      hint: item.hint,
      alternateWord: item.alternateWord || decoys[0],
      decoys
    };
  });

  return {
    id: cat.id,
    name: cat.name,
    icon: cat.icon,
    description: cat.description,
    difficulty: cat.difficulty,
    accentColor: cat.accentColor,
    words: processedWords
  };
});

console.log(`Processed ${processedCategories.length} categories.`);
console.log(`Total words: ${totalWords}`);

const fileContent = `import type { Category } from '../types/game';

export const CATEGORIES: Category[] = ${JSON.stringify(processedCategories, null, 2)};

export const AVATAR_OPTIONS = [
  { emoji: '🦊', label: 'Fox', bg: 'bg-orange-500/20 text-orange-400 border-orange-500/40' },
  { emoji: '🐱', label: 'Cat', bg: 'bg-pink-500/20 text-pink-400 border-pink-500/40' },
  { emoji: '🐻', label: 'Bear', bg: 'bg-amber-600/20 text-amber-400 border-amber-600/40' },
  { emoji: '🐼', label: 'Panda', bg: 'bg-slate-500/20 text-slate-300 border-slate-500/40' },
  { emoji: '🦁', label: 'Lion', bg: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/40' },
  { emoji: '🤖', label: 'Robot', bg: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40' },
  { emoji: '🥷', label: 'Ninja', bg: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/40' },
  { emoji: '🧙‍♂️', label: 'Wizard', bg: 'bg-purple-500/20 text-purple-400 border-purple-500/40' },
  { emoji: '🕵️', label: 'Detective', bg: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' },
  { emoji: '👾', label: 'Alien', bg: 'bg-lime-500/20 text-lime-400 border-lime-500/40' },
  { emoji: '🦖', label: 'Dino', bg: 'bg-teal-500/20 text-teal-400 border-teal-500/40' },
  { emoji: '🚀', label: 'Astro', bg: 'bg-sky-500/20 text-sky-400 border-sky-500/40' },
  { emoji: '🐯', label: 'Tiger', bg: 'bg-orange-500/20 text-orange-400 border-orange-500/40' },
  { emoji: '🐺', label: 'Wolf', bg: 'bg-blue-500/20 text-blue-400 border-blue-500/40' },
  { emoji: '🦄', label: 'Unicorn', bg: 'bg-fuchsia-500/20 text-fuchsia-400 border-fuchsia-500/40' },
  { emoji: '🦉', label: 'Owl', bg: 'bg-amber-500/20 text-amber-400 border-amber-500/40' },
  { emoji: '🐵', label: 'Monkey', bg: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/40' },
  { emoji: '👻', label: 'Ghost', bg: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/40' },
  { emoji: '🧛', label: 'Vampire', bg: 'bg-red-500/20 text-red-400 border-red-500/40' },
  { emoji: '🦸', label: 'Hero', bg: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' },
  { emoji: '🦈', label: 'Shark', bg: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40' },
  { emoji: '🐙', label: 'Octopus', bg: 'bg-purple-500/20 text-purple-400 border-purple-500/40' },
  { emoji: '🐲', label: 'Dragon', bg: 'bg-rose-500/20 text-rose-400 border-rose-500/40' },
  { emoji: '🐧', label: 'Penguin', bg: 'bg-sky-500/20 text-sky-400 border-sky-500/40' }
];

export const DEFAULT_PLAYER_NAMES = [
  'Alex', 'Jordan', 'Taylor', 'Morgan', 'Casey', 'Sam', 'Riley', 'Avery',
  'Jamie', 'Quinn', 'Dakota', 'Skyler', 'Reese', 'Cameron', 'Rowan', 'Kendall',
  'Peyton', 'Logan', 'Harper', 'Hayden', 'Finley', 'Elliot', 'Emerson', 'Blake', 'Sage'
];
`;

const outputPath = path.resolve('src/data/categories.ts');
fs.writeFileSync(outputPath, fileContent, 'utf8');
console.log(`Successfully generated ${outputPath} with ${totalWords} words!`);
