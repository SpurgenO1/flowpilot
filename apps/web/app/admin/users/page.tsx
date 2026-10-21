"use client";

import { UserPlusIcon } from "@phosphor-icons/react/dist/ssr";
import { ROLE_LABEL, Role, UserBody } from "@flowpilot/shared";
import { useState } from "react";
import { Avatar, Loading, PageHeader } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useMe } from "@/lib/auth";
import { useCreateUser, useUpdateUser } from "@/lib/hooks/actions";
import { useInstitutions, useUsers } from "@/lib/hooks/queries";

function AddUser() {
  const create = useCreateUser();
  const institutions = useInstitutions();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", role: "SCRUTINY_OFFICER" as Role, title: "", regionId: "", institutionId: "" });
  const regions = [...new Map((institutions.data ?? []).map((i) => [i.region.id, i.region])).values()];
  const body = { ...form, title: form.title || undefined, regionId: form.regionId || undefined, institutionId: form.institutionId || undefined };
  const check = UserBody.safeParse(body);
  const needsRegion = ["SCRUTINY_OFFICER", "REGIONAL_OFFICER"].includes(form.role);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlusIcon /> Add user
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-sheet">
        <DialogHeader>
          <DialogTitle className="display text-[1.4rem] font-medium">Add a user</DialogTitle>
          <DialogDescription>They get a temporary password and must change it at first sign-in.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Input placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input placeholder="Official email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input placeholder="Title (optional)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as Role })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Role.options.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_LABEL[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {needsRegion && (
            <Select value={form.regionId} onValueChange={(v) => setForm({ ...form, regionId: v })}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Region" />
              </SelectTrigger>
              <SelectContent>
                {regions.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {form.role === "INSTITUTION" && (
            <Select value={form.institutionId} onValueChange={(v) => setForm({ ...form, institutionId: v })}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Institution" />
              </SelectTrigger>
              <SelectContent>
                {institutions.data?.map((i) => (
                  <SelectItem key={i.id} value={i.id}>
                    {i.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {!check.success && form.name && <p className="text-[12px] text-late-ink">{check.error.issues[0]?.message}</p>}
        </div>
        <DialogFooter>
          <Button disabled={!check.success || create.isPending} onClick={() => check.success && create.mutate(check.data, { onSuccess: () => setOpen(false) })}>
            Add user
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Users are never deleted, only deactivated, so history stays complete. */
export default function Users() {
  const me = useMe();
  const { data, isLoading } = useUsers();
  const update = useUpdateUser();
  return (
    <div className="space-y-6">
      <PageHeader kicker="users" title="Users" lede="One row per official or institution login. Deactivating keeps every record they touched." actions={<AddUser />} />
      {isLoading ? (
        <Loading rows={5} />
      ) : (
        <ul className="sheet divide-y divide-rule">
          {data?.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
              <Avatar name={u.name} size={30} />
              <div className="min-w-0 flex-[1_1_14rem]">
                <div className="text-[14px] font-medium text-ink">{u.name}</div>
                <div className="truncate text-[12px] text-ink-3">
                  {u.email} · {u.title}
                </div>
              </div>
              <span className="rounded-[3px] bg-sheet-2 px-2 py-0.5 text-[12px] text-ink-2">{ROLE_LABEL[u.role]}</span>
              <label className="inline-flex items-center gap-2 text-[12px] text-ink-2">
                <Switch checked={u.isActive} disabled={u.id === me.user.id} onCheckedChange={(v) => update.mutate({ id: u.id, isActive: v })} />
                {u.isActive ? "Active" : "Deactivated"}
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
