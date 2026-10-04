-- Achievement badges: earned in the game, then minted on Solana as non-transferable tokens (server/chain/).
-- `owner` is the address the server keeps for the player, `claimed_to` a wallet of a parent or teacher with a copy.
CREATE TABLE badges (
  player_id       TEXT NOT NULL REFERENCES players(id),
  badge_id        TEXT NOT NULL,
  earned_at       TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'PENDING', -- PENDING | MINTED | FAILED
  owner           TEXT,
  signature       TEXT,
  attempts        INTEGER NOT NULL DEFAULT 0,
  claimed_to      TEXT,
  claim_signature TEXT,
  PRIMARY KEY (player_id, badge_id)
);
CREATE INDEX badges_waiting ON badges (status);
