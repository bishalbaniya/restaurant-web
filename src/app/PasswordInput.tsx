import { useState, type ComponentProps } from "react";
export function PasswordInput({ type, ...props }: ComponentProps<"input">) {
  const [visible, setVisible] = useState(false);
  if (type !== "password") return <input type={type} {...props} />;
  const action = visible ? "Hide password" : "Show password";
  return (
    <span className="password-field">
      <input {...props} type={visible ? "text" : "password"} />
      <button
        type="button"
        aria-label={visible ? "Hide" : "Show"}
        title={action}
        onClick={() => setVisible(!visible)}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {visible && <path d="M3 3L21 21" />}
        </svg>
      </button>
    </span>
  );
}
