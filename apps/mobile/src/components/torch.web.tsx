// The wooden torch that stands in for the letter I, drawn for the website.
// The drawing is 100 wide and 300 tall; the letters are 200 tall, so the flame
// rises above them.
export function Torch({ height }: { height: number }) {
  return (
    <svg aria-hidden width={height / 3} height={height} viewBox="0 0 100 300" style={{ display: 'block', overflow: 'visible', flexShrink: 0 }}>
      {/* flame, from the outside in */}
      <path fill="#E8841A" d="M50 0C56 24 84 42 87 76c2 26-14 44-37 44S11 102 13 76c1-16 10-26 16-38 4 8 6 14 11 18C38 36 40 16 50 0z" />
      <path fill="#F9B233" d="M52 24c3 20 24 32 25 56 1 22-10 38-27 38S22 104 24 82c1-10 5-16 9-24 3 8 7 12 11 14-3-18 1-34 8-48z" />
      <path fill="#FFD963" d="M52 52c2 14 15 22 15 38 0 16-6 27-17 27s-18-10-17-24c1-8 4-12 7-17 2 5 4 8 7 9-1-13 1-23 5-33z" />
      <path fill="#FFF4C9" d="M51 80c1 8 8 12 8 21 0 9-4 15-9 15s-9-6-9-13c0-9 8-13 10-23z" />
      {/* bowl */}
      <path fill="#3A2415" d="M17 114h66l-6 30H23z" />
      <path fill="#5B3A21" d="M17 114h66l-1.5 8h-63z" />
      <path fill="#C98B2B" d="M22 141h56l-2 9H24z" />
      <path fill="#E9B44C" d="M22 141h56l-.7 3H22.7z" />
      {/* handle, with light on the left and grain */}
      <path fill="#8A5A34" d="M29 150h42l-5 144q-16 8-32 0z" />
      <path fill="#A87144" d="M29 150h15l-2 147q-5-1-8-3z" />
      <path fill="#643F22" d="M60 150h11l-5 144q-4 2-8 3z" />
      <g fill="none" stroke="#5B3820" strokeWidth="1.6" strokeLinecap="round">
        <path d="M37 158c2 22-1 38 1 62 M39 236c1 18 0 32 1 50 M50 156c-2 20 2 30 1 46 M51 236c-1 20 1 34 0 54 M57 162c1 24-2 40-1 66 M55 246c1 14 0 24 0 40" />
        <path d="M51 206c5 4 5 12 0 16-5-4-5-12 0-16z M51 211c2 2 2 4 0 6" />
      </g>
      {/* cord */}
      <path fill="#D9B98A" d="M30.5 168h39l-.5 6h-38z M31 178h38l-.4 6H31.4z" />
      <path fill="#B08C5B" d="M58 168h11.5l-.5 6H58z M58 178h11l-.4 6H58z" />
    </svg>
  );
}
