import { redirect } from "next/navigation";

export default function LegacyCompanyPosRedirect(): never {
  redirect("/company/sales?view=desk");
}
