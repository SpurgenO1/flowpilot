-- Document review: what the officer confirmed when verifying, or why the document was rejected.
ALTER TABLE "documents" ADD COLUMN "review" JSONB,
ADD COLUMN "rejected_by" UUID,
ADD COLUMN "rejected_at" TIMESTAMP(3),
ADD COLUMN "reject_reason" TEXT;
