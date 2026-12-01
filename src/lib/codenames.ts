const ADJECTIVES = [
  'Frosty', 'Tinsel', 'Velvet', 'Midnight', 'Cinnamon', 'Jolly', 'Sugar', 'Maple', 'Comet', 'Ginger',
  'Snowy', 'Pine', 'Holly', 'Cocoa', 'Merry', 'Twinkle', 'Mistletoe', 'Sleigh', 'Nutmeg', 'Peppermint',
  'Starlit', 'Woolly', 'Gingerbread', 'Candle', 'Marzipan', 'Icicle', 'Cosy', 'Glitter', 'Plum', 'Chestnut',
];

const ANIMALS = [
  'Badger', 'Otter', 'Moose', 'Robin', 'Fox', 'Walrus', 'Lynx', 'Penguin', 'Hedgehog', 'Falcon',
  'Koala', 'Raccoon', 'Bison', 'Owl', 'Panda', 'Reindeer', 'Hare', 'Puffin', 'Seal', 'Squirrel',
  'Yak', 'Beaver', 'Stoat', 'Wren', 'Marten', 'Ermine', 'Lemming', 'Alpaca', 'Elk', 'Pika',
];

/**
 * Picks n unique codenames. Each adjective and each animal is used at most once,
 * so no two codenames share a word (no "Frosty Badger" next to "Frosty Otter").
 */
export function pickCodenames(n: number, rand: () => number = Math.random): string[] {
  if (n > Math.min(ADJECTIVES.length, ANIMALS.length)) throw new Error(`Only ${ADJECTIVES.length} codenames available`);
  const adj = shuffle([...ADJECTIVES], rand);
  const ani = shuffle([...ANIMALS], rand);
  return Array.from({ length: n }, (_, i) => `${adj[i]} ${ani[i]}`);
}

export function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** One new codename that shares no word with any codename already in use. */
export function pickOneCodename(inUse: (string | null)[], rand: () => number = Math.random): string {
  const usedWords = new Set(inUse.filter(Boolean).flatMap((n) => n!.split(' ')));
  const adj = shuffle(ADJECTIVES.filter((a) => !usedWords.has(a)), rand);
  const ani = shuffle(ANIMALS.filter((a) => !usedWords.has(a)), rand);
  if (!adj.length || !ani.length) throw new Error('Ran out of codenames.');
  return `${adj[0]} ${ani[0]}`;
}
