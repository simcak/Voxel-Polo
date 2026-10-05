-- The numbers of an inbox message (JSON, e.g. {"fee": 150}), rolled when it arrived from the vars of its type, so its
-- texts and outcome stay the same. `template_id` is now `<typeId>/<variantId>` (a bare type id is its first variant).
ALTER TABLE inbox_messages ADD COLUMN vars TEXT;
