/** Where to send someone who is not happy with a result. Add a partner telemedicine service here only after clinical and legal review. */
export type HelpOption = { title: string; text: string; link?: { label: string; href: string }; urgent?: boolean };
export const HELP_OPTIONS: HelpOption[] = [
  { title: "Ask a pharmacist", text: "Take the pack to a pharmacist and show them this result. This is the quickest way to have a medicine checked in person." },
  { title: "Talk to a doctor online, free", text: "eSanjeevani is the Government of India's National Telemedicine Service. Availability and timings depend on your state.",
    link: { label: "Open eSanjeevani", href: "https://esanjeevani.mohfw.gov.in/" } },
  { title: "Report a suspected fake", text: "Tell your state drug control office or CDSCO. Keep the pack and your photos." },
  { title: "If someone has taken it and feels unwell", text: "Get medical help now. In India, call 112 or go to the nearest hospital, and take the pack along.", urgent: true },
];
