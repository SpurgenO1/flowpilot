import { RouteStage, ScoreSetting, SlaRule } from "@flowpilot/shared";
import { z } from "zod";
import applicationTypesJson from "../application-types.json";
import routesJson from "../routes.json";
import scoreSettingsJson from "../score-settings.json";
import slaRulesJson from "../sla-rules.json";

/*
  Default APH configuration. The seed copies these into the database; after
  that, admins change them from the console and the code never needs to.
  Each file is validated against the shared schemas when it loads, so a typo
  fails loudly instead of routing applications the wrong way.
*/

export const DEFAULT_ROUTES = z
  .array(z.object({ code: z.string(), name: z.string(), stages: z.array(RouteStage) }))
  .parse(routesJson);

export const DEFAULT_APPLICATION_TYPES = z
  .array(z.object({ name: z.string(), route: z.string() }))
  .refine((types) => types.every((t) => DEFAULT_ROUTES.some((r) => r.code === t.route)), "Unknown route code in application-types.json")
  .parse(applicationTypesJson);

export const DEFAULT_SLA_RULES = z.array(SlaRule.omit({ id: true })).parse(slaRulesJson);

export const DEFAULT_SCORE_SETTINGS = z.array(ScoreSetting).parse(scoreSettingsJson);
