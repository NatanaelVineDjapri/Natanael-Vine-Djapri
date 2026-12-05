"use client";

import Image from "next/image";
import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import CoverPlaceholder from "./CoverPlaceholder";
import type { Certification } from "@/types";

/** Full-size view of one certificate. Pass `null` to close. */
export default function CertificateLightbox({
  certification,
  onClose,
}: {
  certification: Certification | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!certification) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [certification, onClose]);

  return (
    <AnimatePresence>
      {certification ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          onClick={onClose}
          data-lenis-prevent
          className="bg-ink/94 fixed inset-0 z-[90] flex items-center justify-center p-6 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.94, y: 18 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, y: 18 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            onClick={(event) => event.stopPropagation()}
            className="relative max-h-full w-full max-w-3xl overflow-auto"
          >
            <div className="border-line bg-ink-2 relative aspect-[4/3] max-h-[78vh] w-full border">
              {certification.image ? (
                <Image
                  src={certification.image}
                  alt={`Certificate: ${certification.title}`}
                  fill
                  sizes="90vw"
                  className="object-contain"
                />
              ) : (
                <CoverPlaceholder />
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <p className="font-display text-paper text-2xl">{certification.title}</p>
                <p className="text-mute mt-1 font-mono text-[0.625rem] tracking-[0.16em] uppercase">
                  {certification.issuer} / {certification.year}
                  {certification.credentialId ? ` / ID ${certification.credentialId}` : ""}
                </p>
                {certification.description ? (
                  <p className="text-mute-2 mt-3 max-w-xl text-sm leading-relaxed">
                    {certification.description}
                  </p>
                ) : null}
              </div>
              <div className="flex items-baseline gap-6">
                {certification.url ? (
                  <a
                    href={certification.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-mute hover:text-paper link-wipe font-mono text-[0.625rem] tracking-[0.2em] uppercase transition-colors duration-500"
                  >
                    Verify credential
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={onClose}
                  className="text-mute hover:text-paper font-mono text-[0.625rem] tracking-[0.2em] uppercase transition-colors duration-500"
                >
                  Close (Esc)
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
