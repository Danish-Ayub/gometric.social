const path = {
  stage: "M3 17h18v3H3zM12 3a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM8.5 15v-3a3.5 3.5 0 0 1 7 0v3z",
  back: "M7 11a2.6 2.6 0 1 1 0 5.2A2.6 2.6 0 0 1 7 12zm10 0a2.6 2.6 0 1 1 0 5.2A2.6 2.6 0 0 1 17 12zM2.5 21a4.5 3.6 0 0 1 9 0zm10 0a4.5 3.6 0 0 1 9 0zM12 3.5a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4zM9.8 11a2.2 3 0 0 1 4.4 0z",
  drone: "M12 5 22 11 12 17 2 11zM4.5 14.7 12 19.2l7.5-4.5L22 16l-10 6L2 16z",
  video: "M3 6h12v12H3zM16.5 10.5 21.5 7v10l-5-3.5z",
  image: "M3 4h18v16H3zM5.5 17.5h13L14 10l-3.5 5-2-2.5zM8 7.2a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z",
  x: "M17.750 3h3.070l-6.7 7.660L22 21h-6.170l-4.830-6.320L5.470 21H2.4l7.170-8.190L2 3h6.330l4.370 5.780zm-1.080 16.170h1.7L7.420 4.740H5.6z",
} as const;

export function Icon({ name }: { name: keyof typeof path }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="currentColor" fillRule="evenodd">
      <path d={path[name]} />
    </svg>
  );
}
