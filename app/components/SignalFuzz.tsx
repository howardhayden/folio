type BackgroundStaticFilterProps = {
  animated?: boolean;
  id: string;
};

function BackgroundStaticFilter({ animated = false, id }: BackgroundStaticFilterProps) {
  return (
    <filter
      id={id}
      x="-10%"
      y="-10%"
      width="120%"
      height="120%"
      colorInterpolationFilters="sRGB"
    >
      <feTurbulence
        type="fractalNoise"
        baseFrequency="0.79 0.87"
        numOctaves="2"
        seed="11"
        stitchTiles="stitch"
        result="static-noise"
      >
        {animated ? (
          <animate
            attributeName="seed"
            values="11;47;23;89;73;139;59;151;37;107;83;17;113;53;127;97;29;103;71;131"
            dur=".4s"
            calcMode="discrete"
            repeatCount="indefinite"
          />
        ) : null}
      </feTurbulence>
      {/* Use the same continuous gray and coverage curves as --signal-grain.
          Preserve the original alpha of antialiased icon edges. */}
      <feColorMatrix
        in="static-noise"
        type="matrix"
        values={`0 1 0 0 0
                 0 1 0 0 0
                 0 1 0 0 0
                 0 1 0 0 0`}
        result="static-luminance"
      />
      <feComponentTransfer in="static-luminance" result="front-static">
        <feFuncR type="table" tableValues=".035 .05 .08 .12 .45 .76 .81 .85 .89" />
        <feFuncG type="table" tableValues=".035 .05 .08 .12 .45 .76 .81 .85 .89" />
        <feFuncB type="table" tableValues=".035 .05 .08 .12 .45 .76 .81 .85 .89" />
        <feFuncA type="table" tableValues=".17 .15 .12 .075 0 .037 .058 .074 .082" />
      </feComponentTransfer>
      <feComposite
        in="front-static"
        in2="SourceAlpha"
        operator="in"
        result="clipped-static"
      />
      <feComposite in="clipped-static" in2="SourceGraphic" operator="atop" />
    </filter>
  );
}

export function BackgroundStaticDefs() {
  return (
    <svg
      className="background-static-defs"
      width="0"
      height="0"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <BackgroundStaticFilter id="background-gradient-green-blue-static" />
        <BackgroundStaticFilter id="background-gradient-green-blue-static-animated" animated />
      </defs>
    </svg>
  );
}
