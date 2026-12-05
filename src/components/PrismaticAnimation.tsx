interface PrismaticAnimationProps {
  inputFormat: string;
  outputFormat: string;
}

export function PrismaticAnimation({
  inputFormat,
  outputFormat,
}: PrismaticAnimationProps) {
  return (
    <div className="visual">
      <svg
        viewBox="0 0 420 265"
        role="img"
        aria-label={`Animated geometric prism transforming a ${inputFormat} file into ${outputFormat}`}
      >
        <defs>
          <pattern
            id="grid"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M20 0H0V20"
              stroke="currentColor"
              opacity=".06"
              fill="none"
            />
          </pattern>
        </defs>
        <rect width="420" height="265" fill="url(#grid)" />
        <circle
          cx="210"
          cy="120"
          r="92"
          stroke="currentColor"
          opacity=".15"
          fill="none"
          strokeDasharray="2 7"
        />
        <circle
          cx="210"
          cy="120"
          r="76"
          stroke="currentColor"
          opacity=".1"
          fill="none"
        />
        <path
          d="M210 27L297 187H123Z"
          fill="currentColor"
          fillOpacity=".06"
          stroke="#92948c"
          strokeWidth="1.5"
        />
        <path
          d="M210 27L236 166L297 187Z"
          fill="#ffc93c"
          fillOpacity=".18"
          stroke="var(--prism)"
          strokeWidth="1.3"
        />
        <path
          d="M210 27L184 166L123 187Z"
          fill="currentColor"
          fillOpacity=".11"
          stroke="#92948c"
        />
        <path
          d="M184 166H236L210 204L123 187Z"
          fill="currentColor"
          fillOpacity=".07"
          stroke="#92948c"
          strokeOpacity=".55"
        />
        <g className="core">
          <path
            d="M210 93L235 120L210 147L185 120Z"
            fill="#ffc93c"
            fillOpacity=".55"
            stroke="var(--prism)"
          />
          <path d="M210 93V147M185 120H235" stroke="var(--prism)" />
        </g>
        <path
          className="ray"
          d="M49 120H185"
          stroke="currentColor"
          strokeOpacity=".65"
          strokeWidth="1.7"
        />
        <path
          className="ray"
          d="M235 120L363 88M235 120H363M235 120L363 152"
          stroke="var(--prism)"
          strokeWidth="1.6"
          fill="none"
        />
        <circle
          className="particle"
          cx="100"
          cy="120"
          r="3"
          fill="currentColor"
        />
        <circle
          className="particle"
          cx="321"
          cy="120"
          r="3"
          fill="var(--prism)"
        />
        <g fill="currentColor" fontFamily="monospace">
          <text x="23" y="101" fontSize="10" opacity=".6">
            INPUT
          </text>
          <text id="prism-input" x="23" y="119" fontSize="12">
            {inputFormat}
          </text>
          <text x="354" y="73" fontSize="10" opacity=".6">
            OUTPUT
          </text>
          <text id="prism-output" x="354" y="119" fontSize="12">
            {outputFormat}
          </text>
        </g>
        <path d="M102 226H318" stroke="currentColor" opacity=".15" />
        <text
          x="210"
          y="246"
          textAnchor="middle"
          fontSize="10"
          letterSpacing="2.5"
          fontFamily="monospace"
          fill="currentColor"
          opacity=".65"
        >
          PRISMATIC TRANSMUTATION
        </text>
      </svg>
    </div>
  );
}
