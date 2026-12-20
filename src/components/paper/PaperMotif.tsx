import type { ReactNode } from 'react'
import type { PaperId } from '../../core/papers'

// 72-unit line drawings. The paper supplies the negative space in each motif.
const motifs: Record<PaperId, ReactNode> = {
  celadon: (
    <>
      <path d="M34 27C35 15 45 15 50 7M39 18q1-6-5-10M35 24Q27 14 16 15M31 20l-4-10M44 14l9 1" />
      <g fill="currentColor" stroke="none">
        <path d="M28 17Q17 6 11 12q7 0 17 5M25 16q-8 1-11 9 8-3 11-9M37 13Q28 11 28 4q6 2 9 9M41 16q7-5 15 7-10-1-15-7M44 13Q41 6 47 2q1 6-3 11M50 9q7-6 13-1-9 4-13 1M29 14q-9-6-7-10l7 10" />
      </g>
      <path
        fill="currentColor"
        fillOpacity=".13"
        d="M27 26Q33 35 23 43C14 51 20 60 27 63v3h18v-3c7-3 13-12 4-20Q39 35 45 26Z"
      />
      <path
        d="M27 26q9 3 18 0M30 31q6 2 12 0M22 46q14 5 28 0M21 49q15 5 30 0M27 63h18M26 53q0 4 3 6M13 67h46"
        strokeWidth="1.15"
      />
      <path d="M13 59h-3M62 63h-4" />
    </>
  ),
  cobalt: (
    <>
      <path d="M5 25C5 17 67 17 67 25C67 33 5 33 5 25Z" fill="currentColor" fillOpacity=".06" />
      <path
        d="M5 25C8 43 17 52 25 54L26 59Q36 63 46 59L47 54C55 52 64 43 67 25"
        fill="currentColor"
        fillOpacity=".09"
      />
      <path d="M7 31Q35 40 65 31M17 48Q36 56 55 48M25 54Q36 58 47 54M26 57Q36 61 46 57M12 62h48" />
      <path
        d="M36 48q-8-5 0-12 8 7 0 12Zm0 0q-8 0-10-8 5 0 7 3m3 5q8 0 10-8-5 0-7 3M28 45c-7 6-14-9-7-8 5 0 3 7 0 4m23 4c7 6 14-9 7-8-5 0-3 7 0 4"
        fill="currentColor"
        fillOpacity=".22"
        strokeWidth="1.25"
      />
      <path
        d="M17 24q17-3 38 0M46 14c-2-4 5-5 6-2 6-4 9 4 4 4H33m-6 0h-3M21 11h12m-8-1q2-6 7-2"
        strokeWidth="1.2"
      />
    </>
  ),
  lotus: (
    <>
      <path d="M35 46Q22 30 36 10 51 29 35 46Z" fill="currentColor" fillOpacity=".12" />
      <path
        d="M35 46Q16 42 16 18q9 3 14 11M35 46Q54 42 56 18q-10 4-14 11"
        fill="currentColor"
        fillOpacity=".08"
      />
      <path
        d="M35 46Q19 52 5 32q14-1 23 8M35 46Q55 52 67 32q-11-2-22 7"
        fill="currentColor"
        fillOpacity=".19"
      />
      <path
        d="M36 46Q31 53 36 65M20 45q-3 1-6 6 14 3 21-5m17-1q4 1 6 6-15 4-21-5M36 40V23M36 60q10-10 25-1H46l7 4q-9 2-17-3M7 59h17m-8 5h14m12 2h12"
        strokeWidth="1.3"
      />
      <circle cx="58" cy="9" r="2" fill="currentColor" stroke="none" />
    </>
  ),
  ochre: (
    <>
      <path d="M5 27Q35-4 67 27L47 47Q36 36 25 47Z" fill="currentColor" fillOpacity=".1" />
      <path
        d="M5 27l34 34M67 27 33 61M16 20l12 19M27 15l5 19M36 13v24M46 16l-6 23M57 20 44 41"
        strokeWidth="1.05"
        opacity=".42"
      />
      <path
        d="M12 32 22 23l6 5 7-7 11 11 5-5 9 6M18 38 29 29l4 3 3-3 7 6 3-3 9 6M25 47l14 14M47 47 33 61M30 44l6 12 6-12M36 43v13m0 1q10 2 13 0l6-1"
        strokeWidth="1.45"
      />
      <path d="M53 57q8-7 14-5l-3 6q-7 2-11-1Z" fill="currentColor" />
      <circle cx="45" cy="22" r="3.2" fill="currentColor" stroke="none" />
      <circle cx="36" cy="56" r="1.4" fill="currentColor" />
    </>
  ),
  azurite: (
    <>
      <circle cx="49" cy="19" r="10" stroke="none" fill="currentColor" fillOpacity=".34" />
      <path d="M12 46l12-12 5 4 3-3 8 9 6-6 19 15H9Z" stroke="none" fill="currentColor" fillOpacity=".14" />
      <path d="M5 51l13-10 3 2 4-6 13 12 8-9 4 3 5-6 4 2 8 10M16 47 10 53h19m2 1h29M15 59h23m6 1h15M27 64h20" />
      <path
        d="M27 11v5q-4 5-11 6 11 2 22 0-7-1-11-6M22 23v5l-9 3q14 3 28 0l-9-3v-5M21 33v7m12-6v9M27 26v2M7 27h7M39 33h11q7-5 12-1h5"
        strokeWidth="1.65"
      />
      <path d="M25 39l-4 9m34-10-4 9" strokeWidth="1.1" />
    </>
  ),
  lacquer: (
    <>
      <path d="M11 42C-1 10 48-8 62 23M66 36Q66 58 43 64" opacity=".65" strokeWidth="1.15" />
      <path
        d="M39 35C37 25 33 21 24 19L8 15Q12 28 32 38L20 45l14-2Q48 42 50 34C51 26 46 25 50 23Q53 22 54 25l11-1-10-3C49 14 41 19 43 27Q47 35 39 35Z"
        fill="currentColor"
        fillOpacity=".1"
      />
      <path d="M38 31Q43 15 22 6L28 17M15 21l12 7M18 26l12 6M24 31l7 4M25 43 8 54m22-11L16 56m12-15 7-3m17-17h.1" />
      <path d="M32 59h19q9-1 5-7-2-3-6 0-5-9-11-3-3 4 1 5h4M22 60h4M6 37h10" strokeWidth="1.15" />
      <path d="M10 17q6 11 20 16L18 22Z" fill="currentColor" stroke="none" />
    </>
  ),
  xuan: (
    <>
      <path d="M24 41 54 8q4-3 7 0 3 3 0 6L30 48Z" fill="currentColor" fillOpacity=".12" />
      <path d="m26 39 7 6m-3-10 7 6m18-31 4 4M25 42c-14 3-8 12-18 17q23 0 22-13Z" />
      <path
        d="M25 47Q14 60 7 59q17 1 20-11M4 61q19 4 41-4 21-7 17-12-11-6-25 0 20-2 20 1 1 10-53 15"
        fill="currentColor"
        stroke="none"
      />
      <circle cx="49" cy="61" r="1.7" fill="currentColor" />
      <circle cx="59" cy="57" r=".7" />
    </>
  ),
  ink: (
    <>
      <path d="M14 25C14 17 58 17 58 25L66 54q0 8-30 8T6 54Z" fill="currentColor" fillOpacity=".12" />
      <path d="M6 54Q36 64 66 54M15 48Q36 42 57 48L54 33Q36 29 18 33Z" strokeWidth="1.25" />
      <path d="M41 37 53 6l11 4-15 31-11 1Z" fill="var(--bg)" />
      <path d="M48 40 61 9l3 1-15 31-11 1 3-5Z" fill="currentColor" fillOpacity=".6" />
      <path d="m52 13 5 2m-7 3 5 2m-9 9 5 2M8 13h7q3-5 7-1 3-8 10-2 3 3-2 4h-3m6 2h7" />
      <ellipse cx="36" cy="51" rx="20" ry="3.5" fill="currentColor" fillOpacity=".6" />
    </>
  ),
}
export default function PaperMotif({ id }: { id: PaperId }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 72 72"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="paperMotif"
    >
      {motifs[id]}
    </svg>
  )
}
