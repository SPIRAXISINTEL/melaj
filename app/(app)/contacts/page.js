import { getLists, getContacts } from "@/lib/db";
import { getDb } from "@/lib/db";
import ContactsClient from "@/components/contacts-client";

export const metadata = { title: "Contacts" };

export default async function ContactsPage({ searchParams }) {
  const sp = await searchParams;
  const lists = getLists();
  const contacts = getContacts({ limit: 500 });
  const total = getDb().prepare("SELECT COUNT(*) AS n FROM contacts").get().n;

  return (
    <ContactsClient
      lists={lists}
      contacts={contacts}
      total={total}
      initialImport={sp?.import === "1"}
    />
  );
}
