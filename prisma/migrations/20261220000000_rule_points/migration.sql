-- Points per strategy rule: what breaking it costs a trade's discipline score.
-- Existing rules weigh 10 each: every rule counts the same, as it did before.
ALTER TABLE "playbook_rules" ADD COLUMN "points" INTEGER NOT NULL DEFAULT 10;
