import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import crypto from "crypto";
import sharp from "sharp";

const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100 MB
const IMAGE_MAX_DIMENSION = 1920;
const THUMB_WIDTH = 480;
const THUMB_HEIGHT = 360;
const WEBP_QUALITY = 75;

const VIDEO_EXTENSIONS = new Set(["mp4", "webm", "ogg", "mov", "avi", "mkv", "flv"]);

function getExt(filename: string): string {
  const parts = filename.split(".");
  return parts.length > 1 ? (parts.pop() ?? "bin").toLowerCase() : "bin";
}

async function compressImage(
  buffer: Buffer,
  uploadDir: string,
  basename: string
): Promise<{ url: string; thumbnailUrl: string; fileSize: number; originalSize: number }> {
  const originalSize = buffer.byteLength;

  // Full-size compressed image
  const compressed = await sharp(buffer)
    .rotate() // auto-rotate from EXIF
    .resize(IMAGE_MAX_DIMENSION, IMAGE_MAX_DIMENSION, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer();

  const filename = `${basename}.webp`;
  await writeFile(join(uploadDir, filename), compressed);

  // Thumbnail
  const thumb = await sharp(buffer)
    .rotate()
    .resize(THUMB_WIDTH, THUMB_HEIGHT, { fit: "cover" })
    .webp({ quality: 65 })
    .toBuffer();

  const thumbFilename = `${basename}_thumb.webp`;
  await writeFile(join(uploadDir, thumbFilename), thumb);

  return {
    url: `/uploads/${filename}`,
    thumbnailUrl: `/uploads/${thumbFilename}`,
    fileSize: compressed.byteLength,
    originalSize,
  };
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const files = formData.getAll("files") as File[];
    const phase = formData.get("phase")?.toString() || "RECEIPT";

    if (!files || files.length === 0) {
      return NextResponse.json({ error: "No files provided" }, { status: 400 });
    }

    const uploadDir = join(process.cwd(), "public", "uploads");
    await mkdir(uploadDir, { recursive: true });

    // Process all files in parallel
    const results = await Promise.all(
      files
        .filter((file) => file.name && file.size > 0)
        .map(async (file) => {
          if (file.size > MAX_FILE_SIZE) {
            throw new Error(`File "${file.name}" exceeds the 100 MB limit.`);
          }

          const bytes = await file.arrayBuffer();
          const buffer = Buffer.from(bytes);
          const ext = getExt(file.name);
          const uniqueId = crypto.randomUUID();
          const basename = `${phase.toLowerCase()}_${uniqueId}`;
          const isVideo = file.type.startsWith("video/") || VIDEO_EXTENSIONS.has(ext);

          if (isVideo) {
            // Save video as-is (client-side compression recommended for large files)
            const filename = `${basename}.${ext}`;
            await writeFile(join(uploadDir, filename), buffer);
            return {
              url: `/uploads/${filename}`,
              thumbnailUrl: null,
              type: "VIDEO",
              fileSize: buffer.byteLength,
              originalSize: buffer.byteLength,
            };
          }

          // Image: compress with sharp
          try {
            const result = await compressImage(buffer, uploadDir, basename);
            return { ...result, type: "IMAGE" };
          } catch {
            // Fallback: save original if sharp fails (e.g. unsupported format)
            const filename = `${basename}.${ext}`;
            await writeFile(join(uploadDir, filename), buffer);
            return {
              url: `/uploads/${filename}`,
              thumbnailUrl: null,
              type: "IMAGE",
              fileSize: buffer.byteLength,
              originalSize: buffer.byteLength,
            };
          }
        })
    );

    return NextResponse.json({ success: true, files: results });
  } catch (err: any) {
    console.error("Upload error:", err);
    return NextResponse.json({ error: err.message || "Upload failed" }, { status: 500 });
  }
}
