import { DashboardShell } from "@/components/dashboard-shell";
import { getDashboardPayload } from "@/lib/research/service";

export const dynamic = "force-dynamic";

export default async function Home() {
  const payload = await getDashboardPayload();

  return <DashboardShell initialData={payload} />;
}
