import AppShell from "../shell";
import History from "@/views/History";

export const metadata = {
  title: "Saved briefs — Clause",
};

export default function Page() {
  return (
    <AppShell>
      <History />
    </AppShell>
  );
}
