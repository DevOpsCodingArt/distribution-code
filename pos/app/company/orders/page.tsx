import { redirect } from "next/navigation";

export default function LegacyCompanyOrdersRedirect(): never {
  redirect("/company/sales?view=queue");
}
