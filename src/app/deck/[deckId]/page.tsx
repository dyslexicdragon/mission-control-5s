import { redirect } from "next/navigation";
import { isDeckId } from "@/contracts/loop1";

export default async function DeckPage({
  params,
}: {
  params: Promise<{ deckId: string }>;
}) {
  const { deckId } = await params;
  if (!isDeckId(deckId)) {
    redirect("/deck/bridge");
  }
  // Persistent DeckShell + SharedRoomEngine are mounted in src/app/deck/layout.tsx
  // so deck transitions morph the single 3D room without unmounting WebGL.
  return null;
}
