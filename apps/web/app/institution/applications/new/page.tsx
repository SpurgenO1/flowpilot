"use client";

import { PaperPlaneTiltIcon } from "@phosphor-icons/react/dist/ssr";
import { CreateApplicationBody } from "@flowpilot/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useSubmitApplication } from "@/lib/hooks/actions";
import { useApplicationTypes } from "@/lib/hooks/queries";

/** Demo step 1: the institution submits; the API picks the route from application_types. */
export default function NewApplication() {
  const router = useRouter();
  const types = useApplicationTypes();
  const submit = useSubmitApplication();
  const [typeId, setTypeId] = useState("");
  const [programme, setProgramme] = useState("");
  const [current, setCurrent] = useState("");
  const [proposed, setProposed] = useState("");
  const [remarks, setRemarks] = useState("");
  const type = types.data?.find((t) => t.id === typeId);
  const intake = type?.name.toLowerCase().includes("intake");
  const body = {
    applicationTypeId: typeId,
    programme,
    currentIntake: intake && current ? Number(current) : undefined,
    proposedIntake: intake && proposed ? Number(proposed) : undefined,
    remarks: remarks || undefined,
  };
  const check = CreateApplicationBody.safeParse(body);

  return (
    <div className="max-w-2xl">
      <PageHeader kicker="New application" title="Apply to AICTE" lede="Tell us what you are applying for. FlowPilot routes it through the stages the Approval Process Handbook prescribes." />
      <form
        className="mt-8 space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (check.success) submit.mutate(check.data, { onSuccess: (r) => router.push(`/institution/applications/${r.id}`) });
        }}
      >
        <div>
          <Label className="text-[13px]">Application type</Label>
          <Select value={typeId} onValueChange={setTypeId}>
            <SelectTrigger className="mt-1.5 w-full">
              <SelectValue placeholder="Choose what you are applying for" />
            </SelectTrigger>
            <SelectContent>
              {types.data?.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {type && (
            <p className="mt-2 rounded-[4px] bg-blue-wash/60 px-3 py-2 text-[13px] text-blue-deep">
              This goes through the <b>{type.routeName}</b> route. You&apos;ll see each stage, and who holds your file, as it moves.
            </p>
          )}
        </div>
        <div>
          <Label htmlFor="prog" className="text-[13px]">Programme</Label>
          <Input id="prog" className="mt-1.5" value={programme} onChange={(e) => setProgramme(e.target.value)} placeholder="e.g. B.E. Computer Science and Engineering" />
        </div>
        {intake && (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="cur" className="text-[13px]">Current intake</Label>
              <Input id="cur" className="mt-1.5" type="number" min={0} value={current} onChange={(e) => setCurrent(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="pro" className="text-[13px]">Proposed intake</Label>
              <Input id="pro" className="mt-1.5" type="number" min={0} value={proposed} onChange={(e) => setProposed(e.target.value)} />
            </div>
          </div>
        )}
        <div>
          <Label htmlFor="rem" className="text-[13px]">Anything AICTE should know (optional)</Label>
          <Textarea id="rem" className="mt-1.5" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </div>
        {!check.success && programme && <p className="text-[12px] text-late-ink">{check.error.issues[0]?.message}</p>}
        <Button type="submit" size="lg" disabled={!check.success || submit.isPending}>
          <PaperPlaneTiltIcon /> Submit application
        </Button>
        <p className="text-[12px] text-ink-3">Upload supporting documents from the application page once it is submitted. Dates on leases and certificates are read automatically.</p>
      </form>
    </div>
  );
}
