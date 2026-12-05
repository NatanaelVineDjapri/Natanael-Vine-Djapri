import type { Metadata } from "next";
import Container from "@/components/layout/Container";
import TextReveal from "@/components/motion/TextReveal";
import Reveal from "@/components/motion/Reveal";
import CertificateArchive from "@/components/ui/CertificateArchive";
import { getCertifications } from "@/lib/data/certifications";

export const metadata: Metadata = {
  title: "Certificates",
  description:
    "Certificates from courses, volunteer roles, and awards earned by Natanael Vine Djapri.",
};

export const revalidate = 60;

export default async function CertificationsPage() {
  const certifications = await getCertifications();

  return (
    <div className="pt-[72px]">
      <Container className="py-24 md:py-32">
        <div className="flex items-center gap-4">
          <span className="eyebrow">Archive</span>
          <span className="eyebrow">{certifications.length} certificates</span>
        </div>

        <h1 className="mt-10 text-[clamp(2.75rem,8vw,7rem)] leading-[0.95]">
          <TextReveal as="span" text="All" className="block" />
          <TextReveal
            as="span"
            text="certificates."
            className="text-mute-2 block italic"
            delay={0.08}
          />
        </h1>

        <Reveal delay={0.2}>
          <p className="text-mute-2 border-line/70 mt-12 max-w-xl border-t pt-6 leading-relaxed text-balance-pretty">
            Courses I&apos;ve completed, volunteer roles I&apos;ve taken on, and
            awards along the way. Click any certificate to see it in full and
            verify the credential.
          </p>
        </Reveal>

        <CertificateArchive certifications={certifications} />
      </Container>
    </div>
  );
}
