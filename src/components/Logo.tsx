const P = 'M20 9h17a17 17 0 0 1 0 34h-8v4.5a7.5 7.5 0 0 1-15 0V15a6 6 0 0 1 6-6z';

/** Chữ P dày như keycap, lòng chữ là chữ V. Nằm trong khung x 14-54, y 9-59. */
export const LogoShape = () => (
  <g className="logo">
    <path className="side" d={P} transform="translate(0 4)" />
    <path className="top" d={P} />
    <path className="cut" d="m27.5 20.5 7.5 11.5 7.5-11.5" />
  </g>
);

/** Logo theo màu của theme; bản màu cố định ở public/icon.svg. */
export const Logo = ({size = 32}: {size?: number}) => (
  <svg width={size} height={size} viewBox="10 6 48 56" aria-hidden="true">
    <LogoShape />
  </svg>
);
