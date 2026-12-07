import { useState } from 'react';
import { Utensils } from 'lucide-react';

interface RecipeImageProps {
  src: string;
  alt: string;
  className?: string;
  category?: string;
}

function EditorialPlateFallback({
  theme,
  title,
  category,
  className = '',
}: {
  theme: string;
  title: string;
  category?: string;
  className?: string;
}) {
  const palette =
    theme === 'omelette'
      ? { bg: 'bg-[#F4EFE4]', ring: '#D6C8A5', accent: '#4A5D3F' }
      : theme === 'crostini'
      ? { bg: 'bg-[#EFECE6]', ring: '#C9BFA9', accent: '#B56345' }
      : theme === 'chai'
      ? { bg: 'bg-[#F2EBE3]', ring: '#CDB89D', accent: '#8B5A3C' }
      : { bg: 'bg-[#F3EFE7]', ring: '#D8CEB8', accent: '#4A5D3F' };

  return (
    <div
      className={`relative flex flex-col items-center justify-center p-6 text-center select-none ${palette.bg} ${className}`}
    >
      <svg
        viewBox="0 0 120 120"
        className="w-16 h-16 mb-3 opacity-80"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="60" cy="60" r="46" stroke={palette.ring} strokeWidth="1.5" />
        <circle cx="60" cy="60" r="34" stroke={palette.ring} strokeWidth="1" strokeDasharray="3 3" />
        <path
          d="M46 58C46 50.268 52.268 44 60 44C67.732 44 74 50.268 74 58C74 65.732 67.732 72 60 72"
          stroke={palette.accent}
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <circle cx="60" cy="58" r="3.5" fill={palette.accent} />
      </svg>
      {category && (
        <span className="text-[11px] tracking-widest uppercase text-[#5C554B] mb-1">
          {category}
        </span>
      )}
      <span className="font-serif text-sm text-[#221F1B] line-clamp-2 max-w-[20ch]">
        {title}
      </span>
    </div>
  );
}

export function RecipeImage({ src, alt, className = '', category }: RecipeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center p-6 text-center bg-[#F3EFE7] ${className}`}
      >
        <Utensils className="w-7 h-7 text-[#5C554B]/60 mb-2" />
        <span className="font-serif text-sm text-[#221F1B] line-clamp-2 max-w-[22ch]">
          {alt}
        </span>
      </div>
    );
  }

  if (src.startsWith('editorial:')) {
    const theme = src.replace('editorial:', '');
    return (
      <EditorialPlateFallback
        theme={theme}
        title={alt}
        category={category}
        className={className}
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
