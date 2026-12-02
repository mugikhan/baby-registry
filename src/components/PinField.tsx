import { useEffect, useRef, useState, type ClipboardEvent, type ComponentProps } from "react";

const PIN_LENGTH = 4;

type PinFieldProps = Omit<
  ComponentProps<"input">,
  "type" | "value" | "defaultValue" | "onChange" | "maxLength" | "inputMode" | "pattern"
> & {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  onComplete?: () => void;
};

function digitsOf(text: string) {
  return text.replace(/\D/g, "").slice(0, PIN_LENGTH);
}

/**
 * PinField shows one real input over four decorative digit boxes.
 * Before hydration the input shows as a plain field, so a form post works without JavaScript.
 */
export function PinField({
  value,
  defaultValue = "",
  onChange,
  onComplete,
  className,
  onFocus,
  onBlur,
  ...rest
}: PinFieldProps) {
  const [inner, setInner] = useState(digitsOf(defaultValue));
  const [ready, setReady] = useState(false);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const current = value ?? inner;
  const invalid = rest["aria-invalid"] === true || rest["aria-invalid"] === "true";
  const active = Math.min(current.length, PIN_LENGTH - 1);

  useEffect(() => {
    const typed = digitsOf(inputRef.current?.value ?? "");
    if (typed && value === undefined) setInner(typed);
    setReady(true);
  }, [value]);

  function update(next: string) {
    const complete = next.length === PIN_LENGTH && current.length < PIN_LENGTH;
    setInner(next);
    onChange?.(next);
    if (complete) onComplete?.();
  }

  function caretToEnd() {
    const input = inputRef.current;
    if (!input) return;
    const end = input.value.length;
    if (input.selectionStart !== end || input.selectionEnd !== end) {
      input.setSelectionRange(end, end);
    }
  }

  function paste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    update(digitsOf(event.clipboardData.getData("text")));
  }

  const boxBorder = invalid ? "border-airmail-deep" : "border-ocean";

  return (
    <div className="relative mt-1">
      <div aria-hidden="true" className={ready ? "grid max-w-[19rem] grid-cols-4 gap-3" : "hidden"}>
        {Array.from({ length: PIN_LENGTH }, (_, index) => (
          <div
            key={index}
            className={`flex aspect-square min-h-14 items-center justify-center rounded-xl border-2 bg-sand-pale text-[28px] leading-none font-bold text-ink tabular-nums motion-safe:transition-shadow ${boxBorder} ${
              focused && index === active
                ? `ring-4 ${invalid ? "ring-airmail-deep" : "ring-ocean"}`
                : ""
            }`}
          >
            {current[index] ?? ""}
          </div>
        ))}
      </div>
      <input
        {...rest}
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete={rest.autoComplete ?? "one-time-code"}
        pattern="[0-9]{4}"
        maxLength={PIN_LENGTH}
        value={current}
        onChange={(event) => update(digitsOf(event.target.value))}
        onPaste={paste}
        onSelect={caretToEnd}
        onClick={caretToEnd}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        className={
          ready
            ? "absolute inset-0 h-full w-full cursor-text appearance-none border-0 bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent selection:text-transparent"
            : `block h-14 w-full rounded-xl border-2 bg-sand-pale px-4 text-[24px] font-bold tracking-[0.4em] text-ink tabular-nums ${boxBorder} ${className ?? ""}`
        }
      />
    </div>
  );
}
