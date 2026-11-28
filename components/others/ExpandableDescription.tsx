"use client";

import { useEffect, useId, useRef, useState } from "react";
import LinkedText from "./LinkedText";

export default function ExpandableDescription({
  text,
  className = "text-justify text-[13px] text-light-700",
}: {
  text?: string | null;
  className?: string;
}) {
  const description = text || "";
  const id = useId();
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => setExpanded(false), [description]);
  useEffect(() => {
    const element = paragraph.current;
    if (!element) return;
    let active = true;
    const measure = () => {
      if (!active) return;
      const lineHeight = Number.parseFloat(window.getComputedStyle(element).lineHeight);
      setOverflows(element.scrollHeight > lineHeight * 3 + 1);
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(element);
    window.addEventListener("resize", measure);
    document.fonts?.ready.then(measure);
    return () => {
      active = false;
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [description, expanded]);

  if (!description) return null;
  return (
    <div className="min-w-0">
      <p id={id} ref={paragraph} className={`${expanded ? "" : "line-clamp-3"} leading-5 ${className}`}>
        <LinkedText text={description} />
      </p>
      {(overflows || expanded) && (
        <button
          type="button"
          aria-controls={id}
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
          className="mt-1 min-h-10 text-sm font-medium text-blue-600 underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 dark:text-blue-400"
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}
