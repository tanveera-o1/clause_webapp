import AppShell from "../shell";
import Workspace from "@/views/Workspace";

export const metadata = {
  title: "Workspace — Clause",
};

export default function Page() {
  return (
    <AppShell>
      <Workspace />
    </AppShell>
  );
}
