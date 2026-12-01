// The Add a device page's small word helpers, shared by its modules.

/** 'a', 'a and b', 'a, b and c'. */
export const list = xs => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** The word for n of a thing: noun(1, 'line') 'line', noun(2, 'line') 'lines'. */
export const noun = (n, one, many = `${one}s`) => (n === 1 ? one : many);

/** n and the word: plural(2, 'error') '2 errors'. */
export const plural = (n, one, many) => `${n} ${noun(n, one, many)}`;

/** 'component' -> 'Component'. */
export const capitalise = s => (s ? `${s[0].toUpperCase()}${s.slice(1)}` : '');
