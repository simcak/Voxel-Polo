// The shapes of the shared types (shared/src/types.js): which keys an object must have and which it may have.
// expectShape fails on a missing key and on any key the contract does not know (isScam, sellerId, … must never leak).
import assert from 'node:assert/strict';

const S = (required, optional = []) => ({ required, optional });

export const SHAPES = {
  Player: S(['id', 'nickname', 'locale', 'level', 'coins', 'taxDebt', 'restrictions', 'skinId', 'createdAt']),
  Wallet: S(['coins', 'taxDebt', 'restrictions', 'gameCard']),
  GameCard: S(['number', 'holder', 'expires']),
  Transaction: S(['id', 'amount', 'type', 'reasonCode', 'description', 'createdAt'], ['grossAmount', 'taxAmount', 'netAmount']),
  DecisionOutcome: S(['coinsDelta', 'verdict', 'lessonId', 'title', 'explanation', 'alternativePaths'], ['grossAmount', 'taxAmount', 'netAmount']),
  AlternativePath: S(['choiceLabel', 'outcomeSummary', 'coinsDelta']),
  DialogueSession: S(['id', 'npcId', 'scenarioId', 'messages', 'allowsFreeText', 'status'], ['pendingChoices', 'outcome']),
  DialogueMessage: S(['id', 'from', 'text', 'createdAt']),
  DialogueChoice: S(['id', 'label']),
  // CONTRACT-REQUEST: docs/contract-requests/backend-inbox-dialogue.md (scenarioId of a chat that opens a dialogue)
  InboxMessage: S(['id', 'kind', 'sender', 'subject', 'body', 'availableActions', 'resolved', 'createdAt'], ['mediaUrl', 'scenarioId']),
  Quest: S(['id', 'kind', 'title', 'summary', 'status'], ['npcId', 'worldId', 'position']),
  LoanOffer: S(['id', 'lenderType', 'amount', 'interestRate', 'apr', 'fees', 'termDays', 'installment', 'risks', 'pros']),
  Loan: S(['id', 'offerId', 'principal', 'remaining', 'nextDueAt', 'status', 'schedule']),
  TaxState: S(['taxDebt', 'lateFee', 'isOverdue', 'breakdown'], ['dueAt']),
  PriceBreakdown: S(['basePrice', 'vatRate', 'vatAmount', 'fees', 'total']),
  ItemRef: S(['itemId', 'kind', 'name']),
  InventoryItem: S(['item', 'qty']),
  ShopLocation: S(['id', 'worldId', 'name', 'specialization', 'position', 'districtTier', 'rentPerDay']),
  MarketOffer: S(['id', 'locationId', 'item', 'price', 'stock']),
  Rental: S(['locationId', 'endsAt', 'rentPerDay']),
  Auction: S(['id', 'worldId', 'buildingId', 'position', 'districtTier', 'startingPrice', 'currentBid', 'minStep', 'endsAt', 'leaseHours']),
  Business: S(['id', 'buildingId', 'ownerId', 'ideaId', 'leaseEndsAt', 'dailyFees', 'revenueToday']),
  BusinessIdea: S(['id', 'title', 'summary', 'specialization', 'startCost', 'dailyFees', 'risk']),
  CryptoAsset: S(['id', 'symbol', 'price', 'history']),
  CryptoHolding: S(['assetId', 'qty', 'avgPrice']),
  Recipe: S(['id', 'output', 'inputs', 'cost', 'locationSpecialization']),
  Challenge: S(['id', 'worldId', 'kind', 'position', 'reward'], ['rings', 'timeLimitSec', 'activeUntil']),
  LeaderboardEntry: S(['rank', 'nickname', 'timeMs']),
  MapPoi: S(['id', 'worldId', 'kind', 'label', 'position'], ['refId']),
  Vec3: S(['x', 'y', 'z']),
  Notification: S(['kind', 'title', 'body'], ['refId']),
  WorldPlayer: S(['id', 'nickname', 'skinId']),
};

/** Fails unless `obj` has exactly the keys of `type` (required ones all present, nothing unknown). */
export function expectShape(obj, type) {
  const shape = SHAPES[type];
  assert.ok(shape, `unknown type ${type}`);
  assert.ok(obj && typeof obj === 'object', `${type}: not an object`);
  for (const key of shape.required) assert.ok(key in obj && obj[key] !== undefined, `${type}: missing ${key}`);
  for (const key of Object.keys(obj)) assert.ok(shape.required.includes(key) || shape.optional.includes(key), `${type}: unknown key ${key}`);
}

export const expectShapes = (list, type) => {
  assert.ok(Array.isArray(list), `${type}[]: not an array`);
  for (const item of list) expectShape(item, type);
};
