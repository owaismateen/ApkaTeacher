import React from "react";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  subtitle?: string;
  className?: string;
  href?: string;
  centeredOnMobile?: boolean;
}

export function BrandLogo({
  size = "md",
  subtitle,
  className = "",
  href = "https://aapka-teacher.vercel.app/",
  centeredOnMobile = false,
}: BrandLogoProps) {
  const boxSize =
    size === "sm"
      ? "h-9 w-9"
      : size === "lg"
        ? "h-12 w-12"
        : "h-10 w-10";
  const svgSize =
    size === "sm"
      ? "h-5 w-5"
      : size === "lg"
        ? "h-7 w-7"
        : "h-6 w-6";
  const titleSize =
    size === "sm"
      ? "text-base sm:text-lg"
      : size === "lg"
        ? "text-2xl"
        : "text-lg sm:text-xl";

  const content = (
    <>
      <div
        className={`flex shrink-0 items-center justify-center rounded-[14px] border-2 border-[#363636] bg-[#1A1A1A] ${boxSize}`}
      >
        <svg
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={svgSize}
          aria-hidden="true"
        >
          <path
            d="M4 9.5C4 8.4 4.9 7.5 6 7.5H12.5C13.3 7.5 14 8.2 14 9V21.5C14 20.9 13.3 20.5 12.5 20.5H6C4.9 20.5 4 19.6 4 18.5V9.5Z"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M24 9.5C24 8.4 23.1 7.5 22 7.5H15.5C14.7 7.5 14 8.2 14 9V21.5C14 20.9 14.7 20.5 15.5 20.5H22C23.1 20.5 24 19.6 24 18.5V9.5Z"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M14 2.5L15.1 5.1L17.7 6.2L15.1 7.3L14 9.9L12.9 7.3L10.3 6.2L12.9 5.1L14 2.5Z"
            fill="#FFAE00"
          />
          <path
            d="M8.5 23.5H19.5"
            stroke="#FFAE00"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="min-w-0">
        <span
          className={`block whitespace-nowrap font-['Poppins'] font-bold tracking-tight text-white ${titleSize}`}
        >
          Aapka Teacher
        </span>
        {subtitle && (
          <span
            className={`block text-xs text-[#A0A0A0] ${
              centeredOnMobile ? "whitespace-normal" : "truncate"
            }`}
          >
            {subtitle}
          </span>
        )}
      </div>
    </>
  );

  const layoutClasses = centeredOnMobile
    ? "inline-flex flex-col items-center gap-2.5 text-center md:flex-row md:items-center md:text-left"
    : "inline-flex items-center gap-2.5";

  if (href) {
    return (
      <a
        href={href}
        className={`${layoutClasses} ${className}`}
      >
        {content}
      </a>
    );
  }

  return (
    <div className={`${layoutClasses} ${className}`}>
      {content}
    </div>
  );
}
