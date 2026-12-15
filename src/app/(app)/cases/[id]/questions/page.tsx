import { redirect } from "next/navigation";

export default async function QuestionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/cases/${encodeURIComponent(id)}?tab=conversation`);
}
