import Link from "next/link";
import { notFound } from "next/navigation";
import { SegmentBoard } from "@/components/segments/SegmentBoard";
import { requireUser } from "@/lib/auth/session";
import { getSegmentDetail, SegmentError } from "@/lib/segments/service";

export const metadata = { title: "Segmento — UNFOLLOW PRO" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  let detail;
  try {
    detail = await getSegmentDetail(user.id, id);
  } catch (e) {
    if (e instanceof SegmentError) notFound();
    throw e;
  }
  return (
    <>
      <Link href="/segmentos" className="mb-4 inline-block text-sm text-muted hover:text-white">
        ← Segmentos
      </Link>
      <SegmentBoard
        segment={{ id: detail.segment.id, name: detail.segment.name, description: detail.segment.description }}
        hasImport={detail.importedAt !== null}
        rows={detail.profiles.map((p) => ({
          id: p.id, username: p.username, status: p.status, note: p.note, youFollow: p.youFollow, followsYou: p.followsYou,
        }))}
      />
    </>
  );
}
