import { getCurrentUserId } from "@/lib/session";
import { redirect } from "next/navigation";

export default async function MyProfile() {
  const userId = await getCurrentUserId();

  if (!userId) redirect("/sign-in");

  redirect(`/profile/me/${encodeURIComponent(userId)}`);
}
