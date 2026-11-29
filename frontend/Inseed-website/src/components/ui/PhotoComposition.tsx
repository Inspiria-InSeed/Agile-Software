import { useId } from 'react'

// Allowed artwork names. TypeScript prevents other variant names from being passed.
type CompositionVariant =
  | 'home-campus'
  | 'home-students'
  | 'about-students'
  | 'about-campus'
  | 'contact-campus'

// Props are the inputs a parent component passes to this reusable component. priority controls image loading.
type PhotoCompositionProps = {
  src: string
  alt: string
  variant: CompositionVariant
  priority?: boolean
}

/** Each graphic is an independent layer; photographs never include layout graphics. */
export default function PhotoComposition({
  src,
  alt,
  variant,
  priority = false,
}: PhotoCompositionProps) {
  // useId gives each instance its own SVG gradient identifier.
  const gradientId = useId()
  // These flags choose which optional decorations are rendered.
  const isCampus = variant === 'home-campus' || variant === 'contact-campus'
  const isStudents = variant === 'home-students' || variant === 'about-students'
  return (
    <div className={`photo-composition composition-${variant}`}>
      {/* Choose the decorative background shapes based on the variant prop. */}
      <svg
        className="composition-backdrop"
        viewBox="0 0 600 420"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        {variant === 'home-campus' && (
          <path d="M 38 341 Q 23 361 49 365 L 535 389 Q 558 391 561 366 L 581 31 Q 583 12 565 19 L 152 136 Q 137 141 127 158 Z" fill="#FFD600" />
        )}
        {variant === 'contact-campus' && (
          <path d="M 24 225 Q 9 240 31 249 L 466 350 Q 489 357 493 334 L 559 82 Q 563 61 540 68 L 210 126 Q 193 129 181 139 Z" fill="#FFD600" />
        )}
        {variant === 'home-students' && (
          <>
            <rect x="20" y="91" width="330" height="309" rx="66" fill="#FFD600" />
            <path d="M 123 153 L 393 65 Q 413 59 413 81 L 413 306 Q 413 326 393 322 L 123 274 Q 107 271 107 255 L 107 171 Q 107 158 123 153 Z" fill="#30358B" />
          </>
        )}
        {variant === 'about-students' && (
          <>
            <rect x="298" y="27" width="272" height="357" rx="38" fill="#FFD600" />
            <path d="M 35 241 L 260 283 Q 278 287 267 304 L 99 395 Q 83 403 77 384 L 22 257 Q 15 237 35 241 Z" fill="#30358B" />
          </>
        )}
        {variant === 'about-campus' && (
          <rect x="18" y="25" width="473" height="374" rx="46" fill="#FFD600" />
        )}
      </svg>
      {(isCampus || isStudents) && (
        <span className="composition-orbit" aria-hidden="true">
          <span className="composition-dot" />
        </span>
      )}
      <img
        className="composition-photo"
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
      />
      {(isCampus || variant === 'about-students') && (
        <svg
          className="composition-overlay"
          viewBox="0 0 240 240"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#30358B" stopOpacity=".52" />
              <stop offset="1" stopColor="#777AC5" stopOpacity=".04" />
            </linearGradient>
          </defs>
          <circle cx="120" cy="120" r="120" fill={`url(#${gradientId})`} />
        </svg>
      )}
    </div>
  )
}
