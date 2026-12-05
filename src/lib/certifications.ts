import type { Certification } from "@/types";

const GROUP_ORDER = ["Learning", "Volunteering", "Award"];

/**
 * Certificates grouped by category in a fixed order, keeping each group's
 * own sort order. Anything outside the known categories lands in "Other".
 */
export function groupCertifications(certifications: Certification[]) {
  return GROUP_ORDER.map((group) => ({
    group,
    items: certifications.filter((item) => item.category === group),
  }))
    .concat({
      group: "Other",
      items: certifications.filter((item) => !GROUP_ORDER.includes(item.category)),
    })
    .filter((group) => group.items.length > 0);
}
