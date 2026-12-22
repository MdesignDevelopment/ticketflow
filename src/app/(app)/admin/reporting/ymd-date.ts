// yyyy-mm-dd <-> local Date for the DS DatePicker (no timezone shifts: both use local calendar parts).
const pad = (n: number) => String(n).padStart(2, '0')
export const ymdToDate = (ymd: string) => new Date(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)))
export const dateToYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
