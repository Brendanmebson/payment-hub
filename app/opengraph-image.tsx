import { OG_SIZE, renderOgImage } from "@/lib/seo/ogImage";

export const alt = "URLhook: one webhook URL for Flutterwave and Paystack";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return renderOgImage();
}
