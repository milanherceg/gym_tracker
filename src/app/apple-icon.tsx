import { ImageResponse } from 'next/og';

export const size = {
  width: 180,
  height: 180,
};
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background:
            'radial-gradient(circle at 50% 42%, #13251d 0%, #09090b 70%)',
        }}
      >
        <svg
          width="108"
          height="108"
          viewBox="0 0 240 240"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <g transform="rotate(-45 120 120)">
            {/* Center handle bar */}
            <rect
              x="76"
              y="110"
              width="88"
              height="20"
              rx="10"
              fill="#10b981"
            />
            {/* Left inner plate */}
            <rect
              x="54"
              y="72"
              width="24"
              height="96"
              rx="10"
              fill="#10b981"
            />
            {/* Left outer plate */}
            <rect
              x="30"
              y="88"
              width="18"
              height="64"
              rx="9"
              fill="#34d399"
            />
            {/* Right inner plate */}
            <rect
              x="162"
              y="72"
              width="24"
              height="96"
              rx="10"
              fill="#10b981"
            />
            {/* Right outer plate */}
            <rect
              x="192"
              y="88"
              width="18"
              height="64"
              rx="9"
              fill="#34d399"
            />
          </g>
        </svg>
      </div>
    ),
    { ...size }
  );
}
