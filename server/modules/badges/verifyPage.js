// @ts-check
// The verify page for parents and teachers: an address in, its badges out, checked in the browser against Solana's
// own RPC (shared/src/solanaRead.js), so the answer does not depend on trusting this server. The server only hands
// out the page, the game's issuer key and the shared scripts. On the sample chain the page asks canned answers of the
// server instead and says so in a banner.
import { readFileSync } from 'node:fs';
import { CONFIG } from '../../../src/config.js';
import { DEFAULT_LOCALE, LOCALES, SOLANA_CLUSTER } from '../../../shared/src/constants.js';
import { SERVER_CONFIG } from '../../config.js';
import { sampleRpc } from '../../chain/sample.js';
import { fromRoot } from '../../lib/paths.js';
import { localize } from '../../lib/text.js';

const B = SERVER_CONFIG.badges;
const P = CONFIG.palette;
/** The shared modules the page imports (and what they import), served as they are. */
const SCRIPTS = ['solanaRead.js', 'constants.js', 'realData.js'];

/** Every text of texts.verify in one language (reasons included). */
const textsIn = (texts, locale) => Object.fromEntries(Object.entries(texts).map(([k, v]) =>
  [k, k === 'reasons' ? textsIn(v, locale) : localize(v, locale)]));

/** JSON inside a <script> tag: nothing in it may close the tag. */
const scriptJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function page(config) {
  const T = config.texts;
  return `<!doctype html>
<html lang="${config.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(T.title)}</title>
<style>
body { margin: 0; padding: 24px 16px; background: ${P.paper}; color: ${P.ink}; font: 16px/1.5 system-ui, sans-serif; }
main { max-width: 680px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
h1 { margin: 0; font-size: 1.5rem; }
.issuer, .banner { padding: 10px 12px; box-shadow: inset 0 0 0 2px ${P.ink}; word-break: break-all; }
.banner { background: ${P.accent}; font-weight: bold; }
form { display: flex; flex-wrap: wrap; gap: 8px; }
input { flex: 1 1 280px; padding: 8px; font: inherit; border: 2px solid ${P.ink}; background: ${P.paper}; color: ${P.ink}; }
button { padding: 8px 16px; font: inherit; font-weight: bold; border: 2px solid ${P.ink}; background: ${P.accent}; color: ${P.ink}; cursor: pointer; }
ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
li { padding: 10px 12px; box-shadow: inset 6px 0 0 0 ${P.danger}, inset 0 0 0 2px ${P.ink}; }
li.genuine { box-shadow: inset 6px 0 0 0 ${P.leafDark}, inset 0 0 0 2px ${P.ink}; }
small { color: ${P.inkSoft}; }
a { color: ${P.ink}; }
</style></head>
<body><main>
<h1>${escapeHtml(T.title)}</h1>
${config.sample ? `<p class="banner">${escapeHtml(T.sample)}</p>` : ''}
<p>${escapeHtml(T.intro)}</p>
${config.issuer ? `<p class="issuer">${escapeHtml(T.issuer)}: <code>${escapeHtml(config.issuer)}</code></p>` : `<p class="banner">${escapeHtml(T.noChain)}</p>`}
<form${config.issuer ? '' : ' hidden'}><label for="address">${escapeHtml(T.label)}</label>
<input id="address" name="address" autocomplete="off" spellcheck="false" value="${escapeHtml(config.address)}">
<button type="submit">${escapeHtml(T.button)}</button></form>
<p id="status" role="status"></p>
<ul id="badges"></ul>
</main>
<script id="config" type="application/json">${scriptJson(config)}</script>
<script type="module">
import { mintedBadge, mintsOf, mintsRequest, tokenAccountsRequest, transactionRequest, verifiedBadges } from '${B.verifyPath}/solanaRead.js';
import { isSolanaAddress, isSolanaSignature } from '${B.verifyPath}/realData.js';
const C = JSON.parse(document.getElementById('config').textContent);
const T = C.texts;
const form = document.querySelector('form');
const status = document.getElementById('status');
const list = document.getElementById('badges');
const fill = (s, v) => s.replace(/\\{(\\w+)\\}/g, (_, k) => String(v[k] ?? ''));
async function rpc(body) {
  const res = await fetch(C.rpcUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message);
  return json.result;
}
function item(b) {
  const li = document.createElement('li');
  li.className = b.genuine ? 'genuine' : '';
  const name = document.createElement('strong');
  name.textContent = (b.genuine ? '✔ ' : '✘ ') + (b.name || b.mint) + (b.symbol ? ' (' + b.symbol + ')' : '');
  const why = document.createElement('div');
  why.textContent = b.genuine ? T.genuine : T.reasons[b.reason];
  const mint = document.createElement('small');
  mint.textContent = b.mint + ' · ';
  if (C.sample) mint.append(T.sampleLink); // made-up addresses: the real explorer does not know them
  else {
    const link = document.createElement('a');
    link.href = C.explorer + '/address/' + b.mint + '?cluster=' + C.cluster;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = T.explorer;
    mint.append(link);
  }
  li.append(name, why, mint);
  return li;
}
// The badges an address holds, checked; with onlyMint just that one.
async function badgesOf(address, onlyMint = null) {
  const accounts = (await rpc(tokenAccountsRequest(address))).value.filter((a) => !onlyMint || a.account.data.parsed.info.mint === onlyMint);
  const mints = mintsOf(accounts);
  return verifiedBadges(accounts, mints.length ? (await rpc(mintsRequest(mints))).value : [], C.issuer);
}
// Only what was asked: an address shows its genuine badges (other tokens on it are none of our business), a
// transaction id the one badge it minted, genuine or not.
async function check(input) {
  list.replaceChildren();
  status.textContent = T.checking;
  try {
    if (isSolanaAddress(input)) {
      const badges = (await badgesOf(input)).filter((b) => b.genuine);
      status.textContent = badges.length ? fill(T.summary, { n: badges.length }) : T.none;
      list.replaceChildren(...badges.map(item));
    } else if (isSolanaSignature(input)) {
      const minted = mintedBadge(await rpc(transactionRequest(input)));
      if (!minted) return (status.textContent = T.txNotFound);
      const [badge] = await badgesOf(minted.owner, minted.mint);
      status.textContent = fill(T.txFound, { address: minted.owner });
      list.replaceChildren(item(badge ?? { mint: minted.mint, name: '', symbol: '', genuine: false, reason: 'NOT_HELD' }));
    } else return (status.textContent = T.invalid);
    history.replaceState(null, '', '?address=' + encodeURIComponent(input) + '&lang=' + C.lang);
  } catch {
    status.textContent = T.error;
  }
}
form.addEventListener('submit', (e) => {
  e.preventDefault();
  check(form.address.value.trim());
});
if (C.issuer && C.address) check(C.address);
</script></body></html>`;
}

export function registerVerifyPage(app, ctx) {
  const chain = ctx.chain;
  app.get(B.verifyPath, async (request, reply) => {
    const query = /** @type {Record<string, string>} */ (request.query);
    const lang = LOCALES.includes(query.lang) ? query.lang : DEFAULT_LOCALE;
    const config = {
      lang,
      address: query.address ?? '',
      issuer: chain.issuer,
      rpcUrl: chain.rpcUrl,
      sample: chain.sample,
      explorer: B.explorer,
      cluster: SOLANA_CLUSTER,
      texts: textsIn(ctx.texts.verify, lang),
    };
    return reply.header('cache-control', 'no-store').type('text/html; charset=utf-8').send(page(config));
  });

  app.get(`${B.verifyPath}/:file`, async (request, reply) => {
    const file = /** @type {any} */ (request.params).file;
    if (!SCRIPTS.includes(file)) return reply.status(404).send();
    return reply.type('text/javascript; charset=utf-8').send(readFileSync(fromRoot(`shared/src/${file}`), 'utf8'));
  });

  if (chain.sample) app.post(`${B.verifyPath}/sample-rpc`, async (request) => sampleRpc(request.body));
}
