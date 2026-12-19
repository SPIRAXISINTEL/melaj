import { getDomains } from "@/lib/db";
import DomainsClient from "@/components/domains-client";

export const metadata = { title: "Domains" };

export default function DomainsPage() {
  const domains = getDomains();
  return <DomainsClient domains={domains} />;
}
