import { v2 as cloudinary } from "cloudinary";

function looksConfigured(value: string | undefined) {
  return Boolean(value && !/placeholder|your[-_]|xxx|change[-_ ]?me|example/i.test(value));
}

const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;

if (looksConfigured(cloudName) && looksConfigured(apiKey) && looksConfigured(apiSecret)) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });
}

export { cloudinary };

export function getCloudinaryUrl(
  publicId: string,
  options: { width?: number; height?: number; quality?: number } = {}
): string {
  const { width = 800, quality = 80 } = options;
  return cloudinary.url(publicId, {
    width,
    quality,
    fetch_format: "auto",
    crop: "fill",
  });
}
