"use client";

import { useEffect, useImperativeHandle, useRef, useState, type ComponentPropsWithRef } from "react";
import { formatDate } from "@/lib/format";

type Props = Omit<ComponentPropsWithRef<"input">, "type" | "value" | "defaultValue"> & {
  value?: string;
  defaultValue?: string;
  /** a date and a clock time */
  withTime?: boolean;
  /** layout of the box within its row, for boxes that stretch */
  wrapperClassName?: string;
};

/**
 * A date box that reads DD/MM/YYYY whatever the phone or computer is set to: the device's own text is hidden and ours
 * is drawn over it. The calendar and the value sent with the form (YYYY-MM-DD) are the device's own.
 */
export default function DateInput(props: Props) {
  // a new starting date (another record, another period) starts the box afresh
  return <Box key={props.defaultValue ?? ""} {...props} />;
}

function Box({ value, defaultValue, withTime = false, wrapperClassName = "", className = "", onClick, ref, ...props }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState(defaultValue ?? "");
  useImperativeHandle(ref, () => input.current!, []);

  // listened to directly, so that a date set from code (the Today button) and a cleared form are seen too
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    const read = () => setTyped(el.value);
    const cleared = () => setTimeout(read, 0);
    const form = el.form;
    el.addEventListener("input", read);
    el.addEventListener("change", read);
    form?.addEventListener("reset", cleared);
    return () => {
      el.removeEventListener("input", read);
      el.removeEventListener("change", read);
      form?.removeEventListener("reset", cleared);
    };
  }, []);

  const current = value ?? typed;
  const shown = !current ? "DD/MM/YYYY" : `${formatDate(current)}${withTime ? ` ${current.slice(11, 16)}` : ""}`;

  return (
    <span className={`relative inline-grid ${wrapperClassName}`}>
      <input
        {...props}
        ref={input}
        type={withTime ? "datetime-local" : "date"}
        value={value}
        defaultValue={defaultValue}
        className={`${className} dmy w-full`}
        onClick={(e) => {
          onClick?.(e);
          if (props.disabled || props.readOnly) return;
          try {
            e.currentTarget.showPicker();
          } catch {
            // older browsers open the calendar from its own button
          }
        }}
      />
      <span aria-hidden className={`${className} dmy-text ${current ? "" : "text-neutral-400"}`}>{shown}</span>
    </span>
  );
}
