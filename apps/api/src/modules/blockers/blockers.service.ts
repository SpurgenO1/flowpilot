import { Injectable } from "@nestjs/common";
import type { Uow } from "../../common/prisma.service";
import { isActive, loadWorld } from "../../common/world";
import { ClockService } from "../clock/clock.service";
import { evaluate } from "./rules";

/**
 * Blocker engine (modules/blockers). Rules run after every relevant event
 * (upload, transition, verification) and again in the deadline job; this keeps
 * the `blockers` table in line with what the rules say right now.
 */
@Injectable()
export class BlockersService {
  constructor(private readonly clock: ClockService) {}

  async sync(uow: Uow, filter: { applicationIds?: string[]; institutionId?: string } = {}) {
    const w = await loadWorld(uow.tx, this.clock.nowIso());
    const now = new Date(w.now);
    let opened = 0;
    let cleared = 0;
    const key = (rule: string, id: string) => `${rule}:${id}`;

    for (const app of w.applications) {
      if (filter.applicationIds && !filter.applicationIds.includes(app.id)) continue;
      if (filter.institutionId && app.institutionId !== filter.institutionId) continue;
      const open = w.blockers.filter((b) => b.applicationId === app.id);
      if (!isActive(app) && !open.length) continue;

      const wanted = new Map(evaluate(w, app).map((h) => [key(h.rule, h.entityId), h]));
      for (const b of open) {
        const h = wanted.get(key(b.ruleCode, b.entityId));
        if (!h) {
          await uow.tx.blocker.update({ where: { id: b.id }, data: { clearedAt: now } });
          cleared++;
        } else {
          if (b.explanation !== h.result.explanation || b.responsibleName !== h.responsibleName || b.nextAction !== h.result.nextAction) {
            await uow.tx.blocker.update({
              where: { id: b.id },
              data: { explanation: h.result.explanation, responsibleRole: h.result.responsibleRole, responsibleName: h.responsibleName, nextAction: h.result.nextAction },
            });
          }
          wanted.delete(key(b.ruleCode, b.entityId));
        }
      }
      if (wanted.size) {
        await uow.tx.blocker.createMany({
          data: [...wanted.values()].map((h) => ({
            entityType: h.entityType,
            entityId: h.entityId,
            applicationId: app.id,
            ruleCode: h.rule,
            explanation: h.result.explanation,
            responsibleRole: h.result.responsibleRole,
            responsibleName: h.responsibleName,
            nextAction: h.result.nextAction,
            severity: h.result.severity,
            raisedAt: now,
          })),
        });
        opened += wanted.size;
      }
    }
    return { opened, cleared };
  }
}
