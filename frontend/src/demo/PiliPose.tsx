import { useEffect, useRef, useSyncExternalStore } from "react";
import pili from "../../../docs/identity-v2/pili.svg";

// Embedded SVG images can have a separate media environment from their page.
const motion = matchMedia("(prefers-reduced-motion: no-preference)");
function subscribe(listener: () => void) {
  motion.addEventListener("change", listener);
  return () => motion.removeEventListener("change", listener);
}

export function RunningPili({ alt = "" }: { alt?: string }) {
  const animate = useSyncExternalStore(subscribe, () => motion.matches);
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const element = image.current;
    if (!animate || !element) return;
    // Chromium shares a finished SVG animation across identical image URLs.
    // Give each greeting its own timeline using the bundled data URL.
    let disposed = false;
    let url: string | undefined;
    fetch(pili)
      .then((response) => response.blob())
      .then((blob) => {
        if (disposed) return;
        url = URL.createObjectURL(blob);
        element.src = url + "#hello";
      })
      .catch(() => {
        /* Keep the static illustration. */
      });
    return () => {
      disposed = true;
      if (url) {
        element.src = pili;
        URL.revokeObjectURL(url);
      }
    };
  }, [animate]);
  return <img ref={image} src={pili} alt={alt} />;
}

export function PiliPose({ pose }: { pose: "waiting" | "done" }) {
  const waiting = pose === "waiting";

  return (
    <svg className={"pili-" + pose} viewBox="0 0 260 235" aria-hidden="true">
      <ellipse fill="#b29cea" cx="133" cy="217" rx="79" ry="9" />
      <g className="pili-body">
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path
            stroke="#8061cb"
            strokeWidth="14"
            d={
              waiting
                ? "M109 160v20l-43 22m79-42v20l36 22"
                : "M116 135l-9 40-39 7m75-47 15 37 37-24"
            }
          />
          <path
            stroke="#fff"
            strokeWidth="16"
            d={waiting ? "M46 208h26m106 0h26" : "M59 178l9 20m121-56 18 13"}
          />
          <path
            stroke="#a594ff"
            strokeWidth="13"
            d={
              waiting
                ? "M87 94q-29 28-17 54m110-54q34 25 12 48"
                : "M75 90Q39 87 31 43m147 43q40 1 52-49"
            }
          />
        </g>
        <g fill="white">
          <circle cx={waiting ? 70 : 30} cy={waiting ? 148 : 39} r="13" />
          <circle cx={waiting ? 192 : 231} cy={waiting ? 142 : 36} r="13" />
        </g>
        <g
          transform={
            waiting ? "translate(3 24) rotate(7 130 88)" : "rotate(-10 130 88)"
          }
        >
          <path
            d="M97 22h66q20 0 20 20v70a10 10 0 0 0 0 20v6q0 13-13 13H90q-13 0-13-13v-6a10 10 0 0 0 0-20V42q0-20 20-20Z"
            fill="#8271cf"
            transform="translate(5 6)"
          />
          <path
            d="M97 22h66q20 0 20 20v70a10 10 0 0 0 0 20v6q0 13-13 13H90q-13 0-13-13v-6a10 10 0 0 0 0-20V42q0-20 20-20Z"
            fill="#e3ff38"
          />
          <g stroke="#530837" fill="none">
            <path d="M93 122h73" strokeWidth="3" strokeDasharray="5 4" />
            <path
              d="M95 136h70"
              strokeWidth="9"
              strokeDasharray="2 3 4 1 1 4"
            />
            <circle cx="96" cy="42" r="9" fill="#530837" />
            <path d="m91 42 4 3 6-7" stroke="#e3ff38" strokeWidth="2" />
            <path
              strokeWidth="5"
              strokeLinecap="round"
              d={
                waiting
                  ? "M109 76q6 5 12 0m17 0q6 5 12 0m-26 11q6 7 11 0"
                  : "M108 75q6-12 13 0m17 0q6-12 13 0"
              }
            />
            {!waiting && <path d="M117 85q13 24 26 0Z" fill="#530837" />}
          </g>
        </g>
      </g>
      {waiting ? (
        <g stroke="#8061cb" fill="none" strokeWidth="5" strokeLinecap="round">
          <circle cx="194" cy="43" r="22" fill="white" />
          <path d="M194 43l8 5" />
          <path className="minute-hand" d="M194 30v13" />
        </g>
      ) : (
        <path
          className="confetti"
          d="m44 19 7 6m16-19 2 9m130 2 3-10m16 11 9-6M35 125l-12 9m201-29 13 8"
          stroke="#8061cb"
          strokeWidth="6"
        />
      )}
    </svg>
  );
}
