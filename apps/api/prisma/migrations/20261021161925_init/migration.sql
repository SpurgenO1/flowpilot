-- CreateEnum
CREATE TYPE "Role" AS ENUM ('INSTITUTION', 'SCRUTINY_OFFICER', 'REGIONAL_OFFICER', 'EVC_MEMBER', 'COMMITTEE_MEMBER', 'BUREAU_HEAD', 'ADMIN');

-- CreateEnum
CREATE TYPE "StageCode" AS ENUM ('SCRUTINY', 'EVC', 'SAC_SHC', 'DECISION');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('SUBMITTED', 'IN_STAGE', 'RETURNED', 'DECISION_PENDING', 'APPROVED', 'CONDITIONALLY_APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "UndertakingStatus" AS ENUM ('PENDING', 'EVIDENCE_SUBMITTED', 'VERIFIED', 'OVERDUE', 'REJECTED');

-- CreateEnum
CREATE TYPE "DocValidityStatus" AS ENUM ('VALID', 'EXPIRING', 'EXPIRED', 'RENEWED');

-- CreateEnum
CREATE TYPE "EvcVisitStatus" AS ENUM ('QUEUED', 'SCHEDULED', 'COMPLETED', 'OVERDUE');

-- CreateEnum
CREATE TYPE "BlockerSeverity" AS ENUM ('BLOCKING', 'WARNING');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL', 'SMS');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED');

-- CreateEnum
CREATE TYPE "DocType" AS ENUM ('LEASE_DEED', 'FIRE_NOC', 'BUILDING_COMPLETION', 'AFFIDAVIT', 'AUDITED_ACCOUNTS', 'EVIDENCE', 'EVC_REPORT', 'OTHER');

-- CreateEnum
CREATE TYPE "SlaEntity" AS ENUM ('STAGE', 'UNDERTAKING', 'DOCUMENT', 'EVC_VISIT');

