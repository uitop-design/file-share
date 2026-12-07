import {
  FileArchive,
  FileAudio,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileType,
  FileVideo,
  File as GenericFile,
} from 'lucide-react';
import { type FileKind, fileKind } from '@/lib/format';

const icons: Record<FileKind, { Icon: typeof GenericFile; color: string }> = {
  image: { Icon: FileImage, color: 'text-violet-500 bg-violet-50' },
  pdf: { Icon: FileType, color: 'text-red-500 bg-red-50' },
  sheet: { Icon: FileSpreadsheet, color: 'text-emerald-600 bg-emerald-50' },
  text: { Icon: FileText, color: 'text-sky-600 bg-sky-50' },
  archive: { Icon: FileArchive, color: 'text-amber-600 bg-amber-50' },
  audio: { Icon: FileAudio, color: 'text-pink-500 bg-pink-50' },
  video: { Icon: FileVideo, color: 'text-orange-500 bg-orange-50' },
  other: { Icon: GenericFile, color: 'text-slate-500 bg-slate-100' },
};

type Props = { mimeType: string; name: string; thumbnailUrl?: string | null };

export function FileIcon({ mimeType, name, thumbnailUrl }: Props) {
  if (thumbnailUrl) {
    return (
      <img
        src={thumbnailUrl}
        alt=""
        loading="lazy"
        className="size-9 shrink-0 rounded-md object-cover ring-1 ring-slate-200"
      />
    );
  }
  const { Icon, color } = icons[fileKind(mimeType, name)];
  return (
    <span className={`flex size-9 shrink-0 items-center justify-center rounded-md ${color}`}>
      <Icon className="size-5" />
    </span>
  );
}
