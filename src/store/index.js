import { createStore } from './createStore.js';

/**
 * The state of the online part of the game, as the server (or the mock) reported it. The client never computes coins,
 * taxes or results itself: these stores only hold what came back.
 *   player   · the session: status 'offline' | 'connecting' | 'login' | 'online', the Player profile
 *   wallet   · Wallet, transactions, taxes, loans, inventory, crypto holdings
 *   inbox    · InboxMessage list
 *   dialogue · DialogueSessions by id and the chat threads with NPCs
 *   badges   · BadgeDefs and the Badges the player earned (BadgeBook)
 *   world    · the world joined, other players, POIs, quests, places, auctions, challenges, the arena (ArenaState)
 *   ui       · notifications (toasts), the open app of the phone, a place to show on the map
 */
export function createStores(events) {
  return {
    player: createStore('player', { status: 'offline', source: 'offline', profile: null, error: null }, events),
    wallet: createStore('wallet', { wallet: null, transactions: [], taxes: null, loans: [], inventory: [], holdings: [] }, events),
    inbox: createStore('inbox', { messages: [] }, events),
    badges: createStore('badges', { defs: [], earned: [] }, events),
    dialogue: createStore('dialogue', { sessions: {}, threads: [] }, events),
    world: createStore('world', {
      worldId: null, roster: [], pois: [], quests: [], locations: [], auctions: [], businesses: [], challenges: [], arena: null,
    }, events),
    ui: createStore('ui', { toasts: [], phoneApp: null, mapFocus: null }, events),
  };
}