-- CreateTable
CREATE TABLE "regions" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "office" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "regions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "title" TEXT,
    "region_id" UUID,
    "institution_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "institutions" (
    "id" UUID NOT NULL,
    "aicte_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "region_id" UUID NOT NULL,
    "compliance_score" INTEGER NOT NULL DEFAULT 100,
    "late_submissions_12m" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "institutions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "route_templates" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "route_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "route_stages" (
    "id" UUID NOT NULL,
    "route_template_id" UUID NOT NULL,
    "stage_code" "StageCode" NOT NULL,
    "sequence" INTEGER NOT NULL,
    "sla_days" INTEGER NOT NULL,
    "assignee_role" "Role" NOT NULL,
    "can_return" BOOLEAN NOT NULL DEFAULT true,
    "human_only" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "route_stages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_types" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "route_template_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "application_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sla_rules" (
    "id" UUID NOT NULL,
    "entity_type" "SlaEntity" NOT NULL,
    "stage_code" "StageCode",
    "label" TEXT NOT NULL,
    "warn_before_days" INTEGER[],
    "due_days" INTEGER,
    "escalation_levels" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sla_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "score_settings" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "label" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "score_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" UUID NOT NULL,
    "app_no" TEXT NOT NULL,
    "institution_id" UUID NOT NULL,
    "application_type_id" UUID NOT NULL,
    "route_template_id" UUID NOT NULL,
    "current_stage" "StageCode",
    "status" "ApplicationStatus" NOT NULL,
    "region_id" UUID NOT NULL,
    "assigned_to" UUID,
    "submitted_at" TIMESTAMP(3) NOT NULL,
    "stage_entered_at" TIMESTAMP(3),
    "stage_due_at" TIMESTAMP(3),
    "risk_score" INTEGER NOT NULL DEFAULT 0,
    "details" JSONB NOT NULL DEFAULT '{}',
    "decision_reason" TEXT,
    "decided_by" UUID,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stage_history" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "stage_code" "StageCode",
    "entered_at" TIMESTAMP(3) NOT NULL,
    "exited_at" TIMESTAMP(3),
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stage_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deficiencies" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "stage_code" "StageCode" NOT NULL,
    "reason" TEXT NOT NULL,
    "raised_by" UUID NOT NULL,
    "raised_at" TIMESTAMP(3) NOT NULL,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deficiencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evc_visits" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "queued_at" TIMESTAMP(3) NOT NULL,
    "due_by" DATE NOT NULL,
    "scheduled_on" DATE,
    "members" JSONB NOT NULL DEFAULT '[]',
    "status" "EvcVisitStatus" NOT NULL,
    "report_summary" TEXT,
    "recommendation" TEXT,
    "report_document_id" UUID,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "evc_visits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "undertakings" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "condition_text" TEXT NOT NULL,
    "due_date" DATE NOT NULL,
    "status" "UndertakingStatus" NOT NULL,
    "evidence_document_id" UUID,
    "verified_by" UUID,
    "verified_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "undertakings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "application_id" UUID,
    "undertaking_id" UUID,
    "doc_type" "DocType" NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_key" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "ocr_data" JSONB,
    "uploaded_by" UUID NOT NULL,
    "uploaded_at" TIMESTAMP(3) NOT NULL,
    "verified_by" UUID,
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_validity" (
    "id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "valid_from" DATE,
    "valid_until" DATE,
    "status" "DocValidityStatus" NOT NULL,
    "renews_document_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_validity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blockers" (
    "id" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "application_id" UUID NOT NULL,
    "rule_code" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "responsible_role" "Role" NOT NULL,
    "responsible_name" TEXT,
    "next_action" TEXT NOT NULL,
    "severity" "BlockerSeverity" NOT NULL,
    "raised_at" TIMESTAMP(3) NOT NULL,
    "cleared_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "blockers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "escalations" (
    "id" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "application_id" UUID,
    "level" INTEGER NOT NULL,
    "escalated_to" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "episode" TEXT NOT NULL,
    "raised_at" TIMESTAMP(3) NOT NULL,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "escalations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "template" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "status" "NotificationStatus" NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 0,
    "application_id" UUID,
    "dedupe_key" TEXT,
    "sent_at" TIMESTAMP(3) NOT NULL,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "prev_hash" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "regions_code_key" ON "regions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_role_region_id_idx" ON "users"("role", "region_id");

-- CreateIndex
CREATE UNIQUE INDEX "institutions_aicte_id_key" ON "institutions"("aicte_id");

-- CreateIndex
CREATE UNIQUE INDEX "route_templates_code_version_key" ON "route_templates"("code", "version");

-- CreateIndex
CREATE UNIQUE INDEX "route_stages_route_template_id_sequence_key" ON "route_stages"("route_template_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "application_types_name_key" ON "application_types"("name");

-- CreateIndex
CREATE UNIQUE INDEX "score_settings_key_key" ON "score_settings"("key");

-- CreateIndex
CREATE UNIQUE INDEX "applications_app_no_key" ON "applications"("app_no");

-- CreateIndex
CREATE INDEX "applications_region_id_status_idx" ON "applications"("region_id", "status");

-- CreateIndex
CREATE INDEX "applications_assigned_to_idx" ON "applications"("assigned_to");

-- CreateIndex
CREATE INDEX "stage_history_application_id_idx" ON "stage_history"("application_id");

-- CreateIndex
CREATE INDEX "documents_institution_id_idx" ON "documents"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "document_validity_document_id_key" ON "document_validity"("document_id");

-- CreateIndex
CREATE INDEX "blockers_application_id_cleared_at_idx" ON "blockers"("application_id", "cleared_at");

-- CreateIndex
CREATE INDEX "escalations_entity_id_episode_level_idx" ON "escalations"("entity_id", "episode", "level");

-- CreateIndex
CREATE INDEX "notifications_user_id_sent_at_idx" ON "notifications"("user_id", "sent_at");

-- CreateIndex
CREATE INDEX "notifications_dedupe_key_idx" ON "notifications"("dedupe_key");

-- CreateIndex
CREATE UNIQUE INDEX "audit_logs_seq_key" ON "audit_logs"("seq");

-- CreateIndex
CREATE INDEX "audit_logs_entity_id_idx" ON "audit_logs"("entity_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "regions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "regions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_stages" ADD CONSTRAINT "route_stages_route_template_id_fkey" FOREIGN KEY ("route_template_id") REFERENCES "route_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_types" ADD CONSTRAINT "application_types_route_template_id_fkey" FOREIGN KEY ("route_template_id") REFERENCES "route_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_application_type_id_fkey" FOREIGN KEY ("application_type_id") REFERENCES "application_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_route_template_id_fkey" FOREIGN KEY ("route_template_id") REFERENCES "route_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "regions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stage_history" ADD CONSTRAINT "stage_history_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deficiencies" ADD CONSTRAINT "deficiencies_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evc_visits" ADD CONSTRAINT "evc_visits_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "undertakings" ADD CONSTRAINT "undertakings_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "undertakings" ADD CONSTRAINT "undertakings_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_validity" ADD CONSTRAINT "document_validity_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
