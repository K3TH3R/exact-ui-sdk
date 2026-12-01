import type { Answer } from './app.contract.d.ts';

const MOVIES = ['Alien', 'Aliens', 'Alien 3', 'Alien Resurrection', 'Alice', 'Alita', 'Amadeus', 'Amélie', 'Apollo 13', 'Arrival', 'Brazil', 'Casablanca', 'Heat', 'Jaws', 'Psycho'];
const PAGE = 3;

type Held = { text: string; page: number; ask: number; resolve: (value: unknown) => void; reject: (error: Error) => void };

let held: Held[] = [];
let asked: string[] = [];

export const grants = '';

export const answer: Answer = (source, args) => {
  if (source === 'searchMovies') {
    const [text, page, ask] = args as [string, number, number];
    asked.push(`${text}@${page}`);
    return new Promise((resolve, reject) => { held.push({ text, page, ask, resolve, reject }); }) as never;
  }
  const [which, how] = args as [string, string];
  const now = which === 'oldest' ? held.slice(0, 1) : held.slice(-1);
  held = held.filter((h) => !now.includes(h));
  for (const h of now) {
    const all = MOVIES.filter((title) => title.toLowerCase().includes(h.text.trim().toLowerCase()));
    if (how === 'fail') h.reject(new Error("Couldn't load movies"));
    else if (how === 'nothing') h.resolve(null);
    else h.resolve({ ask: h.ask, titles: all.slice(h.page * PAGE, h.page * PAGE + PAGE), more: all.length > h.page * PAGE + PAGE });
  }
  return { asked: asked.join(' ') } as never;
};
