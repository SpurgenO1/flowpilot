import { z } from "zod";
import { BlockerRule, BlockerSeverity, EntityType, Role } from "../enums";
import { Id, IsoDateTime } from "./common";

/** What every rule in the blocker registry returns (blueprint §Core Engines 2). */
export const BlockerRuleResult = z.object({
  blocked: z.boolean(),
  severity: BlockerSeverity,
  explanation: z.string(),
  responsibleRole: Role,
  nextAction: z.string(),
});
export type BlockerRuleResult = z.infer<typeof BlockerRuleResult>;

/** One record behind a blocker: what the warning rests on, with the file to open when there is one. */
export const BlockerEvidence = z.object({ label: z.string(), detail: z.string(), documentId: Id.nullable() });
export type BlockerEvidence = z.infer<typeof BlockerEvidence>;

/** A row of the `blockers` table as the API returns it. */
export const Blocker = z.object({
  id: Id,
  ruleCode: BlockerRule,
  severity: BlockerSeverity,
  explanation: z.string(),
  responsibleRole: Role,
  responsibleName: z.string().nullable(),
  nextAction: z.string(),
  entityType: EntityType,
  entityId: Id,
  applicationId: Id.nullable(),
  appNo: z.string().nullable(),
  raisedAt: IsoDateTime,
  clearedAt: IsoDateTime.nullable(),
  /** The records the warning is based on, so nobody has to take it on trust. */
  evidence: z.array(BlockerEvidence),
});
export type Blocker = z.infer<typeof Blocker>;
