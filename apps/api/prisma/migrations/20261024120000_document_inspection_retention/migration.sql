-- Documents an officer could not settle from the file alone go for inspection on site;
-- stored files past their retention period are removed (the record and its SHA-256 stay).
ALTER TABLE "documents" ADD COLUMN "referred_by" UUID,
ADD COLUMN "referred_at" TIMESTAMP(3),
ADD COLUMN "refer_reason" TEXT,
ADD COLUMN "purged_at" TIMESTAMP(3);

-- Retention periods, editable under Admin > Score weights (defaults as in packages/workflow-config).
INSERT INTO "score_settings" ("id", "key", "value", "label", "group", "updated_at") VALUES
  (gen_random_uuid(), 'retention.rejectedFileDays', 365, 'Keep the file of a rejected document for (days)', 'RETENTION', CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'retention.closedCaseYears', 8, 'Keep the files of a decided or withdrawn case for (years)', 'RETENTION', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
