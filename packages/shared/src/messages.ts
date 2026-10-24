/*
  Every message FlowPilot sends: subject and body with {variables}.
  Change wording here and it changes everywhere (blueprint §Notifications).
*/

export const MESSAGES = {
  STAGE_REMINDER: {
    subject: "{appNo}: {stage} is due in {days} days",
    body: "{institution}'s application is at {stage}. It is due on {dueDate}.",
  },
  STAGE_OVERDUE: {
    subject: "Overdue: {appNo} at {stage}",
    body: "{institution}'s application passed its {stage} deadline on {dueDate}. Responsible: {assignee}.",
  },
  STAGE_ESCALATED: {
    subject: "Escalation L{level}: {appNo} stuck at {stage} for {daysOver} days past due",
    body: "{institution}'s application is {daysOver} days past its {stage} deadline. Responsible: {assignee}.",
  },
  UNDERTAKING_REMINDER: {
    subject: "Undertaking due in {days} days: {condition}",
    body: "{institution} must submit evidence for “{condition}” by {dueDate}.",
  },
  UNDERTAKING_OVERDUE: {
    subject: "Undertaking overdue: {condition}",
    body: "{institution} has not submitted verified evidence for “{condition}”. It was due on {dueDate}.",
  },
  UNDERTAKING_ESCALATED: {
    subject: "Escalation L{level}: undertaking overdue by {daysOver} days ({institution})",
    body: "“{condition}” was due on {dueDate} and is still open.",
  },
  DOC_EXPIRY_REMINDER: {
    subject: "{docType} expires in {days} days",
    body: "{institution}'s {docType} is valid until {validUntil}. Upload the renewal before it expires.",
  },
  DOC_EXPIRED: {
    subject: "{docType} has expired",
    body: "{institution}'s {docType} expired on {validUntil}. Applications that need it are blocked until a renewal is verified.",
  },
  DOC_ESCALATED: {
    subject: "Escalation L{level}: expired {docType} ({institution})",
    body: "{institution}'s {docType} expired {daysOver} days ago and no verified renewal is on file.",
  },
  EVC_SCHEDULING_REMINDER: {
    subject: "Schedule the EVC for {appNo} within {days} days",
    body: "{institution} has been waiting in the EVC queue since {queuedAt}.",
  },
  EVC_ESCALATED: {
    subject: "Escalation L{level}: EVC for {appNo} not scheduled",
    body: "{institution} has waited {daysOver} days past the scheduling deadline.",
  },
  APPLICATION_SUBMITTED: {
    subject: "Application {appNo} received",
    body: "Your application was routed to “{route}”. First stage: {stage}.",
  },
  APPLICATION_RETURNED: {
    subject: "{appNo} returned for deficiency",
    body: "Reason recorded by {actor}: {reason}",
  },
  APPLICATION_RESUBMITTED: {
    subject: "{appNo} resubmitted",
    body: "{institution} resubmitted. The case is back at {stage} with a fresh deadline.",
  },
  APPLICATION_ADVANCED: {
    subject: "{appNo} moved to {stage}",
    body: "{institution}'s application moved to {stage}.",
  },
  DECISION_RECORDED: {
    subject: "Decision on {appNo}: {outcome}",
    body: "{actor} recorded: {reason}",
  },
  EVC_SCHEDULED: {
    subject: "EVC visit fixed for {scheduledOn}",
    body: "The Expert Visit Committee will visit {institution} on {scheduledOn}.",
  },
  DOCUMENT_REFERRED: {
    subject: "Inspection needed: {document}",
    body: "{officer} sent {document} of {institution} for inspection on site: {reason} It will be verified or rejected once it has been seen in person.",
  },
  DOCUMENT_REJECTED: {
    subject: "Document rejected: {document}",
    body: "{officer} could not accept {document} for {institution}: {reason} Please upload a corrected copy.",
  },
  EVIDENCE_SUBMITTED: {
    subject: "Evidence submitted: {condition}",
    body: "{institution} uploaded evidence. It needs an official's verification.",
  },
} as const;

export type MessageTemplate = keyof typeof MESSAGES;

export function renderMessage(template: MessageTemplate, vars: Record<string, string | number>) {
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
  return { subject: fill(MESSAGES[template].subject), body: fill(MESSAGES[template].body) };
}
