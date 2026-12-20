// Stable marks belong to organizations, independent of their order in a list.
function mark(id: string) {
  switch (id) {
    case "cuts":
      return (
        <>
          <g transform="rotate(15 18 18)">
            <path d="M12 7a6 6 0 0 1 12 0zm0 22h12a6 6 0 0 1-12 0Z" />
            <rect x="11" y="7" width="14" height="22" rx="2" fill="white" />
            <path
              d="M11 13l9-6h5v3l-14 9zm0 12 14-9v6l-11 7h-3Z"
              fill="#e04466"
            />
            <path d="M11 20l14-9v4l-14 9zm5 9 9-6v4l-3 2Z" fill="#7051bc" />
            <path d="M9 6h18v3H9zm0 21h18v3H9Z" />
          </g>
        </>
      );
    case "campus":
      return (
        <>
          <path d="m1 13 17-9 17 9-17 9Z" />
          <path d="M8 19 18 24.3 28 19v7q-10 8-20 0Z" fill="#a594ff" />
          <path d="M31 15v10" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="31" cy="26" r="2" />
          <circle cx="18" cy="13" r="2.4" fill="#e3ff38" />
        </>
      );
    case "smile":
      return (
        <>
          <path d="M18 6C6-1 1 10 6 19c2 3 2 13 6 13s2-10 6-10 2 10 6 10 4-11 6-14c5-11-3-18-12-12Z" />
          <path
            d="M12 14q6 8 12 0"
            fill="none"
            stroke="white"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path d="M28 0q1 7 7 8-6 0-7 7-1-7-7-7 6-1 7-8" fill="#a594ff" />
        </>
      );
    case "fix":
      return (
        <>
          <path d="M27 3a10 10 0 0 0-13 12L3 25a5.6 5.6 0 0 0 8 8l10-11A10 10 0 0 0 33 9l-7 7-5-1-1-5Z" />
          <path d="m5 25 11-10 3 3L7 30Z" fill="#a594ff" />
          <circle cx="7.5" cy="28.5" r="2.4" fill="white" />
          <path d="M7 1Q8 7 14 8 8 9 7 15 6 9 0 8 6 7 7 1Z" fill="white" />
        </>
      );
    case "city":
      return (
        <>
          <path d="M5 13h26v16H5z" fill="#8061cb" />
          <path d="M6 14h4v14H6zm10 0h4v14h-4zm10 0h4v14h-4z" fill="white" />
          <path d="M2 12 18 2l16 10v3H2zm1 15h30v3H3zM1 31h34v3H1z" />
          <circle cx="18" cy="10" r="2.5" fill="#e3ff38" />
        </>
      );
    case "well":
      return (
        <>
          <path d="M18 33C15 30 2 21 2 13 2 3 13 1 18 8 23 1 34 3 34 13c0 8-13 17-16 20Z" />
          <path d="M18 8C23 1 34 3 34 13c0 5-5 11-10 15l-6-8Z" fill="#e04466" />
          <path
            d="M7 17h6l3-6 4 12 3-6h6"
            stroke="white"
            strokeWidth="2.8"
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    default:
      return (
        <>
          <path d="M5 12h26v19H5z" />
          <path d="M9 18h9v8H9zm13 0h5v13h-5z" fill="white" />
          <path
            d="M5 5h26l3 7a4 4 0 0 1-8 0 4 4 0 0 1-8 0 4 4 0 0 1-8 0 4 4 0 0 1-8 0Z"
            fill="#a594ff"
          />
          <path
            d="m12 5-2 7a4 4 0 0 0 8 0V5zm12 0 2 7a4 4 0 0 0 8 0l-3-7Z"
            fill="white"
          />
        </>
      );
  }
}

export function OrganizationMark({ id }: { id: string }) {
  return (
    <span className="org-mark" data-org={id} aria-hidden="true">
      <svg viewBox="0 0 36 36" fill="currentColor">
        {mark(id)}
      </svg>
    </span>
  );
}
