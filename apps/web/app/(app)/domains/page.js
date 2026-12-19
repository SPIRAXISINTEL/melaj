import { getDomains } from "@/lib/db";
import DomainsClient from "@/components/domains-client";

export const metadata = { title: "Domains" };

export default async function DomainsPage() {
  const domains = await getDomains();
  return <DomainsClient domains={domains} />;
}
