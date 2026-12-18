import { useState } from 'preact/hooks';

type Props = { name: string; url: string | undefined };

/**
 * The round face of a character in the list: its portrait, or its initial when it has none or the file cannot be
 * read. The name is written right beside it, so the picture is decoration.
 */
export function RosterFace({ name, url }: Props) {
  const [broken, setBroken] = useState(false);
  if (url === undefined || broken) {
    return (
      <span class="roster-face roster-face-initial" aria-hidden="true">
        {([...name][0] as string).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      class="roster-face"
      src={url}
      alt=""
      width={56}
      height={56}
      loading="lazy"
      onError={() => setBroken(true)}
    />
  );
}
