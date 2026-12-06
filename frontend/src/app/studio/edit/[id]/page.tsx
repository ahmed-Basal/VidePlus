import { VideoForm } from "@/components/VideoForm";

export default async function EditVideoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold text-white">Edit Video</h1>
      <VideoForm editVideoId={Number(id)} />
    </div>
  );
}
