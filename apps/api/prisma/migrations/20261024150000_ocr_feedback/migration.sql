-- What the OCR read and what an officer confirmed, field by field: the OCR learns from it.
CREATE TABLE "ocr_feedback" (
    "id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "doc_type" "DocType" NOT NULL,
    "engine" TEXT NOT NULL,
    "field_key" TEXT NOT NULL,
    "raw_value" TEXT NOT NULL,
    "shown_value" TEXT NOT NULL,
    "final_value" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "verified_by" UUID NOT NULL,
    "ignored" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ocr_feedback_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ocr_feedback_doc_type_field_key_idx" ON "ocr_feedback"("doc_type", "field_key");
