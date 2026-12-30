import AppShell from "../shell";
import Templates from "@/views/Templates";

export const metadata = {
  title: "Templates — Clause",
};

export default function Page() {
  return (
    <AppShell>
      <Templates />
    </AppShell>
  );
}
