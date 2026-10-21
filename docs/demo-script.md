# Demo script

The nine steps from the blueprint, with the exact clicks. Start the stack with `docker compose -f infra/docker-compose.yml up -d` and open http://localhost. Keep Mailpit (http://localhost:8025) open in a second tab for step 5.

Before each rehearsal: **Admin → Demo clock → Rebuild demo data**. Switch roles from the avatar menu at the top right. The whole script also runs as a test: `pnpm --filter @flowpilot/api test:e2e`.

| # | Role | Do this | You should see | Criterion |
| --- | --- | --- | --- | --- |
| 1 | Institution (`nodal@kaveri.demo`) | **New application** → *Increase in Intake* → programme and intake → **Submit** | The form says it will take the *Scrutiny + EVC* route; the case opens at Scrutiny, assigned to Ananya Iyer (the least-loaded Southern officer) | Workflow accuracy |
| 2 | Officer → Regional → Bureau Head | Open each portal | Ananya's queue (4 files, including the new one) → Southern region pendency and workload → national heatmap, 4 decisions waiting | Role-based dashboards |
| 3 | Officer, then Institution | Officer opens the new case → **Return** with a reason. Institution opens it → **Resubmit** | Deficiency card with the reason; after resubmission the case is back at Scrutiny with a fresh deadline | Workflow accuracy, audit trail |
| 4 | Officer (`ananya.iyer@aicte.demo`) | Open **Kaveri College · Increase in Intake** | Blocker cards: Fire NOC undertaking overdue (blocking), Scrutiny past SLA, lease expiring. **Forward** is held, with the reason shown | Visibility of pending cases |
| 5 | Admin → Regional Officer | Admin: **Demo clock → Advance 7 days**. Then switch to Dr. S. Raghavan | Header shows the simulated date. The RD's bell has new L2 escalations, e.g. EVC scheduling for Kaveri's Additional Course Mailpit shows the escalation emails and `[SMS]` messages | Timely alerts |
| 6 | Institution, then Officer | Institution home → *Documents running out* → drop a file named like `lease_valid_till_31-03-2056.pdf`. Officer → **To verify** → confirm the values | OCR shows *Valid till 2056-03-31* with a confidence; after verification the old lease is *Renewed* and the warning clears | Reliable deadline tracking |
| 7 | Admin → Bureau Head | Advance the clock **30 days**. Bureau → **Compliance → Institution scores** | Godavari Valley's library undertaking goes overdue and its score drops from amber 55 to **red 45** | Reliable deadline tracking |
| 8 | Admin | **SLA & escalation** → EVC scheduling → change *Due* from 10 to 7 days → **Save** | Toast: applied to every open item now. The deadline job reruns at once | Configurable rules |
| 9 | Admin | **Audit trail → Verify every link** (intact) → **Simulate a direct DB edit** → **Verify** again. For a sceptical judge, edit the row for real instead: `docker compose -f infra/docker-compose.yml exec api node dist/tamper.js` (a raw SQL UPDATE, no API) | The check names the exact row that was edited; every row after it turns red | Complete audit trail |

Also worth showing if there is time:
- **Admin → Workflow builder**: drag a station, change SLA days, **Publish version 2**. Cases in progress keep version 1.
- **Bureau → Decisions**: approve with conditions. The decision creates an undertaking that then appears under Compliance.
- **EVC member** (`k.subramanian@evc.demo`): after advancing the clock, file a visit report; the regional officer can then forward the case.
