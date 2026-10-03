-- Ledger lines keep their text template and its values, so every reader sees them worded in their own language.
-- Lines written before keep the text they were written with.
ALTER TABLE transactions ADD COLUMN text_template TEXT; -- JSON: a key of texts.transactions, or a content text { cs, en }
ALTER TABLE transactions ADD COLUMN text_values TEXT;   -- JSON: the placeholder values, plain or localized { cs, en }
