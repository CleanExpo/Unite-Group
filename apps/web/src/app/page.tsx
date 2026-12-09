import type { Metadata } from "next";
import { serializeJsonLd } from "@/app/grow/packages";
import { PublicHome } from "@/public/home/public-home";
import { entityJsonLd } from "@/lib/entity";
import { publicPageMetadata } from "@/lib/page-metadata";

// The public home does not read the session. The proxy caches this document.
export const revalidate = 300;

export const metadata: Metadata = publicPageMetadata({
  path: "/",
  title: "Unite-Group Nexus | Video business cards and AI marketing",
  description:
    "Unite-Group Nexus makes video business cards and does AI marketing for small businesses in Brisbane, Queensland, and across Australia and New Zealand. Living business cards, a Starter plan and email signatures, with Margot as your AI guide.",
  openGraphTitle: "Unite-Group Nexus | Video business cards and AI marketing",
  openGraphDescription: "Video business cards and AI marketing for small businesses in Brisbane and across Australia and New Zealand.",
});

export default async function RootPage() {
  // UNI-3756 (Phill 03/12/2026): the site address always shows the public home, signed in or not.
  // The console and the portal keep their own addresses behind sign-in (proxy.ts); signing in with no
  // target still lands the founder on /founder/command-centre (DEFAULT_NEXT in lib/auth/implicit-fragment.ts).
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(entityJsonLd()) }} />
      <PublicHome />
    </>
  );
}
