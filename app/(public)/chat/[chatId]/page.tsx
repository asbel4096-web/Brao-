import { redirect } from "next/navigation";

/** Notifications carry the app's address of a chat. */
export default function Page({ params }: { params: { chatId: string } }) {
  redirect(`/messages/${params.chatId}`);
}
