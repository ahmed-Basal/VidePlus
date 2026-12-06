import { VideoForm } from "@/components/VideoForm";

export default function UploadVideoPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold text-white">Upload Video</h1>
      <VideoForm />
    </div>
  );
}
