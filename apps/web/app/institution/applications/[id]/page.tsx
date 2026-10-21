import { CasePage } from "@/components/applications/CasePage";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <CasePage params={params} portal="institution" />;
}
