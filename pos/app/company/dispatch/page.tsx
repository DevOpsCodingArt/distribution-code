import { redirect } from "next/navigation";

export default function LegacyCompanyDispatchRedirect(): never {
  redirect("/company/sales?view=dispatch");
}
