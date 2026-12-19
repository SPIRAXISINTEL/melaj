import { getLists, getContacts } from "@/lib/db";
import { getDb } from "@/lib/db";
import ContactsClient from "@/components/contacts-client";

export const metadata = { title: "Contacts" };

export default async function ContactsPage({ searchParams }) {
  const sp = await searchParams;
  const lists = await getLists();
  const contacts = await getContacts({ limit: 500 });
  const db = await getDb();
  const total = (await db.get("SELECT COUNT(*) AS n FROM contacts"))?.n || 0;

  return (
    <ContactsClient
      lists={lists}
      contacts={contacts}
      total={total}
      initialImport={sp?.import === "1"}
    />
  );
}
