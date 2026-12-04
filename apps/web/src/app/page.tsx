import type { Metadata } from "next";
import { serializeJsonLd } from "@/app/grow/packages";
import { PublicHome } from "@/public/home/public-home";
import { entityJsonLd } from "@/lib/entity";
import { publicPageMetadata } from "@/lib/page-metadata";

// Rendered at request time, as before UNI-3756; the page no longer reads the session.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = publicPageMetadata({
  path: "/",
  title: "Unite Group | Living business cards & growth for Australian businesses",
  description:
    "Living business cards, Starter plans and email signatures for businesses in Australia and New Zealand. One system to be found, impress and convert — with Margot as your AI guide.",
  openGraphTitle: "Unite Group | Every business. One system.",
  openGraphDescription: "Living business cards and clear growth paths for Australian businesses.",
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
