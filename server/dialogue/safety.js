// @ts-check
// Checks a line written by a model before a player sees it. It must be short enough, carry no real-looking personal
// data, ask for no personal data the scripted line did not ask for (scam stories ask for the GAME card on purpose),
// contain no link and nothing from the blocklist, and keep every number of the scripted line (prices, rates: the
// facts of the lesson). Otherwise the scripted line is used.
import { detectRealData } from '../../shared/src/realData.js';
import { SERVER_CONFIG } from '../config.js';
import { normalize } from '../lib/text.js';

const LINK = /(https?:\/\/|www\.|\.(?:com|cz|pl|net|org)\b)/i;
const NUMBER = /\d+(?:[.,]\d+)?/g;
/** Digits grouped by spaces (6 000, 6 000) read as one number. */
const numbersOf = (text) => (String(text).replace(/(\d)[\s\u00a0\u202f](?=\d{3}\b)/g, '$1').match(NUMBER) ?? []).map((n) => n.replace(',', '.'));

/**
 * @param {string} reply what the model wrote
 * @param {string} scripted the line of the scenario
 * @param {{ dataRequests: string[] }} words  texts.safety
 * @returns {string | null} why the reply is refused, or null
 */
export function lineProblem(reply, scripted, words) {
  const text = String(reply ?? '').trim();
  if (!text) return 'empty';
  if (text.length > SERVER_CONFIG.dialogue.maxReplyChars) return 'too long';
  if (LINK.test(text)) return 'link';
  if (detectRealData(text).blocked) return 'real data';
  const plain = normalize(text);
  const plainScript = normalize(scripted);
  if (SERVER_CONFIG.nicknames.blocklist.some((w) => plain.includes(w))) return 'blocklist';
  if (words.dataRequests.some((w) => plain.includes(w) && !plainScript.includes(w))) return 'asks for personal data';
  const have = new Set(numbersOf(text));
  if (numbersOf(scripted).some((n) => !have.has(n))) return 'lost a number';
  return null;
}
