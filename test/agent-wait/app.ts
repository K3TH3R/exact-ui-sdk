import type { Answer } from './app.contract.d.ts';

let waiting: ((answer: { yes: boolean }) => void)[] = [];

export const grants = '';

export const answer: Answer = (source, args) => {
  if (source === 'personDecides') return new Promise((resolve) => { waiting.push(resolve); });
  const decided = { yes: args[0] === true };
  for (const resolve of waiting) resolve(decided);
  waiting = [];
  return decided;
};
