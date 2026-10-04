// The sample data of the shared contract (shared/fixtures), as the mock server's content. Development only.
import auctions from '../../../shared/fixtures/auctions.json' with { type: 'json' };
import badges from '../../../shared/fixtures/badges.json' with { type: 'json' };
import businessIdeas from '../../../shared/fixtures/businessIdeas.json' with { type: 'json' };
import challenges from '../../../shared/fixtures/challenges.json' with { type: 'json' };
import crypto from '../../../shared/fixtures/crypto.json' with { type: 'json' };
import inbox from '../../../shared/fixtures/inbox.json' with { type: 'json' };
import items from '../../../shared/fixtures/items.json' with { type: 'json' };
import lessons from '../../../shared/fixtures/lessons.json' with { type: 'json' };
import loanOffers from '../../../shared/fixtures/loanOffers.json' with { type: 'json' };
import npcs from '../../../shared/fixtures/npcs.json' with { type: 'json' };
import offers from '../../../shared/fixtures/offers.json' with { type: 'json' };
import player from '../../../shared/fixtures/player.json' with { type: 'json' };
import pois from '../../../shared/fixtures/pois.json' with { type: 'json' };
import quests from '../../../shared/fixtures/quests.json' with { type: 'json' };
import recipes from '../../../shared/fixtures/recipes.json' with { type: 'json' };
import scenarios from '../../../shared/fixtures/scenarios.json' with { type: 'json' };
import shops from '../../../shared/fixtures/shops.json' with { type: 'json' };
import solanaSample from '../../../shared/fixtures/solanaSample.json' with { type: 'json' };

export const FIXTURES = {
  auctions, badges, businessIdeas, challenges, crypto, inbox, items, lessons, loanOffers, npcs, offers, player, pois, quests, recipes,
  scenarios, shops, solanaSample,
};

export const itemById = (id) => items.find((i) => i.itemId === id);
export const shopById = (id) => shops.find((s) => s.id === id);
