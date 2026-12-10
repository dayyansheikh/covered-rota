import type { ReactNode } from "react";

function Svg({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const MicIcon = () => (
  <Svg>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </Svg>
);
export const SendIcon = () => (
  <Svg>
    <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" />
  </Svg>
);
export const CopyIcon = () => (
  <Svg>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15V5a2 2 0 0 1 2-2h10" />
  </Svg>
);
export const CalendarIcon = () => (
  <Svg>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </Svg>
);
export const DownloadIcon = () => (
  <Svg>
    <path d="M12 3v12m0 0-4-4m4 4 4-4M4 21h16" />
  </Svg>
);
export const RefreshIcon = () => (
  <Svg>
    <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />
  </Svg>
);
export const BotIcon = () => (
  <Svg size={12}>
    <rect x="4" y="8" width="16" height="12" rx="3" />
    <path d="M12 8V4M9 14h.01M15 14h.01" />
  </Svg>
);
export const LockIcon = () => (
  <Svg size={12}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Svg>
);
export const CheckIcon = () => (
  <Svg size={14}>
    <path d="M5 12l5 5 9-10" />
  </Svg>
);
export const ArrowIcon = () => (
  <Svg>
    <path d="M5 12h14m-6-6 6 6-6 6" />
  </Svg>
);
export const CloseIcon = () => (
  <Svg>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);
export const GithubIcon = () => (
  <Svg>
    <path d="M16 18l6-6-6-6M8 6l-6 6 6 6" />
  </Svg>
);

export function ChannelIcon({ channel }: { channel: string }) {
  switch (channel) {
    case "whatsapp":
      return (
        <Svg size={13}>
          <path d="M21 12a9 9 0 0 1-13.3 7.9L3 21l1.2-4.600A9 9 0 1 1 21 12z" />
        </Svg>
      );
    case "imessage":
      return (
        <Svg size={13}>
          <path d="M21 11.500a8.500 8.500 0 0 1-12 7.700L3 21l1.800-5.500A8.500 8.500 0 1 1 21 11.500z" />
        </Svg>
      );
    case "email":
      return (
        <Svg size={13}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </Svg>
      );
    case "group":
      return (
        <Svg size={13}>
          <circle cx="9" cy="8" r="3" />
          <path d="M3 20a6 6 0 0 1 12 0M17 11a3 3 0 1 0-1-5.800M21 20a5 5 0 0 0-4-4.900" />
        </Svg>
      );
    default:
      return (
        <Svg size={13}>
          <rect x="7" y="2" width="10" height="20" rx="2" />
          <path d="M11 18h2" />
        </Svg>
      );
  }
}

export const CHANNEL_LABEL: Record<string, string> = {
  whatsapp: "WhatsApp",
  imessage: "iMessage",
  email: "Email",
  sms: "Text",
  group: "Group chat",
};
