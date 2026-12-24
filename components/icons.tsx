const path = {
  video: "M3 6h12v12H3zM16.5 10.5 21.5 7v10l-5-3.5z",
  image: "M3 4h18v16H3zM5.5 17.5h13L14 10l-3.5 5-2-2.5zM8 7.2a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z",
  x: "M17.750 3h3.070l-6.7 7.660L22 21h-6.170l-4.830-6.320L5.470 21H2.4l7.170-8.190L2 3h6.330l4.370 5.780zm-1.080 16.170h1.7L7.420 4.740H5.6z",
  plus: "M10.800 4h2.400v6.800H20v2.400h-6.800V20h-2.400v-6.800H4v-2.400h6.800z",
  play: "M7 4.500v15l12.500-7.500z",
  pause: "M6 4.500h4.200v15H6zM13.800 4.500H18v15h-4.200z",
} as const;

export function Icon({ name }: { name: keyof typeof path }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="currentColor" fillRule="evenodd">
      <path d={path[name]} />
    </svg>
  );
}
