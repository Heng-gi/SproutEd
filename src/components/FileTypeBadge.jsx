import React from "react";
import { FileCode2, FileImage, FileSpreadsheet, FileText, MessageCircle, Presentation } from "lucide-react";

export function fileKindFor(type) {
  const value = String(type || "").toUpperCase();
  if (value === "CHAT") return "chat";
  if (value === "PDF") return "pdf";
  if (value === "PPT" || value === "PPTX") return "ppt";
  if (value === "DOC" || value === "DOCX") return "word";
  if (["PNG", "JPG", "JPEG", "WEBP", "GIF", "BMP", "IMAGE"].includes(value)) return "image";
  return "text";
}

export function FileTypeBadge({ type, size = 19 }) {
  const kind = fileKindFor(type);
  const Icon =
    kind === "chat"
      ? MessageCircle
      : kind === "ppt"
        ? Presentation
        : kind === "image"
          ? FileImage
          : kind === "word"
            ? FileSpreadsheet
            : kind === "text"
              ? FileCode2
              : FileText;

  return (
    <span className="file-icon" data-kind={kind}>
      <Icon size={size} strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}
