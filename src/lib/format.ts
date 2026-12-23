import { num } from './nutrition';

export const round = (value: number, digits = 0) => {
  const f = 10 ** digits;
  return Math.round(num(value) * f) / f;
};
