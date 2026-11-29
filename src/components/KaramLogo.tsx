import React from 'react';

interface KaramLogoProps {
  className?: string;
}

export const KaramLogo: React.FC<KaramLogoProps> = ({ className = 'w-5 h-5' }) => {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Left vertical bar + upper-right diagonal arm */}
      <path d="M 0 16 Q 0 9 7 9 L 23 9 Q 30 9 30 16 L 30 40 L 66 4 Q 70 0 76 0 L 94 0 Q 100 0 96 6 L 12 97 Q 8 100 4 100 Q 0 100 0 93 Z" />
      {/* Detached lower-right rounded leg */}
      <path d="M 50 76 L 60 65 Q 64 61 68 65 L 97 92 Q 101 96 96 100 L 68 100 Q 64 100 61 97 L 50 84 Q 46 80 50 76 Z" />
    </svg>
  );
};
