/**
 * Christmas details. Server components with no client JavaScript: the motion is
 * all CSS (see "Christmas" in app/globals.css), it is switched off for anyone
 * who asked their device for reduced motion, and it never takes a click.
 *
 * The flakes are placed from their index, not Math.random(), so the server and
 * the browser agree and nothing flickers on load.
 */
const FLAKES = Array.from({ length: 36 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  size: 4 + ((i * 7) % 7),
  duration: 11 + ((i * 13) % 10),
  delay: -((i * 5) % 17),
  drift: ((i * 11) % 44) - 22,
  opacity: 0.6 + ((i * 3) % 4) / 10,
  // Half of them only on larger screens: a phone does not need 36 animations.
  desktopOnly: i % 2 === 1,
}));

export function Snowfall() {
  return (
    <div aria-hidden className="xmas-snow">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className={f.desktopOnly ? "xmas-flake hidden sm:block" : "xmas-flake"}
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            ["--drift" as string]: `${f.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

/** A thin string of twinkling lights across the very top of every page. */
export function ChristmasLights() {
  return <div aria-hidden className="xmas-lights" />;
}
