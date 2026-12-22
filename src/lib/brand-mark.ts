/**
 * Geometry of the TicketFlow mark on a 96 grid: a TF monogram on a teal tile, the F's middle arm in
 * saffron. Shared by the inline mark (components/ui/TicketFlowLogo.tsx) and the PDF report header
 * (lib/report-pdf/ReportDocument.tsx). Keep public/brand/ticketflow-mark.svg and app/icon.svg in step.
 */
export const TF_MARK = {
  radius: 12,
  /** T and F, letters in on-tile-teal. */
  letters: 'M14 24H48V36H37V74H25V36H14ZM54 24H82V36H66V74H54Z',
  /** The F's middle arm, in saffron. */
  arm: { x: 54, y: 46, width: 23, height: 11 },
} as const
