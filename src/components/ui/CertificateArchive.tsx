"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import Reveal from "@/components/motion/Reveal";
import CoverPlaceholder from "./CoverPlaceholder";
import CertificateLightbox from "./CertificateLightbox";
import { groupCertifications } from "@/lib/certifications";
import type { Certification } from "@/types";

/** Compact card in ProjectCard's style; four to a row on desktop. */
function CertificateCard({
  certification,
  onOpen,
}: {
  certification: Certification;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group border-line/70 flex w-full flex-col border-t pt-6 text-left"
    >
      <div className="border-line bg-ink-2 relative aspect-[4/3] w-full overflow-hidden border">
        {certification.image ? (
          <Image
            src={certification.image}
            alt={`Certificate: ${certification.title}`}
            fill
            sizes="(min-width: 1024px) 23vw, (min-width: 640px) 45vw, 100vw"
            className="object-contain transition-transform duration-[1200ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
          />
        ) : (
          <CoverPlaceholder />
        )}
      </div>

      <div className="mt-5 flex items-start justify-between gap-3">
        <h3 className="font-display group-hover:text-mute-2 text-lg leading-snug transition-colors duration-500">
          {certification.title}
        </h3>
        <span className="text-mute mt-1.5 shrink-0 font-mono text-[0.625rem] tracking-[0.16em]">
          {certification.year}
        </span>
      </div>

      <p className="text-mute mt-2 font-mono text-[0.625rem] tracking-[0.18em] uppercase">
        {certification.issuer} / {certification.category}
      </p>

      {certification.description ? (
        <p className="text-mute-2 mt-3 line-clamp-3 text-sm leading-relaxed">
          {certification.description}
        </p>
      ) : null}

      {certification.credentialId ? (
        <p className="text-mute mt-3 truncate font-mono text-[0.5625rem] tracking-[0.06em]">
          ID: {certification.credentialId}
        </p>
      ) : null}
    </button>
  );
}

export default function CertificateArchive({
  certifications,
}: {
  certifications: Certification[];
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const active = certifications.find((item) => item.id === openId) ?? null;
  const close = useCallback(() => setOpenId(null), []);

  return (
    <>
      <div className="mt-24 space-y-24">
        {groupCertifications(certifications).map((group) => (
          <section key={group.group}>
            <Reveal>
              <p className="eyebrow">
                {group.group} <span className="ml-3">{group.items.length}</span>
              </p>
            </Reveal>
            <div className="mt-8 grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-4">
              {group.items.map((certification, index) => (
                <Reveal key={certification.id} delay={(index % 4) * 0.06}>
                  <CertificateCard
                    certification={certification}
                    onOpen={() => setOpenId(certification.id)}
                  />
                </Reveal>
              ))}
            </div>
          </section>
        ))}
      </div>

      <CertificateLightbox certification={active} onClose={close} />
    </>
  );
}
